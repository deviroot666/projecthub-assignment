package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** 대기열 가득(503 llm_busy) 시험: 동시 1, 대기열 1. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:llmlimits;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false",
        "app.rate.signup-max=1000", "app.rate.forgot-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=1000",
        "app.llm.enabled=true", "app.llm.allow-test-cli=true", "app.llm.max-concurrent=1", "app.llm.queue-max=1", "app.llm.queue-wait-sec=20", "app.llm.total-timeout-sec=30"
})
class LlmLimitsApiTest {
    static final Path WORK;
    static { try { WORK = StubKit.newWorkDir(); } catch (Exception e) { throw new RuntimeException(e); } }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("app.llm.cli-path", StubKit::javaExe); r.add("app.llm.cli-name", () -> "java.exe"); r.add("app.llm.cli-prefix-args", StubKit::prefix);
        r.add("app.llm.work-dir", WORK::toString);
    }

    @AfterAll static void cleanup() { StubKit.deleteTree(WORK); }

    @Value("${local.server.port}") int port;
    @Autowired ProcessRunner runner;

    @Test @DisplayName("⑪ 동시 1·대기열 1: 첫 요청 실행, 둘째 queued(position 1), 셋째는 503 llm_busy + Retry-After, 끝나면 정리")
    void queueFull() throws Exception {
        HttpKit a = new HttpKit(port), b = new HttpKit(port), c = new HttpKit(port);
        assertEquals(200, a.login("q1@example.com", "correct-horse-1").status());
        assertEquals(200, b.login("q2@example.com", "correct-horse-1").status());
        assertEquals(200, c.login("q3@example.com", "correct-horse-1").status());
        String body = "{\"message\":\"SCEN=stream_slow\"}";
        var ra = a.openStream("/api/projects/" + a.firstProject() + "/chat", body);
        BufferedReader rA = new BufferedReader(new InputStreamReader(ra.body(), StandardCharsets.UTF_8));
        assertNotNull(HttpKit.readOne(rA, "delta"), "첫 요청은 실행 중");
        var rb = b.openStream("/api/projects/" + b.firstProject() + "/chat", body);
        BufferedReader rB = new BufferedReader(new InputStreamReader(rb.body(), StandardCharsets.UTF_8));
        var queued = HttpKit.readOne(rB, "queued");
        assertNotNull(queued, "둘째는 대기");
        assertEquals(1, queued.data().get("position").asInt());
        var rc = c.post("/api/projects/" + c.firstProject() + "/chat", body);
        assertEquals(503, rc.status());
        assertEquals("llm_busy", rc.json().at("/error/code").asText());
        assertNotNull(rc.header("Retry-After"));
        assertFalse(rc.body().contains("java"), rc.body());
        assertEquals(1, runner.activeCount(), "실행 중인 자식은 1개");
        ra.body().close(); rb.body().close();
        long t0 = System.currentTimeMillis();
        while (runner.activeCount() > 0 && System.currentTimeMillis() - t0 < 5000) Thread.sleep(50);
        assertEquals(0, runner.activeCount());
        assertTrue(a.get("/api/chat/status").json().get("available").asBoolean());
    }
}
