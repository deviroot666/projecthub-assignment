package com.projecthub.llm;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.projecthub.ApiException;
import com.projecthub.HubService;
import com.projecthub.WebConfig;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 설계 에이전트 API(design-agent-spec §5). 기본 거부 인증 안에 있고, 챗봇(app.llm.enabled)과 설계(app.llm.design-enabled) 스위치가 둘 다 켜져야 열린다.
 * 검사 순서: 401 → Host(필터) → 꺼짐 503 → 본문 400 → 소유권 404 → design_busy 409 → (같은 입력 캐시 200) → 설계 한도 429 → 대기열·선제 차단 503.
 */
@RestController
public class DesignController {
    private final LlmGate gate;
    private final DesignService designs;
    private final ChatService chat;
    private final HandoffService handoff;
    private final HandoffResultService results;

    public DesignController(LlmGate gate, DesignService designs, ChatService chat, HandoffService handoff, HandoffResultService results) { this.gate = gate; this.designs = designs; this.chat = chat; this.handoff = handoff; this.results = results; }

    private static HubService.User user(HttpServletRequest req) { return (HubService.User) req.getAttribute(WebConfig.USER_ATTR); }

    @PostMapping("/api/projects/{pid}/designs")
    ResponseEntity<?> create(@PathVariable long pid, @RequestBody(required = false) Map<String, Object> body, HttpServletRequest req) {
        HubService.User u = user(req);
        gate.requireDesignEnabled();
        DesignService.Plan plan = designs.plan(u, pid, body);
        if (plan.cached() != null) {   // 같은 입력의 설계가 이미 있으면 모델을 부르지 않는다
            Map<String, Object> out = new LinkedHashMap<>(plan.cached());
            out.put("cached", true);
            return ResponseEntity.ok(Map.of("design", out, "warnings", Map.of()));
        }
        LlmGate.Ticket ticket = gate.admit(u.id(), LlmGate.Kind.DESIGN);
        long id;
        try { id = designs.begin(pid, plan); } catch (RuntimeException e) { gate.release(ticket); throw e; }
        String[] text = new String[1];
        ApiException[] err = new ApiException[1];
        try {
            chat.execute(plan.prepared(), ticket, u.id(), new ChatService.Sink() {
                @Override public void queued(int position) { }
                @Override public void meta(String rid, String mode) { }
                @Override public void delta(String t) { }
                @Override public void done(String t, String footer, boolean truncated, boolean suspected, boolean emergency, boolean refusal, List<Map<String, Object>> actions) { text[0] = t; }
                @Override public void error(String code, String message, Map<String, Object> details) {
                    int st = switch (code) { case "llm_timeout" -> 504; case "llm_bad_output" -> 502; case "internal_error" -> 500; default -> 503; };
                    err[0] = new ApiException(st, code, message);
                    if (details != null && details.get("retryAfterSec") instanceof Number n) err[0].retryAfter = n.longValue();
                }
            });
        } catch (RuntimeException e) { gate.release(ticket); designs.fail(id, "exec"); throw e; }
        if (err[0] != null) { designs.fail(id, err[0].code); throw err[0]; }
        Map<String, Object> view = designs.finish(u.id(), pid, id, plan, text[0]);
        Map<String, Object> warnings = new LinkedHashMap<>();
        Object w = view.remove("warnings");
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("design", view); res.put("warnings", w == null ? warnings : w);
        return ResponseEntity.status(HttpStatus.CREATED).body(res);
    }

    @GetMapping("/api/projects/{pid}/designs")
    Map<String, Object> list(@PathVariable long pid, HttpServletRequest req) {
        gate.requireDesignEnabled();
        return designs.list(user(req), pid);
    }

    @PostMapping("/api/projects/{pid}/designs/{id}/approve")
    Map<String, Object> approve(@PathVariable long pid, @PathVariable long id, @RequestBody Map<String, Object> body, HttpServletRequest req) {
        gate.requireDesignEnabled();
        return designs.approve(user(req), pid, id, body);
    }

    /** 승인된 설계 → PAAP Execution 작업 명세(Markdown). 설계 스위치를 따른다. AI 호출·한도·승인 소진·파일 쓰기 없음(D-89·D-90). extra: 사용자 덧붙임 완료 기준(줄바꿈으로 구분, 선택). */
    @GetMapping("/api/projects/{pid}/designs/{id}/handoff")
    Map<String, Object> handoff(@PathVariable long pid, @PathVariable long id, @RequestParam(name = "extra", required = false) String extra, HttpServletRequest req) {
        gate.requireDesignEnabled();
        return handoff.export(user(req), pid, id, extra);
    }

    /** 내보낸 기록(읽기만): 개수와 최근 10개(hash 앞 12자리·시각·지금 설계와 같은지). 설계 스위치를 따른다. */
    @GetMapping("/api/projects/{pid}/designs/{id}/handoffs")
    Map<String, Object> handoffs(@PathVariable long pid, @PathVariable long id, HttpServletRequest req) {
        gate.requireDesignEnabled();
        return handoff.history(user(req), pid, id);
    }

    /** F-6: 내보낸 명세의 결과 파일(paap-result.json)을 읽어 검증하고 조건이 맞으면 자동 반영한다. 모델·한도·승인 소진·파일 쓰기 없음. 설계 스위치를 따른다. */
    @PostMapping("/api/projects/{pid}/designs/{id}/handoffs/{hid}/sync")
    Map<String, Object> sync(@PathVariable long pid, @PathVariable long id, @PathVariable long hid, HttpServletRequest req) {
        gate.requireDesignEnabled();
        return results.sync(user(req), pid, id, hid);
    }

    @PostMapping("/api/projects/{pid}/designs/{id}/handoffs/{hid}/results/{rid}/confirm")
    Map<String, Object> confirmResult(@PathVariable long pid, @PathVariable long id, @PathVariable long hid, @PathVariable long rid, HttpServletRequest req) {
        gate.requireDesignEnabled();
        return results.confirm(user(req), pid, id, hid, rid);
    }

    @PostMapping("/api/projects/{pid}/designs/{id}/handoffs/{hid}/results/{rid}/undo")
    Map<String, Object> undoResult(@PathVariable long pid, @PathVariable long id, @PathVariable long hid, @PathVariable long rid, HttpServletRequest req) {
        gate.requireDesignEnabled();
        return results.undo(user(req), pid, id, hid, rid);
    }

    /** D-93: AI 자동 승인한 설계 되돌리기(approved → superseded). 만든 이슈는 지우지 않고 삭제 후보 id만 돌려준다. */
    @PostMapping("/api/projects/{pid}/designs/{id}/revoke")
    Map<String, Object> revoke(@PathVariable long pid, @PathVariable long id, HttpServletRequest req) {
        gate.requireDesignEnabled();
        return designs.revoke(user(req), pid, id);
    }

    @PostMapping("/api/projects/{pid}/designs/{id}/discard")
    ResponseEntity<?> discard(@PathVariable long pid, @PathVariable long id, HttpServletRequest req) {
        gate.requireDesignEnabled();
        designs.discard(user(req), pid, id);
        return ResponseEntity.noContent().build();
    }
}
