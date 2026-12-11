package com.projecthub;

import java.net.InetAddress;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import jakarta.servlet.http.HttpServletRequest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.web.server.context.WebServerInitializedEvent;
import org.springframework.context.ApplicationContext;
import org.springframework.context.ApplicationListener;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.PropertySource;
import org.springframework.stereotype.Component;

/**
 * 개발 단계 로컬 관리자 모드(docs/spec-dev-admin-mode.md ADM-001~011). 기본 꺼짐.
 * 켜면 세션이 없는 요청을 고정 관리자(users 의 is_system 행)로 처리하되, 아래 전제조건이 모두 맞을 때만 그렇게 한다.
 * 하나라도 틀리면 "관리자 모드가 꺼진 것처럼" 보호 경로가 기존 401 을 준다(모드 전용 거부 코드 없음).
 * 이 모드는 보안 통제를 일부러 약화한다: 켜는 방법·위험·끄는 절차는 server/README.md.
 */
@Component
public class DevAdmin implements ApplicationListener<WebServerInitializedEvent> {
    private static final Logger log = LoggerFactory.getLogger(DevAdmin.class);
    public static final String PROP = "app.dev-admin";
    public static final String ADMIN_EMAIL = "dev-admin@localhost.invalid";
    public static final String ADMIN_NAME = "관리자(로컬)";
    public static final String CLIENT_HEADER = "X-Hub-Client";

    /** 환경변수·시스템 속성·SPRING_APPLICATION_JSON 은 이 모드를 켜지 못한다(설정 파일·명령 인자만, ADM-001). */
    private static final Set<String> BLOCKED_SOURCES = Set.of("configurationProperties", "systemEnvironment", "systemProperties", "spring.application.json", "servletContextInitParams", "servletConfigInitParams", "random");
    private static final Set<String> PROXY_HEADERS = Set.of("x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-forwarded-port", "forwarded",
            "x-real-ip", "via", "cf-connecting-ip", "true-client-ip", "x-original-forwarded-for", "x-original-url", "cdn-loop", "front-end-https");
    /** N-2: 이름 목록에 없는 변형도 막는 접두(로컬 직접 접속은 이 헤더가 없다). */
    private static final List<String> PROXY_PREFIXES = List.of("ngrok-", "x-forwarded-", "x-real-", "cf-", "x-envoy-", "fly-", "x-azure-");
    private static final java.util.regex.Pattern IP_LITERAL = java.util.regex.Pattern.compile("^[0-9a-fA-F:.%]{2,64}$");

    private final ConfigurableEnvironment env;
    private final ApplicationContext ctx;
    private final HubService hub;
    private final boolean enabled;
    private final String source;
    private volatile HubService.User admin;
    private final Map<String, long[]> rejectLog = new ConcurrentHashMap<>();   // 사유 → {마지막 로그 시각, 그동안 억제한 수}

    public DevAdmin(ConfigurableEnvironment env, ApplicationContext ctx, HubService hub) {
        this.env = env; this.ctx = ctx; this.hub = hub;
        boolean on = false; String src = null;
        for (PropertySource<?> ps : env.getPropertySources()) {
            if (BLOCKED_SOURCES.contains(ps.getName())) continue;
            Object v = ps.getProperty(PROP);
            if (v != null) {
                String raw = String.valueOf(v);
                if (raw.contains("${")) { log.warn("app.dev-admin 값에 ${…} 자리표시자가 있어 켜지 않아요(환경변수로 켜는 우회 차단). 값은 true/false 로 직접 쓰세요. 출처={}", ps.getName()); src = ps.getName(); break; }   // N-4
                on = "true".equalsIgnoreCase(raw.trim()); src = ps.getName(); break;
            }
        }
        this.enabled = on; this.source = src;
        if (!on && (System.getenv("APP_DEV_ADMIN") != null || System.getProperty(PROP) != null))
            log.warn("환경변수/시스템 속성의 app.dev-admin 은 무시해요. 관리자 모드는 설정 파일이나 명령 인자(--app.dev-admin=true)로만 켜져요.");
    }

    public boolean enabled() { return enabled; }

    /** 가입이 불가능한 예약 도메인(관리자 계정 선점 방지, ADM-004). */
    public static boolean reservedEmail(String email) {
        int at = email.lastIndexOf('@');
        String d = at < 0 ? "" : email.substring(at + 1).toLowerCase(Locale.ROOT);
        return d.equals("localhost") || d.equals("invalid") || d.endsWith(".invalid") || d.endsWith(".localhost");
    }

