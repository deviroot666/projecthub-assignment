package com.projecthub.llm;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

import com.projecthub.ApiException;
import com.projecthub.HubService;
import com.projecthub.WebConfig;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 실행기 결과 읽기 API(executor-design §8): 파일 목록·한 파일 텍스트·zip·버림. 시작(POST)·진행(SSE)은 후속. 기본 거부 인증 안에 있고, 챗봇·실행기 스위치가 둘 다 켜져야 열린다.
 * 응답에는 내부 경로·stderr 를 담지 않는다. 남의 것·없는 것은 모두 404.
 */
@RestController
public class ExecController {
    private final LlmGate gate;
    private final ExecService exec;
    private final HubService hub;
    private final ExecRunner runner;
    private final tools.jackson.databind.ObjectMapper json;
    private final java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newCachedThreadPool(r -> { Thread t = new Thread(r, "exec-run"); t.setDaemon(true); return t; });

    public ExecController(LlmGate gate, ExecService exec, HubService hub, ExecRunner runner, tools.jackson.databind.ObjectMapper json) { this.gate = gate; this.exec = exec; this.hub = hub; this.runner = runner; this.json = json; }

    @jakarta.annotation.PreDestroy void stop() { pool.shutdownNow(); }

    /** 시작: 검증(JSON 오류 응답)을 통과하면 SSE 로 meta·progress·done·error 를 보낸다. 연결이 끊기면 실행을 계속하지 않고 취소한다. */
    @PostMapping("/api/projects/{pid}/exec")
    ResponseEntity<?> start(@PathVariable long pid, @RequestBody(required = false) Map<String, Object> body, HttpServletRequest req) {
        HubService.User u = (HubService.User) req.getAttribute(WebConfig.USER_ATTR);
        ExecRunner.Start s = runner.prepare(u, pid, body);
        org.springframework.web.servlet.mvc.method.annotation.SseEmitter em = new org.springframework.web.servlet.mvc.method.annotation.SseEmitter((long) 20 * 60_000L);
        java.util.concurrent.atomic.AtomicBoolean finished = new java.util.concurrent.atomic.AtomicBoolean(false);
        em.onTimeout(em::complete);
        Runnable gone = () -> { if (!finished.get()) runner.cancel(s.run().runId()); };   // 연결 끊김 → 취소
        em.onCompletion(gone);
        em.onError(t -> gone.run());
        try { pool.execute(() -> {
            ExecRunner.Events ev = new ExecRunner.Events() {
                private void send(String name, Object data) {
                    try { em.send(org.springframework.web.servlet.mvc.method.annotation.SseEmitter.event().name(name).data(json.writeValueAsString(data), MediaType.TEXT_PLAIN)); }
                    catch (java.io.IOException | IllegalStateException e) { runner.cancel(s.run().runId()); }
                }
                @Override public void meta(String runId) { send("meta", Map.of("runId", runId)); }
                @Override public void progress(int step, int of, int files) { send("progress", Map.of("step", step, "of", of, "files", files)); }
                @Override public void done(Map<String, Object> result) { send("done", result); }
                @Override public void error(String code, String message) { send("error", Map.of("code", code, "message", message)); }
            };
            try { runner.execute(s, ev); } finally { finished.set(true); em.complete(); }
        }); }
        catch (RuntimeException e) { finished.set(true); runner.abandon(s); throw e; }   // EX-6: 스레드를 못 띄우면 잠금·승인을 되돌린다
        return ResponseEntity.ok().contentType(new MediaType("text", "event-stream", java.nio.charset.StandardCharsets.UTF_8)).cacheControl(org.springframework.http.CacheControl.noStore()).header("X-Accel-Buffering", "no").body(em);
    }

    @GetMapping("/api/projects/{pid}/exec")
    Map<String, Object> list(@PathVariable long pid, HttpServletRequest req) {
        HubService.User u = (HubService.User) req.getAttribute(WebConfig.USER_ATTR);
        gate.requireExecEnabled();
        hub.getProject(u, pid);
        return Map.of("runs", runner.list(u.id(), pid));
    }

    @org.springframework.web.bind.annotation.PostMapping("/api/projects/{pid}/exec/{runId}/adopt")
    Map<String, Object> adopt(@PathVariable long pid, @PathVariable String runId, HttpServletRequest req) {
        run(req, pid, runId);
        HubService.User u = (HubService.User) req.getAttribute(WebConfig.USER_ATTR);
        if (!runner.adopt(u.id(), runId)) throw new ApiException(409, "exec_not_reviewable", "끝난 결과만 채택할 수 있어요.");
        return Map.of("runId", runId, "status", "adopted");
    }

    /** G3 결과 리뷰 한 건: 상태·정지 이유·호출·파일 수와 파일 목록(내용은 files/content 로). 배포·다음 단계 API 는 없다. */
    @GetMapping("/api/projects/{pid}/exec/{runId}")
    Map<String, Object> detail(@PathVariable long pid, @PathVariable String runId, HttpServletRequest req) {
        ExecStore.Run r = run(req, pid, runId);
        HubService.User u = (HubService.User) req.getAttribute(WebConfig.USER_ATTR);
        Map<String, Object> d = runner.detail(u.id(), pid, runId);
        if (d == null) throw ApiException.notFound("실행 결과를 찾을 수 없어요.");
        Map<String, Object> out = new LinkedHashMap<>(d);
        boolean reviewable = Set.of("done", "partial", "adopted").contains(String.valueOf(d.get("status")));
        out.put("reviewable", reviewable);
        out.put("previewEnabled", exec.previewOn());
        out.put("fileList", reviewable ? exec.store().readManifest(r) : java.util.List.of());
        out.put("notice", ExecStore.NOTICE); out.put("noticeSub", ExecStore.NOTICE_SUB);
        return out;
    }

