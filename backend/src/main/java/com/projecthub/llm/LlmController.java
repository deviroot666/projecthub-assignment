package com.projecthub.llm;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import com.projecthub.ApiException;
import com.projecthub.ErrorHandler;
import com.projecthub.HubService;
import com.projecthub.WebConfig;

import jakarta.annotation.PreDestroy;
import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import tools.jackson.databind.ObjectMapper;

/** POST /api/projects/{pid}/chat (SSE 또는 JSON), GET /api/chat/status. 새 경로는 기본 거부 인증 안에 있다(공개 목록에 없음). */
@RestController
public class LlmController {
    private final LlmProps props;
    private final LlmGate gate;
    private final ChatPrep prep;
    private final ChatService chat;
    private final ObjectMapper json;
    private final ExecutorService pool = Executors.newCachedThreadPool(r -> { Thread t = new Thread(r, "llm-chat"); t.setDaemon(true); return t; });

    public LlmController(LlmProps props, LlmGate gate, ChatPrep prep, ChatService chat, ObjectMapper json) {
        this.props = props; this.gate = gate; this.prep = prep; this.chat = chat; this.json = json;
    }

    @PreDestroy void stop() { pool.shutdownNow(); }

    private static HubService.User user(HttpServletRequest req) { return (HubService.User) req.getAttribute(WebConfig.USER_ATTR); }