    /* ───────── 기동 점검 (ADM-007) ───────── */

    @Override
    public void onApplicationEvent(WebServerInitializedEvent event) {
        if (!enabled) return;
        List<String> bad = new ArrayList<>();
        String bound = "알 수 없음";
        try {
            Object ws = event.getWebServer();
            Object tomcat = ws.getClass().getMethod("getTomcat").invoke(ws);
            Object service = tomcat.getClass().getMethod("getService").invoke(tomcat);
            Object[] connectors = (Object[]) service.getClass().getMethod("findConnectors").invoke(service);
            if (connectors.length != 1) bad.add("커넥터가 " + connectors.length + "개예요(1개여야 함)");
            List<String> addrs = new ArrayList<>();
            for (Object c : connectors) {
                Object ph = c.getClass().getMethod("getProtocolHandler").invoke(c);
                Object a = ph.getClass().getMethod("getAddress").invoke(ph);
                if (!(a instanceof InetAddress ia)) { addrs.add("전체 인터페이스"); bad.add("실제 바인딩 주소가 없어요(모든 인터페이스에 열림)"); }
                else { addrs.add(ia.getHostAddress()); if (!ia.isLoopbackAddress()) bad.add("실제 바인딩 주소가 루프백이 아니에요: " + ia.getHostAddress()); }
            }
            bound = String.join(",", addrs);
        } catch (ReflectiveOperationException | RuntimeException e) {
            bad.add("실제 바인딩 주소를 확인할 수 없어요(" + e.getClass().getSimpleName() + ")");
        }
        if (!env.getProperty("app.cors-origins", "").isBlank()) bad.add("app.cors-origins 가 비어 있지 않아요");
        String fwd = env.getProperty("server.forward-headers-strategy");
        if (fwd != null && !fwd.isBlank() && !"none".equalsIgnoreCase(fwd.trim())) bad.add("server.forward-headers-strategy 가 none 이 아니에요");
        Binder b = Binder.get(env);
        if (!b.bind("server.tomcat.remoteip", Bindable.mapOf(String.class, String.class)).orElse(Map.of()).isEmpty()) bad.add("server.tomcat.remoteip.* 설정이 있어요");
        if (!b.bind("server.ssl", Bindable.mapOf(String.class, String.class)).orElse(Map.of()).isEmpty()) bad.add("server.ssl.* 설정이 있어요(외부 노출 가정)");
        if ("true".equalsIgnoreCase(env.getProperty("app.cookie-secure", "false").trim())) bad.add("app.cookie-secure=true(https·외부 노출 가정)");
        for (String p : env.getActiveProfiles()) if (Set.of("prod", "production", "demo").contains(p.toLowerCase(Locale.ROOT))) bad.add("활성 프로필 " + p);
        try {
            Class<?> ff = Class.forName("org.springframework.web.filter.ForwardedHeaderFilter");
            if (!ctx.getBeansOfType(ff).isEmpty()) bad.add("ForwardedHeaderFilter 빈이 있어요");
        } catch (ClassNotFoundException ignored) { }
        if ("true".equalsIgnoreCase(env.getProperty("app.llm.exec.enabled", "false").trim())) bad.add("개발 에이전트 실행기(app.llm.exec.enabled)가 함께 켜져 있어요");
        boolean llmOn = "true".equalsIgnoreCase(env.getProperty("app.llm.enabled", "false").trim());
        boolean stubCli = llmOn && isStubCli(env);
        if (llmOn && !stubCli) bad.add("관리자 모드와 챗봇(app.llm.enabled)이 함께 켜져 있어요. 로그인 없이 같은 PC의 프로세스가 구독 한도를 쓸 수 있어서 같이 켤 수 없어요(D-77). 둘 중 하나를 끄세요.");   // N-6
        if (bad.isEmpty()) {
            try { admin = hub.systemUser(ADMIN_EMAIL, ADMIN_NAME, "true".equalsIgnoreCase(env.getProperty("app.dev-admin-seed", "true").trim())); }
            catch (IllegalStateException e) { bad.add(e.getMessage()); }
        }
        if (!bad.isEmpty()) throw new IllegalStateException("관리자 모드(app.dev-admin=true)를 켤 수 없어요: " + String.join("; ", bad));
        if (stubCli) log.warn("관리자 모드와 챗봇이 함께 켜져 있지만 가짜 CLI(StubClaude)라 허용해요. 시험 전용이에요.");
        log.warn("개발 단계 로컬 관리자 모드 켜짐: 로그인 없이 고정 관리자로 동작해요. 바인딩={} 설정 출처={} — 시연·공유 전에는 반드시 끄세요.", bound, source);
    }

