package com.projecthub.llm;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.projecthub.ApiException;
import com.projecthub.HubService;
import com.projecthub.WebConfig;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * POST /api/proposals/generate: 뉴스 묶음으로 프로젝트 제안 1~3개(JSON 한 번, 스트리밍 없음). 기본 거부 인증 안에 있다.
 * 검사 순서: 401 → Host(필터) → 꺼짐 503 → 입력 400 → 뉴스 없음 409 no_news·새 묶음 없음 409 no_new_clusters → 제안 한도 429(사용자당 5회/일) → 대기열·선제 차단 503.
 */
@RestController
public class ProposalController {
    private final LlmGate gate;
    private final ProposalService proposals;
    private final ChatService chat;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    public ProposalController(LlmGate gate, ProposalService proposals, ChatService chat, org.springframework.jdbc.core.JdbcTemplate jdbc) { this.gate = gate; this.proposals = proposals; this.chat = chat; this.jdbc = jdbc; }

    @PostMapping("/api/proposals/generate")
    ResponseEntity<?> generate(@RequestBody(required = false) Map<String, Object> body, HttpServletRequest req) {
        HubService.User u = (HubService.User) req.getAttribute(WebConfig.USER_ATTR);
        gate.requireEnabled();
        ProposalService.Plan plan = proposals.plan(u.id(), body);
        LlmGate.Ticket ticket = gate.admit(u.id(), true);
        String[] text = new String[1];
        ApiException[] err = new ApiException[1];
        try {
            chat.execute(plan.prepared(), ticket, u.id(), new ChatService.Sink() {
                @Override public void queued(int position) { }
                @Override public void meta(String id, String mode) { }
                @Override public void delta(String t) { }
                @Override public void done(String t, String footer, boolean truncated, boolean suspected, boolean emergency, boolean refusal, List<Map<String, Object>> actions) { text[0] = t; }
                @Override public void error(String code, String message, Map<String, Object> details) {
                    int st = switch (code) { case "llm_timeout" -> 504; case "llm_bad_output" -> 502; case "internal_error" -> 500; default -> 503; };
                    err[0] = new ApiException(st, code, message);
                    if (details != null && details.get("retryAfterSec") instanceof Number n) err[0].retryAfter = n.longValue();
                }
            });
        } catch (RuntimeException e) { gate.release(ticket); throw e; }
        if (err[0] != null) throw err[0];
        Map<String, Object> res = new LinkedHashMap<>(proposals.validate(text[0], plan.nids(), plan.nidsOfCid(), new java.util.HashSet<>(jdbc.queryForList("SELECT proj_key FROM projects WHERE user_id=?", String.class, u.id()))));
        try { proposals.recordProposed(u.id(), res); }
        catch (RuntimeException e) { org.slf4j.LoggerFactory.getLogger(ProposalController.class).warn("recordProposed failed type={}", e.getClass().getSimpleName()); }   // 기록 실패가 이미 만든 응답을 막지 않는다(T-17 B-5)
        return ResponseEntity.ok(res);
    }

    /** 제안으로 프로젝트를 만들었을 때 화면이 알린다(반복 제안 방지용 기록). 본인 기록만 바뀐다. */
    @PostMapping("/api/proposals/created")
    ResponseEntity<?> created(@RequestBody Map<String, Object> body, HttpServletRequest req) {
        HubService.User u = (HubService.User) req.getAttribute(WebConfig.USER_ATTR);
        proposals.recordCreated(u.id(), body);
        return ResponseEntity.noContent().build();
    }
}
