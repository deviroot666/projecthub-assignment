package com.projecthub;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

@RestController
public class ApiController {
    private final HubService hub;
    private final boolean secureCookie;
    private final String indexFile;
    private final RateLimiter loginByEmail, loginByIp, signupByIp, forgotByIp;

    public ApiController(HubService hub,
                         @Value("${app.cookie-secure:false}") boolean secureCookie,
                         @Value("${app.index-file}") String indexFile,
                         @Value("${app.rate.login-max}") int loginMax,
                         @Value("${app.rate.login-ip-max}") int loginIpMax,
                         @Value("${app.rate.login-window-seconds}") long loginWindow,
                         @Value("${app.rate.signup-max}") int signupMax,
                         @Value("${app.rate.forgot-max}") int forgotMax,
                         @Value("${app.rate.hour-window-seconds}") long hourWindow) {
        this.hub = hub;
        this.secureCookie = secureCookie;
        this.indexFile = indexFile;
        this.loginByEmail = new RateLimiter(loginMax, loginWindow);
        this.loginByIp = new RateLimiter(loginIpMax, loginWindow);
        this.signupByIp = new RateLimiter(signupMax, hourWindow);
        this.forgotByIp = new RateLimiter(forgotMax, hourWindow);
    }

    private static HubService.User user(HttpServletRequest req) {
        return (HubService.User) req.getAttribute(WebConfig.USER_ATTR); // 인터셉터가 401 처리를 이미 했다
    }

