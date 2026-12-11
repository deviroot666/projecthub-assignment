package com.projecthub.llm;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import com.projecthub.ApiException;
import com.projecthub.V;
import com.projecthub.news.NewsService;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 프로젝트 제안(product-flow §2, prompts §6): 서버가 뉴스 묶음(제목·분류·건수·출처)을 만들어 모델에 주고,
 * 돌려받은 JSON 을 스키마·길이·nid 출처로 검증하며 링크는 서버가 nid 로 복원한다. 모델은 링크를 쓰지 못한다.
 */
@Component
public class ProposalService {
    static final int MAX_PROPOSALS = 3;
    private static final Set<String> TOP = Set.of("proposals");
    private static final Set<String> PROP = Set.of("cid", "name", "key", "goal", "why", "evidence_nids", "issues");
    private static final Set<String> ISSUE = Set.of("title", "type", "priority", "desc");
    private static final Pattern KEY_OK = Pattern.compile("^[A-Z]{2,5}$");
    private static final Pattern NID = Pattern.compile("^n[0-9]{1,3}$");

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(ProposalService.class);
    private static final Pattern SELF_A = Pattern.compile("뉴스|헤드라인|기사|제목");
    private static final Pattern SELF_B = Pattern.compile("묶|비교|중복|요약|모아|정리|분석");
    private static final Pattern DEPLOY = Pattern.compile("(?i)배포(?:하(?!지)|한다|합니다|해[서야줘])|게시(?:하(?!지)|한다|합니다|해[서야줘])|git\\s*push|npm\\s*publish|docker\\s*push|vercel|netlify|gh-pages|\\bdeploy(?:s|ing|ed)?\\b|\\bssh\\b");
    private static final Pattern TOKEN = Pattern.compile("\\p{L}{5,}");

    /** S-3(보조): 근거 제목의 4글자 이상 낱말이 제안 문장에 그대로 들어가면 true. 사건명·지명·실명 유출의 거친 탐지라 flag 로만 쓴다. */
    static boolean titleTokenIn(String title, String text) {
        var m = TOKEN.matcher(title);
        while (m.find()) if (text.contains(m.group())) return true;
        return false;
    }

    private final NewsService news;
    private final ProposalSeen seen;
    private final ObjectMapper json;
    private final String systemPrompt;
    private org.springframework.jdbc.core.JdbcTemplate jdbc;
    private LlmProps props;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setSaver(org.springframework.jdbc.core.JdbcTemplate jdbc, LlmProps props) { this.jdbc = jdbc; this.props = props; }

    /** T-26: 켜져 있으면 이번 제안에 쓴 묶음(사용자·링크·nonce 없음)을 별도 테이블에 저장하고 보관 기간이 지난 것은 지운다. 실패해도 제안은 막지 않는다. */
    private void saveInput(String data, OffsetDateTime now) {
        if (jdbc == null || props == null || !props.saveProposalInput) return;
        try {
            int days = Math.max(1, Math.min(30, props.proposalInputDays));
            jdbc.update("DELETE FROM proposal_inputs WHERE created_at < ?", now.minusDays(days).format(com.projecthub.news.NewsText.ISO_KST));
            jdbc.update("INSERT INTO proposal_inputs (created_at, clusters) VALUES (?, ?)", now.format(com.projecthub.news.NewsText.ISO_KST), data);
        } catch (RuntimeException e) { log.warn("saveProposalInput failed type={}", e.getClass().getSimpleName()); }
    }

