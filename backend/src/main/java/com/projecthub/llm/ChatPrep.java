package com.projecthub.llm;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import com.projecthub.ApiException;
import com.projecthub.HubService;
import com.projecthub.V;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import tools.jackson.databind.ObjectMapper;

/** 요청 본문 검증 → (소유권 확인 후) 컨텍스트 생성 → 정제 → 사용자 턴 조립. 화면이 보낸 것은 mode·message·history·assessment 뿐. */
@Component
public class ChatPrep {
    public static final List<String> MODES = List.of("planner", "camp-safety");
    static final int HISTORY_TOTAL_MAX = 6000;
    private static final Set<String> TOP = Set.of("mode", "message", "history", "assessment");
    private static final Set<String> TURN = Set.of("role", "text");
    private static final Set<String> ASSESS = Set.of("rules_version", "checked", "score", "final_grade", "overrides_hit");

    private final HubService hub;
    private final ObjectMapper json;
    private final String planner, camp, campRules;

    public ChatPrep(HubService hub, ObjectMapper json) throws IOException {
        this.hub = hub; this.json = json;
        this.planner = load("agent-prompts/planner.txt");
        this.camp = load("agent-prompts/camp-safety.txt");
        this.campRules = load("agent-prompts/camp-rules-v0.2.txt");
    }

    private static String load(String res) throws IOException {
        try (InputStream in = new ClassPathResource(res).getInputStream()) {
            String s = new String(in.readAllBytes(), StandardCharsets.UTF_8);
            if (s.getBytes(StandardCharsets.UTF_8).length > 8192) throw new IllegalStateException(res + " 가 8KB 를 넘음");
            return s;
        }
    }

    @SuppressWarnings("unchecked")
    public ChatService.Prepared prepare(HubService.User user, long pid, Map<String, Object> b) {
        V.noExtra(b, TOP);
        String mode = "planner";
        if (b.containsKey("mode")) {
            if (!(b.get("mode") instanceof String m) || !MODES.contains(m)) throw ApiException.bad("mode: planner, camp-safety 중 하나여야 해요.", "mode");
            mode = m;
        }
        String message = V.str(b.get("message"), "message", 1, 2000, true);
        List<Map<String, String>> hist = new ArrayList<>();
        Object h = b.get("history");
        if (h != null) {
            if (!(h instanceof List<?> hl)) throw ApiException.bad("history: 배열이어야 해요.", "history");
            if (hl.size() > 10) throw ApiException.bad("history: 10개 이하여야 해요.", "history");
            for (Object o : hl) {
                if (!(o instanceof Map<?, ?> t)) throw ApiException.bad("history: 각 항목은 객체여야 해요.", "history");
                V.noExtra((Map<String, Object>) t, TURN);
                Object role = t.get("role");
                if (!"user".equals(role) && !"agent".equals(role)) throw ApiException.bad("history.role: user 또는 agent 여야 해요.", "history");
                if ("camp-safety".equals(mode) && "agent".equals(role)) continue;   // T-17 B-2: 점검 설명에서는 화면이 보낸 agent 턴을 쓰지 않는다(이전 답변 위조 방지, R-15)
                Map<String, String> turn = new LinkedHashMap<>();
                turn.put("r", (String) role); turn.put("t", PromptKit.stripActionBlocks(V.str(t.get("text"), "history.text", 1, 2000, false)));
                hist.add(turn);
            }
        }
        boolean truncatedHistory = false;
        int histTotal = 0;
        for (var t : hist) histTotal += t.get("t").length();
        while (histTotal > HISTORY_TOTAL_MAX && !hist.isEmpty()) { histTotal -= hist.remove(0).get("t").length(); truncatedHistory = true; }   // B-4: 오래된 턴부터 버린다
        int ignoredIds = 0;
        Object a = b.get("assessment");
        CampRules.Assessment assess = null;
        if ("camp-safety".equals(mode)) {
            if (!(a instanceof Map<?, ?> am)) throw ApiException.bad("assessment: camp-safety 에서는 필수예요.", "assessment");
            V.noExtra((Map<String, Object>) am, ASSESS);
            if (!(am.get("checked") instanceof List<?> cl) || cl.size() > CampRules.SCORES.size()) throw ApiException.bad("assessment.checked: 규칙 ID 배열이어야 해요.", "assessment");
            List<String> checked = new ArrayList<>();
            for (Object c : cl) {
                if (c instanceof String s && CampRules.SCORES.containsKey(s)) { if (!checked.contains(s)) checked.add(s); }
                else ignoredIds++;   // 모르는 ID 는 버리고 개수만 알린다(B-4, 화면 버그 발견용)
            }
            assess = CampRules.compute(checked);   // 화면이 보낸 점수·등급은 쓰지 않고 서버가 다시 계산
        } else if (a != null) throw ApiException.bad("assessment: planner 에서는 보내지 않아요.", "assessment");

        // 소유권 확인(남의 것·없는 것은 404)은 컨텍스트 생성 전에 한다.
        Map<String, Object> project = hub.getProject(user, pid);
        List<Map<String, Object>> issueRows = "planner".equals(mode) ? hub.issues(user, pid, null) : List.of();
        String context = "planner".equals(mode) ? PromptKit.stripActionBlocks(buildContext(project, issueRows)) : null;
        String actionNonce = "planner".equals(mode) ? PromptKit.newActionNonce() : null;
        Map<String, Map<String, String>> board = "planner".equals(mode) ? boardOf(context, issueRows) : null;

        String nonce = PromptKit.newNonce();
        List<String> raw = new ArrayList<>();
        raw.add(message);
        for (var t : hist) raw.add(t.get("t"));
        if (context != null) raw.add(context);
        // B-13: 컨텍스트 조립 때 개행이 공백으로 바뀌므로, 줄 시작 패턴("시스템:" 등)은 평탄화 전 원문(이슈 제목·설명)에서도 검사한다.
        for (Map<String, Object> i : issueRows) { raw.add(String.valueOf(i.get("title"))); raw.add(String.valueOf(i.get("desc"))); }
        if (project != null) { raw.add(String.valueOf(project.get("name"))); raw.add(String.valueOf(project.get("desc"))); }
        List<String> susp = PromptKit.suspicion(raw);

        String sMsg = PromptKit.sanitize(message, nonce, "message");
        List<Map<String, String>> sHist = new ArrayList<>();
        for (var t : hist) {
            Map<String, String> turn = new LinkedHashMap<>();   // 키 순서 고정: r, t
            turn.put("r", t.get("r")); turn.put("t", PromptKit.sanitize(t.get("t"), nonce, "history"));
            sHist.add(turn);
        }
        List<PromptKit.Block> data = new ArrayList<>();
        String prompt, finalGrade = null;
        int score = 0;
        if ("planner".equals(mode)) {
            data.add(new PromptKit.Block("project_context", PromptKit.sanitize(context, nonce, "project")));
            prompt = planner.replace("{{NONCE}}", actionNonce);
        } else {
            data.add(new PromptKit.Block("rules", campRules));
            try { data.add(new PromptKit.Block("assessment", json.writeValueAsString(CampRules.toMap(assess)))); } catch (RuntimeException e) { throw new IllegalStateException(e); }
            prompt = camp; finalGrade = assess.finalGrade(); score = assess.score();
        }
        String stdin = PromptKit.assemble(json, nonce, data, sHist, sMsg);
        Set<String> urls = OutputGuard.urlsIn(sMsg, stdin);
        return new ChatService.Prepared(UUID.randomUUID().toString().replace("-", ""), pid, mode, prompt, stdin, urls, susp, finalGrade, score, message.length(), actionNonce, board, truncatedHistory, ignoredIds, hist.size(), histTotal);
    }

