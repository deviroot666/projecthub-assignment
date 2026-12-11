package com.projecthub;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import jakarta.servlet.http.Cookie;

/** 메모리 H2 로 전체 흐름을 검증한다 (JDK 설치 후 `gradle test`). */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:hubtest;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "news.scheduler.enabled=false", "app.rate.signup-max=1000", "app.rate.forgot-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=3"
})
@AutoConfigureMockMvc
class ApiTest {
    static final String PW = "correct-horse-1";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper om;
    @Autowired JdbcTemplate jdbc;

    /** 쿠키를 들고 다니는 작은 클라이언트 */
    class Client {
        Cookie cookie;
        MvcResult call(MockHttpServletRequestBuilder b, String body) throws Exception {
            if (cookie != null) b.cookie(cookie);
            if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(body);
            MvcResult r = mvc.perform(b).andReturn();
            Cookie c = r.getResponse().getCookie("sid");
            if (c != null) cookie = c.getMaxAge() == 0 ? null : c;
            return r;
        }
        JsonNode json(MvcResult r) throws Exception { return om.readTree(r.getResponse().getContentAsString(UTF_8)); }
        MvcResult get(String p) throws Exception { return call(MockMvcRequestBuilders.get(p), null); }
        MvcResult post(String p, String body) throws Exception { return call(MockMvcRequestBuilders.post(p), body); }
        MvcResult patch(String p, String body) throws Exception { return call(MockMvcRequestBuilders.patch(p), body); }
        MvcResult del(String p) throws Exception { return call(MockMvcRequestBuilders.delete(p), null); }
        int st(MvcResult r) { return r.getResponse().getStatus(); }
    }

    Client signedUp(String email) throws Exception {
        Client c = new Client();
        assertEquals(202, c.st(c.post("/api/auth/signup", "{\"email\":\"" + email + "\",\"password\":\"" + PW + "\"}")));
        assertEquals(200, c.st(c.post("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"" + PW + "\"}")));
        return c;
    }

    @Test
    @DisplayName("가입→시드→이슈 추가·이동·수정·삭제→로그아웃")
    void signupSeedIssueFlow() throws Exception {
        Client c = new Client();
        MvcResult s = c.post("/api/auth/signup", "{\"email\":\"A@Example.com\",\"password\":\"" + PW + "\",\"name\":\"에이\"}");
        assertEquals(202, c.st(s));
        assertNull(s.getResponse().getHeader("Set-Cookie"), "가입만으로는 로그인되지 않는다");
        assertEquals(401, c.st(c.get("/api/auth/me")));
        MvcResult li = c.post("/api/auth/login", "{\"email\":\"a@example.com\",\"password\":\"" + PW + "\"}");
        assertEquals(200, c.st(li));
        assertEquals("a@example.com", c.json(li).at("/user/email").asText());
        String setCookie = li.getResponse().getHeader("Set-Cookie");
        assertTrue(setCookie.contains("HttpOnly") && setCookie.contains("SameSite=Lax"), setCookie);
        assertFalse(li.getResponse().getContentAsString(UTF_8).contains("hash"));
        assertEquals("에이", c.json(c.get("/api/auth/me")).at("/user/name").asText());

        JsonNode projects = c.json(c.get("/api/projects")).get("projects");
        assertEquals(1, projects.size());
        long pid = projects.get(0).get("id").asLong();
        assertEquals("PRJ", projects.get(0).get("key").asText());
        assertEquals(7, projects.get(0).at("/profile/requirements").size());

        JsonNode issues = c.json(c.get("/api/projects/" + pid + "/issues")).get("issues");
        assertEquals(11, issues.size());
        assertEquals("PRJ-9", issues.get(10).get("id").asText());
        assertEquals("done", issues.get(0).get("status").asText());

        MvcResult add = c.post("/api/projects/" + pid + "/issues", "{\"title\":\"  새 이슈  \",\"sprint\":\"S1\"}");
        assertEquals(201, c.st(add));
        assertEquals("PRJ-12", c.json(add).at("/issue/id").asText());
        assertEquals("새 이슈", c.json(add).at("/issue/title").asText());

        assertEquals("doing", c.json(c.post("/api/projects/" + pid + "/issues/PRJ-12/move", "{\"status\":\"doing\"}")).at("/issue/status").asText());
        JsonNode ed = c.json(c.patch("/api/projects/" + pid + "/issues/PRJ-12", "{\"priority\":\"높음\",\"desc\":\"설명\"}"));
        assertEquals("높음", ed.at("/issue/priority").asText());
        assertEquals("설명", ed.at("/issue/desc").asText());
        assertEquals(4, c.json(c.get("/api/projects/" + pid + "/issues?status=doing")).get("issues").size());

        assertEquals(200, c.st(c.del("/api/projects/" + pid + "/issues/PRJ-12")));
        assertEquals(404, c.st(c.get("/api/projects/" + pid + "/issues/PRJ-12")));
        assertEquals(200, c.st(c.post("/api/auth/logout", null)));
        assertEquals(401, c.st(c.get("/api/auth/me")));
        assertEquals(401, c.st(c.get("/api/projects")));
    }

