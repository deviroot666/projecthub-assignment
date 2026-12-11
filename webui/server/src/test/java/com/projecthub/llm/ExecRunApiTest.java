package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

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

import tools.jackson.databind.JsonNode;

/** T-29: 실행기 시작 API·모델 호출 반복·정지 조건(스텁 claude 만, 실제 호출 없음). */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:llmexecrun;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false",
        "app.rate.signup-max=1000", "app.rate.forgot-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=1000",
        "app.llm.enabled=true", "app.llm.design-enabled=true", "app.llm.exec.enabled=true", "app.llm.exec.allow-test-root=true", "app.llm.exec.preview=true", "app.llm.allow-test-cli=true",
        "app.llm.user-rate=50", "app.llm.global-daily=200", "app.llm.design-global-daily=50", "app.llm.exec.global-daily=20", "app.llm.init-timeout-sec=10", "app.llm.total-timeout-sec=30",
        "app.llm.max-concurrent=3"
})
@org.junit.jupiter.api.extension.ExtendWith(org.springframework.boot.test.system.OutputCaptureExtension.class)
class ExecRunApiTest {
    static final Path WORK, ROOT;
    static {
        try { WORK = StubKit.newWorkDir(); ROOT = Files.createDirectories(Files.createTempDirectory("execrun").resolve("execroot")); }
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
    @Autowired ExecRunner runner;
    static final AtomicInteger N = new AtomicInteger();
    String email;

    @BeforeEach void reset() { gate.clearCooldownsForTest(); }

    HttpKit user() throws Exception {
        HttpKit h = new HttpKit(port);
        email = "run" + N.incrementAndGet() + "@example.com";
        assertEquals(200, h.login(email, "correct-horse-1").status());
        return h;
    }

    HubService.User asUser(String em) {
        return jdbc.queryForObject("SELECT id, email, name FROM users WHERE email=?", (rs, i) -> new HubService.User(rs.getLong(1), rs.getString(2), rs.getString(3)), em);
    }

    String keyOf(HttpKit a, long pid) throws Exception { return a.get("/api/projects/" + pid).json().at("/project/key").asText(); }

    /** 설계를 만들고 승인한 뒤, 저장본 첫 모듈 이름에 스텁 시나리오를 심는다(해시도 다시 맞춘다). 설계 id 를 돌려준다. */
    long approved(HttpKit a, long pid, String scen) throws Exception {
        var r = a.post("/api/projects/" + pid + "/designs", "{\"note\":\"SCEN=des_ok\"}");
        assertTrue(r.status() == 201 || r.status() == 200, r.body());   // 입력이 같으면 기존 설계를 그대로 돌려준다(200)
        JsonNode d = r.json().get("design");
        long id = d.get("id").asLong();
        if (!"approved".equals(d.get("status").asText()))
            assertEquals(200, a.post("/api/projects/" + pid + "/designs/" + id + "/approve", "{\"confirmKey\":\"" + keyOf(a, pid) + "\",\"contentHash\":\"" + d.get("contentHash").asText() + "\"}").status());
        jdbc.update("UPDATE project_designs SET consumed=0 WHERE id=?", id);   // 시험: 다시 승인한 것과 같은 상태
        String stored = jdbc.queryForObject("SELECT content FROM project_designs WHERE id=?", String.class, id);
        String t = stored.replaceFirst("(\"modules\":\\[\\{\"name\":\")([^\"]*)\"", "$1$2 SCEN=" + scen + "\"");
        assertTrue(!t.equals(stored), "모듈 이름 치환 실패");
        jdbc.update("UPDATE project_designs SET content=?, content_hash=? WHERE id=?", t, DesignService.sha(t), id);
        return id;
    }

    String startBody(HttpKit a, long pid, long designId) throws Exception { return "{\"designId\":" + designId + ",\"confirmKey\":\"" + keyOf(a, pid) + "\"}"; }

    /** 시작해서 SSE 를 끝까지 읽는다. 200 이 아니면 null 대신 예외로 본문을 보여 준다. */
    List<HttpKit.Event> run(HttpKit a, long pid, long designId) throws Exception {
        HttpResponse<InputStream> r = a.openStream("/api/projects/" + pid + "/exec", startBody(a, pid, designId));
        try (InputStream in = r.body()) {
            assertEquals(200, r.statusCode());
            return HttpKit.readAll(in);
        }
    }

    static JsonNode done(List<HttpKit.Event> ev) {
        for (var e : ev) if ("done".equals(e.name())) return e.data();
        throw new AssertionError("done 이벤트 없음: " + ev);
    }

    String status(String runId) { return jdbc.queryForObject("SELECT status FROM exec_runs WHERE id=?", String.class, runId); }

    @Test @DisplayName("T-29 정상: meta→progress→done, 호출 수=묶음 수(4개씩), 결과 목록에 index.html·README, 같은 설계로 다시 시작하면 409 exec_exists, 잠금은 풀려 있다")
    void happyPath() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        var u = asUser(email);
        long did = approved(a, pid, "exe_ok");
        int n = exec.targets(u, pid).size();
        var ev = run(a, pid, did);
        assertEquals("meta", ev.get(0).name());
        JsonNode d = done(ev);
        String runId = d.get("runId").asText();
        assertEquals("done", d.get("status").asText(), d.toString());
        assertEquals((n + 3) / 4, d.get("calls").asInt());
        assertEquals((n + 3) / 4, ev.stream().filter(e -> "progress".equals(e.name())).count());
        assertEquals(0, d.get("missing").asInt());
        assertEquals("배포는 직접 해요.", d.get("notice").asText());
        assertEquals("done", status(runId));
        var files = a.get("/api/projects/" + pid + "/exec/" + runId + "/files");
        assertEquals(200, files.status());
        assertTrue(files.body().contains("index.html") && files.body().contains("README.md"), files.body());
        var again = a.post("/api/projects/" + pid + "/exec", startBody(a, pid, did));
        assertEquals(409, again.status(), again.body());
        assertEquals("exec_exists", again.json().at("/error/code").asText());
        assertEquals(1, a.get("/api/projects/" + pid + "/exec").json().get("runs").size());
        var det = a.get("/api/projects/" + pid + "/exec/" + runId);
        assertEquals(200, det.status(), det.body());
        assertEquals("done", det.json().get("status").asText());
        assertTrue(det.json().get("reviewable").asBoolean());
        assertTrue(det.json().get("fileList").size() >= 2);
        assertEquals("배포는 직접 해요.", det.json().get("notice").asText());
        assertEquals("adopted", a.post("/api/projects/" + pid + "/exec/" + runId + "/adopt", "").json().get("status").asText());
        assertEquals("adopted", a.post("/api/projects/" + pid + "/exec/" + runId + "/adopt", "").json().get("status").asText(), "멱등");
        assertEquals("adopted", a.get("/api/projects/" + pid + "/exec/" + runId).json().get("status").asText());
    }

