package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

import com.projecthub.ApiException;
import com.projecthub.HubService;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** T-27: 실행기 읽기 API·목록 계획·스위치(스텁, 모델 호출 없음). E1·E2·E14·E15·E19·E22·E23·E31·E37b·E42. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:llmexec;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false",
        "app.rate.signup-max=1000", "app.rate.forgot-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=1000",
        "app.llm.enabled=true", "app.llm.design-enabled=true", "app.llm.exec.enabled=true", "app.llm.exec.allow-test-root=true", "app.llm.allow-test-cli=true",
        "app.llm.user-rate=50", "app.llm.global-daily=200", "app.llm.design-global-daily=50", "app.llm.init-timeout-sec=10", "app.llm.total-timeout-sec=30"
})
class ExecApiTest {
    static final Path WORK, ROOT;
    static {
        try { WORK = StubKit.newWorkDir(); ROOT = Files.createDirectories(Files.createTempDirectory("execapi").resolve("execroot")); }
        catch (Exception e) { throw new RuntimeException(e); }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("app.llm.cli-path", StubKit::javaExe); r.add("app.llm.cli-name", () -> "java.exe"); r.add("app.llm.cli-prefix-args", StubKit::prefix);
        r.add("app.llm.work-dir", WORK::toString);
        r.add("app.llm.exec.root", () -> ROOT.toString());
    }

    @AfterAll static void cleanup() { StubKit.deleteTree(WORK); StubKit.deleteTree(ROOT.getParent()); }

    @Value("${local.server.port}") int port;
    @Autowired LlmGate gate;
    @Autowired LlmProps props;
    @Autowired JdbcTemplate jdbc;
    @Autowired ExecService exec;
    @Autowired DesignService designs;
    static final AtomicInteger N = new AtomicInteger();
    String email;

    @BeforeEach void reset() { gate.clearCooldownsForTest(); }

    HttpKit user() throws Exception {
        HttpKit h = new HttpKit(port);
        email = "exe" + N.incrementAndGet() + "@example.com";
        assertEquals(200, h.login(email, "correct-horse-1").status());
        return h;
    }

    HubService.User asUser(String em) {
        return jdbc.queryForObject("SELECT id, email, name FROM users WHERE email=?", (rs, i) -> new HubService.User(rs.getLong(1), rs.getString(2), rs.getString(3)), em);
    }

    static String out(String... pc) { return ExecStoreTest.out(pc); }