    @Test
    @DisplayName("틀린 비번과 없는 계정은 같은 응답, 시도 제한 429")
    void loginSameErrorAndRateLimit() throws Exception {
        signedUp("login@example.com");
        Client c = new Client();
        assertEquals(200, c.st(c.post("/api/auth/login", "{\"email\":\"login@example.com\",\"password\":\"" + PW + "\"}")));
        MvcResult wrong = new Client().post("/api/auth/login", "{\"email\":\"login@example.com\",\"password\":\"nope-nope-1\"}");
        MvcResult none = new Client().post("/api/auth/login", "{\"email\":\"ghost@example.com\",\"password\":\"nope-nope-1\"}");
        assertEquals(401, wrong.getResponse().getStatus());
        assertEquals(wrong.getResponse().getContentAsString(UTF_8), none.getResponse().getContentAsString(UTF_8));

        signedUp("rl@example.com");
        Client x = new Client();
        int[] codes = new int[5];
        for (int i = 0; i < 5; i++) codes[i] = x.st(x.post("/api/auth/login", "{\"email\":\"rl@example.com\",\"password\":\"bad-bad-bad\"}"));
        assertArrayEquals(new int[] { 401, 401, 401, 429, 429 }, codes);
        MvcResult r = x.post("/api/auth/login", "{\"email\":\"rl@example.com\",\"password\":\"" + PW + "\"}");
        assertEquals(429, r.getResponse().getStatus());
        assertNotNull(r.getResponse().getHeader("Retry-After"));
    }

    @Test
    @DisplayName("비밀번호 찾기는 계정 유무와 무관하게 같은 응답")
    void forgotSameResponse() throws Exception {
        signedUp("fp@example.com");
        Client c = new Client();
        MvcResult a = c.post("/api/auth/forgot", "{\"email\":\"fp@example.com\"}");
        MvcResult b = c.post("/api/auth/forgot", "{\"email\":\"nobody@example.com\"}");
        assertEquals(200, a.getResponse().getStatus());
        assertEquals(a.getResponse().getContentAsString(UTF_8), b.getResponse().getContentAsString(UTF_8));
        assertEquals(400, c.st(c.post("/api/auth/forgot", "{\"email\":\"bad\"}")));
    }