    @Test @DisplayName("T-29 검증: 스위치 꺼짐 503, 본문 없음·여분 키·잘못된 확인 문구(키 값 비노출) 400, 승인 전 409 design_not_approved, 남의 프로젝트 404, 비로그인 401")
    void validation() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        HttpKit b = user();
        String key = keyOf(a, pid);
        var r = a.post("/api/projects/" + pid + "/designs", "{\"note\":\"SCEN=des_ok\"}");
        long did = r.json().at("/design/id").asLong();
        assertEquals(409, a.post("/api/projects/" + pid + "/exec", "{\"designId\":" + did + ",\"confirmKey\":\"" + key + "\"}").status(), "초안은 못 시작");
        assertEquals("design_not_approved", a.post("/api/projects/" + pid + "/exec", "{\"designId\":" + did + ",\"confirmKey\":\"" + key + "\"}").json().at("/error/code").asText());
        long ok = approved(a, pid, "exe_ok");
        assertEquals(400, a.post("/api/projects/" + pid + "/exec", "{\"designId\":" + ok + ",\"confirmKey\":\"" + key + "\",\"x\":1}").status());
        assertEquals(400, a.post("/api/projects/" + pid + "/exec", "{}").status());
        var bad = a.post("/api/projects/" + pid + "/exec", "{\"designId\":" + ok + ",\"confirmKey\":\"" + key + "x\"}");
        assertEquals(400, bad.status());
        assertFalse(bad.body().contains("\"" + key + "\""), "응답에 키 값이 없다");
        assertEquals(404, b.post("/api/projects/" + pid + "/exec", "{\"designId\":" + ok + ",\"confirmKey\":\"" + key + "\"}").status());
        assertEquals(401, new HttpKit(port).post("/api/projects/" + pid + "/exec", "{}").status());
        props.execEnabled = false;
        try { assertEquals(503, a.post("/api/projects/" + pid + "/exec", "{\"designId\":" + ok + ",\"confirmKey\":\"" + key + "\"}").status()); }
        finally { props.execEnabled = true; }
        assertEquals(0, jdbc.queryForObject("SELECT consumed FROM project_designs WHERE id=?", Integer.class, ok), "거부된 시작은 승인을 소진하지 않는다");
    }

    @Test @DisplayName("T-37 PI-3: 경고·폐기 개수가 DB에 저장돼 새로 고친 뒤 상세 API 에도 남고(범주별 숫자만), 경고가 없던 실행은 빈 객체")
    void countsPersistedInDetail() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        var d = done(run(a, pid, approved(a, pid, "exe_external")));
        String runId = d.get("runId").asText();
        var det = a.get("/api/projects/" + pid + "/exec/" + runId);
        assertEquals(200, det.status(), det.body());
        JsonNode j = new tools.jackson.databind.json.JsonMapper().readTree(det.body());
        assertEquals(d.get("dropped").get("external").asInt(), j.get("dropped").get("external").asInt(), det.body());
        assertTrue(j.get("warnings").isObject(), det.body());
        assertFalse(det.body().contains("cdn.example.test"), "주소 같은 내용은 저장·노출하지 않는다");
        // 저장 형식: 숫자만, 이상한 범주 이름은 버린다
        assertEquals("danger=2,secret=1", ExecRunner.packCounts(new java.util.LinkedHashMap<>(java.util.Map.of("danger", 2))) + (",secret=1"));
        var m = new java.util.LinkedHashMap<String, Integer>(); m.put("danger", 2); m.put("a=b,c", 5); m.put("zero", 0);
        assertEquals("danger=2", ExecRunner.packCounts(m));
        assertEquals(java.util.Map.of("danger", 2, "secret", 1), ExecRunner.unpackCounts("danger=2,secret=1,bad,x=y"));
        assertTrue(ExecRunner.unpackCounts("").isEmpty() && ExecRunner.unpackCounts(null).isEmpty());
    }

    @Test @DisplayName("T-29 일부만: 외부 주소 파일은 폐기돼 partial·missing 1·dropped.external, 비밀 모양도 폐기, 메일·명령 줄은 결과에 남지 않는다")
    void partialAndMasking() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        var d = done(run(a, pid, approved(a, pid, "exe_external")));
        assertEquals("partial", d.get("status").asText(), d.toString());
        assertTrue(d.get("dropped").get("external").asInt() >= 1, d.toString());
        assertTrue(d.get("missing").asInt() >= 1);
        HttpKit b = user();
        long pb = b.firstProject();
        var s = done(run(b, pb, approved(b, pb, "exe_secret")));
        assertEquals("partial", s.get("status").asText(), s.toString());
        assertTrue(s.get("dropped").get("secret").asInt() >= 1, s.toString());
        HttpKit c = user();
        long pc = c.firstProject();
        var m = done(run(c, pc, approved(c, pc, "exe_mask")));
        String runId = m.get("runId").asText();
        for (JsonNode f : c.get("/api/projects/" + pc + "/exec/" + runId + "/files").json().get("files")) {
            String p = f.get("path").asText();
            if (!p.endsWith(".md")) continue;
            String body = c.get("/api/projects/" + pc + "/exec/" + runId + "/files/content?path=" + p).body();
            assertFalse(body.contains("someone@x.com") || body.contains("npm install"), p + ": " + body);
        }
    }

    @Test @DisplayName("T-29 경로: 목록에 없는 경로·../·대소문자 변형·위험 이름은 쓰이지 않고 결과 목록에도 없다")
    void unlistedPathsRejected() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        var d = done(run(a, pid, approved(a, pid, "exe_paths")));
        String runId = d.get("runId").asText();
        String files = a.get("/api/projects/" + pid + "/exec/" + runId + "/files").body();
        for (String bad : List.of("../x.js", "Src/App.js", "deploy.sh", "package.json")) assertFalse(files.contains(bad), bad + " in " + files);
        assertTrue(Set.of("done", "partial").contains(d.get("status").asText()), d.toString());
    }

    @Test @DisplayName("T-29 나쁜 출력: 깨진 JSON·모르는 키는 한 번 다시 부른 뒤 bad_output 로 멈추고(호출 2), 잠금·승인 소진 상태가 정리돼 다음 사용자가 시작할 수 있다")
    void badOutputStopsAndFreesLock() throws Exception {
        for (String scen : List.of("exe_bad_json", "exe_unknown_key")) {
            HttpKit a = user();
            long pid = a.firstProject();
            long did = approved(a, pid, scen);
            var d = done(run(a, pid, did));
            assertEquals("bad_output", d.get("stoppedReason").asText(), d.toString());
            assertEquals("failed", d.get("status").asText(), d.toString());
            assertEquals(2, d.get("calls").asInt());
            assertEquals("failed", status(d.get("runId").asText()));
            var again = a.post("/api/projects/" + pid + "/exec", startBody(a, pid, did));
            assertEquals("exec_exists", again.json().at("/error/code").asText(), "실패해도 같은 설계로는 다시 못 한다(승인 소진)");
        }
        HttpKit b = user();
        long pb = b.firstProject();
        assertEquals("done", done(run(b, pb, approved(b, pb, "exe_ok"))).get("status").asText(), "잠금이 풀려 있다");
    }

    @Test @DisplayName("T-29 한도: 하루 시작 2회 뒤 세 번째는 429 exec_day, 거부된 시작은 승인·폴더를 소진하지 않는다")
    void dailyLimit() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        for (int i = 0; i < 2; i++) assertEquals("done", done(run(a, pid, approved(a, pid, "exe_ok"))).get("status").asText());
        long third = approved(a, pid, "exe_ok");
        var r = a.post("/api/projects/" + pid + "/exec", startBody(a, pid, third));
        assertEquals(429, r.status(), r.body());
        assertEquals("exec_day", r.json().at("/error/details/kind").asText(), r.body());
        assertEquals(0, jdbc.queryForObject("SELECT consumed FROM project_designs WHERE id=?", Integer.class, third));
    }

    @Test @DisplayName("T-29 취소: 실행 중 DELETE 는 202, 실행이 멈추고 cancelled 로 남으며, 그 사이 다른 사용자의 시작은 503 llm_busy(전역 1)")
    void cancelAndBusy() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        HttpKit b = user();
        long pb = b.firstProject();
        long db = approved(b, pb, "exe_ok");
        long did = approved(a, pid, "exe_slow");
        HttpResponse<InputStream> r = a.openStream("/api/projects/" + pid + "/exec", startBody(a, pid, did));
        assertEquals(200, r.statusCode());
        try (InputStream in = r.body()) {
            var br = new java.io.BufferedReader(new java.io.InputStreamReader(in, java.nio.charset.StandardCharsets.UTF_8));
            var meta = HttpKit.readOne(br, "meta");
            assertNotNull(meta);
            String runId = meta.data().get("runId").asText();
            var busy = b.post("/api/projects/" + pb + "/exec", startBody(b, pb, db));
            assertEquals(503, busy.status(), busy.body());
            assertEquals("llm_busy", busy.json().at("/error/code").asText());
            assertEquals(202, a.delete("/api/projects/" + pid + "/exec/" + runId).status());
            long end = System.currentTimeMillis() + 25_000;
            String st = status(runId);
            while ("running".equals(st) && System.currentTimeMillis() < end) { Thread.sleep(200); st = status(runId); }
            assertEquals("cancelled", st);
        }
        assertEquals("done", done(run(b, pb, db)).get("status").asText(), "취소 뒤 잠금이 풀려 있다");
    }

    @Test @DisplayName("T-29 기동 정리: 남아 있던 running 기록은 interrupted 로 바뀐다")
    void orphanRunning() {
        jdbc.update("INSERT INTO exec_runs (id, user_id, project_id, design_id, status, started_at) VALUES (?,?,?,?,?,?)", "f".repeat(32), 1L, 1L, 1L, "running", "2026-01-01T00:00:00+09:00");
        runner.startup();
        assertEquals("interrupted", status("f".repeat(32)));
    }

    @Test @DisplayName("T-29 K-4: 이어 만들 때 쓰는 앞 40줄 요약은 구분자 모양(<<<·>>>)과 제어 문자를 제거한다")
    void head40Sanitized() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        var u = asUser(email);
        var run = exec.store().create(u.id(), pid);
        exec.store().apply(run, Set.of("src/app.js"), Set.of(), ExecStoreTest.out("src/app.js", "const a = '<<< x >>>';\nconst b = 2;\n"));
        String h = runner.head40(run, "src/app.js");
        assertFalse(h.contains("<<") || h.contains(">>"), h);
        assertTrue(h.contains("const b = 2;"), h);
        exec.store().delete(run);
    }

    @Test @DisplayName("T-31 G3: 확인 문구·승인 없이는 실행도 결과도 안 생기고, 실패한 실행은 채택(다음 단계) 불가 409, 남의 결과는 보기·채택 모두 404, 실행 중에는 reviewable=false")
    void g3Gate() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        HttpKit b = user();
        String key = keyOf(a, pid);
        long did = approved(a, pid, "exe_bad_json");
        assertEquals(400, a.post("/api/projects/" + pid + "/exec", "{\"designId\":" + did + "}").status(), "확인 문구 없이는 시작 안 됨");
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM exec_runs WHERE project_id=?", Integer.class, pid), "거부된 시작은 기록도 폴더도 없다");
        var d = done(run(a, pid, did));
        String runId = d.get("runId").asText();
        assertEquals("failed", d.get("status").asText());
        var det = a.get("/api/projects/" + pid + "/exec/" + runId);
        assertEquals(200, det.status());
        assertFalse(det.json().get("reviewable").asBoolean());
        assertEquals(0, det.json().get("fileList").size());
        var ad = a.post("/api/projects/" + pid + "/exec/" + runId + "/adopt", "");
        assertEquals(409, ad.status(), ad.body());
        assertEquals("exec_not_reviewable", ad.json().at("/error/code").asText());
        assertEquals("failed", status(runId), "채택 거부 뒤에도 상태 그대로");
        assertEquals(404, b.get("/api/projects/" + pid + "/exec/" + runId).status());
        assertEquals(404, b.post("/api/projects/" + pid + "/exec/" + runId + "/adopt", "").status());
        assertEquals(404, a.get("/api/projects/" + pid + "/exec/" + "0".repeat(32)).status());
        assertEquals(401, new HttpKit(port).get("/api/projects/" + pid + "/exec/" + runId).status());
        props.execEnabled = false;
        try { assertEquals(503, a.get("/api/projects/" + pid + "/exec/" + runId).status()); } finally { props.execEnabled = true; }
        assertEquals(key, keyOf(a, pid));
    }

    @Test @DisplayName("T-31: 채택은 보관 정리 대상에서 빠지고(7일 지나도 남음), 채택 안 한 오래된 결과는 정리된다. 배포·다음 단계 API 는 없다")
    void adoptedSurvivesPurge() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        String r1 = done(run(a, pid, approved(a, pid, "exe_ok"))).get("runId").asText();
        String r2 = done(run(a, pid, approved(a, pid, "exe_ok"))).get("runId").asText();
        assertEquals(200, a.post("/api/projects/" + pid + "/exec/" + r1 + "/adopt", "").status());
        jdbc.update("UPDATE exec_runs SET started_at='2000-01-01T00:00:00+09:00' WHERE id IN (?,?)", r1, r2);
        runner.purgeOld();
        assertEquals(200, a.get("/api/projects/" + pid + "/exec/" + r1).status(), "채택한 결과는 남는다");
        assertEquals(404, a.get("/api/projects/" + pid + "/exec/" + r2).status(), "채택 안 한 오래된 결과는 정리된다");
        for (String p : new String[] {"deploy", "publish", "release", "push"})
            assertEquals(404, a.post("/api/projects/" + pid + "/exec/" + r1 + "/" + p, "").status(), p);
    }

    @Test @DisplayName("T-32 EX-5(XC-112): 프로젝트를 지우면 그 프로젝트의 실행 폴더·목록 파일이 디스크에서 같이 지워지고, 다른 프로젝트의 결과는 그대로")
    void projectDeleteRemovesFolders() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        var u = asUser(email);
        String runId = done(run(a, pid, approved(a, pid, "exe_ok"))).get("runId").asText();
        var r = exec.store().find(u.id(), pid, runId);
        assertNotNull(r);
        Path manifest = r.dir().resolveSibling(pid + "-" + runId + ".manifest.json");
        assertTrue(Files.isDirectory(r.dir()) && Files.exists(manifest));
        var other = a.post("/api/projects", "{\"name\":\"다른 프로젝트\",\"key\":\"OTH\"}");
        assertTrue(other.status() == 201 || other.status() == 200, other.body());
        long pid2 = other.json().at("/project/id").asLong();
        String run2 = done(run(a, pid2, approved(a, pid2, "exe_ok"))).get("runId").asText();
        var r2 = exec.store().find(u.id(), pid2, run2);
        assertEquals(200, a.delete("/api/projects/" + pid).status());
        assertFalse(Files.exists(r.dir()), "실행 폴더가 지워진다");
        assertFalse(Files.exists(manifest), "목록 파일이 지워진다");
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM exec_runs WHERE project_id=?", Integer.class, pid));
        assertTrue(Files.isDirectory(r2.dir()), "다른 프로젝트의 결과는 그대로");
    }

    @Test @DisplayName("T-32 EX-6: 시작 준비 뒤 작업 스레드를 못 띄우면(abandon) 잠금·폴더·기록·승인 소진이 되돌려져 같은 설계로 다시 시작할 수 있다")
    void abandonRestoresState() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        var u = asUser(email);
        long did = approved(a, pid, "exe_ok");
        var s = runner.prepare(u, pid, java.util.Map.of("designId", did, "confirmKey", keyOf(a, pid)));
        assertEquals(1, jdbc.queryForObject("SELECT consumed FROM project_designs WHERE id=?", Integer.class, did));
        runner.abandon(s);
        assertEquals(0, jdbc.queryForObject("SELECT consumed FROM project_designs WHERE id=?", Integer.class, did));
        assertFalse(Files.exists(s.run().dir()));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM exec_runs WHERE id=?", Integer.class, s.run().runId()));
        assertEquals("done", done(run(a, pid, did)).get("status").asText(), "잠금이 풀려 같은 설계로 시작된다");
    }

    @Test @DisplayName("T-32 EX-7: 호출·시간·묶음 설정은 코드 상한(16회·1800초·8개)을 넘지 못하고 0 이하는 1")
    void execLimitsClamped() {
        int c = props.execMaxCalls, t = props.execTotalSec, b = props.execBatchSize;
        try {
            props.execMaxCalls = 1000; props.execTotalSec = 100000; props.execBatchSize = 1000;
            assertEquals(16, props.execCalls()); assertEquals(1800, props.execSeconds()); assertEquals(8, props.execBatch());
            props.execMaxCalls = 0; props.execTotalSec = -5; props.execBatchSize = 0;
            assertEquals(1, props.execCalls()); assertEquals(1, props.execSeconds()); assertEquals(1, props.execBatch());
        } finally { props.execMaxCalls = c; props.execTotalSec = t; props.execBatchSize = b; }
    }

    static final String[] IFRAME = {"Sec-Fetch-Dest", "iframe", "Sec-Fetch-Site", "same-origin"};

    @Test @DisplayName("T-35 미리보기: 끝난 결과만, iframe 요청만, 헤더 정확 일치(CSP 한 개·sandbox·unsafe-eval 없음·frame-ancestors 'self'·SAMEORIGIN·Set-Cookie 없음), 다른 경로는 여전히 DENY")
    void previewHeadersAndGates(org.springframework.boot.test.system.CapturedOutput out) throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        String runId = done(run(a, pid, approved(a, pid, "exe_ok"))).get("runId").asText();
        String url = "/api/projects/" + pid + "/exec/" + runId + "/preview";
        var ok = a.getWith(url, IFRAME);
        assertEquals(200, ok.status(), ok.body());
        assertTrue(ok.header("Content-Type").startsWith("text/html"));
        var all = ok.raw().headers().allValues("Content-Security-Policy");
        assertEquals(1, all.size(), "CSP 는 헤더 하나: " + all);
        String csp = all.get(0);
        for (String must : new String[] {"sandbox allow-scripts allow-forms", "default-src 'none'", "connect-src 'none'", "form-action 'none'", "frame-src 'none'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'self'"})
            assertTrue(csp.contains(must), must + " in " + csp);
        assertFalse(csp.contains("unsafe-eval") || csp.contains("allow-same-origin") || csp.contains("frame-ancestors 'none'"), csp);
        assertEquals("SAMEORIGIN", ok.header("X-Frame-Options"));
        assertEquals("nosniff", ok.header("X-Content-Type-Options"));
        assertEquals("no-store", ok.header("Cache-Control"));
        assertEquals("no-referrer", ok.header("Referrer-Policy"));
        assertTrue(ok.header("Permissions-Policy").contains("camera=()") && ok.header("Permissions-Policy").contains("clipboard-read=()"));
        assertEquals(null, ok.header("Set-Cookie"), "쿠키 설정 없음");
        assertTrue(ok.body().contains("id=\"app\""), "모델의 index.html 이 그대로 나온다");
        // 다른 경로 응답은 여전히 DENY·frame-ancestors 'none'(+frame-src 'self')
        var other = a.get("/api/projects/" + pid + "/exec/" + runId);
        assertEquals("DENY", other.header("X-Frame-Options"));
        assertTrue(other.header("Content-Security-Policy").startsWith("frame-ancestors 'none'") && other.header("Content-Security-Policy").contains("frame-src 'self'"));
        // 직접 열기(문서·헤더 없음·다른 출처) 거부
        assertEquals(403, a.getWith(url, "Sec-Fetch-Dest", "document", "Sec-Fetch-Site", "same-origin").status());
        assertEquals(403, a.getWith(url).status(), "헤더 없음은 거부(fail-closed)");
        assertEquals(403, a.getWith(url, "Sec-Fetch-Dest", "iframe", "Sec-Fetch-Site", "cross-site").status());
        assertEquals("preview_forbidden", a.getWith(url).json().at("/error/code").asText());
        // 로그에 내용 없음
        assertTrue(out.getAll().contains("exec preview runId=" + runId + " bytes="));
        assertFalse(out.getAll().contains("확인 필요"), "문서 내용은 로그에 없다");
        // 소유자 검사·없는 것·비로그인
        HttpKit b = user();
        assertEquals(404, b.getWith(url, IFRAME).status());
        assertEquals(404, a.getWith("/api/projects/" + pid + "/exec/" + "0".repeat(32) + "/preview", IFRAME).status());
        assertEquals(401, new HttpKit(port).getWith(url, IFRAME).status());
    }

    @Test @DisplayName("T-35 미리보기: 스위치(preview) 꺼짐·실행기 꺼짐 503, 실패한 실행 409, index.html 없는 결과 404, 1.1MB 넘는 합친 문서 413")
    void previewSwitchesAndStates() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        var u = asUser(email);
        String runId = done(run(a, pid, approved(a, pid, "exe_ok"))).get("runId").asText();
        String url = "/api/projects/" + pid + "/exec/" + runId + "/preview";
        assertTrue(a.get("/api/projects/" + pid + "/exec/" + runId).json().get("previewEnabled").asBoolean());
        props.execPreview = false;
        try {
            assertEquals(503, a.getWith(url, IFRAME).status());
            assertFalse(a.get("/api/projects/" + pid + "/exec/" + runId).json().get("previewEnabled").asBoolean());
        } finally { props.execPreview = true; }
        props.execEnabled = false;
        try { assertEquals(503, a.getWith(url, IFRAME).status()); } finally { props.execEnabled = true; }
        // 실패한 실행(끝난 결과 아님)
        HttpKit c = user();
        long pc = c.firstProject();
        String bad = done(run(c, pc, approved(c, pc, "exe_bad_json"))).get("runId").asText();
        var r409 = c.getWith("/api/projects/" + pc + "/exec/" + bad + "/preview", IFRAME);
        assertEquals(409, r409.status(), r409.body());
        assertEquals("exec_not_reviewable", r409.json().at("/error/code").asText());
        // index.html 이 없는 결과
        var run2 = exec.store().create(u.id(), pid);
        var ap = exec.store().apply(run2, Set.of("src/app.js"), Set.of(), ExecStoreTest.out("src/app.js", "const a = 1;\n"));
        exec.store().finish(run2, ap.written, "시험");
        jdbc.update("INSERT INTO exec_runs (id, user_id, project_id, design_id, status, started_at) VALUES (?,?,?,?,?,?)", run2.runId(), u.id(), pid, 1L, "done", "2026-12-07T00:00:00+09:00");
        assertEquals(404, a.getWith("/api/projects/" + pid + "/exec/" + run2.runId() + "/preview", IFRAME).status(), "index.html 없음");
        // 합친 문서가 상한을 넘으면 413: 20KB 호출 상한 때문에 정상 경로로는 못 만들므로 목록·파일을 직접 키운다
        var run3 = exec.store().create(u.id(), pid);
        exec.store().apply(run3, Set.of("index.html"), Set.of(), ExecStoreTest.out("index.html", "<p>a</p>"));
        exec.store().finish(run3, java.util.List.of("index.html"), "시험");
        Files.write(run3.dir().resolve("index.html"), new byte[ExecPreview.MAX_DOC_BYTES + 10], java.nio.file.StandardOpenOption.TRUNCATE_EXISTING);
        jdbc.update("INSERT INTO exec_runs (id, user_id, project_id, design_id, status, started_at) VALUES (?,?,?,?,?,?)", run3.runId(), u.id(), pid, 1L, "adopted", "2026-12-07T00:00:00+09:00");
        assertEquals(413, a.getWith("/api/projects/" + pid + "/exec/" + run3.runId() + "/preview", IFRAME).status());
    }
}
