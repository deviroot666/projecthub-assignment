package com.projecthub;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;

/** 보안 헤더·CORS·본문 크기 제한(필터), Origin 검사·세션 확인(인터셉터). */
@Configuration
public class WebConfig implements WebMvcConfigurer {
    public static final String COOKIE = "sid";
    public static final String USER_ATTR = "hub.user";
    public static final String TOKEN_ATTR = "hub.token";
    public static final String DEV_ADMIN_ATTR = "hub.devAdmin";
    public static final String LOCAL_ATTR = "hub.localSingleUser";
    private static final long MAX_BODY = 64 * 1024;
    /** 로컬 전용: 이 Host 이름으로 온 요청만 받는다 (DNS rebinding 완화). */
    static final Set<String> ALLOWED_HOSTS = Set.of("localhost", "127.0.0.1", "[::1]", "::1");
    /** 로그인 없이 쓸 수 있는 /api 경로 (허용 목록). 나머지 /api/** 는 기본적으로 로그인이 필요하다. */
    static final Set<String> PUBLIC_PATHS = Set.of("/api/health", "/api/auth/signup", "/api/auth/login", "/api/auth/forgot", "/api/auth/logout");

    private final HubService hub;
    private final DevAdmin devAdmin;
    private final LocalSingleUser localUser;
    private final List<String> corsOrigins;

    public WebConfig(HubService hub, DevAdmin devAdmin, LocalSingleUser localUser, @Value("${app.cors-origins:}") String cors) {
        this.hub = hub;
        this.localUser = localUser;
        this.devAdmin = devAdmin;
        this.corsOrigins = Arrays.stream(cors.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    @Bean
    FilterRegistrationBean<OncePerRequestFilter> baseFilter() {
        var f = new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
                res.setHeader("X-Content-Type-Options", "nosniff");
                res.setHeader("Referrer-Policy", "same-origin");
                res.setHeader("X-Frame-Options", "DENY");
                res.setHeader("Content-Security-Policy", "frame-ancestors 'none'; frame-src 'self'");   // R-5: 미리보기 문서가 프레임을 외부로 이동시키지 못하게
                if (!ALLOWED_HOSTS.contains(req.getServerName().toLowerCase())) {
                    res.setStatus(400);
                    res.setContentType("application/json;charset=UTF-8");
                    res.getWriter().write("{\"error\":{\"code\":\"invalid_host\",\"message\":\"허용되지 않은 Host예요.\"}}");
                    return;
                }
                if (req.getRequestURI().startsWith("/api/")) res.setHeader("Cache-Control", "no-store");
                String origin = req.getHeader("Origin");
                if (origin != null && corsOrigins.contains(origin)) {
                    res.setHeader("Access-Control-Allow-Origin", origin);
                    res.setHeader("Access-Control-Allow-Credentials", "true");
                    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
                    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE");
                    res.addHeader("Vary", "Origin");
                    if ("OPTIONS".equals(req.getMethod())) { res.setStatus(204); return; }
                }
                HttpServletRequest next = req;
                String m = req.getMethod();
                if (m.equals("POST") || m.equals("PATCH") || m.equals("PUT") || m.equals("DELETE")) {
                    // Content-Length 가 없거나(chunked) 거짓이어도 실제 읽은 바이트로 제한한다.
                    byte[] body = null;
                    if (req.getContentLengthLong() <= MAX_BODY) body = req.getInputStream().readNBytes((int) MAX_BODY + 1);
                    if (body == null || body.length > MAX_BODY) {
                        res.setStatus(413);
                        res.setContentType("application/json;charset=UTF-8");
                        res.getWriter().write("{\"error\":{\"code\":\"payload_too_large\",\"message\":\"요청이 너무 커요.\"}}");
                        return;
                    }
                    next = new CachedBodyRequest(req, body);
                }
                chain.doFilter(next, res);
            }
        };
        var reg = new FilterRegistrationBean<OncePerRequestFilter>(f);
        reg.setOrder(Ordered.HIGHEST_PRECEDENCE);
        return reg;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
                String m = req.getMethod();
                // CSRF 이중 방어: 변경 요청은 Origin 이 있으면 같은 출처이거나 허용 목록이어야 한다 (쿠키는 SameSite=Lax)
                String origin = req.getHeader("Origin");
                if (!m.equals("GET") && !m.equals("HEAD") && !m.equals("OPTIONS") && origin != null
                        && !origin.equals("http://" + req.getHeader("Host")) && !corsOrigins.contains(origin))
                    throw new ApiException(403, "forbidden_origin", "허용되지 않은 출처예요.");

                String token = null;
                if (req.getCookies() != null)
                    for (Cookie c : req.getCookies()) if (COOKIE.equals(c.getName())) token = c.getValue();
                req.setAttribute(TOKEN_ATTR, token);
                if (token != null) hub.userForSession(token).ifPresent(u -> req.setAttribute(USER_ATTR, u));

                // 개발 단계 로컬 관리자 모드(꺼져 있으면 아무 일도 안 한다): 세션이 없고 전제조건이 모두 맞을 때만 고정 관리자로 처리
                if (req.getAttribute(USER_ATTR) == null && !PUBLIC_PATHS.contains(req.getRequestURI())) {
                    var admin = devAdmin.admit(req);
                    if (admin.isPresent()) { req.setAttribute(USER_ATTR, admin.get()); req.setAttribute(DEV_ADMIN_ATTR, Boolean.TRUE); }
                }

                // 로컬 1인 모드(꺼져 있으면 아무 일도 안 한다): 세션이 없으면 "나" 사용자로 처리
                if (req.getAttribute(USER_ATTR) == null && !PUBLIC_PATHS.contains(req.getRequestURI())) {
                    localUser.admit(req).ifPresent(u -> { req.setAttribute(USER_ATTR, u); req.setAttribute(LOCAL_ATTR, Boolean.TRUE); });
                }

                // 기본 거부: 허용 목록에 없는 /api/** 는 모두 로그인이 필요하다.
                if (!PUBLIC_PATHS.contains(req.getRequestURI()) && req.getAttribute(USER_ATTR) == null)
                    throw new ApiException(401, "unauthorized", "로그인이 필요해요.");
                return true;
            }
        }).addPathPatterns("/api/**");
    }

    /** 이미 읽은 본문을 다시 읽게 해 주는 요청 래퍼 */
    static final class CachedBodyRequest extends HttpServletRequestWrapper {
        private final byte[] body;
        CachedBodyRequest(HttpServletRequest req, byte[] body) { super(req); this.body = body; }
        @Override public int getContentLength() { return body.length; }
        @Override public long getContentLengthLong() { return body.length; }
        @Override public ServletInputStream getInputStream() {
            ByteArrayInputStream in = new ByteArrayInputStream(body);
            return new ServletInputStream() {
                @Override public int read() { return in.read(); }
                @Override public int read(byte[] b, int off, int len) { return in.read(b, off, len); }
                @Override public boolean isFinished() { return in.available() == 0; }
                @Override public boolean isReady() { return true; }
                @Override public void setReadListener(ReadListener l) { throw new UnsupportedOperationException(); }
            };
        }
        @Override public BufferedReader getReader() {
            String enc = getCharacterEncoding();
            return new BufferedReader(new InputStreamReader(new ByteArrayInputStream(body), enc != null ? Charset.forName(enc) : StandardCharsets.UTF_8));
        }
    }
}