    /** 이번 요청 컨텍스트에 실제로 들어간 이슈만(프로젝트 pid 하나의 id 집합). 값은 지금 보드에서 읽은 제목·상태 등. */
    static Map<String, Map<String, String>> boardOf(String context, List<Map<String, Object>> issues) {
        Map<String, Map<String, String>> b = new LinkedHashMap<>();
        for (Map<String, Object> i : issues) {
            String id = String.valueOf(i.get("id"));
            if (!context.contains("- " + id + " ")) continue;
            Map<String, String> v = new LinkedHashMap<>();
            v.put("title", OutputGuard.scrubField(String.valueOf(i.get("title"))));
            v.put("status", String.valueOf(i.get("status"))); v.put("priority", String.valueOf(i.get("priority"))); v.put("type", String.valueOf(i.get("type")));
            b.put(id, v);
        }
        return b;
    }

    /** 프로젝트 컨텍스트(≤4000자). 이메일·이름·담당자·다른 프로젝트는 넣지 않는다. */
    @SuppressWarnings("unchecked")
    String buildContext(Map<String, Object> project, List<Map<String, Object>> issues) {
        StringBuilder s = new StringBuilder();
        Object prof = project.get("profile");
        Map<String, Object> p = prof instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
        s.append("프로젝트: ").append(project.get("name")).append(" (").append(project.get("key")).append(")   스프린트: ").append(p.getOrDefault("sprint", "")).append('\n');
        if (p.get("goals") instanceof List<?> g) { s.append("목표:\n"); for (Object o : g) s.append("- ").append(o).append('\n'); }
        if (p.get("requirements") instanceof List<?> r) {
            s.append("요구사항:\n");
            for (Object o : r) if (o instanceof List<?> q && q.size() >= 4) s.append("- ").append(q.get(0)).append(' ').append(q.get(1)).append(" [").append(q.get(2)).append('/').append(q.get(3)).append("]\n");
        }
        s.append("이슈 (최대 30건):\n");
        int n = 0;
        for (Map<String, Object> i : issues) {
            if (n++ >= 30) break;
            String d = String.valueOf(i.get("desc") == null ? "" : i.get("desc")).replace('\n', ' ');
            s.append("- ").append(i.get("id")).append(' ').append(i.get("title")).append(" [").append(i.get("status")).append('/').append(i.get("priority")).append("]  ")
                    .append(d.length() > 120 ? d.substring(0, 120) : d).append('\n');
        }
        return s.length() > 4000 ? s.substring(0, 4000) : s.toString();
    }
}