    private void setCookie(HttpServletResponse res, String token, long maxAgeSeconds) {
        res.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(WebConfig.COOKIE, token)
                .httpOnly(true).secure(secureCookie).sameSite("Lax").path("/").maxAge(Duration.ofSeconds(maxAgeSeconds)).build().toString());
    }

    private static Map<String, Object> userOut(HubService.User u) { return Map.of("id", u.id(), "email", u.email(), "name", u.name()); }

    /** 같은 출처로 화면을 열 수 있게 빌드한 index.html(frontend/dist)을 / 로 내려준다 (파일을 읽기만 한다). */
    @GetMapping("/")
    ResponseEntity<byte[]> index() throws IOException {
        Path p = Path.of(indexFile).toAbsolutePath().normalize();
        if (!Files.isRegularFile(p)) throw ApiException.notFound("index.html 을 찾을 수 없어요.");
        return ResponseEntity.ok().contentType(MediaType.TEXT_HTML).body(Files.readAllBytes(p));
    }

    /** 빌드 산출물의 정적 파일(/assets/**)을 index 파일 옆 assets 폴더에서만 읽기 전용으로 내려준다. 경로 이탈·디렉터리 목록은 없다. */
    @GetMapping("/assets/**")
    ResponseEntity<byte[]> asset(HttpServletRequest req) throws IOException {
        String uri = req.getRequestURI();
        String rel = uri.substring("/assets/".length() > uri.length() ? uri.length() : "/assets/".length());
        if (rel.isEmpty() || rel.contains("..") || rel.contains("\\") || rel.contains("%") || rel.contains("\0") || rel.startsWith("/"))
            throw ApiException.notFound("파일을 찾을 수 없어요.");
        Path base = Path.of(indexFile).toAbsolutePath().normalize().getParent();
        if (base == null) throw ApiException.notFound("파일을 찾을 수 없어요.");
        base = base.resolve("assets").normalize();
        Path p = base.resolve(rel).normalize();
        if (!p.startsWith(base) || !Files.isRegularFile(p)) throw ApiException.notFound("파일을 찾을 수 없어요.");
        String n = p.getFileName().toString().toLowerCase();
        String type = n.endsWith(".js") || n.endsWith(".mjs") ? "text/javascript;charset=UTF-8"
                : n.endsWith(".css") ? "text/css;charset=UTF-8"
                : n.endsWith(".svg") ? "image/svg+xml"
                : n.endsWith(".png") ? "image/png"
                : n.endsWith(".woff2") ? "font/woff2"
                : n.endsWith(".map") || n.endsWith(".json") ? "application/json"
                : "application/octet-stream";
        return ResponseEntity.ok().header("Content-Type", type).header("Cache-Control", "public, max-age=3600").body(Files.readAllBytes(p));
    }

    @GetMapping("/api/health")
    Map<String, Object> health() { return Map.of("status", "ok"); }

    /* ───────── 인증 ───────── */

    /** 가입 결과는 이메일이 새것이든 이미 있든 똑같이 202 로 답한다(계정 열거 방지). 자동 로그인은 없고, 클라이언트가 login 을 따로 부른다. */
    @PostMapping("/api/auth/signup")
    ResponseEntity<Map<String, Object>> signup(@RequestBody Map<String, Object> b, HttpServletRequest req) {
        String ip = req.getRemoteAddr();
        signupByIp.check(ip); signupByIp.hit(ip);
        V.noExtra(b, Set.of("email", "password", "name"));
        String email = V.email(b.get("email"));
        String pw = V.password(b.get("password"));
        String name = V.str(b.containsKey("name") ? b.get("name") : email.substring(0, email.indexOf('@')), "name", 1, 40, true);
        if (!DevAdmin.reservedEmail(email)) hub.signup(email, pw, name); // 이미 있는 이메일이거나 예약 도메인(관리자 계정 선점 방지, ADM-004)이면 아무것도 하지 않는다
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(Map.of("ok", true,
                "message", "가입 요청을 받았어요. 같은 이메일과 비밀번호로 로그인해 주세요. (이미 가입된 이메일이면 기존 계정으로 로그인하면 돼요.)"));
    }

    @PostMapping("/api/auth/login")
    Map<String, Object> login(@RequestBody Map<String, Object> b, HttpServletRequest req, HttpServletResponse res) {
        V.noExtra(b, Set.of("email", "password"));
        String email = V.email(b.get("email"));
        String pw = V.str(b.get("password"), "password", 1, 128, false);
        String ip = req.getRemoteAddr();
        loginByIp.check(ip); loginByEmail.check(email);
        var u = pw.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72 ? java.util.Optional.<HubService.User>empty() : hub.authenticate(email, pw); // BCrypt 는 72바이트까지만 본다
        if (u.isEmpty()) {
            loginByEmail.hit(email); loginByIp.hit(ip);
            throw new ApiException(401, "invalid_credentials", "이메일 또는 비밀번호가 맞지 않아요.");
        }
        loginByEmail.clear(email);
        String old = (String) req.getAttribute(WebConfig.TOKEN_ATTR);
        if (old != null) hub.deleteSession(old); // 세션 고정 방지: 새 토큰 발급
        setCookie(res, hub.createSession(u.get().id()), HubService.SESSION_SECONDS);
        return Map.of("user", userOut(u.get()));
    }

    @PostMapping("/api/auth/logout")
    Map<String, Object> logout(HttpServletRequest req, HttpServletResponse res) {
        String tok = (String) req.getAttribute(WebConfig.TOKEN_ATTR);
        if (tok != null) hub.deleteSession(tok);
        setCookie(res, "", 0);
        return Map.of("ok", true);
    }

    @GetMapping("/api/auth/me")
    Map<String, Object> me(HttpServletRequest req) {
        // 관리자 모드가 이 요청에 관리자 신원을 줬을 때만 devAdmin:true. 꺼져 있거나 실제 로그인 사용자면 필드 자체가 없다(ADM-002·006).
        if (Boolean.TRUE.equals(req.getAttribute(WebConfig.DEV_ADMIN_ATTR))) return Map.of("user", userOut(user(req)), "devAdmin", true);
        // 로컬 1인 모드가 신원을 줬을 때만 localSingleUser:true (화면이 로그아웃 버튼을 숨긴다)
        if (Boolean.TRUE.equals(req.getAttribute(WebConfig.LOCAL_ATTR))) return Map.of("user", userOut(user(req)), "localSingleUser", true);
        return Map.of("user", userOut(user(req)));
    }

    /** 메일은 보내지 않는다. 계정이 있든 없든 같은 응답. */
    @PostMapping("/api/auth/forgot")
    Map<String, Object> forgot(@RequestBody Map<String, Object> b, HttpServletRequest req) {
        String ip = req.getRemoteAddr();
        forgotByIp.check(ip); forgotByIp.hit(ip);
        V.noExtra(b, Set.of("email"));
        V.email(b.get("email"));
        return Map.of("ok", true, "message", "가입된 이메일이라면 재설정 안내를 보냈어요. (데모: 실제 메일은 발송하지 않아요.)");
    }

    /* ───────── 프로젝트 ───────── */

    @GetMapping("/api/projects")
    Map<String, Object> projects(HttpServletRequest req) { return Map.of("projects", hub.projects(user(req))); }

    @PostMapping("/api/projects")
    ResponseEntity<Map<String, Object>> createProject(@RequestBody Map<String, Object> b, HttpServletRequest req) {
        var p = hub.createProject(user(req), V.projectFields(b, false));
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("project", p));
    }

    @GetMapping("/api/projects/{pid}")
    Map<String, Object> project(@PathVariable long pid, HttpServletRequest req) { return Map.of("project", hub.getProject(user(req), pid)); }

    @PatchMapping("/api/projects/{pid}")
    Map<String, Object> patchProject(@PathVariable long pid, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        return Map.of("project", hub.updateProject(user(req), pid, V.projectFields(b, true)));
    }

    @DeleteMapping("/api/projects/{pid}")
    Map<String, Object> deleteProject(@PathVariable long pid, HttpServletRequest req) { hub.deleteProject(user(req), pid); return Map.of("ok", true); }

    /* ───────── 이슈 ───────── */

    @GetMapping("/api/projects/{pid}/issues")
    Map<String, Object> issues(@PathVariable long pid, @RequestParam(required = false) String status, HttpServletRequest req) {
        return Map.of("issues", hub.issues(user(req), pid, status));
    }

    @PostMapping("/api/projects/{pid}/issues")
    ResponseEntity<Map<String, Object>> createIssue(@PathVariable long pid, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        var i = hub.createIssue(user(req), pid, V.issueFields(b, false));
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("issue", i));
    }

    @GetMapping("/api/projects/{pid}/issues/{iid}")
    Map<String, Object> issue(@PathVariable long pid, @PathVariable String iid, HttpServletRequest req) {
        return Map.of("issue", hub.getIssue(user(req), pid, iid));
    }

    @PatchMapping("/api/projects/{pid}/issues/{iid}")
    Map<String, Object> patchIssue(@PathVariable long pid, @PathVariable String iid, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        return Map.of("issue", hub.updateIssue(user(req), pid, iid, V.issueFields(b, true)));
    }

    /** 칸반 이동: 상태만 바꾼다. */
    @PostMapping("/api/projects/{pid}/issues/{iid}/move")
    Map<String, Object> move(@PathVariable long pid, @PathVariable String iid, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        V.noExtra(b, Set.of("status"));
        if (!b.containsKey("status")) throw ApiException.bad("status: 필수예요.", "status");
        return Map.of("issue", hub.updateIssue(user(req), pid, iid, V.issueFields(statusOnly(b.get("status")), true)));
    }

    private static Map<String, Object> statusOnly(Object s) { Map<String, Object> m = new HashMap<>(); m.put("status", s); return m; }

    @DeleteMapping("/api/projects/{pid}/issues/{iid}")
    Map<String, Object> deleteIssue(@PathVariable long pid, @PathVariable String iid, HttpServletRequest req) {
        hub.deleteIssue(user(req), pid, iid);
        return Map.of("ok", true);
    }
}
