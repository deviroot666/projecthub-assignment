package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;

/** 기본 설정(app.llm.enabled 지정 없음 = 꺼짐)에서 챗봇이 동작하지 않는 것을 확인한다. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:llmoff;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false",
        "app.rate.signup-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=1000"
})
class LlmDisabledApiTest {
    @Value("${local.server.port}") int port;
    @Value("${app.llm.enabled}") boolean enabledDefault;

    @Test @DisplayName("⑪ 기본값은 꺼짐: status 는 200 + available:false, chat 은 503 llm_unavailable(프로세스를 띄우지 않음)")
    void disabledByDefault() throws Exception {
        assertFalse(enabledDefault, "application.properties 의 기본값");
        HttpKit h = new HttpKit(port);
        assertEquals(200, h.login("off@example.com", "correct-horse-1").status());
        var st = h.get("/api/chat/status");
        assertEquals(200, st.status());
        assertFalse(st.json().get("available").asBoolean());
        var r = h.post("/api/projects/" + h.firstProject() + "/chat", "{\"message\":\"SCEN=ok\"}");
        assertEquals(503, r.status());
        assertEquals("llm_unavailable", r.json().at("/error/code").asText());
        var bad = h.post("/api/projects/" + h.firstProject() + "/chat", "{\"message\":\"\",\"tools\":1}");
        assertEquals(503, bad.status(), "꺼짐이면 입력 검증(400)보다 먼저 503");
    }
}
