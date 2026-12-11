package com.projecthub;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;

/** 로컬 1인 모드(F-8, D-94): 기본 꺼짐, 켜면 세션 없이 같은 사용자, 기동 거부 조건, afk 계정 프로젝트 이전. 앱을 직접 띄운다(임시 포트·메모리 DB). */
class LocalSingleUserTest {
    static final AtomicInteger N = new AtomicInteger();
    static final HttpClient HTTP = HttpClient.newHttpClient();

    static String db() { return "localsingle" + N.incrementAndGet(); }

    static ConfigurableApplicationContext start(String db, String... args) {
        String[] base = { "--server.port=0", "--spring.datasource.url=jdbc:h2:mem:" + db + ";MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "--news.scheduler.enabled=false", "--spring.main.banner-mode=off" };
        String[] all = java.util.stream.Stream.concat(java.util.Arrays.stream(base), java.util.Arrays.stream(args)).toArray(String[]::new);
        return new SpringApplicationBuilder(App.class).run(all);
    }

    static HttpResponse<String> get(ConfigurableApplicationContext c, String path) throws Exception {
        String port = c.getEnvironment().getProperty("local.server.port");
        return HTTP.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    static HttpResponse<String> post(ConfigurableApplicationContext c, String path, String origin) throws Exception {
        String port = c.getEnvironment().getProperty("local.server.port");
        var b = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{}"));
        if (origin != null) b.header("Origin", origin);
        return HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    @Test @DisplayName("F-8: 기본(꺼짐)에서는 로그인 없이 보호 경로가 401")
    void offByDefaultIs401() throws Exception {
        try (var c = start(db())) {
            assertEquals(401, get(c, "/api/auth/me").statusCode());
            assertEquals(401, get(c, "/api/projects").statusCode());
        }
    }

    @Test @DisplayName("F-8: 켜면 세션 없이 200이고 요청마다 같은 사용자(사용자가 없으면 local@projecthub.local)")
    void onGivesSameUserWithoutSession() throws Exception {
        try (var c = start(db(), "--app.local-single-user=true")) {
            var r1 = get(c, "/api/auth/me");
            var r2 = get(c, "/api/auth/me");
            assertEquals(200, r1.statusCode());
            assertEquals(r1.body(), r2.body());
            assertTrue(r1.body().contains("local@projecthub.local"), r1.body());
            assertTrue(r1.body().contains("\"localSingleUser\":true"), r1.body());
            assertEquals(200, get(c, "/api/projects").statusCode());
        }
    }

    @Test @DisplayName("F-8: 켜도 Origin 이 다른 변경 요청은 403")
    void otherOriginStillRefused() throws Exception {
        try (var c = start(db(), "--app.local-single-user=true")) {
            var r = post(c, "/api/projects", "http://evil.example");
            assertEquals(403, r.statusCode());
            assertTrue(r.body().contains("forbidden_origin"), r.body());
        }
    }

    @Test @DisplayName("F-8: 비루프백 바인딩이면 기동 거부")
    void nonLoopbackRefused() {
        var e = assertThrows(Throwable.class, () -> start(db(), "--app.local-single-user=true", "--server.address=0.0.0.0").close());
        assertTrue(DevAdminStartupTest.allMessages(e).contains("루프백이 아니에요"), DevAdminStartupTest.allMessages(e));
    }

    @Test @DisplayName("F-8: 관리자 모드와 같이 켜면 기동 거부")
    void withDevAdminRefused() {
        var e = assertThrows(Throwable.class, () -> start(db(), "--app.local-single-user=true", "--app.dev-admin=true").close());
        assertTrue(DevAdminStartupTest.allMessages(e).contains("관리자 모드"), DevAdminStartupTest.allMessages(e));
    }

    @Test @DisplayName("F-8: 가장 먼저 만든 일반 계정이 '나'가 되고 afk 계정 프로젝트가 옮겨지며 키가 겹치면 건너뛴다")
    void movesAfkProjectsSkippingKeyClash() throws Exception {
        String db = db();
        try (var c = start(db)) {
            var jdbc = c.getBean(JdbcTemplate.class);
            jdbc.update("INSERT INTO users (email, name, pw_hash, created_at) VALUES ('afk@projecthub.local','afk','x','2026-01-01')");
            jdbc.update("INSERT INTO users (email, name, pw_hash, created_at) VALUES ('me@example.com','me','x','2026-01-02')");
            long afk = jdbc.queryForObject("SELECT id FROM users WHERE email='afk@projecthub.local'", Long.class);
            long me = jdbc.queryForObject("SELECT id FROM users WHERE email='me@example.com'", Long.class);
            for (String k : List.of("AAA", "DUP"))
                jdbc.update("INSERT INTO projects (user_id, proj_key, name, short_name, profile, created_at) VALUES (?,?,?,?,?,?)", afk, k, k, k, "{}", "2026-01-03");
            jdbc.update("INSERT INTO projects (user_id, proj_key, name, short_name, profile, created_at) VALUES (?,?,?,?,?,?)", me, "DUP", "DUP", "DUP", "{}", "2026-01-03");
        }
        try (var c = start(db, "--app.local-single-user=true")) {
            var jdbc = c.getBean(JdbcTemplate.class);
            long me = jdbc.queryForObject("SELECT id FROM users WHERE email='me@example.com'", Long.class);
            long afk = jdbc.queryForObject("SELECT id FROM users WHERE email='afk@projecthub.local'", Long.class);
            assertTrue(get(c, "/api/auth/me").body().contains("me@example.com"));
            assertEquals(me, jdbc.queryForObject("SELECT user_id FROM projects WHERE proj_key='AAA'", Long.class));
            assertEquals(afk, jdbc.queryForObject("SELECT user_id FROM projects WHERE proj_key='DUP' AND user_id=?", Long.class, afk));
            assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM projects WHERE proj_key='DUP'", Integer.class));
        }
    }
}
