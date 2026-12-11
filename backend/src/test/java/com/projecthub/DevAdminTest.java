package com.projecthub;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 개발 단계 로컬 관리자 모드 — 켜진 상태 (docs/spec-dev-admin-mode.md T-ADM-02~06·09~13·15·17·18·20~23·26).
 * 실제 서버(RANDOM_PORT)가 기동돼야 관리자 행이 만들어지므로 RANDOM_PORT + MockMvc(원격 주소·헤더를 하네스에서 주입)를 쓴다.
 * 꺼진 상태는 기존 시험 전체(ApiTest 등)가 그대로 통과하는 것으로 확인한다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:devadmintest;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false", "app.dev-admin=true",
        "app.rate.signup-max=1000", "app.rate.forgot-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=1000"
})
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class DevAdminTest {
    static final String PW = "correct-horse-1";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper om;
    @Autowired JdbcTemplate jdbc;
    @Autowired DevAdmin dev;
    @Autowired HubService hub;

    MvcResult call(MockHttpServletRequestBuilder b, String body, Cookie cookie) throws Exception {
        if (cookie != null) b.cookie(cookie);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(body);
        return mvc.perform(b).andReturn();
    }
    /** 브라우저가 같은 출처로 보내는 보통 요청처럼 변경 요청에 X-Hub-Client 를 붙인다. */
    MockHttpServletRequestBuilder web(MockHttpServletRequestBuilder b) { return b.header("X-Hub-Client", "web"); }
    int st(MvcResult r) { return r.getResponse().getStatus(); }
    JsonNode json(MvcResult r) throws Exception { return om.readTree(r.getResponse().getContentAsString(UTF_8)); }
    static MockHttpServletRequestBuilder withAddr(MockHttpServletRequestBuilder b, String addr) { return b.with(r -> { r.setRemoteAddr(addr); return r; }); }

    @Test @DisplayName("T-ADM-02·03: 켜고 쿠키 없이 me → {user, devAdmin:true}, 프로젝트·이슈 생성이 관리자 소유로 동작")
    void adminWorks() throws Exception {
        MvcResult me = call(MockMvcRequestBuilders.get("/api/auth/me"), null, null);
        assertEquals(200, st(me));
        assertTrue(json(me).get("devAdmin").asBoolean());
        assertEquals(DevAdmin.ADMIN_EMAIL, json(me).at("/user/email").asString());
        MvcResult c = call(web(MockMvcRequestBuilders.post("/api/projects")), "{\"key\":\"ADM\",\"name\":\"관리자 프로젝트\"}", null);
        assertEquals(201, st(c), c.getResponse().getContentAsString(UTF_8));
        long pid = json(c).at("/project/id").asLong();
        MvcResult i = call(web(MockMvcRequestBuilders.post("/api/projects/" + pid + "/issues")), "{\"title\":\"관리자 이슈\",\"type\":\"task\",\"priority\":\"중간\"}", null);
        assertEquals(201, st(i), i.getResponse().getContentAsString(UTF_8));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM projects p JOIN users u ON u.id = p.user_id WHERE u.is_system AND p.id = ?", Integer.class, pid));
        assertEquals(200, st(call(MockMvcRequestBuilders.get("/api/projects"), null, null)));
    }

    @Test @DisplayName("T-ADM-04·13: 실제 로그인한 사용자는 자기 데이터만(devAdmin 없음), 로그아웃하면 다시 관리자")
    void realUserWinsAndLogoutFallsBack() throws Exception {
        String email = "realuser@example.com";
        assertEquals(202, st(call(MockMvcRequestBuilders.post("/api/auth/signup"), "{\"email\":\"" + email + "\",\"password\":\"" + PW + "\"}", null)));
        MvcResult login = call(MockMvcRequestBuilders.post("/api/auth/login"), "{\"email\":\"" + email + "\",\"password\":\"" + PW + "\"}", null);
        assertEquals(200, st(login));
        Cookie sid = login.getResponse().getCookie("sid");
        MvcResult me = call(MockMvcRequestBuilders.get("/api/auth/me"), null, sid);
        assertEquals(email, json(me).at("/user/email").asString());
        assertFalse(json(me).has("devAdmin"));
        List<Long> mine = new ArrayList<>(), adminP = new ArrayList<>();
        for (JsonNode p : json(call(MockMvcRequestBuilders.get("/api/projects"), null, sid)).get("projects")) mine.add(p.get("id").asLong());
        for (JsonNode p : json(call(MockMvcRequestBuilders.get("/api/projects"), null, null)).get("projects")) adminP.add(p.get("id").asLong());
        assertFalse(mine.isEmpty());
        for (Long id : mine) assertFalse(adminP.contains(id), "관리자 데이터와 분리");
        assertEquals(200, st(call(web(MockMvcRequestBuilders.post("/api/auth/logout")), null, sid)));
        MvcResult after = call(MockMvcRequestBuilders.get("/api/auth/me"), null, null);
        assertTrue(json(after).get("devAdmin").asBoolean(), "로그아웃해도 관리자로 남는다(ADM-009)");
    }

    @Test @DisplayName("T-ADM-05·21: 관리자 이메일로는 로그인 불가(401 invalid_credentials), 시간이 없는 계정·정상 계정과 같은 수준")
    void adminCannotLogIn() throws Exception {
        MvcResult r = call(MockMvcRequestBuilders.post("/api/auth/login"), "{\"email\":\"" + DevAdmin.ADMIN_EMAIL + "\",\"password\":\"" + PW + "\"}", null);
        assertEquals(401, st(r));
        assertEquals("invalid_credentials", json(r).at("/error/code").asString());
        assertTrue(hub.authenticate(DevAdmin.ADMIN_EMAIL, PW).isEmpty());
        hub.signup("timing@example.com", PW, "t");
        long admin = median(() -> hub.authenticate(DevAdmin.ADMIN_EMAIL, "wrong-password-1"));
        long none = median(() -> hub.authenticate("nobody@example.com", "wrong-password-1"));
        long real = median(() -> hub.authenticate("timing@example.com", "wrong-password-1"));
        long max = Math.max(admin, Math.max(none, real)), min = Math.min(admin, Math.min(none, real));
        assertTrue(max < min * 3 + 30_000_000L, "admin=" + admin + " none=" + none + " real=" + real);   // BCrypt 비용이 같아 3배·30ms 안
    }
    static long median(Runnable r) {
        long[] t = new long[5];
        for (int i = 0; i < t.length; i++) { long s = System.nanoTime(); r.run(); t[i] = System.nanoTime() - s; }
        java.util.Arrays.sort(t);
        return t[2];
    }

    @Test @DisplayName("T-ADM-06·20: 관리자·예약 도메인 이메일 가입은 202 이고 행이 생기지 않는다")
    void reservedSignup() throws Exception {
        int before = jdbc.queryForObject("SELECT COUNT(*) FROM users", Integer.class);
        for (String e : List.of(DevAdmin.ADMIN_EMAIL, "x@foo.invalid", "x@a.localhost", "x@b.c.invalid"))
            assertEquals(202, st(call(MockMvcRequestBuilders.post("/api/auth/signup"), "{\"email\":\"" + e + "\",\"password\":\"" + PW + "\"}", null)), e);
        assertEquals(before, jdbc.queryForObject("SELECT COUNT(*) FROM users", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email = ? AND is_system", Integer.class, DevAdmin.ADMIN_EMAIL));
    }

    @Test @DisplayName("T-ADM-09~12·23: Host·Origin·Sec-Fetch-Site·원격 주소 전제조건 — 어기면 관리자 인정 안 됨(401), 변경 요청의 다른 출처는 기존 403")
    void preconditions() throws Exception {
        var evilHost = call(MockMvcRequestBuilders.get("/api/auth/me").with(r -> { r.setServerName("evil.example"); return r; }), null, null);
        assertEquals(400, st(evilHost));
        assertEquals("invalid_host", json(evilHost).at("/error/code").asString());
        assertEquals(401, st(call(MockMvcRequestBuilders.get("/api/auth/me").header("Origin", "http://evil.example"), null, null)));
        assertEquals(401, st(call(MockMvcRequestBuilders.get("/api/auth/me").header("Origin", "null"), null, null)));
        MvcResult post = call(web(MockMvcRequestBuilders.post("/api/projects")).header("Origin", "http://evil.example"), "{\"key\":\"EVL\",\"name\":\"x\"}", null);
        assertEquals(403, st(post));
        assertEquals("forbidden_origin", json(post).at("/error/code").asString());
        for (String v : List.of("cross-site", "same-site", "bogus")) assertEquals(401, st(call(MockMvcRequestBuilders.get("/api/auth/me").header("Sec-Fetch-Site", v), null, null)), v);
        for (String v : List.of("same-origin", "none")) assertEquals(200, st(call(MockMvcRequestBuilders.get("/api/auth/me").header("Sec-Fetch-Site", v), null, null)), v);
        assertEquals(200, st(call(MockMvcRequestBuilders.get("/api/auth/me").header("Host", "localhost").header("Origin", "http://localhost"), null, null)));
        assertEquals(401, st(call(withAddr(MockMvcRequestBuilders.get("/api/auth/me"), "192.168.1.20"), null, null)));
        assertEquals(401, st(call(withAddr(MockMvcRequestBuilders.get("/api/auth/me"), "8.8.8.8"), null, null)));
    }

    @Test @DisplayName("T-ADM-17: 프록시·터널 흔적 헤더가 하나라도 있으면(각각 하나씩 10종 + ngrok-*) 관리자로 처리 안 됨")
    void proxyHeaders() throws Exception {
        for (String h : List.of("X-Forwarded-For", "X-Forwarded-Host", "X-Forwarded-Proto", "X-Forwarded-Port", "Forwarded", "X-Real-IP", "Via",
                "CF-Connecting-IP", "True-Client-IP", "X-Original-Forwarded-For", "ngrok-skip-browser-warning",
                "X-Forwarded-Server", "X-Forwarded-Prefix", "X-Forwarded-Ssl", "X-Original-URL", "CF-Ray", "CDN-Loop", "X-Envoy-External-Address", "Fly-Client-IP", "Front-End-Https", "X-Azure-ClientIP", "X-Real-Port"))
            assertEquals(401, st(call(MockMvcRequestBuilders.get("/api/auth/me").header(h, "1.2.3.4"), null, null)), h);
        assertEquals(200, st(call(MockMvcRequestBuilders.get("/api/auth/me"), null, null)), "헤더가 없으면 통과");
    }

    @Test @DisplayName("T-ADM-18: 루프백 변형 5종(::1·0:0:0:0:0:0:0:1·::ffff:127.0.0.1·127.0.0.2·::1%1)은 통과, 비루프백·이상한 값은 거부")
    void loopbackVariants() {
        for (String a : List.of("127.0.0.1", "::1", "0:0:0:0:0:0:0:1", "::ffff:127.0.0.1", "127.0.0.2", "::1%1"))
            assertNull(dev.reject(req(a)), a);
        for (String a : List.of("192.168.0.10", "10.0.0.1", "::ffff:192.168.0.1", "evil.example", "", "999.1.1.1"))
            assertEquals("remote", dev.reject(req(a)), "'" + a + "'");
    }
    static MockHttpServletRequest req(String addr) { MockHttpServletRequest r = new MockHttpServletRequest("GET", "/api/auth/me"); r.setRemoteAddr(addr); r.addHeader("Host", "localhost"); return r; }

    @Test @DisplayName("T-ADM-22: 변경 요청은 X-Hub-Client: web 이 있어야 관리자로 처리, 조회는 필요 없음")
    void clientHeader() throws Exception {
        assertEquals(401, st(call(MockMvcRequestBuilders.post("/api/projects"), "{\"key\":\"NOH\",\"name\":\"헤더없음\"}", null)));
        assertEquals(401, st(call(MockMvcRequestBuilders.post("/api/projects").header("X-Hub-Client", "curl"), "{\"key\":\"NOH\",\"name\":\"다른값\"}", null)));
        assertEquals(201, st(call(web(MockMvcRequestBuilders.post("/api/projects")), "{\"key\":\"HDR\",\"name\":\"헤더있음\"}", null)));
        assertEquals(200, st(call(MockMvcRequestBuilders.get("/api/projects"), null, null)));
    }

    @Test @DisplayName("T-ADM-15: 관리자 모드가 챗봇을 켜지 않는다 — app.llm.enabled=false 면 chat/status available:false")
    void llmStaysOff() throws Exception {
        MvcResult r = call(MockMvcRequestBuilders.get("/api/chat/status"), null, null);
        assertEquals(200, st(r));
        assertFalse(json(r).get("available").asBoolean(), r.getResponse().getContentAsString(UTF_8));
    }

    @Test @DisplayName("T-ADM-26: 거부 로그의 Host·Origin 은 줄바꿈 없이 80자 이하, 같은 사유가 반복돼도 한 줄로 줄어든다")
    void rejectLogging(CapturedOutput out) throws Exception {
        dev.resetRejectLogForTest();
        String evil = "http://evil.example" + "A".repeat(300) + "\r\nFAKE-LOG-LINE injected";
        for (int i = 0; i < 20; i++) call(MockMvcRequestBuilders.get("/api/auth/me").header("Origin", evil), null, null);
        String log = out.getAll();
        assertFalse(log.contains("FAKE-LOG-LINE injected\n") && log.lines().anyMatch(l -> l.startsWith("FAKE-LOG-LINE")), "줄바꿈 주입 없음");
        List<String> lines = log.lines().filter(l -> l.contains("devAdmin 거절") && l.contains("reason=origin")).toList();
        assertEquals(1, lines.size(), lines.toString());
        String origin = lines.get(0).substring(lines.get(0).indexOf("origin=") + 7);
        assertTrue(origin.length() <= 80, origin.length() + "");
        assertFalse(lines.get(0).contains("A".repeat(100)));
    }

    @Test @DisplayName("T-ADM-25: 메인·시험 리소스 파일에 app.dev-admin=true 가 없다(켜는 값은 시험 클래스의 속성으로만)")
    void noTrueInResources() throws Exception {
        for (String dir : List.of("src/main/resources", "src/test/resources")) {
            try (var s = java.nio.file.Files.walk(java.nio.file.Path.of(dir))) {
                for (var p : s.filter(java.nio.file.Files::isRegularFile).toList()) {
                    String t = java.nio.file.Files.readString(p, UTF_8).replaceAll("\\s", "");
                    assertFalse(t.contains("app.dev-admin=true") || t.matches("(?s).*dev-admin:true.*"), p.toString());
                }
            }
        }
    }

    @Test @DisplayName("T-20 N-4: 설정 값에 ${...} 자리표시자가 있으면(환경변수로 켜는 우회) 켜지지 않는다, 직접 true 는 켜진다")
    void placeholderDoesNotEnable() {
        var env = new org.springframework.core.env.StandardEnvironment();
        env.getPropertySources().addFirst(new org.springframework.core.env.MapPropertySource("applicationConfig", Map.of("app.dev-admin", "${APP_DEV_ADMIN:true}")));
        assertFalse(new DevAdmin(env, null, null).enabled(), "기본값이 true 인 자리표시자도 거부");
        env.getPropertySources().remove("applicationConfig");
        env.getPropertySources().addFirst(new org.springframework.core.env.MapPropertySource("applicationConfig", Map.of("app.dev-admin", "true")));
        assertTrue(new DevAdmin(env, null, null).enabled());
    }
}
