package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import tools.jackson.databind.JsonNode;

/** F-7(D-93): AI 자동 승인(auto), 되돌리기(revoke), 프로젝트 origin, 스택 프로필(PathRules). 스텁 claude 만 쓴다. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:llmafk;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false",
        "app.rate.signup-max=1000", "app.rate.forgot-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=1000",
        "app.llm.enabled=true", "app.llm.design-enabled=true", "app.llm.allow-test-cli=true", "app.llm.user-rate=50", "app.llm.global-daily=200",
        "app.llm.design-global-daily=50", "app.llm.init-timeout-sec=10", "app.llm.total-timeout-sec=30"
})
class AfkApiTest {
    static final Path WORK;
    static { try { WORK = StubKit.newWorkDir(); } catch (Exception e) { throw new RuntimeException(e); } }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("app.llm.cli-path", StubKit::javaExe); r.add("app.llm.cli-name", () -> "java.exe"); r.add("app.llm.cli-prefix-args", StubKit::prefix);
        r.add("app.llm.work-dir", WORK::toString);
    }

    @AfterAll static void cleanup() { StubKit.deleteTree(WORK); }

    @Value("${local.server.port}") int port;
    @Autowired LlmGate gate;
    static final AtomicInteger N = new AtomicInteger();

    @BeforeEach void reset() { gate.clearCooldownsForTest(); }

    HttpKit user() throws Exception {
        HttpKit h = new HttpKit(port);
        assertEquals(200, h.login("afk" + N.incrementAndGet() + "@example.com", "correct-horse-1").status());
        return h;
    }

    static String path(long pid) { return "/api/projects/" + pid + "/designs"; }

    JsonNode create(HttpKit a, long pid, String scen) throws Exception {
        var r = a.post(path(pid), "{\"note\":\"SCEN=" + scen + "\"}");
        assertEquals(201, r.status(), r.body());
        return r.json().get("design");
    }

    String body(HttpKit a, long pid, JsonNode d, String extra) throws Exception {
        String key = a.get("/api/projects/" + pid).json().at("/project/key").asText();
        return "{\"confirmKey\":\"" + key + "\",\"contentHash\":\"" + d.get("contentHash").asText() + "\"" + extra + "}";
    }

    @Test @DisplayName("AFK1: auto:true 승인은 approvedBy=afk, 일반 승인은 user, auto 가 불리언이 아니면 400")
    void autoApprove() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        JsonNode d = create(a, pid, "des_ok");
        String url = path(pid) + "/" + d.get("id").asLong() + "/approve";
        assertEquals(400, a.post(url, body(a, pid, d, ",\"auto\":\"yes\"")).status());
        var ok = a.post(url, body(a, pid, d, ",\"auto\":true"));
        assertEquals(200, ok.status(), ok.body());
        assertEquals("afk", ok.json().at("/design/approvedBy").asText());
        HttpKit b = user();
        long pb = b.firstProject();
        JsonNode d2 = create(b, pb, "des_ok");
        var ok2 = b.post(path(pb) + "/" + d2.get("id").asLong() + "/approve", body(b, pb, d2, ""));
        assertEquals("user", ok2.json().at("/design/approvedBy").asText());
    }

    @Test @DisplayName("AFK2: revoke 는 자동 승인된 approved 설계만 superseded 로 돌리고 삭제 후보 이슈 목록만 준다(이슈는 지우지 않음). 사람이 승인한 설계·초안은 409, 남의 설계는 404")
    void revoke() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        JsonNode d = create(a, pid, "des_ok");
        String base = path(pid) + "/" + d.get("id").asLong();
        assertEquals(409, a.post(base + "/revoke", "{}").status(), "초안");
        int before;
        assertEquals(200, a.post(base + "/approve", body(a, pid, d, ",\"auto\":true")).status());
        before = a.get("/api/projects/" + pid + "/issues").json().get("issues").size();
        var r = a.post(base + "/revoke", "{}");
        assertEquals(200, r.status(), r.body());
        assertEquals("superseded", r.json().at("/design/status").asText());
        assertTrue(r.json().get("deleteCandidates").size() > 0);
        assertEquals(before, a.get("/api/projects/" + pid + "/issues").json().get("issues").size(), "되돌려도 이슈는 지우지 않는다");
        assertEquals(409, a.post(base + "/revoke", "{}").status(), "이미 되돌림");
        HttpKit b = user();
        assertEquals(404, b.post(base + "/revoke", "{}").status());
        HttpKit c = user();
        long pc = c.firstProject();
        JsonNode d3 = create(c, pc, "des_ok");
        String b3 = path(pc) + "/" + d3.get("id").asLong();
        assertEquals(200, c.post(b3 + "/approve", body(c, pc, d3, "")).status());
        var manual = c.post(b3 + "/revoke", "{}");
        assertEquals(409, manual.status());
        assertEquals("design_not_auto", manual.json().at("/error/code").asText());
    }

    @Test @DisplayName("AFK3: 프로젝트 origin 은 news·manual·afk 만 받고 profile.origin 으로 저장, 모르는 값은 400")
    void origin() throws Exception {
        HttpKit a = user();
        var ok = a.post("/api/projects", "{\"key\":\"ORG" + N.incrementAndGet() % 9 + "\",\"name\":\"직접\",\"origin\":\"manual\",\"profile\":{\"goals\":[\"g\"]}}");
        assertEquals(201, ok.status(), ok.body());
        assertEquals("manual", ok.json().at("/project/profile/origin").asText());
        assertEquals(400, a.post("/api/projects", "{\"key\":\"ORX\",\"name\":\"x\",\"origin\":\"hacker\"}").status());
    }

    @Test @DisplayName("AFK4: 스택 프로필 — python 은 .py·.toml 허용하되 setup.py·requirements.txt 는 막고, docs 는 md·txt 만, static-web 은 기존 그대로")
    void profiles() {
        assertTrue(PathRules.valid("src/main.py", "python"));
        assertTrue(PathRules.valid("config.toml", "python"));
        assertFalse(PathRules.valid("setup.py", "python"));
        assertFalse(PathRules.valid("requirements.txt", "python"));
        assertFalse(PathRules.valid("src/main.py"), "기본(static-web)은 .py 불가");
        assertFalse(PathRules.valid("src/main.py", "static-web"));
        assertTrue(PathRules.valid("notes/a.md", "docs"));
        assertFalse(PathRules.valid("index.html", "docs"));
        assertFalse(PathRules.valid("a.js", "docs"));
        assertFalse(PathRules.valid("CLAUDE.md", "docs"), "지시 파일 이름은 프로필과 무관하게 막는다");
        assertTrue(PathRules.valid("index.html"));
    }
}
