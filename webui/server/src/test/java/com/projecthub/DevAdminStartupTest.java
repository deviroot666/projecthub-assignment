package com.projecthub;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;

/** 관리자 모드 기동 점검(ADM-001·007): 켠 채 위험한 설정이면 서버가 뜨지 않는다. 각 시험이 앱을 직접 띄운다(임시 포트·메모리 DB). */
@ExtendWith(OutputCaptureExtension.class)
class DevAdminStartupTest {
    static final AtomicInteger N = new AtomicInteger();

    static ConfigurableApplicationContext start(String db, String... args) {
        String[] base = { "--server.port=0", "--spring.datasource.url=jdbc:h2:mem:" + db + ";MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "--news.scheduler.enabled=false", "--spring.main.banner-mode=off" };
        String[] all = java.util.stream.Stream.concat(java.util.Arrays.stream(base), java.util.Arrays.stream(args)).toArray(String[]::new);
        return new SpringApplicationBuilder(App.class).run(all);
    }
    static String db() { return "devadminstart" + N.incrementAndGet(); }
    static Throwable rootMessageHolder(Throwable t) { Throwable r = t; while (r.getCause() != null) r = r.getCause(); return r; }
    static String allMessages(Throwable t) { StringBuilder b = new StringBuilder(); for (Throwable x = t; x != null; x = x.getCause()) b.append(x.getMessage()).append(" | "); return b.toString(); }

    static void assertRefused(String why, String... args) {
        var e = assertThrows(Throwable.class, () -> start(db(), args).close(), why);
        assertTrue(allMessages(e).contains(why), allMessages(e));
    }

    @Test @DisplayName("T-ADM-07: 켜고 server.address 를 명령 인자·시스템 속성·SPRING_APPLICATION_JSON 으로 비루프백으로 덮으면 기동 실패(실제 바인딩 주소로 판정)")
    void nonLoopbackBindRefused() {
        assertRefused("루프백이 아니에요", "--app.dev-admin=true", "--server.address=0.0.0.0");
        assertRefused("바인딩", "--app.dev-admin=true", "--server.address=::");
        String old = System.getProperty("server.address");
        try {
            System.setProperty("server.address", "0.0.0.0");
            assertRefused("루프백이 아니에요", "--app.dev-admin=true");
        } finally { if (old == null) System.clearProperty("server.address"); else System.setProperty("server.address", old); }
        try {
            System.setProperty("spring.application.json", "{\"server\":{\"address\":\"0.0.0.0\"}}");
            assertRefused("루프백이 아니에요", "--app.dev-admin=true");
        } finally { System.clearProperty("spring.application.json"); }
    }

    @Test @DisplayName("T-ADM-08·24: cors-origins 가 비어 있지 않음·forward-headers 설정·prod 프로필·실행기 A안 켜짐은 각각 기동 실패")
    void otherRefusals() {
        assertRefused("app.cors-origins", "--app.dev-admin=true", "--app.cors-origins=http://other.example");
        assertRefused("forward-headers-strategy", "--app.dev-admin=true", "--server.forward-headers-strategy=native");
        assertRefused("remoteip", "--app.dev-admin=true", "--server.tomcat.remoteip.remote-ip-header=x-forwarded-for");
        assertRefused("활성 프로필 prod", "--app.dev-admin=true", "--spring.profiles.active=prod");
        assertRefused("app.llm.exec.enabled", "--app.dev-admin=true", "--app.llm.exec.enabled=true");
        assertRefused("app.cookie-secure", "--app.dev-admin=true", "--app.cookie-secure=true");
    }

    /** LlmStartup(빈 생성 때 @PostConstruct)이 DevAdmin 점검(웹서버 기동 뒤)보다 먼저 돈다. 그래서 LlmStartup 을 통과하는 구성(절대 경로의 실제 파일, 서버·저장소 밖 작업 폴더)을 줘야 DevAdmin 거부 사유를 볼 수 있다. */
    static String[] llmArgs(java.nio.file.Path dir, String cliPath, String... more) throws java.io.IOException {
        java.nio.file.Path work = java.nio.file.Files.createDirectories(dir.resolve("work"));
        java.util.List<String> a = new java.util.ArrayList<>(java.util.List.of("--app.dev-admin=true", "--app.llm.enabled=true", "--app.llm.cli-path=" + cliPath, "--app.llm.work-dir=" + work));
        a.addAll(java.util.Arrays.asList(more));
        return a.toArray(String[]::new);
    }
    static String realJavaExe() { return java.nio.file.Path.of(System.getProperty("java.home"), "bin", "java.exe").toString(); }
    static final String STUB_PREFIX = "--app.llm.cli-prefix-args=-Xshare:auto|com.projecthub.llm.StubClaude";

    @Test @DisplayName("F-4(a·f): 관리자 모드 + 챗봇(진짜 구성: allow-test-cli 없음, claude.exe)은 기동 거부, 사유에 app.llm.enabled·D-77 가 있고 경로 값은 안 섞임")
    void adminWithRealLlmRefused() throws Exception {
        java.nio.file.Path dir = java.nio.file.Files.createTempDirectory("devadmin-f4-");
        java.nio.file.Path cli = java.nio.file.Files.createFile(java.nio.file.Files.createDirectories(dir.resolve("bin")).resolve("claude.exe"));
        var e = assertThrows(Throwable.class, () -> start(db(), llmArgs(dir, cli.toString())).close());
        String m = allMessages(e);
        assertTrue(m.contains("app.llm.enabled") && m.contains("D-77") && m.contains("관리자 모드(app.dev-admin=true)를 켤 수 없어요"), m);
        assertFalse(m.contains("LLM 설정 점검 실패"), "LlmStartup 이 먼저 실패하면 이 시험의 뜻이 달라진다: " + m);
        assertFalse(m.contains(dir.toString()) || m.contains("@localhost"), "거부 문구에 경로·이메일이 섞이면 안 돼요: " + m);
    }

    @Test @DisplayName("F-4(b): allow-test-cli=true 만으로는 예외가 아니다 — cli-name 이 claude.exe 인 진짜 CLI 구성은 거부")
    void allowTestCliAloneRefused() throws Exception {
        java.nio.file.Path dir = java.nio.file.Files.createTempDirectory("devadmin-f4-");
        java.nio.file.Path cli = java.nio.file.Files.createFile(java.nio.file.Files.createDirectories(dir.resolve("bin")).resolve("claude.exe"));
        var e = assertThrows(Throwable.class, () -> start(db(), llmArgs(dir, cli.toString(), "--app.llm.allow-test-cli=true", "--app.llm.cli-name=claude.exe")).close());
        assertTrue(allMessages(e).contains("app.llm.enabled") && allMessages(e).contains("D-77"), allMessages(e));
    }

    @Test @DisplayName("F-4(c): allow-test-cli=true + java.exe 여도 prefix 마지막 칸이 StubClaude 가 아니면 거부(StubClaude 가 중간에 있어도 거부), cli-path 파일명이 java.exe 가 아니어도 거부")
    void notStubPrefixRefused() throws Exception {
        java.nio.file.Path dir = java.nio.file.Files.createTempDirectory("devadmin-f4-");
        String[] t = { "--app.llm.allow-test-cli=true", "--app.llm.cli-name=java.exe" };
        for (String prefix : new String[] { "--app.llm.cli-prefix-args=-Xshare:auto|com.example.Other", "--app.llm.cli-prefix-args=com.projecthub.llm.StubClaude|-Xshare:auto", "--app.llm.cli-prefix-args=" }) {
            String[] args = concat(t, prefix);
            var e = assertThrows(Throwable.class, () -> start(db(), llmArgs(dir, realJavaExe(), args)).close(), prefix);
            assertTrue(allMessages(e).contains("app.llm.enabled") && allMessages(e).contains("D-77"), prefix + " -> " + allMessages(e));
        }
        assertFalse(DevAdmin.isStubCli(new org.springframework.mock.env.MockEnvironment().withProperty("app.llm.allow-test-cli", "true").withProperty("app.llm.cli-name", "java.exe")
            .withProperty("app.llm.cli-path", "C:/x/claude.exe").withProperty("app.llm.cli-prefix-args", "a|com.projecthub.llm.StubClaude")), "cli-path 파일명이 java.exe 가 아니면 예외 아님");
        assertTrue(DevAdmin.isStubCli(new org.springframework.mock.env.MockEnvironment().withProperty("app.llm.allow-test-cli", "TRUE").withProperty("app.llm.cli-name", "JAVA.EXE")
            .withProperty("app.llm.cli-path", "C:/x/Java.exe").withProperty("app.llm.cli-prefix-args", "a|com.projecthub.llm.StubClaude")), "대소문자 무시");
        assertFalse(DevAdmin.isStubCli(new org.springframework.mock.env.MockEnvironment().withProperty("app.llm.allow-test-cli", "true").withProperty("app.llm.cli-name", "java.exe")
            .withProperty("app.llm.cli-path", "C:/x/java.exe").withProperty("app.llm.cli-prefix-args", "a|com.projecthub.llm.StubClaude|")), "마지막 칸이 비면 예외 아님");
    }
    static String[] concat(String[] a, String... b) { return java.util.stream.Stream.concat(java.util.Arrays.stream(a), java.util.Arrays.stream(b)).toArray(String[]::new); }

    @Test @DisplayName("F-4(d): 스텁 구성 전부(allow-test-cli, java.exe, 마지막 칸 StubClaude)면 관리자 + 챗봇이 기동하고 WARN 한 줄")
    void stubCliAllowed(CapturedOutput out) throws Exception {
        java.nio.file.Path dir = java.nio.file.Files.createTempDirectory("devadmin-f4-");
        try (var c = start(db(), llmArgs(dir, realJavaExe(), "--app.llm.allow-test-cli=true", "--app.llm.cli-name=java.exe", STUB_PREFIX))) {
            assertTrue(c.getBean(DevAdmin.class).enabled());
            assertEquals(200, get(c, "/api/auth/me"));
        }
        assertEquals(1, out.getAll().lines().filter(l -> l.contains("가짜 CLI(StubClaude)라 허용해요")).count());
        assertEquals(0, out.getAll().lines().filter(l -> l.contains("함께 켤 수 없어요")).count());
    }

    @Test @DisplayName("F-4(e): app.llm.enabled=false(기본) + 관리자 모드는 기존처럼 기동하고 가짜 CLI 허용 로그는 없다")
    void llmOffStillStarts(CapturedOutput out) throws Exception {
        try (var c = start(db(), "--app.dev-admin=true")) { assertTrue(c.getBean(DevAdmin.class).enabled()); }
        try (var c = start(db(), "--app.dev-admin=true", "--app.llm.enabled=false")) { assertTrue(c.getBean(DevAdmin.class).enabled()); }
        assertFalse(out.getAll().contains("가짜 CLI(StubClaude)라 허용해요"));
    }

    @Test @DisplayName("T-ADM-24(ssl): server.ssl.* 를 켠 채는 기동 실패(키 저장소 없는 설정이라 점검 전에 서버 생성에서 실패할 수도 있음 — 어느 쪽이든 뜨지 않는다)")
    void sslRefused() {
        assertThrows(Throwable.class, () -> start(db(), "--app.dev-admin=true", "--server.ssl.enabled=true").close());
    }

    @Test @DisplayName("T-ADM-19: 관리자 이메일을 일반 가입으로 선점해 둔 DB 로 켜면 기동 거부(조용히 덮어쓰지 않음)")
    void preemptedAdminEmailRefused() {
        String db = db();
        try (var c = start(db)) {
            c.getBean(HubService.class).signup(DevAdmin.ADMIN_EMAIL, "correct-horse-1", "선점");
        }
        var e = assertThrows(Throwable.class, () -> start(db, "--app.dev-admin=true").close());
        assertTrue(allMessages(e).contains("선점"), allMessages(e));
    }

    @Test @DisplayName("T-ADM-01·14: 기본(꺼짐)은 me 401·devAdmin 없음·켜짐 로그 없음, 켠 기동은 WARN 한 줄(바인딩 주소·설정 출처 포함)과 시스템 행 1개")
    void offByDefaultAndWarnWhenOn(CapturedOutput out) throws Exception {
        try (var c = start(db())) {
            assertFalse(c.getBean(DevAdmin.class).enabled());
            assertEquals(401, get(c, "/api/auth/me"));
            assertEquals(0, c.getBean(JdbcTemplate.class).queryForObject("SELECT COUNT(*) FROM users WHERE is_system", Integer.class));
        }
        assertFalse(out.getAll().contains("로컬 관리자 모드 켜짐"));
        try (var c = start(db(), "--app.dev-admin=true")) {
            assertTrue(c.getBean(DevAdmin.class).enabled());
            assertEquals(1, c.getBean(JdbcTemplate.class).queryForObject("SELECT COUNT(*) FROM users WHERE is_system", Integer.class));
            assertEquals(200, get(c, "/api/auth/me"), "실제 HTTP 로도 관리자(원격 주소 127.0.0.1, 헤더 없음)");
        }
        long warn = out.getAll().lines().filter(l -> l.contains("로컬 관리자 모드 켜짐")).count();
        assertEquals(1, warn);
        String line = out.getAll().lines().filter(l -> l.contains("로컬 관리자 모드 켜짐")).findFirst().orElseThrow();
        assertTrue(line.contains("127.0.0.1") && line.contains("설정 출처="), line);
    }

    @Test @DisplayName("ADM-001: 환경변수·시스템 속성·SPRING_APPLICATION_JSON 으로는 켜지지 않는다(설정 파일·명령 인자만)")
    void notEnabledByEnvLikeSources() {
        try {
            System.setProperty("app.dev-admin", "true");
            try (var c = start(db())) { assertFalse(c.getBean(DevAdmin.class).enabled(), "시스템 속성"); }
        } finally { System.clearProperty("app.dev-admin"); }
        try {
            System.setProperty("spring.application.json", "{\"app\":{\"dev-admin\":true}}");
            try (var c = start(db())) { assertFalse(c.getBean(DevAdmin.class).enabled(), "SPRING_APPLICATION_JSON"); }
        } finally { System.clearProperty("spring.application.json"); }
        try (var c = start(db(), "--app.dev-admin=true")) { assertTrue(c.getBean(DevAdmin.class).enabled(), "명령 인자는 켠다"); }
    }

    static int get(ConfigurableApplicationContext c, String path) throws Exception {
        String port = c.getEnvironment().getProperty("local.server.port");
        assertNotNull(port);
        HttpResponse<String> r = HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).GET().build(), HttpResponse.BodyHandlers.ofString());
        return r.statusCode();
    }
}