    /**
     * 시험용 가짜 CLI 구성인지(D-77 후속). 넷 다 참일 때만: allow-test-cli=true, cli-name=java.exe, cli-path 파일명 java.exe,
     * cli-prefix-args 를 '|' 로 나눈 마지막 칸이 정확히 com.projecthub.llm.StubClaude. 진짜 claude.exe 구성은 걸러진다.
     */
    static boolean isStubCli(org.springframework.core.env.Environment e) {
        if (!"true".equalsIgnoreCase(e.getProperty("app.llm.allow-test-cli", "false").trim())) return false;
        if (!"java.exe".equalsIgnoreCase(e.getProperty("app.llm.cli-name", "").trim())) return false;
        String path = e.getProperty("app.llm.cli-path", "").trim();
        try {
            java.nio.file.Path fn = path.isEmpty() ? null : java.nio.file.Path.of(path).getFileName();
            if (fn == null || !"java.exe".equalsIgnoreCase(fn.toString())) return false;
        } catch (java.nio.file.InvalidPathException ex) { return false; }
        String[] cells = e.getProperty("app.llm.cli-prefix-args", "").split("\\|", -1);
        return "com.projecthub.llm.StubClaude".equals(cells[cells.length - 1].trim());
    }

    /* ───────── 요청마다 (ADM-008) ───────── */

    /** 세션이 없는 보호 경로 요청에 관리자 신원을 줄 수 있으면 그 사용자. 꺼져 있거나 전제조건이 틀리면 empty(= 기존 401). */
    public Optional<HubService.User> admit(HttpServletRequest req) {
        HubService.User a = admin;
        if (!enabled || a == null) return Optional.empty();
        String why = reject(req);
        if (why != null) { logReject(why, req); return Optional.empty(); }
        log.info("devAdmin path={}", clean(req.getRequestURI(), 80));
        return Optional.of(a);
    }

    /** 거절 사유 코드(remote·proxy_header·origin·fetch_site·host·client_header), 통과면 null. 원격 주소 판정은 InetAddress.isLoopbackAddress 만 쓴다. */
    String reject(HttpServletRequest req) {
        String addr = req.getRemoteAddr();
        if (addr == null || !IP_LITERAL.matcher(addr).matches()) return "remote";
        try { if (!InetAddress.getByName(addr).isLoopbackAddress()) return "remote"; } catch (java.io.IOException | RuntimeException e) { return "remote"; }
        if (!WebConfig.ALLOWED_HOSTS.contains(req.getServerName().toLowerCase(Locale.ROOT))) return "host";
        for (String n : Collections.list(req.getHeaderNames())) {
            String l = n.toLowerCase(Locale.ROOT);
            if (PROXY_HEADERS.contains(l) || PROXY_PREFIXES.stream().anyMatch(l::startsWith)) return "proxy_header";
        }
        String origin = req.getHeader("Origin");
        if (origin != null && !origin.equals("http://" + req.getHeader("Host"))) return "origin";
        String fs = req.getHeader("Sec-Fetch-Site");
        if (fs != null && !fs.equals("same-origin") && !fs.equals("none")) return "fetch_site";
        String m = req.getMethod();
        if (!m.equals("GET") && !m.equals("HEAD") && !m.equals("OPTIONS") && !"web".equals(req.getHeader(CLIENT_HEADER))) return "client_header";
        return null;
    }

    /** 같은 사유가 반복되면(LAN 스캔 등) 분당 1줄로 줄이고 억제한 수를 함께 적는다. 값은 줄바꿈 제거·80자 절단. */
    private void logReject(String why, HttpServletRequest req) {
        long now = System.currentTimeMillis();
        long[] st = rejectLog.computeIfAbsent(why, k -> new long[] { 0, 0 });
        synchronized (st) {
            if (now - st[0] < 60_000 && st[0] != 0) { st[1]++; return; }
            log.warn("devAdmin 거절 reason={} suppressed={} host={} origin={}", why, st[1], clean(req.getHeader("Host"), 80), clean(req.getHeader("Origin"), 80));
            st[0] = now; st[1] = 0;
        }
    }

    /** 시험용: 거절 로그 억제 상태를 비운다. */
    void resetRejectLogForTest() { rejectLog.clear(); }

    static String clean(String s, int max) {
        if (s == null) return "-";
        String t = s.replaceAll("[\\r\\n\\t\\p{Cntrl}]", " ");
        return t.length() > max ? t.substring(0, max) : t;
    }
}