    private ExecStore.Run run(HttpServletRequest req, long pid, String runId) {
        HubService.User u = (HubService.User) req.getAttribute(WebConfig.USER_ATTR);
        gate.requireExecEnabled();
        hub.getProject(u, pid);   // 소유 아니면 404
        ExecStore.Run r = exec.store().find(u.id(), pid, runId);
        if (r == null) throw ApiException.notFound("실행 결과를 찾을 수 없어요.");
        return r;
    }

    /**
     * 렌더링 미리보기(T-35, security/review-dev-preview.md): 목록의 파일을 한 문서로 합쳐 내려준다. iframe(sandbox="allow-scripts allow-forms", allow-same-origin 금지) 안에서만 쓴다.
     * 응답 CSP 는 헤더 하나(`sandbox`·`default-src 'none'`·`connect-src 'none'`·`form-action 'none'`…), `Sec-Fetch-Dest: iframe`·`Sec-Fetch-Site: same-origin` 이 아니면 403.
     * 끝난 결과(done·partial·adopted)만 열린다. 스위치 `app.llm.exec.preview` 기본 꺼짐.
     */
    @GetMapping("/api/projects/{pid}/exec/{runId}/preview")
    void preview(@PathVariable long pid, @PathVariable String runId, HttpServletRequest req, jakarta.servlet.http.HttpServletResponse res) throws java.io.IOException {
        ExecStore.Run r = run(req, pid, runId);   // 실행기 스위치 503·소유권 404·없음 404
        if (!exec.previewOn()) throw new ApiException(503, "llm_unavailable", Messages.of("llm_unavailable"));
        if (!"iframe".equalsIgnoreCase(req.getHeader("Sec-Fetch-Dest")) || !"same-origin".equalsIgnoreCase(req.getHeader("Sec-Fetch-Site")))
            throw new ApiException(403, "preview_forbidden", "미리보기는 화면 안의 상자에서만 열 수 있어요.");   // 헤더가 없으면(구형 브라우저) 거부: fail-closed
        HubService.User u = (HubService.User) req.getAttribute(WebConfig.USER_ATTR);
        Map<String, Object> d = runner.detail(u.id(), pid, runId);
        if (d == null) throw ApiException.notFound("실행 결과를 찾을 수 없어요.");
        if (!Set.of("done", "partial", "adopted").contains(String.valueOf(d.get("status")))) throw new ApiException(409, "exec_not_reviewable", "끝난 결과만 열 수 있어요.");
        String index = exec.store().read(r, "index.html");
        if (index == null) throw ApiException.notFound("index.html 이 없어요.");
        String doc = ExecPreview.merge(index, p -> exec.store().read(r, p));
        byte[] bytes = doc.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        if (bytes.length > ExecPreview.MAX_DOC_BYTES) throw new ApiException(413, "too_large", "파일이 너무 커서 미리볼 수 없어요.");
        // 전역 필터가 미리 넣은 DENY·frame-ancestors 'none' 을 이 경로만 setHeader 로 덮어쓴다(CSP 는 한 개만).
        res.setStatus(200);
        res.setContentType("text/html;charset=UTF-8");
        res.setHeader("Content-Security-Policy", "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; media-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'");
        res.setHeader("X-Frame-Options", "SAMEORIGIN");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Referrer-Policy", "no-referrer");
        res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), clipboard-read=(), clipboard-write=(), fullscreen=(), payment=(), usb=(), serial=(), bluetooth=(), display-capture=()");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
        res.setContentLength(bytes.length);
        res.getOutputStream().write(bytes);
        org.slf4j.LoggerFactory.getLogger(ExecController.class).info("exec preview runId={} bytes={}", runId, bytes.length);   // 내용·경로 없음
    }

    @GetMapping("/api/projects/{pid}/exec/{runId}/files")
    Map<String, Object> files(@PathVariable long pid, @PathVariable String runId, HttpServletRequest req) {
        ExecStore.Run r = run(req, pid, runId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("runId", runId); out.put("files", exec.store().readManifest(r)); out.put("notice", ExecStore.NOTICE); out.put("noticeSub", ExecStore.NOTICE_SUB);
        return out;
    }

    @GetMapping("/api/projects/{pid}/exec/{runId}/files/content")
    ResponseEntity<String> content(@PathVariable long pid, @PathVariable String runId, @RequestParam(required = false) String path, HttpServletRequest req) {
        ExecStore.Run r = run(req, pid, runId);
        String text = exec.store().read(r, path);   // 디코딩된 값이 목록의 원소와 정확히 같을 때만
        if (text == null) throw ApiException.notFound("파일을 찾을 수 없어요.");
        return ResponseEntity.ok().contentType(new MediaType("text", "plain", java.nio.charset.StandardCharsets.UTF_8)).header("X-Content-Type-Options", "nosniff").body(text);
    }

    @GetMapping("/api/projects/{pid}/exec/{runId}/archive")
    ResponseEntity<byte[]> archive(@PathVariable long pid, @PathVariable String runId, HttpServletRequest req) {
        ExecStore.Run r = run(req, pid, runId);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("application/zip")).header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"project-files.zip\"").body(exec.store().zip(r));   // 파일명은 서버가 고정
    }

    @DeleteMapping("/api/projects/{pid}/exec/{runId}")
    ResponseEntity<Void> discard(@PathVariable long pid, @PathVariable String runId, HttpServletRequest req) {
        ExecStore.Run r = run(req, pid, runId);
        if (runner.cancel(runId)) return ResponseEntity.accepted().build();   // 진행 중이면 취소(쓴 파일은 남는다), 버림은 끝난 뒤에
        exec.store().delete(r);
        runner.forget(runId);
        return ResponseEntity.noContent().build();
    }
}