    @Test @DisplayName("E2: 실행기 스위치가 꺼져 있으면 읽기 API 도 503 llm_unavailable(챗봇이 켜져 있어도)")
    void offByDefault() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        props.execEnabled = false;
        try {
            var r = a.get("/api/projects/" + pid + "/exec/" + "a".repeat(32) + "/files");
            assertEquals(503, r.status(), r.body());
            assertEquals("llm_unavailable", r.json().at("/error/code").asText());
            assertEquals(503, a.get("/api/projects/" + pid + "/exec/" + "a".repeat(32) + "/archive").status());
        } finally { props.execEnabled = true; }
        assertEquals(401, new HttpKit(port).get("/api/projects/1/exec/" + "a".repeat(32) + "/files").status());
    }

    @Test @DisplayName("E14·E22·E23·E31: 파일 목록·한 파일(text/plain·nosniff, 정확 일치만 200, 인코딩 변형은 404)·zip(고정 파일명·nosniff)·버림, 남의 것은 404")
    void readApis() throws Exception {
        HttpKit a = user();
        String ea = email;
        HttpKit b = user();
        long pid = a.firstProject();
        var u = asUser(ea);
        var run = exec.store().create(u.id(), pid);
        var ap = exec.store().apply(run, Set.of("index.html", "src/app.js"), Set.of(), out("index.html", "<p>안녕</p>", "src/app.js", "const a = 1;\n"));
        exec.store().finish(run, ap.written, "시험");
        String base = "/api/projects/" + pid + "/exec/" + run.runId();
        var files = a.get(base + "/files");
        assertEquals(200, files.status(), files.body());
        assertEquals("배포는 직접 해요.", files.json().get("notice").asText());
        assertEquals(3, files.json().get("files").size());
        assertFalse(files.body().contains(ROOT.toString().replace("\\", "\\\\")), "응답에 내부 경로가 없다");
        var c = a.get(base + "/files/content?path=src/app.js");
        assertEquals(200, c.status());
        assertEquals("const a = 1;\n", c.body());
        assertTrue(c.header("Content-Type").startsWith("text/plain"), c.header("Content-Type"));
        assertEquals("nosniff", c.header("X-Content-Type-Options"));
        for (String bad : new String[] {"../index.html", "%2e%2e/index.html", "src%5capp.js", "SRC/app.js", "src/app.js%00", "%252e%252e/index.html", "docs/x.md", ""})
            assertEquals(404, a.get(base + "/files/content?path=" + bad).status(), bad);
        assertEquals(404, a.get(base + "/files/content").status());
        var z = a.get(base + "/archive");
        assertEquals(200, z.status());
        assertEquals("nosniff", z.header("X-Content-Type-Options"));
        assertTrue(z.header("Content-Disposition").contains("attachment") && z.header("Content-Disposition").contains("project-files.zip"));
        assertEquals(404, b.get(base + "/files").status(), "남의 프로젝트의 결과");
        assertEquals(404, a.get("/api/projects/" + pid + "/exec/" + "0".repeat(32) + "/files").status());
        assertTrue(Set.of(400, 404).contains(a.get("/api/projects/" + pid + "/exec/..%2f..%2fx/files").status()), "경로 조작은 400/404");
        assertEquals(204, a.delete(base).status());
        assertEquals(404, a.get(base + "/files").status());
    }

    @Test @DisplayName("E1·E19·E37b·E42: 개발 단계 목록은 승인된 설계가 있어야 만들어지고(409 design_required), index.html+모듈 파일+문서 경로만(README·위험 이름 제외, 대소문자 중복 하나로)")
    void targetsFromApprovedDesign() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        var u = asUser(email);
        assertEquals("design_required", assertThrows(ApiException.class, () -> exec.targets(u, pid)).code);
        var r = a.post("/api/projects/" + pid + "/designs", "{\"note\":\"SCEN=des_ok\"}");
        assertEquals(201, r.status(), r.body());
        var d = r.json().get("design");
        assertEquals("design_required", assertThrows(ApiException.class, () -> exec.targets(u, pid)).code, "draft 만으로는 못 간다");
        String key = a.get("/api/projects/" + pid).json().at("/project/key").asText();
        assertEquals(200, a.post("/api/projects/" + pid + "/designs/" + d.get("id").asLong() + "/approve", "{\"confirmKey\":\"" + key + "\",\"contentHash\":\"" + d.get("contentHash").asText() + "\"}").status());
        List<String> t = exec.targets(u, pid);
        assertTrue(t.contains("index.html"), t.toString());
        assertTrue(t.stream().allMatch(PathRules::valid) && !t.contains("README.md"), t.toString());
        assertEquals(t.size(), t.stream().map(String::toLowerCase).distinct().count());
        // 승인 뒤 저장본 변조(경로 규칙 위반) → 시작 거부(R-7): 해시까지 맞춰 써도 executorInput 이 위험 모듈을 빼므로 목록에 안 들어간다
        long id = d.get("id").asLong();
        String stored = jdbc.queryForObject("SELECT content FROM project_designs WHERE id=?", String.class, id);
        String evil = stored.replace("index.html", "../evil.js");
        jdbc.update("UPDATE project_designs SET content=?, content_hash=? WHERE id=?", evil, DesignService.sha(evil), id);
        assertFalse(exec.targets(u, pid).stream().anyMatch(p -> p.contains("evil") || p.contains("..")), "위험 경로는 목록에 못 들어온다");
        jdbc.update("UPDATE project_designs SET content=?, content_hash=? WHERE id=?", stored, DesignService.sha(stored), id);
    }
}