    public ProposalService(NewsService news, ProposalSeen seen, ObjectMapper json) throws IOException {
        this.news = news; this.seen = seen; this.json = json;
        try (InputStream in = new ClassPathResource("agent-prompts/proposal.txt").getInputStream()) {
            this.systemPrompt = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    /** 요청 한 건의 준비물: 모델 입력과, 응답 검증·링크 복원에 쓸 nid 표(nid → 기사)와 nid → 뉴스 묶음 id. */
    public record Plan(ChatService.Prepared prepared, Map<String, NewsService.ClusterItem> nids, Map<String, Set<String>> nidsOfCid) {}

    /** body 는 비어 있거나 {"days":1~3} 뿐. 근거가 될 뉴스가 없으면 409 no_news, 새로 제안할 묶음이 없으면 409 no_new_clusters(둘 다 한도 차감 전). */
    public Plan plan(long userId, Map<String, Object> body) {
        int days = 1;
        if (body != null && !body.isEmpty()) {
            V.noExtra(body, Set.of("days"));
            Object d = body.get("days");
            if (!(d instanceof Integer n) || n < 1 || n > 3) throw ApiException.bad("days: 1~3 사이 정수여야 해요.", "days");
            days = n;
        }
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.ofHours(9));
        String nonce = PromptKit.newNonce();
        ClusterPicker.Picked pk = ClusterPicker.pick(news.candidates(now.toLocalDate(), days), seen.load(userId), nonce, now, json);
        String data;
        try { data = json.writeValueAsString(Map.of("clusters", pk.clusters())); } catch (RuntimeException e) { throw new IllegalStateException(e); }
        saveInput(data, now);
        String stdin = "<<<DATA name=clusters nonce=" + nonce + ">>>\n" + data + "\n<<<END_DATA nonce=" + nonce + ">>>\n\n위 데이터로 프로젝트를 제안해 줘.\n";
        var p = new ChatService.Prepared(UUID.randomUUID().toString().replace("-", ""), 0, "proposal", systemPrompt, stdin, Set.of(),
                PromptKit.suspicion(pk.rawTitles()), null, 0, stdin.length());
        Map<String, Set<String>> byCid = new LinkedHashMap<>();
        for (Map<String, Object> c : pk.clusters()) {
            Set<String> ns = new LinkedHashSet<>();
            for (Object it : (List<?>) c.get("items")) ns.add((String) ((Map<?, ?>) it).get("nid"));
            byCid.put((String) c.get("cid"), ns);
        }
        return new Plan(p, pk.nids(), byCid);
    }

    /** 응답에 실린 제안의 근거가 속한 묶음을 "제안함"으로 기록한다(제안 내용은 저장하지 않음). */
    public void recordProposed(long userId, Map<String, Object> validated) {
        java.util.LinkedHashSet<String> ids = new java.util.LinkedHashSet<>();
        for (Object p : (List<?>) validated.get("proposals"))
            for (Object e : (List<?>) ((Map<?, ?>) p).get("evidence")) ids.add((String) ((Map<?, ?>) e).get("newsId"));
        seen.record(userId, seen.clustersOf(List.copyOf(ids)), ProposalSeen.PROPOSED, OffsetDateTime.now(ZoneOffset.ofHours(9)));
    }

    /** 사용자가 제안으로 프로젝트를 만들었다는 기록(본인 기록만 바뀜). newsIds 는 응답 evidence 의 newsId. */
    public void recordCreated(long userId, Map<String, Object> body) {
        V.noExtra(body, Set.of("newsIds"));
        if (!(body.get("newsIds") instanceof List<?> l) || l.isEmpty() || l.size() > 5) throw ApiException.bad("newsIds: 1~5개 문자열 배열이어야 해요.", "newsIds");
        List<String> ids = new ArrayList<>();
        for (Object o : l) {
            if (!(o instanceof String s) || s.isEmpty() || s.length() > 16) throw ApiException.bad("newsIds: 1~5개 문자열 배열이어야 해요.", "newsIds");
            ids.add(s);
        }
        seen.record(userId, seen.clustersOf(ids), ProposalSeen.CREATED, OffsetDateTime.now(ZoneOffset.ofHours(9)));
    }

    /** 모델 출력 검증. 형식이 아예 틀리면 llm_bad_output(502). 쓸 수 있는 제안이 하나도 없으면 빈 배열. */
    public Map<String, Object> validate(String text, Map<String, NewsService.ClusterItem> nids, Map<String, Set<String>> nidsOfCid) {
        return validate(text, nids, nidsOfCid, Set.of());
    }

    /** takenKeys: 사용자의 기존 프로젝트 키. 제안 키가 이것 또는 같은 응답의 다른 제안과 겹치면 서버가 겹치지 않는 값으로 바꾸고 keyFixed 로 알린다(T-24 L3-1). */
    public Map<String, Object> validate(String text, Map<String, NewsService.ClusterItem> nids, Map<String, Set<String>> nidsOfCid, Set<String> takenKeys) {
        Set<String> taken = new HashSet<>();
        for (String k : takenKeys) taken.add(k.toUpperCase(java.util.Locale.ROOT));
        JsonNode root;
        try { root = json.readTree(text == null ? "" : text.strip()); } catch (RuntimeException e) { throw bad(); }
        if (root == null || !root.isObject() || !root.has("proposals") || !root.get("proposals").isArray()) throw bad();
        for (String k : root.propertyNames()) if (!TOP.contains(k)) throw bad();
        List<Map<String, Object>> out = new ArrayList<>();
        for (JsonNode p : root.get("proposals")) {
            if (out.size() >= MAX_PROPOSALS) break;
            Map<String, Object> v = proposal(p, nids, nidsOfCid, taken);
            if (v != null) out.add(v);
        }
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("proposals", out);
        return res;
    }

    private static ApiException bad() { return new ApiException(502, "llm_bad_output", Messages.of("llm_bad_output")); }

    /** 겹치지 않는 영문 대문자 2~5자 키. 겹치면 앞 3자 + 두 글자(AA~ZZ)를 붙여 찾고, 찾은 키는 taken 에 넣는다. */
    static String uniqueKey(String key, Set<String> taken) {
        String k = key;
        if (taken.contains(k)) {
            String base = key.length() > 3 ? key.substring(0, 3) : key;
            outer:
            for (char a = 'A'; a <= 'Z'; a++) for (char b = 'A'; b <= 'Z'; b++) {
                String c = base + a + b;
                if (!taken.contains(c)) { k = c; break outer; }
            }
        }
        taken.add(k);
        return k;
    }

    private static String field(JsonNode n, String k, int max) {
        JsonNode v = n.get(k);
        if (v == null || !v.isString()) return null;
        String s = OutputGuard.scrubField(v.asString());
        return s.isEmpty() || s.length() > max ? null : s;
    }

    private Map<String, Object> proposal(JsonNode p, Map<String, NewsService.ClusterItem> nids, Map<String, Set<String>> nidsOfCid, Set<String> taken) {
        if (!p.isObject()) return null;
        for (String k : p.propertyNames()) if (!PROP.contains(k)) return null;
        Set<String> cidNids = p.path("cid").isString() ? nidsOfCid.get(p.path("cid").asString()) : null;
        if (cidNids == null) { log.info("proposal discarded rule=S-1 reason=cid"); return null; }   // 규칙 ID 만 로그(제목·본문 없음)
        String name = field(p, "name", 40), goal = field(p, "goal", 300), why = field(p, "why", 200);
        if (name == null || goal == null || why == null) return null;
        // key: 형식(영문 대문자 2~5자)이 안 맞으면 서버가 고치고 keyFixed 로 알린다(화면에서 사용자가 수정).
        String rawKey = p.path("key").isString() ? p.path("key").asString() : "";
        boolean keyOk = KEY_OK.matcher(rawKey).matches();
        if (!keyOk) log.info("proposal key fixed kind={}", rawKey.chars().anyMatch(c -> c >= 0xAC00 && c <= 0xD7A3) ? "hangul" : rawKey.chars().anyMatch(Character::isDigit) ? "digit" : rawKey.length() > 5 ? "long" : "other");   // 값이 아니라 분류만
        String key = rawKey;
        if (!keyOk) {
            StringBuilder b = new StringBuilder();
            for (char c : rawKey.toCharArray()) if (c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z') b.append(Character.toUpperCase(c));
            key = b.length() > 5 ? b.substring(0, 5) : b.toString();
            if (key.length() < 2) key = "PRJ";
        }
        String unique = uniqueKey(key, taken);
        if (!unique.equals(key)) { key = unique; keyOk = false; }
        JsonNode ev = p.get("evidence_nids");
        if (ev == null || !ev.isArray() || ev.size() < 1 || ev.size() > 5) return null;
        Set<String> seen = new LinkedHashSet<>();
        for (JsonNode e : ev) {
            if (!e.isString() || !NID.matcher(e.asString()).matches() || !nids.containsKey(e.asString())) return null;   // 입력에 없던 nid 가 하나라도 있으면 그 제안 폐기
            if (!cidNids.contains(e.asString())) { log.info("proposal discarded rule=S-1 reason=cross_cluster"); return null; }   // 다른 묶음의 nid 를 섞으면 폐기
            seen.add(e.asString());
        }
        List<Map<String, Object>> evidence = new ArrayList<>();
        for (String nid : seen) {
            NewsService.ClusterItem it = nids.get(nid);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("nid", nid); m.put("newsId", it.id()); m.put("title", it.title()); m.put("src", it.src()); m.put("url", com.projecthub.news.NewsText.stripTracking(it.url()));   // 링크는 서버가 DB 값으로 복원
            evidence.add(m);
        }
        JsonNode is = p.get("issues");
        if (is == null || !is.isArray()) return null;
        List<Map<String, Object>> issues = new ArrayList<>();
        for (JsonNode i : is) {
            if (issues.size() >= 10) break;
            if (!i.isObject()) continue;
            boolean ok = true;
            for (String k : i.propertyNames()) if (!ISSUE.contains(k)) ok = false;
            String t = field(i, "title", 80), d = i.has("desc") ? field(i, "desc", 200) : "";
            String ty = i.path("type").isString() ? i.path("type").asString() : null, pr = i.path("priority").isString() ? i.path("priority").asString() : null;
            if (!ok || t == null || d == null || !V.TYPES.contains(ty) || !V.PRIORITIES.contains(pr)) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("title", t); m.put("type", ty); m.put("priority", pr); m.put("desc", d);
            issues.add(m);
        }
        if (issues.size() < 5) return null;
        List<String> flags = new ArrayList<>();
        String head = name + " " + goal;
        if (SELF_A.matcher(head).find() && SELF_B.matcher(head).find()) flags.add("self_ref");   // S-2: 먼저 flag 만(폐기는 시험 뒤)
        String body = name + " " + goal + " " + why;
        for (String nid : seen) if (titleTokenIn(nids.get(nid).title(), body)) { flags.add("title_token"); break; }   // S-3
        for (Map<String, Object> m : issues) if (DEPLOY.matcher(m.get("title") + " " + m.get("desc")).find()) { m.put("deploy_flagged", true); flags.add("deploy_flagged"); }   // S-4
        if (!flags.isEmpty()) log.info("proposal flags={}", flags);
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("name", name); o.put("key", key); o.put("keyFixed", !keyOk); o.put("goal", goal); o.put("why", why);
        o.put("evidence", evidence); o.put("issues", issues);
        if (!flags.isEmpty()) o.put("flags", new ArrayList<>(new LinkedHashSet<>(flags)));
        return o;
    }
}
