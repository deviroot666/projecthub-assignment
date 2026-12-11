package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** T-23 B-7·B-11: 설계 스위치는 챗봇과 별개(꺼짐 기본), 설계 전역 하위 상한은 채팅을 밀어내지 않는다. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:llmdesigngate;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false",
        "app.rate.signup-max=1000", "app.rate.forgot-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=1000",
        "app.llm.enabled=true", "app.llm.allow-test-cli=true", "app.llm.user-rate=50", "app.llm.global-daily=200", "app.llm.init-timeout-sec=10", "app.llm.total-timeout-sec=30"
})
class DesignGateTest {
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
    @Autowired LlmProps props;
    static final AtomicInteger N = new AtomicInteger();

    @BeforeEach void reset() { gate.clearCooldownsForTest(); }

    HttpKit user() throws Exception {
        HttpKit h = new HttpKit(port);
        assertEquals(200, h.login("dg" + N.incrementAndGet() + "@example.com", "correct-horse-1").status());
        return h;
    }

    @Test @DisplayName("B-7·D15: 기본은 설계 꺼짐 — 챗봇이 켜져 있어도 설계 API 4개는 503 llm_unavailable, 채팅은 그대로 동작")
    void designOffByDefault() throws Exception {
        assertFalse(props.designEnabled);
        HttpKit a = user();
        long pid = a.firstProject();
        String base = "/api/projects/" + pid + "/designs";
        for (var r : List.of(a.post(base, "{\"note\":\"SCEN=des_ok\"}"), a.get(base), a.post(base + "/1/approve", "{}"), a.post(base + "/1/discard", "{}"))) {
            assertEquals(503, r.status(), r.body());
            assertEquals("llm_unavailable", r.json().at("/error/code").asText());
        }
        assertEquals(200, a.post("/api/projects/" + pid + "/chat", LlmApiTest.chat("SCEN=ok 안녕")).status());
    }

    @Test @DisplayName("B-11: 설계 전역 하위 상한(design-global-daily)에 닿으면 설계는 429(global·design_day)지만 채팅은 계속 가능")
    void designGlobalSubCap() throws Exception {
        props.designEnabled = true;
        int saved = props.designGlobalDaily;
        props.designGlobalDaily = 2;
        try {
            for (int i = 0; i < 2; i++) {
                HttpKit a = user();
                assertEquals(201, a.post("/api/projects/" + a.firstProject() + "/designs", "{\"note\":\"SCEN=des_ok\"}").status());
            }
            HttpKit c = user();
            var r = c.post("/api/projects/" + c.firstProject() + "/designs", "{\"note\":\"SCEN=des_ok\"}");
            assertEquals(429, r.status(), r.body());
            assertEquals("global", r.json().at("/error/details/scope").asText());
            assertEquals("design_day", r.json().at("/error/details/kind").asText());
            assertEquals(200, c.post("/api/projects/" + c.firstProject() + "/chat", LlmApiTest.chat("SCEN=ok 안녕")).status(), "채팅은 계속 가능");
        } finally { props.designEnabled = false; props.designGlobalDaily = saved; }
    }
}
