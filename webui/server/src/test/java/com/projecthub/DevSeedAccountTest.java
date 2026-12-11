package com.projecthub;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;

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
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

/** T-45: 로컬 개발용 로그인 계정 자동 생성(app.dev-seed-account=true). 값은 시험용 가짜만 쓴다. */
@SpringBootTest(properties = { "spring.datasource.url=jdbc:h2:mem:seedtest;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false", "app.dev-seed-account=true" })
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class DevSeedAccountTest {
    static final String EMAIL = "seed.tester@example.com", PW = "seed-Pass-1234", NAME = "시험 계정";
    @Autowired DevSeedAccount seed;
    @Autowired HubService hub;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;

    static Map<String, String> env(String email, String pw, String name) {
        var m = new java.util.HashMap<String, String>();
        if (email != null) m.put(DevSeedAccount.ENV_EMAIL, email);
        if (pw != null) m.put(DevSeedAccount.ENV_PASSWORD, pw);
        if (name != null) m.put(DevSeedAccount.ENV_NAME, name);
        return m;
    }

    int rows(String email) { return jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, email); }

    int login(String email, String pw) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"" + pw + "\"}")).andReturn().getResponse().getStatus();
    }

    @Test @DisplayName("켜짐 + 환경변수 3개 있음: 계정이 만들어지고 그 이메일·비밀번호로 로그인에 성공한다(일반 사용자, 시스템 계정 아님)")
    void createdAndLogin() throws Exception {
        assertEquals(DevSeedAccount.Result.CREATED, seed.apply(env("seed.login@example.com", PW, NAME)));
        assertEquals(200, login("seed.login@example.com", PW));
        assertEquals(401, login("seed.login@example.com", PW + "x"));
        assertFalse(jdbc.queryForObject("SELECT is_system FROM users WHERE email=?", Boolean.class, "seed.login@example.com"), "시스템(dev-admin) 계정이 아니다");
        assertEquals(NAME, jdbc.queryForObject("SELECT name FROM users WHERE email=?", String.class, "seed.login@example.com"));
        assertTrue(jdbc.queryForObject("SELECT pw_hash FROM users WHERE email=?", String.class, "seed.login@example.com").startsWith("$2"), "BCrypt 해시로 저장");
    }

    @Test @DisplayName("값이 하나라도 비어 있으면 만들지 않고, 로그에는 비어 있는 변수 이름만 남는다")
    void missingValues(CapturedOutput out) {
        for (var m : java.util.List.of(env(null, PW, NAME), env("seed.m1@example.com", null, NAME), env("seed.m2@example.com", PW, null), env("  ", PW, NAME), env("seed.m3@example.com", "", NAME), Map.<String, String>of())) {
            assertEquals(DevSeedAccount.Result.MISSING, seed.apply(m));
        }
        assertEquals(0, rows("seed.m1@example.com") + rows("seed.m2@example.com") + rows("seed.m3@example.com"));
        assertTrue(out.getAll().contains(DevSeedAccount.ENV_PASSWORD) && out.getAll().contains(DevSeedAccount.ENV_EMAIL), "이름만 남음");
    }

    @Test @DisplayName("가입 규칙에 어긋나는 값(짧은 비밀번호·73바이트 비밀번호·잘못된 이메일·예약 도메인·41자 이름)은 만들지 않는다 — 규칙을 우회하지 않음")
    void rulesNotBypassed(CapturedOutput out) {
        assertEquals(DevSeedAccount.Result.INVALID, seed.apply(env("seed.short@example.com", "short1", NAME)));
        assertEquals(DevSeedAccount.Result.INVALID, seed.apply(env("seed.long@example.com", "x".repeat(73), NAME)));
        assertEquals(DevSeedAccount.Result.INVALID, seed.apply(env("not-an-email", PW, NAME)));
        assertEquals(DevSeedAccount.Result.INVALID, seed.apply(env("seed@dev.localhost", PW, NAME)));
        assertEquals(DevSeedAccount.Result.INVALID, seed.apply(env("dev-admin@localhost.invalid", PW, NAME)));
        assertEquals(DevSeedAccount.Result.INVALID, seed.apply(env("seed.name@example.com", PW, "가".repeat(41))));
        assertEquals(0, rows("seed.short@example.com") + rows("seed.long@example.com") + rows("seed.name@example.com"));
        assertFalse(out.getAll().contains("short1") && out.getAll().contains("not-an-email"), "값은 로그에 없다");
    }

    @Test @DisplayName("같은 이메일이 이미 있으면 아무것도 바꾸지 않는다 — 기존 비밀번호로 계속 로그인되고 환경변수의 새 비밀번호는 먹지 않는다")
    void existingNotOverwritten() throws Exception {
        assertEquals("seed.exist@example.com", hub.signup("seed.exist@example.com", "original-Pass-1", "원래 이름").email());
        String before = jdbc.queryForObject("SELECT pw_hash FROM users WHERE email=?", String.class, "seed.exist@example.com");
        assertEquals(DevSeedAccount.Result.EXISTS, seed.apply(env("seed.exist@example.com", "different-Pass-2", "다른 이름")));
        assertEquals(before, jdbc.queryForObject("SELECT pw_hash FROM users WHERE email=?", String.class, "seed.exist@example.com"));
        assertEquals("원래 이름", jdbc.queryForObject("SELECT name FROM users WHERE email=?", String.class, "seed.exist@example.com"));
        assertEquals(200, login("seed.exist@example.com", "original-Pass-1"));
        assertEquals(401, login("seed.exist@example.com", "different-Pass-2"));
        assertEquals(1, rows("seed.exist@example.com"));
    }

    @Test @DisplayName("로그에 비밀번호·해시·이메일 원문이 나오지 않는다(이메일은 마스킹)")
    void noSecretsInLog(CapturedOutput out) {
        String pw = "log-check-Pass-77", email = "seed.log@example.com";
        assertEquals(DevSeedAccount.Result.CREATED, seed.apply(env(email, pw, NAME)));
        assertEquals(DevSeedAccount.Result.EXISTS, seed.apply(env(email, pw, NAME)));
        String hash = jdbc.queryForObject("SELECT pw_hash FROM users WHERE email=?", String.class, email);
        String all = out.getAll();
        assertTrue(all.contains("로컬 개발용 로그인 계정을 만들었어요"), all);
        assertFalse(all.contains(pw), "비밀번호 원문");
        assertFalse(all.contains(hash) || all.contains("$2a$") || all.contains("$2b$"), "해시");
        assertFalse(all.contains(email), "이메일 원문은 마스킹");
    }

    @Test @DisplayName("서버 주소가 loopback 이 아니면(0.0.0.0·빈 값·외부 주소) 만들지 않는다 — 127.0.0.1·localhost·::1 은 허용")
    void loopbackOnly() {
        for (String addr : new String[] { "0.0.0.0", "", "192.168.0.5", "example.com", "::" }) {
            var env = new MockEnvironment().withProperty("server.address", addr);
            var s = new DevSeedAccount(hub, env, true);
            assertEquals(DevSeedAccount.Result.NOT_LOOPBACK, s.apply(env("seed.net@example.com", PW, NAME)), addr);
        }
        assertEquals(0, rows("seed.net@example.com"));
        for (String addr : new String[] { "127.0.0.1", "localhost", "::1" }) {
            var s = new DevSeedAccount(hub, new MockEnvironment().withProperty("server.address", addr), true);
            assertEquals(DevSeedAccount.Result.CREATED, s.apply(env("seed.lo-" + addr.replace(':', 'x') + "@example.com", PW, NAME)), addr);
        }
    }

    @Test @DisplayName("기동 때(ApplicationReadyEvent)에는 System.getenv 만 읽는다 — 이 시험 환경에는 APP_SEED_* 가 없어 아무 계정도 안 생기고, application.properties 에는 값이 없다")
    void startupReadsOnlyProcessEnv() throws Exception {
        assertEquals(0, rows(EMAIL));
        String props = new String(getClass().getResourceAsStream("/application.properties").readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
        assertFalse(props.contains("seed-email") || props.contains("APP_SEED") || props.contains("app.seed"), "저장소 설정 파일에 값·키가 없다");
        assertFalse(props.contains("app.dev-seed-account=true"), "기본은 꺼짐");
    }
}