    @Test
    @DisplayName("잘못된 입력은 400과 통일된 오류 형식")
    void invalidInput400() throws Exception {
        Client c = new Client();
        String[] bodies = {
                "{\"email\":\"x\",\"password\":\"" + PW + "\"}",
                "{\"email\":\"v@example.com\",\"password\":\"short\"}",
                "{\"email\":\"v@example.com\",\"password\":\"" + PW + "\",\"admin\":true}",
                "[1,2]", "{oops",
        };
        for (String b : bodies) {
            MvcResult r = c.post("/api/auth/signup", b);
            assertEquals(400, r.getResponse().getStatus(), b);
            JsonNode j = c.json(r);
            assertTrue(j.at("/error/code").isTextual() && j.at("/error/message").isTextual(), b);
        }
        Client u = signedUp("val@example.com");
        long pid = u.json(u.get("/api/projects")).at("/projects/0/id").asLong();
        String iss = "/api/projects/" + pid + "/issues";
        String[] bad = { "{}", "{\"title\":\"   \"}", "{\"title\":\"" + "x".repeat(201) + "\"}", "{\"title\":\"ok\",\"status\":\"weird\"}",
                "{\"title\":\"ok\",\"priority\":\"high\"}", "{\"title\":\"ok\",\"sprint\":\"a b\"}", "{\"title\":\"ok\",\"extra\":1}", "{\"title\":5}" };
        for (String b : bad) assertEquals(400, u.st(u.post(iss, b)), b);
        assertEquals(400, u.st(u.patch(iss + "/PRJ-1", "{}")));
        assertEquals(400, u.st(u.post(iss + "/PRJ-1/move", "{\"status\":\"nope\"}")));
        assertEquals(400, u.st(u.post(iss + "/PRJ-1/move", "{\"status\":null}")));
        assertEquals(404, u.st(u.get(iss + "/NOPE-1")));
        assertEquals(404, u.st(u.get("/api/projects/abc")));
        assertEquals(404, u.st(u.get("/api/nothing")));
    }