    @GetMapping("/api/chat/status")
    Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("available", gate.available());
        m.put("mode", ChatPrep.MODES);
        m.put("queue", gate.queueLength());
        m.put("limits", Map.of("messageMax", 2000, "historyMax", 10, "perDay", props.userDaily));
        m.put("notice", "AI 서비스로 전송돼요. 개인정보를 입력하지 마세요.");
        return m;
    }

    @PostMapping("/api/projects/{pid}/chat")
    ResponseEntity<?> chat(@PathVariable long pid, @RequestBody Map<String, Object> body, HttpServletRequest req) {
        HubService.User u = user(req);
        gate.requireEnabled();                                         // 검사 순서: 401 → Host(필터) → 꺼짐 503 → 검증 400 → 404 → 사용자 한도 429 → 대기열 503 → 선제 차단 503
        ChatService.Prepared p = prep.prepare(u, pid, body);          // 검증·소유권(404)·조립
        boolean sse0 = req.getHeader(HttpHeaders.ACCEPT) != null && req.getHeader(HttpHeaders.ACCEPT).contains("text/event-stream");
        if ("camp-safety".equals(p.mode()) && EmergencyDetector.matches(String.valueOf(body.get("message"))))
            return emergency(p, sse0);   // B-3: 모델 호출 없이 고정 안내, 한도 차감 없음
        LlmGate.Ticket ticket = gate.admit(u.id());                    // 켜짐·쿨다운·한도·제한·대기열 (HTTP 상태로 거절)
        boolean sse = req.getHeader(HttpHeaders.ACCEPT) != null && req.getHeader(HttpHeaders.ACCEPT).contains("text/event-stream");
        try {
            return sse ? stream(p, ticket, u.id()) : once(p, ticket, u.id());
        } catch (RuntimeException e) { gate.release(ticket); throw e; }
    }

    /** B-3: 위급 표현이 걸린 camp-safety 질문의 고정 응답(모델·한도 없음). 키워드 판별은 최선 노력이며 119 안내를 대체하지 않는다. */
    private ResponseEntity<?> emergency(ChatService.Prepared p, boolean sse) {
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("text", OutputGuard.EMERGENCY_LINE); d.put("footer", OutputGuard.CAMP_FOOTER); d.put("truncated", false); d.put("suspected", false);
        d.put("emergency", true); d.put("refusal", false); d.put("actions", List.of()); d.put("truncatedHistory", p.truncatedHistory()); d.put("ignoredIds", p.ignoredIds());
        if (!sse) {
            Map<String, Object> m = new LinkedHashMap<>(d);
            m.put("role", "agent");
            return ResponseEntity.ok(Map.of("message", m));
        }
        SseEmitter em = new SseEmitter(30_000L);
        try {
            em.send(SseEmitter.event().name("meta").data(json.writeValueAsString(Map.of("requestId", p.requestId(), "mode", p.mode())), MediaType.TEXT_PLAIN));
            em.send(SseEmitter.event().name("done").data(json.writeValueAsString(d), MediaType.TEXT_PLAIN));
            em.complete();
        } catch (IOException | IllegalStateException e) { em.completeWithError(e); }
        return ResponseEntity.ok().contentType(new MediaType("text", "event-stream", java.nio.charset.StandardCharsets.UTF_8)).cacheControl(CacheControl.noStore()).body(em);
    }

    private ResponseEntity<?> stream(ChatService.Prepared p, LlmGate.Ticket ticket, long userId) {
        SseEmitter em = new SseEmitter((props.totalTimeoutSec + props.queueWaitSec + 30) * 1000L);
        Thread[] worker = new Thread[1];
        java.util.concurrent.atomic.AtomicBoolean finished = new java.util.concurrent.atomic.AtomicBoolean(false);
        em.onTimeout(em::complete);
        pool.execute(() -> {
            worker[0] = Thread.currentThread();
            ChatService.Sink sink = new ChatService.Sink() {
                private void send(String ev, Object data) {
                    try { em.send(SseEmitter.event().name(ev).data(json.writeValueAsString(data), MediaType.TEXT_PLAIN)); }
                    catch (IOException | IllegalStateException e) { throw new ChatService.ClientGone(); }
                }
                @Override public void queued(int position) { send("queued", Map.of("position", position)); }
                @Override public void meta(String id, String mode) { send("meta", Map.of("requestId", id, "mode", mode)); }
                @Override public void delta(String text) { send("delta", Map.of("text", text)); }
                private boolean nTrunc; private int nIgnored;
                @Override public void notes(boolean truncatedHistory, int ignoredIds) { nTrunc = truncatedHistory; nIgnored = ignoredIds; }
                @Override public void done(String text, String footer, boolean truncated, boolean suspected, boolean emergency, boolean refusal, List<Map<String, Object>> actions) {
                    Map<String, Object> d = new LinkedHashMap<>();
                    d.put("truncatedHistory", nTrunc); d.put("ignoredIds", nIgnored);
                    d.put("text", text); d.put("footer", footer); d.put("truncated", truncated); d.put("suspected", suspected); d.put("emergency", emergency); d.put("refusal", refusal); d.put("actions", actions);
                    send("done", d);
                }
                @Override public void error(String code, String message, Map<String, Object> details) { send("error", errBody(code, message, details)); }
                /** 모델이 말이 없는 동안에도 2초마다 주석 줄을 보내 끊김을 알아챈다(보내기에 실패하면 ClientGone → 프로세스 종료·슬롯 반환). */
                @Override public void heartbeat() {
                    try { em.send(SseEmitter.event().comment("hb")); }
                    catch (IOException | IllegalStateException e) { throw new ChatService.ClientGone(); }
                }
            };
            try { chat.execute(p, ticket, userId, sink); } finally { finished.set(true); em.complete(); }
        });
        // 클라이언트가 끊거나 연결 오류가 나면 작업 스레드를 깨운다(대기 중이어도 InterruptedException → 프로세스 정리).
        Runnable wake = () -> { Thread w = worker[0]; if (!finished.get() && w != null) w.interrupt(); };
        em.onCompletion(wake);
        em.onError(t -> wake.run());
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "event-stream", java.nio.charset.StandardCharsets.UTF_8))
                .cacheControl(CacheControl.noStore())
                .header("X-Accel-Buffering", "no")
                .body(em);
    }

    private static Map<String, Object> errBody(String code, String message, Map<String, Object> details) {
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("code", code); e.put("message", message);
        if (details != null) e.put("details", details);
        return Map.of("error", e);
    }

    /** JSON 폴백: 끝까지 기다렸다가 한 번에 응답. */
    @SuppressWarnings("unchecked")
    private ResponseEntity<?> once(ChatService.Prepared p, LlmGate.Ticket ticket, long userId) {
        String[] out = new String[3];
        boolean[] flags = new boolean[3];
        ApiException[] err = new ApiException[1];
        List<Map<String, Object>>[] acts = new List[1];
        Object[] notes = {false, 0};
        chat.execute(p, ticket, userId, new ChatService.Sink() {
            @Override public void queued(int position) { }
            @Override public void meta(String id, String mode) { }
            @Override public void delta(String text) { }
            @Override public void notes(boolean truncatedHistory, int ignoredIds) { notes[0] = truncatedHistory; notes[1] = ignoredIds; }
            @Override public void done(String text, String footer, boolean truncated, boolean suspected, boolean emergency, boolean refusal, List<Map<String, Object>> actions) { acts[0] = actions; out[0] = text; out[1] = footer; flags[0] = truncated; flags[1] = emergency; flags[2] = refusal; }
            @Override public void error(String code, String message, Map<String, Object> details) {
                int st = switch (code) { case "llm_timeout" -> 504; case "llm_bad_output" -> 502; case "internal_error" -> 500; default -> 503; };
                err[0] = new ApiException(st, code, message);
                if (details != null && details.get("retryAfterSec") instanceof Number n) err[0].retryAfter = n.longValue();
            }
        });
        if (err[0] != null) throw err[0];
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("role", "agent"); m.put("text", out[0]); m.put("footer", out[1]); m.put("truncated", flags[0]); m.put("emergency", flags[1]); m.put("refusal", flags[2]); m.put("actions", acts[0] == null ? List.of() : acts[0]); m.put("truncatedHistory", notes[0]); m.put("ignoredIds", notes[1]);
        return ResponseEntity.ok(Map.of("message", m));
    }
}
