package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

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

/**
 * D89-4 내보낸 기록 조회(GET .../designs/{id}/handoffs). 읽기만 한다: 기록을 쓰지 않고, 모델을 부르지 않고, app.handoff.root 가 없어도 동작한다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:llmhandoffhist;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false",
        "app.rate.signup-max=1000", "app.rate.forgot-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=1000",
        "app.llm.enabled=true", "app.llm.design-enabled=true", "app.llm.allow-test-cli=true", "app.llm.user-rate=50", "app.llm.global-daily=200",
        "app.llm.design-global-daily=50", "app.llm.init-timeout-sec=10", "app.llm.total-timeout-sec=30", "app.handoff.allow-test-root=true"
})
class HandoffHistoryApiTest {
    static final Path WORK, ROOT;
    static {
        try { WORK = StubKit.newWorkDir(); ROOT = Files.createTempDirectory("hub-handoffhist-").toRealPath(); } catch (Exception e) { throw new RuntimeException(e); }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("app.llm.cli-path", StubKit::javaExe); r.add("app.llm.cli-name", () -> "java.exe"); r.add("app.llm.cli-prefix-args", StubKit::prefix);
        r.add("app.llm.work-dir", WORK::toString); r.add("app.handoff.root", ROOT::toString);
    }

    @AfterAll static void cleanup() { StubKit.deleteTree(WORK); StubKit.deleteTree(ROOT); }

    @Value("${local.server.port}") int port;
    @Autowired LlmGate gate;
    @Autowired JdbcTemplate jdbc;
    @Autowired HandoffService handoff;
    @Autowired LlmProps props;
    static final AtomicInteger N = new AtomicInteger();

    @BeforeEach void reset() { gate.clearCooldownsForTest(); handoff.root = ROOT.toString(); props.designEnabled = true; }

    HttpKit user() throws Exception {
        HttpKit h = new HttpKit(port);
        assertEquals(200, h.login("hoh" + N.incrementAndGet() + "@example.com", "correct-horse-1").status());
        return h;
    }

    static String hist(long pid, long id) { return "/api/projects/" + pid + "/designs/" + id + "/handoffs"; }

    long approved(HttpKit a, long pid) throws Exception {
        String content = HttpKit.J.writeValueAsString(HandoffApiTest.design(HandoffApiTest.okModules(), List.of(HandoffApiTest.issue(0, "a", "b", List.of()))));
        jdbc.update("UPDATE project_designs SET status='superseded' WHERE project_id=? AND status='approved'", pid);
        int version = jdbc.queryForObject("SELECT COALESCE(MAX(version),0)+1 FROM project_designs WHERE project_id=?", Integer.class, pid);
        jdbc.update("INSERT INTO project_designs (project_id, version, status, content, content_hash, input_hash, prompt_version, schema_version, created_at, approved_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
                pid, version, "approved", content, DesignService.sha(content), "h" + System.nanoTime(), "pv", "1", "2026-12-09T00:00:00+09:00", "2026-12-09T00:00:00+09:00");
        return jdbc.queryForObject("SELECT MAX(id) FROM project_designs WHERE project_id=?", Long.class, pid);
    }

    int rows() { return jdbc.queryForObject("SELECT COUNT(*) FROM design_handoffs", Integer.class); }

    @Test @DisplayName("HH1: 기록이 없으면 count 0, items 빈 배열(승인 전 설계도 읽기는 됨)")
    void empty() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        long id = approved(a, pid);
        var r = a.get(hist(pid, id));
        assertEquals(200, r.status(), r.body());
        assertEquals(0, r.json().get("count").asInt());
        assertTrue(r.json().get("items").isArray() && r.json().get("items").isEmpty());
    }

    @Test @DisplayName("HH2: 내보내기 2번 뒤 count 2, 최근 것부터, hash12 는 contentHash 앞 12자리, current true")
    void twoExports() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        long id = approved(a, pid);
        var e1 = a.get(HandoffApiTest.hpath(pid, id));
        assertEquals(200, e1.status(), e1.body());
        String hash = e1.json().get("contentHash").asText();
        assertEquals(200, a.get(HandoffApiTest.hpath(pid, id)).status());
        JsonNode j = a.get(hist(pid, id)).json();
        assertEquals(2, j.get("count").asInt());
        assertEquals(2, j.get("items").size());
        for (JsonNode it : j.get("items")) {
            assertEquals(hash.substring(0, 12), it.get("hash12").asText());
            assertTrue(it.get("current").asBoolean());
            assertFalse(it.get("createdAt").asText().isBlank());
        }
        long last = jdbc.queryForObject("SELECT MAX(id) FROM design_handoffs WHERE design_id=?", Long.class, id);
        assertEquals(jdbc.queryForObject("SELECT created_at FROM design_handoffs WHERE id=?", String.class, last), j.get("items").get(0).get("createdAt").asText());
    }

    @Test @DisplayName("HH3: 다른 설계 내용의 기록은 current false, 최근순, 11개 이상이어도 최대 10개(count 는 전체)")
    void currentAndLimit() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        long id = approved(a, pid);
        for (int i = 0; i < 12; i++) {
            String h = (i == 11 ? "f" : "0").repeat(64);
            jdbc.update("INSERT INTO design_handoffs (design_id, content_hash, created_at) VALUES (?,?,?)", id, h, String.format("2026-12-09T09:%02d:00+09:00", i));
        }
        JsonNode j = a.get(hist(pid, id)).json();
        assertEquals(12, j.get("count").asInt());
        assertEquals(10, j.get("items").size());
        assertEquals("2026-12-09T09:11:00+09:00", j.get("items").get(0).get("createdAt").asText());
        assertEquals("ffffffffffff", j.get("items").get(0).get("hash12").asText());
        assertFalse(j.get("items").get(0).get("current").asBoolean());
        assertEquals("2026-12-09T09:02:00+09:00", j.get("items").get(9).get("createdAt").asText());
    }

    @Test @DisplayName("HH4: 다른 사용자·다른 프로젝트 경로·없는 설계는 404, 로그인 없으면 401")
    void access() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        long id = approved(a, pid);
        HttpKit b = user();
        assertEquals(404, b.get(hist(pid, id)).status(), "남의 프로젝트");
        assertEquals(404, b.get(hist(b.firstProject(), id)).status(), "내 프로젝트 경로에 남의 설계 id");
        assertEquals(404, a.get(hist(pid, 987654)).status());
        assertEquals(401, new HttpKit(port).get(hist(pid, id)).status());
    }

    @Test @DisplayName("HH5: 설계 스위치가 꺼져 있으면 503 llm_unavailable")
    void switchOff() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        long id = approved(a, pid);
        props.designEnabled = false;
        var r = a.get(hist(pid, id));
        assertEquals(503, r.status(), r.body());
        assertEquals("llm_unavailable", r.json().at("/error/code").asText());
    }

    @Test @DisplayName("HH6: 조회는 기록을 늘리지 않고, app.handoff.root 가 없어도 200")
    void readOnlyAndNoRoot() throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        long id = approved(a, pid);
        assertEquals(200, a.get(HandoffApiTest.hpath(pid, id)).status());
        int before = rows();
        handoff.root = "";
        for (int i = 0; i < 3; i++) {
            var r = a.get(hist(pid, id));
            assertEquals(200, r.status(), r.body());
            assertEquals(1, r.json().get("count").asInt());
        }
        assertEquals(before, rows());
        assertEquals(409, a.get(HandoffApiTest.hpath(pid, id)).status(), "root 가 없으면 내보내기는 거부(기록도 그대로)");
        assertEquals(before, rows());
    }
}