    @Test
    @DisplayName("가입 응답은 새 이메일이든 이미 있는 이메일이든 똑같다 (계정 열거 방지)")
    void signupSameResponseForExistingEmail() throws Exception {
        Client first = new Client(), again = new Client();
        String body = "{\"email\":\"enum@example.com\",\"password\":\"" + PW + "\"}";
        MvcResult a = first.post("/api/auth/signup", body);
        MvcResult b = again.post("/api/auth/signup", "{\"email\":\"enum@example.com\",\"password\":\"other-pass-9\"}");
        assertEquals(202, a.getResponse().getStatus());
        assertEquals(a.getResponse().getStatus(), b.getResponse().getStatus());
        assertEquals(a.getResponse().getContentAsString(UTF_8), b.getResponse().getContentAsString(UTF_8));
        assertNull(a.getResponse().getHeader("Set-Cookie")); assertNull(b.getResponse().getHeader("Set-Cookie"));
        // 두 번째 가입은 기존 계정을 건드리지 않는다: 원래 비밀번호로만 로그인된다
        assertEquals(200, first.st(first.post("/api/auth/login", body)));
        assertEquals(401, again.st(again.post("/api/auth/login", "{\"email\":\"enum@example.com\",\"password\":\"other-pass-9\"}")));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email = 'enum@example.com'", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM projects p JOIN users u ON u.id = p.user_id WHERE u.email = 'enum@example.com'", Integer.class));
    }

    @Test
    @DisplayName("chunked(길이 없음)·거짓 길이 본문도 64KB를 넘으면 413")
    void bodyLimitAppliesToChunked() throws Exception {
        String big = "{\"email\":\"big@example.com\",\"password\":\"" + PW + "\",\"name\":\"" + "x".repeat(70_000) + "\"}";
        byte[] bytes = big.getBytes(UTF_8);
        // Content-Length 없이(= chunked 와 같은 상태: 길이 -1) 본문만 보낸다
        MockHttpServletRequestBuilder chunked = MockMvcRequestBuilders.post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                .content(new byte[0]).with(r -> { r.setContent(bytes); r.setContentType("application/json"); r.addHeader("Transfer-Encoding", "chunked"); return new LengthLess(r); });
        assertEquals(413, mvc.perform(chunked).andReturn().getResponse().getStatus());
        // 정상 크기는 통과
        assertEquals(202, new Client().st(new Client().post("/api/auth/signup", "{\"email\":\"small@example.com\",\"password\":\"" + PW + "\"}")));
        // Content-Length 가 있는 큰 본문도 413
        assertEquals(413, new Client().st(new Client().post("/api/auth/signup", big)));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email = 'big@example.com'", Integer.class));
    }

    /** 길이를 -1 로 알리는 요청(chunked 흉내) */
    static class LengthLess extends org.springframework.mock.web.MockHttpServletRequest {
        LengthLess(org.springframework.mock.web.MockHttpServletRequest src) {
            super(src.getServletContext(), src.getMethod(), src.getRequestURI());
            setContentType(src.getContentType());
            setContent(src.getContentAsByteArray());
            addHeader("Transfer-Encoding", "chunked");
        }
        @Override public long getContentLengthLong() { return -1; }
        @Override public int getContentLength() { return -1; }
    }

    @Test
    @DisplayName("기본 거부: 허용 목록 밖의 /api 경로는 로그인 없이 401, 허용 목록 경로는 열려 있다")
    void defaultDenyAndPublicAllowList() throws Exception {
        Client anon = new Client();
        assertEquals(401, anon.st(anon.get("/api/zz-test")));          // 새로 추가된 (보호 표시 없는) 경로
        assertEquals(401, anon.st(anon.get("/api/auth/me")));
        assertEquals(401, anon.st(anon.get("/api/projects")));
        assertEquals(200, anon.st(anon.get("/api/health")));
        assertEquals(200, anon.st(anon.post("/api/auth/logout", null)));
        assertEquals(400, anon.st(anon.post("/api/auth/forgot", "{}")));    // 열려 있음(검증 오류로 400)
        assertEquals(400, anon.st(anon.post("/api/auth/login", "{}")));
        assertEquals(400, anon.st(anon.post("/api/auth/signup", "{}")));
        Client u = signedUp("deny@example.com");
        assertEquals(200, u.st(u.get("/api/zz-test")));
    }

    @Test
    @DisplayName("허용 목록에 없는 Host 이름은 400 (DNS rebinding 완화), 보안 헤더 확인")
    void hostAllowListAndHeaders() throws Exception {
        MvcResult bad = mvc.perform(MockMvcRequestBuilders.get("/api/health").header("Host", "evil.example")).andReturn();
        assertEquals(400, bad.getResponse().getStatus());
        MvcResult ok = mvc.perform(MockMvcRequestBuilders.get("/api/health").header("Host", "127.0.0.1:3001")).andReturn();
        assertEquals(200, ok.getResponse().getStatus());
        assertEquals("DENY", ok.getResponse().getHeader("X-Frame-Options"));
        assertEquals("frame-ancestors 'none'; frame-src 'self'", ok.getResponse().getHeader("Content-Security-Policy"));
        // T-37 PI-5: 앱 페이지(/)와 없는 경로의 응답에도 같은 헤더(필터가 전 응답에 적용)
        for (String path : new String[] {"/", "/index.html", "/nope"}) {
            MvcResult r = mvc.perform(MockMvcRequestBuilders.get(path).header("Host", "127.0.0.1:3001")).andReturn();
            assertEquals("frame-ancestors 'none'; frame-src 'self'", r.getResponse().getHeader("Content-Security-Policy"), path);
            assertEquals("DENY", r.getResponse().getHeader("X-Frame-Options"), path);
        }
    }

    @Test
    @DisplayName("쿼리 문자열의 잘못된 UTF-8(Tomcat 디코딩 실패)은 500 이 아니라 400")
    void invalidQueryEncodingIs400() {
        var res = new ErrorHandler().badParameterEncoding(new org.apache.tomcat.util.http.InvalidParameterException("Character decoding failed"));
        assertEquals(400, res.getStatusCode().value());
        assertEquals("validation_error", ((java.util.Map<?, ?>) res.getBody().get("error")).get("code"));
    }

    @Test
    @DisplayName("로그인: 72바이트 넘는 비밀번호는 같은 401")
    void loginRejectsOverlongPasswordLikeWrong() throws Exception {
        signedUp("long@example.com");
        Client c = new Client();
        MvcResult r = c.post("/api/auth/login", "{\"email\":\"long@example.com\",\"password\":\"" + PW + "x".repeat(70) + "\"}");
        assertEquals(401, r.getResponse().getStatus());
        assertEquals("invalid_credentials", c.json(r).at("/error/code").asText());
    }

    @Test
    @DisplayName("남의 데이터는 404로 거부, 원본 불변")
    void otherUsersData404() throws Exception {
        Client a = signedUp("own-a@example.com"), b = signedUp("own-b@example.com");
        long pa = a.json(a.get("/api/projects")).at("/projects/0/id").asLong();
        long pb = b.json(b.get("/api/projects")).at("/projects/0/id").asLong();
        assertNotEquals(pa, pb);
        String base = "/api/projects/" + pa;
        assertEquals(404, b.st(b.get(base)));
        assertEquals(404, b.st(b.get(base + "/issues")));
        assertEquals(404, b.st(b.post(base + "/issues", "{\"title\":\"x\"}")));
        assertEquals(404, b.st(b.patch(base + "/issues/PRJ-1", "{\"title\":\"hack\"}")));
        assertEquals(404, b.st(b.post(base + "/issues/PRJ-1/move", "{\"status\":\"done\"}")));
        assertEquals(404, b.st(b.del(base + "/issues/PRJ-1")));
        assertEquals(404, b.st(b.patch(base, "{\"name\":\"hack\"}")));
        assertEquals(404, b.st(b.del(base)));
        JsonNode i = a.json(a.get(base + "/issues/PRJ-1")).get("issue");
        assertEquals("요구사항 1차 확정", i.get("title").asText());
        assertEquals("done", i.get("status").asText());
        b.post("/api/projects/" + pb + "/issues", "{\"title\":\"B 전용\"}");
        assertEquals(11, a.json(a.get(base + "/issues")).get("issues").size());
    }

    @Test
    @DisplayName("프로젝트 생성·키 중복·수정·삭제")
    void projectCrud() throws Exception {
        Client c = signedUp("pj@example.com");
        assertEquals(409, c.st(c.post("/api/projects", "{\"key\":\"PRJ\",\"name\":\"중복\"}")));
        assertEquals(400, c.st(c.post("/api/projects", "{\"key\":\"bad\",\"name\":\"x\"}")));
        MvcResult n = c.post("/api/projects", "{\"key\":\"NEW\",\"name\":\"새 프로젝트\",\"profile\":{\"goals\":[\"a\"]}}");
        assertEquals(201, c.st(n));
        long id = c.json(n).at("/project/id").asLong();
        assertEquals("NEW-1", c.json(c.post("/api/projects/" + id + "/issues", "{\"title\":\"첫 이슈\"}")).at("/issue/id").asText());
        assertEquals("이름 변경", c.json(c.patch("/api/projects/" + id, "{\"name\":\"이름 변경\"}")).at("/project/name").asText());
        assertEquals(200, c.st(c.del("/api/projects/" + id)));
        assertEquals(404, c.st(c.get("/api/projects/" + id)));
    }

    @Test
    @DisplayName("다른 Origin 거부, 해시·토큰 저장 형태")
    void securityBehavior() throws Exception {
        Client c = new Client();
        MvcResult r = mvc.perform(MockMvcRequestBuilders.post("/api/auth/login").header("Origin", "http://evil.example")
                .contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"a@example.com\",\"password\":\"" + PW + "\"}")).andReturn();
        assertEquals(403, r.getResponse().getStatus());
        signedUp("sec@example.com");
        String hash = jdbc.queryForObject("SELECT pw_hash FROM users WHERE email = 'sec@example.com'", String.class);
        assertTrue(hash.startsWith("$2") && !hash.contains(PW));
        Client d = signedUp("sec2@example.com");
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM sessions WHERE token_hash = ?", Integer.class, d.cookie.getValue()));
    }
}
