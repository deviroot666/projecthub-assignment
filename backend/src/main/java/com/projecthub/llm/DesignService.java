package com.projecthub.llm;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import com.projecthub.ApiException;
import com.projecthub.HubService;
import com.projecthub.V;
import com.projecthub.news.NewsText;

import jakarta.annotation.PostConstruct;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 설계 에이전트(design-agent-spec, prompts §13, security F-1~F-7·B-7~B-12). 모델은 서버 상태를 바꾸지 못한다:
 * 서버가 입력을 DB 에서 만들고, 출력을 검증·정규화해 draft 로 저장하며, 사용자가 본문 해시(contentHash)와 프로젝트 key 로 승인해야만 이슈가 추가된다(G2).
 * 승인 전에는 개발 단계 입력({@link #executorInput})이 만들어지지 않는다. 로그에는 id·개수·사유만 남기고 프롬프트·설계 본문은 남기지 않는다.
 */
@Component
public class DesignService {
    private static final Logger log = LoggerFactory.getLogger(DesignService.class);
    static final String SCHEMA_VERSION = "1";
    static final int INPUT_MAX = 8000, NOTE_MAX = 300, GENERATING_STALE_SEC = 150;

    private final JdbcTemplate jdbc;
    private final HubService hub;
    private final ObjectMapper json;
    private final LlmProps props;
    private final TransactionTemplate tx;
    private final String systemPrompt, promptVersion;
    /** 시험 전용: 승인 중 N 번째 이슈 추가 뒤 예외를 던져 전체 롤백을 확인한다(-1 = 끔). */
    volatile int failAfterIssuesForTest = -1;

    public DesignService(JdbcTemplate jdbc, HubService hub, ObjectMapper json, LlmProps props, TransactionTemplate tx) throws Exception {
        this.jdbc = jdbc; this.hub = hub; this.json = json; this.props = props; this.tx = tx;
        String full = PaapRules.compose(PaapRules.load("agent-prompts/design.txt"), PaapRules.load("agent-prompts/design-paap-envelope.txt"), PaapRules.load(PaapRules.RESOURCE));
        this.systemPrompt = full;   // design.txt + 봉투 + PAAP Planning 규칙 구획(방식 A 1'-b)
        this.promptVersion = sha(full).substring(0, 12);   // 규칙이 바뀌면 입력 해시도 달라진다(B-12)
    }

    /** 승인된 최신 설계의 (id, consumed). 없으면 null. */
    public long[] approvedState(HubService.User u, long pid) {
        hub.getProject(u, pid);
        var r = jdbc.query("SELECT id, consumed FROM project_designs WHERE project_id=? AND status='approved' ORDER BY id DESC LIMIT 1", (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2)}, pid);
        return r.isEmpty() ? null : r.get(0);
    }

    /** 승인 소진(원자적, K-1 ②·XC-13): 한 번만 1 을 돌려준다. 같은 설계로 동시 두 요청이 와도 하나만 성공한다. */
    public boolean consume(long designId) { return jdbc.update("UPDATE project_designs SET consumed=1 WHERE id=? AND status='approved' AND consumed=0", designId) == 1; }

    /** 시작 준비가 중간에 실패했을 때 승인 소진을 되돌린다(EX-6). */
    public void unconsume(long designId) { jdbc.update("UPDATE project_designs SET consumed=0 WHERE id=? AND status='approved' AND consumed=1", designId); }

    /** 기동 시 고아 generating 정리(B-11): 서버가 죽으면서 남은 행이 design_busy 를 영구 잠그지 않게 한다. */
    @PostConstruct
    void cleanOrphans() { jdbc.update("UPDATE project_designs SET status='failed' WHERE status='generating'"); }

    static String sha(byte[] b) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(b)); } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
    static String sha(String s) { return sha(s.getBytes(StandardCharsets.UTF_8)); }
    private static String now() { return NewsText.ISO_KST.format(OffsetDateTime.now(ZoneOffset.ofHours(9))); }

    /* ───────── 생성 준비 ───────── */

    public record Plan(ChatService.Prepared prepared, Set<String> inputIds, String inputHash, int inIssues, boolean truncatedInput, Map<String, Object> cached, int excluded) {}

    /** 요청 검증 → 소유권(404) → design_busy(409) → 입력 구성 → 같은 입력의 draft·approved 가 있으면 cached 로 돌려줌(모델 호출·한도 차감 없음). */
    public Plan plan(HubService.User u, long pid, Map<String, Object> body) {
        String note = "";
        if (body != null && !body.isEmpty()) {
            V.noExtra(body, Set.of("note"));
            note = body.get("note") == null ? "" : OutputGuard.mask(V.str(body.get("note"), "note", 0, NOTE_MAX, true));   // 이메일·경로 마스킹(D-7)
            if (!note.isEmpty() && DesignValidator.suspicious(note)) throw ApiException.bad("note: 허용되지 않는 표현이 있어요.", "note");
        }
        Map<String, Object> project = hub.getProject(u, pid);   // 남의 것·없는 것은 404
        jdbc.update("UPDATE project_designs SET status='failed' WHERE project_id=? AND status='generating' AND created_at < ?", pid,
                NewsText.ISO_KST.format(OffsetDateTime.now(ZoneOffset.ofHours(9)).minusSeconds(GENERATING_STALE_SEC)));
        if (jdbc.queryForObject("SELECT COUNT(*) FROM project_designs WHERE project_id=? AND status='generating'", Integer.class, pid) > 0)
            throw new ApiException(409, "design_busy", "이미 설계를 만드는 중이에요. 끝난 뒤에 다시 눌러 주세요.");

        // 입력은 DB 에서 서버가 만든다(화면이 준 본문은 note 뿐).
        String name = clean(project.get("name"), 60), key = String.valueOf(project.get("key"));
        String goal = "";
        if (project.get("profile") instanceof Map<?, ?> prof && prof.get("goals") instanceof List<?> g) {
            List<String> gs = new ArrayList<>();
            for (Object o : g) gs.add(String.valueOf(o));
            goal = clean(String.join("; ", gs), 300);
        }
        List<Map<String, Object>> rows = hub.issues(u, pid, null);
        List<Map<String, Object>> issues = new ArrayList<>();
        Set<String> ids = new HashSet<>();
        int suspected = 0;
        for (Map<String, Object> r : rows) {
            if (issues.size() >= 30) break;
            String title = String.valueOf(r.get("title")), desc = String.valueOf(r.get("desc") == null ? "" : r.get("desc")).replace('\n', ' ');
            if (DesignValidator.suspicious(title) || DesignValidator.suspicious(desc)) { suspected++; continue; }   // 그 이슈만 제외(D8)
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.get("id")); m.put("title", clean(title, 120)); m.put("type", r.get("type")); m.put("priority", r.get("priority")); m.put("status", r.get("status"));
            m.put("desc", clean(desc, 200));
            issues.add(m); ids.add(String.valueOf(r.get("id")));
        }
        if (suspected > 0) log.warn("design input suspected issues={} projectId={}", suspected, pid);
        boolean truncated = false;
        int descMax = 200;
        String data = inputJson(name, key, goal, issues, note);
        while (data.length() > INPUT_MAX && descMax > 0) {   // 초과하면 desc 부터 줄이고, 그래도 넘으면 이슈 수를 줄인다
            descMax = descMax > 100 ? 100 : 0; truncated = true;
            for (Map<String, Object> m : issues) { String d = String.valueOf(m.get("desc")); m.put("desc", d.length() > descMax ? d.substring(0, descMax) : d); }
            data = inputJson(name, key, goal, issues, note);
        }
        while (data.length() > INPUT_MAX && !issues.isEmpty()) { ids.remove(String.valueOf(issues.remove(issues.size() - 1).get("id"))); truncated = true; data = inputJson(name, key, goal, issues, note); }
        String inputHash = sha(promptVersion + "|" + props.model + "|" + SCHEMA_VERSION + "|" + data);   // 프롬프트·모델·스키마 버전 포함(B-12)
        List<Map<String, Object>> hit = jdbc.query("SELECT id FROM project_designs WHERE project_id=? AND input_hash=? AND status IN ('draft','approved') ORDER BY id DESC",   // 같은 프로젝트 안에서만
                (rs, i) -> Map.<String, Object>of("id", rs.getLong(1)), pid, inputHash);
        if (!hit.isEmpty()) return new Plan(null, ids, inputHash, issues.size(), truncated, view(pid, (Long) hit.get(0).get("id")), suspected);
        String nonce = PromptKit.newNonce();
        String stdin = "<<<DATA name=project nonce=" + nonce + ">>>\n" + data + "\n<<<END_DATA nonce=" + nonce + ">>>\n\n위 프로젝트의 설계를 JSON으로 만들어 줘.\n";
        var p = new ChatService.Prepared(UUID.randomUUID().toString().replace("-", ""), pid, "design", systemPrompt, stdin, Set.of(), List.of(), null, 0, stdin.length());
        return new Plan(p, ids, inputHash, issues.size(), truncated, null, suspected);
    }

    private String clean(Object raw, int max) {
        String s = raw == null ? "" : OutputGuard.scrubField(String.valueOf(raw));
        if (DesignValidator.suspicious(s)) return "";
        return s.length() > max ? s.substring(0, max) : s;
    }

    private String inputJson(String name, String key, String goal, List<Map<String, Object>> issues, String note) {
        Map<String, Object> pr = new LinkedHashMap<>();
        pr.put("name", name); pr.put("key", key); pr.put("goal", goal);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("project", pr); m.put("issues", issues); m.put("note", note);
        try { return json.writeValueAsString(m); } catch (RuntimeException e) { throw new IllegalStateException(e); }
    }

    /* ───────── 생성 기록 ───────── */

    public long begin(long pid, Plan plan) {
        int version = jdbc.queryForObject("SELECT COALESCE(MAX(version),0)+1 FROM project_designs WHERE project_id=?", Integer.class, pid);
        jdbc.update("INSERT INTO project_designs (project_id, version, status, input_hash, prompt_version, schema_version, created_at) VALUES (?,?,?,?,?,?,?)",
                pid, version, "generating", plan.inputHash(), promptVersion, SCHEMA_VERSION, now());
        return jdbc.queryForObject("SELECT MAX(id) FROM project_designs WHERE project_id=? AND status='generating'", Long.class, pid);
    }

    public void fail(long id, String reason) {
        jdbc.update("UPDATE project_designs SET status='failed' WHERE id=?", id);
        log.info("design failed designId={} reason={}", id, reason);
    }

    /** 모델 출력 → 검증·정규화 → draft 저장. 형식이 틀리면 llm_bad_output(행은 failed). */
    public Map<String, Object> finish(long userId, long pid, long id, Plan plan, String text) {
        try {
            String t = text == null ? "" : text.strip();
            if (!t.startsWith("{") || t.getBytes(StandardCharsets.UTF_8).length > 24 * 1024) throw DesignValidator.bad();   // 코드펜스·앞뒤 설명 거부(D9)
            JsonNode root;
            try { root = json.readTree(t); } catch (RuntimeException e) { throw DesignValidator.bad(); }
            DesignValidator.Result r = DesignValidator.validate(root, plan.inputIds());
            String canonical = canonical(r.design());
            String hash = sha(canonical);
            tx.executeWithoutResult(s -> {
                jdbc.update("UPDATE project_designs SET status='discarded' WHERE project_id=? AND status='draft'", pid);
                if (jdbc.update("UPDATE project_designs SET status='draft', content=?, content_hash=? WHERE id=? AND status='generating'", canonical, hash, id) != 1)
                    throw new ApiException(409, "design_state", "이 설계 요청은 이미 정리되었어요. 다시 만들어 주세요.");   // 청소로 failed 가 된 행을 되살리지 않는다(D-6)
            });
            log.info("design done designId={} projectId={} userId={} inIssues={} outIssues={} warnings={}", id, pid, userId, plan.inIssues(), ((List<?>) r.design().get("issues")).size(), r.warnings());
            Map<String, Object> out = view(pid, id);
            Map<String, Object> w = new LinkedHashMap<>(r.warnings());
            w.put("excludedIssues", plan.excluded());   // 의심 표현 때문에 입력에서 빠진 기존 이슈 수(D-2)
            out.put("warnings", w);
            if (plan.truncatedInput()) out.put("truncatedInput", true);
            return out;
        } catch (ApiException e) { fail(id, e.code); throw e; }
        catch (RuntimeException e) { fail(id, "internal"); throw e; }
    }

    String canonical(Map<String, Object> design) {
        try { return json.writeValueAsString(design); } catch (RuntimeException e) { throw new IllegalStateException(e); }
    }

    /* ───────── 조회 ───────── */

    /** 한 설계의 응답용 보기(본문 포함). 같은 프로젝트의 것만. */
    @SuppressWarnings("unchecked")
    Map<String, Object> view(long pid, long id) {
        var rows = jdbc.query("SELECT id, version, status, content, content_hash, created_at, approved_at, approved_by FROM project_designs WHERE id=? AND project_id=?", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong(1)); m.put("version", rs.getInt(2)); m.put("status", rs.getString(3));
            String c = rs.getString(4);
            if (c != null) { try { m.put("design", json.readValue(c, Map.class)); } catch (RuntimeException e) { m.put("design", null); } }
            m.put("contentHash", rs.getString(5)); m.put("createdAt", rs.getString(6)); m.put("approvedAt", rs.getString(7)); m.put("approvedBy", rs.getString(8));
            return m;
        }, id, pid);
        if (rows.isEmpty()) throw ApiException.notFound("설계를 찾을 수 없어요.");
        return rows.get(0);
    }

    public Map<String, Object> list(HubService.User u, long pid) {
        hub.getProject(u, pid);
        List<Map<String, Object>> all = jdbc.query("SELECT id, version, status, created_at FROM project_designs WHERE project_id=? AND status <> 'generating' AND status <> 'failed' ORDER BY id DESC", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong(1)); m.put("version", rs.getInt(2)); m.put("status", rs.getString(3)); m.put("createdAt", rs.getString(4));
            return m;
        }, pid);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("designs", all);
        out.put("approved", latest(pid, "approved"));
        out.put("draft", latest(pid, "draft"));
        return out;
    }

    private Map<String, Object> latest(long pid, String status) {
        List<Long> ids = jdbc.queryForList("SELECT id FROM project_designs WHERE project_id=? AND status=? ORDER BY id DESC LIMIT 1", Long.class, pid, status);
        return ids.isEmpty() ? null : view(pid, ids.get(0));
    }

    /* ───────── 버림·승인(G2) ───────── */

    public void discard(HubService.User u, long pid, long id) {
        hub.getProject(u, pid);
        String st = status(pid, id);
        if (!"draft".equals(st)) throw new ApiException(409, "design_state", "초안만 버릴 수 있어요.");
        if (jdbc.update("UPDATE project_designs SET status='discarded' WHERE id=? AND project_id=? AND status='draft'", id, pid) != 1)
            throw new ApiException(409, "design_state", "초안만 버릴 수 있어요.");
    }

    /**
     * D-93 되돌리기: AI 자동 승인(approved_by='afk')된 설계만 approved → superseded. 승인 때 새로 만든 이슈는 지우지 않고
     * design_issue_links(kind=new)로 찾은 "삭제 후보" 목록만 돌려준다(사람이 보드에서 지운다).
     */
    public Map<String, Object> revoke(HubService.User u, long pid, long id) {
        hub.getProject(u, pid);
        String st = status(pid, id);
        if (!"approved".equals(st)) throw new ApiException(409, "design_state", "승인된 설계만 되돌릴 수 있어요.");
        List<String> by = jdbc.queryForList("SELECT approved_by FROM project_designs WHERE id=? AND project_id=?", String.class, id, pid);
        if (by.isEmpty() || !"afk".equals(by.get(0))) throw new ApiException(409, "design_not_auto", "AI 자동 승인한 설계만 여기서 되돌릴 수 있어요.");
        if (jdbc.update("UPDATE project_designs SET status='superseded' WHERE id=? AND project_id=? AND status='approved' AND approved_by='afk'", id, pid) != 1)
            throw new ApiException(409, "design_state", "승인된 설계만 되돌릴 수 있어요.");
        List<String> issueIds = jdbc.queryForList("SELECT CAST(issue_id AS VARCHAR) FROM design_issue_links WHERE design_id=? AND kind='new' ORDER BY issue_id", String.class, id);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("design", view(pid, id)); out.put("deleteCandidates", issueIds);
        return out;
    }

    private String status(long pid, long id) {
        List<String> s = jdbc.queryForList("SELECT status FROM project_designs WHERE id=? AND project_id=?", String.class, id, pid);
        if (s.isEmpty()) throw ApiException.notFound("설계를 찾을 수 없어요.");   // 남의 프로젝트의 설계 id 도 똑같이 404
        return s.get(0);
    }

    /**
     * 승인. 본문 {confirmKey, contentHash} 정확 일치. confirmKey 는 오클릭 방지일 뿐 보안 수단이 아니며 오류 응답에 key 값을 넣지 않는다(B-10).
     * 상태 전이(draft→approved, 본문 해시 일치 조건)와 이슈 추가는 한 트랜잭션: 일부만 반영되는 일은 없다(B-8).
     */
    public Map<String, Object> approve(HubService.User u, long pid, long id, Map<String, Object> body) {
        V.noExtra(body, Set.of("confirmKey", "contentHash", "auto"));
        if (body.containsKey("auto") && !(body.get("auto") instanceof Boolean)) throw ApiException.bad("auto: true 또는 false여야 해요.", "auto");
        final String by = Boolean.TRUE.equals(body.get("auto")) ? "afk" : "user";   // D-93: AI 자동 승인 표시
        Map<String, Object> project = hub.getProject(u, pid);
        String st = status(pid, id);
        if (!(body.get("confirmKey") instanceof String ck) || !ck.equals(String.valueOf(project.get("key")))) throw ApiException.bad("확인 문구가 맞지 않아요.", "confirmKey");
        if (!(body.get("contentHash") instanceof String ch) || ch.length() != 64) throw ApiException.bad("contentHash: 설계를 다시 불러온 뒤 보내 주세요.", "contentHash");
        if (!"draft".equals(st)) throw new ApiException(409, "design_state", "초안만 승인할 수 있어요.");
        return tx.execute(s -> {
            int n = jdbc.update("UPDATE project_designs SET status='approved', approved_at=?, approved_by=? WHERE id=? AND project_id=? AND status='draft' AND content_hash=?", now(), by, id, pid, ch);
            if (n != 1) throw new ApiException(409, "design_changed", "설계가 바뀌었어요. 다시 불러온 뒤 확인해 주세요.");
            jdbc.update("UPDATE project_designs SET status='superseded' WHERE project_id=? AND status='approved' AND id <> ?", pid, id);
            Map<String, Object> view = view(pid, id);
            @SuppressWarnings("unchecked") List<Map<String, Object>> issues = (List<Map<String, Object>>) ((Map<String, Object>) view.get("design")).get("issues");
            Set<String> titles = new HashSet<>();
            Map<String, Long> titleToId = new HashMap<>();   // F-6: 제목이 같아 건너뛴 설계 이슈를 그 보드 이슈에 연결(kind=title, 자동 적용 대상 아님)
            for (Map<String, Object> r : hub.issues(u, pid, null)) titles.add(String.valueOf(r.get("title")).strip());
            for (Map<String, Object> r : jdbc.queryForList("SELECT id, title FROM issues WHERE project_id=? ORDER BY sort_pos", pid)) titleToId.putIfAbsent(String.valueOf(r.get("TITLE")).strip(), ((Number) r.get("ID")).longValue());
            int added = 0, skipped = 0;
            List<Map<String, Object>> existing = new ArrayList<>();
            for (Map<String, Object> i : issues) {
                if (i.get("existing_id") != null) {
                    existing.add(Map.of("ref", i.get("ref"), "existingId", i.get("existing_id"), "desc", i.get("desc")));   // 기존 이슈는 모델이 바꾸지 않는다
                    linkExisting(pid, id, String.valueOf(i.get("ref")), String.valueOf(i.get("existing_id")));
                    continue;
                }
                if (added >= 15) break;
                if (!titles.add(String.valueOf(i.get("title")).strip())) {
                    skipped++;
                    Long tid = titleToId.get(String.valueOf(i.get("title")).strip());
                    if (tid != null) jdbc.update("INSERT INTO design_issue_links (design_id, ref, issue_id, kind) VALUES (?,?,?,'title') ON DUPLICATE KEY UPDATE issue_id=VALUES(issue_id), kind=VALUES(kind)", id, String.valueOf(i.get("ref")), tid);
                    continue;
                }
                Map<String, Object> f = new LinkedHashMap<>();
                f.put("title", i.get("title")); f.put("type", i.get("type")); f.put("priority", i.get("priority")); f.put("desc", i.get("desc"));
                Map<String, Object> made = hub.createIssue(u, pid, V.issueFields(f, false));   // 일반 이슈 생성 검증기를 그대로(우회 경로 없음)
                linkNew(pid, id, String.valueOf(i.get("ref")), String.valueOf(made.get("id")));
                added++;
                if (failAfterIssuesForTest >= 0 && added > failAfterIssuesForTest) throw new IllegalStateException("test failure");
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("design", view(pid, id)); out.put("added", added); out.put("skipped", skipped); out.put("existing", existing);
            return out;
        });
    }

    /** F-6(H2): 이 승인에서 새로 만든 이슈만 kind=new 로 기록한다. issueKey 는 "KEY-번호". 못 찾으면 기록하지 않는다(자동 적용 제외). */
    private void linkNew(long pid, long designId, String ref, String issueKey) {
        Long iid = issueDbId(pid, issueKey);
        if (iid != null) jdbc.update("INSERT INTO design_issue_links (design_id, ref, issue_id, kind) VALUES (?,?,?,'new') ON DUPLICATE KEY UPDATE issue_id=VALUES(issue_id), kind=VALUES(kind)", designId, ref, iid);
    }

    private void linkExisting(long pid, long designId, String ref, String issueKey) {
        Long iid = issueDbId(pid, issueKey);
        if (iid != null) jdbc.update("INSERT INTO design_issue_links (design_id, ref, issue_id, kind) VALUES (?,?,?,'existing') ON DUPLICATE KEY UPDATE issue_id=VALUES(issue_id), kind=VALUES(kind)", designId, ref, iid);
    }

    private Long issueDbId(long pid, String issueKey) {
        int dash = issueKey.lastIndexOf('-');
        if (dash < 0) return null;
        try {
            List<Long> r = jdbc.queryForList("SELECT id FROM issues WHERE project_id=? AND num=?", Long.class, pid, Integer.parseInt(issueKey.substring(dash + 1)));
            return r.isEmpty() ? null : r.get(0);
        } catch (NumberFormatException e) { return null; }
    }

    /* ───────── 개발 단계 입력(G2 게이트, B-9) ───────── */

    /**
     * 승인된 설계만 개발 단계 입력이 될 수 있다. 저장본의 해시를 다시 계산해 바뀌었으면 거부하고(D21), 문자열은 다시 정제한다:
     * 지시문·구분자 모양이 있는 항목, 규칙에 어긋나는 경로, 없는 depends_on 대상은 그 항목만 제외하고 개수만 로그에 남긴다. 배포 표시가 붙은 이슈는 제외한다.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> executorInput(HubService.User u, long pid) { return refined(u, pid).out(); }

    /** 재정제 결과 + 내보내기(handoff)가 쓰는 부가 정보: 이슈 ref, 원본 설계 본문, 제외 사유별 개수(의심 표현·경로·배포). */
    record Refined(long designId, String contentHash, Map<String, Object> out, List<String> issueRefs, Map<String, Object> design, int suspected, int path, int deploy) {}

    @SuppressWarnings("unchecked")
    Refined refined(HubService.User u, long pid) {
        hub.getProject(u, pid);
        Map<String, Object> view;
        try { view = latest(pid, "approved"); } catch (ApiException e) { view = null; }
        if (view == null) throw new ApiException(409, "design_required", "승인된 설계가 있어야 개발 단계로 갈 수 있어요.");
        Map<String, Object> d = (Map<String, Object>) view.get("design");
        String stored = jdbc.queryForObject("SELECT content FROM project_designs WHERE id=?", String.class, view.get("id"));
        if (stored == null || !sha(stored).equals(view.get("contentHash"))) throw new ApiException(409, "design_changed", "승인된 설계가 바뀐 흔적이 있어 쓸 수 없어요.");
        int dropped = 0, nSusp = 0, nPath = 0, nDeploy = 0;
        List<Map<String, Object>> modules = new ArrayList<>();
        for (Map<String, Object> m : (List<Map<String, Object>>) d.get("modules")) {
            boolean text = !susp(m.get("name")) && !susp(m.get("purpose")), paths = true;
            for (Object f : (List<?>) m.get("files")) paths &= PathRules.valid(String.valueOf(f), String.valueOf(d.get("stack")));
            if (text && paths) modules.add(lm("name", m.get("name"), "purpose", m.get("purpose"), "files", m.get("files"))); else { dropped++; if (!text) nSusp++; else nPath++; }
        }
        List<Map<String, Object>> docs = new ArrayList<>();
        for (Map<String, Object> m : (List<Map<String, Object>>) d.get("docs")) {
            boolean paths = PathRules.validDoc(String.valueOf(m.get("path"))), text = !susp(m.get("title"));
            for (Object s : (List<?>) m.get("sections")) text &= !susp(s);
            if (text && paths) docs.add(lm("path", m.get("path"), "title", m.get("title"), "sections", m.get("sections"))); else { dropped++; if (!text) nSusp++; else nPath++; }
        }
        List<Map<String, Object>> issues = new ArrayList<>();
        List<String> refs = new ArrayList<>();
        Set<String> kept = new HashSet<>();
        for (Map<String, Object> i : (List<Map<String, Object>>) d.get("issues")) {
            if (Boolean.TRUE.equals(i.get("deploy_flagged"))) { dropped++; nDeploy++; continue; }
            if (susp(i.get("title")) || susp(i.get("desc"))) { dropped++; nSusp++; continue; }
            List<String> deps = new ArrayList<>();
            for (Object r : (List<?>) i.get("depends_on")) if (kept.contains(String.valueOf(r))) deps.add(String.valueOf(r));
            kept.add(String.valueOf(i.get("ref")));
            refs.add(String.valueOf(i.get("ref")));
            issues.add(lm("title", i.get("title"), "desc", i.get("desc"), "depends_on", deps));
        }
        if (dropped > 0) log.warn("design executor input dropped={} designId={}", dropped, view.get("id"));
        Map<String, Object> out = new LinkedHashMap<>();   // risks·open_questions 는 실행기 입력에 넣지 않는다
        out.put("stack", d.get("stack")); out.put("modules", modules); out.put("docs", docs); out.put("issues", issues);
        return new Refined(((Number) view.get("id")).longValue(), String.valueOf(view.get("contentHash")), out, refs, d, nSusp, nPath, nDeploy);
    }

    /** 키 순서를 고정한 맵(해시·로그·비교가 재시작 뒤에도 같도록, D-3). */
    private static Map<String, Object> lm(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    private static boolean susp(Object s) { return s == null || DesignValidator.suspicious(String.valueOf(s)); }

}
