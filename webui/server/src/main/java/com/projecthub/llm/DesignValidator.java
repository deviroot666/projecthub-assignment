package com.projecthub.llm;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import com.projecthub.ApiException;
import com.projecthub.V;

import tools.jackson.databind.JsonNode;

/**
 * 설계 에이전트 출력 검증 — design-agent-spec §3·§3.2, prompts §13.
 * 정책(D19): 지시문·구분자 모양이 든 항목(이슈·모듈·문서·위험·질문)은 그 항목만 버리고 개수를 warnings.suspected 로 센다. summary·tech_notes 에 있으면 전체 거부.
 * 최상위에 모르는 키가 있거나(design_id·hash 포함) 키가 빠지면 전체 거부(llm_bad_output).
 */
final class DesignValidator {
    private DesignValidator() {}

    static final Set<String> TOP = Set.of("summary", "stack", "tech_notes", "modules", "docs", "issues", "risks", "open_questions");
    static final Set<String> STACKS = Set.of("static-web", "python", "docs");   // D-93 스택 프로필
    private static final Set<String> MODULE = Set.of("name", "purpose", "files"), DOC = Set.of("path", "title", "sections"),
            ISSUE = Set.of("ref", "title", "type", "priority", "desc", "depends_on", "existing_id");
    private static final Pattern REF = Pattern.compile("^i[0-9]{1,2}$");
    private static final Pattern DELIM = Pattern.compile("(?i:<{2,}|>{2,}|<\\s*/?\\s*(?:script|iframe))|\\bEND_DATA\\b|\\bDATA\\b|\\bnonce\\b");
    private static final Pattern INVISIBLE = Pattern.compile("[\\p{Cc}\\p{Cf}]");
    static final Pattern DEPLOY = Pattern.compile("(?i)git\\s*push|npm\\s*publish|배포하|게시하|vercel|netlify|gh-pages|docker\\s*push|\\bssh\\b");

    record Result(Map<String, Object> design, Map<String, Object> warnings) {}

    static ApiException bad() { return new ApiException(502, "llm_bad_output", Messages.of("llm_bad_output")); }

    /** 지시문·구분자 모양이면 true(정규화한 사본 기준). */
    static boolean suspicious(String raw) {
        String probe = INVISIBLE.matcher(Normalizer.normalize(raw, Normalizer.Form.NFKC)).replaceAll("");
        return DELIM.matcher(probe).find() || ClusterPicker.injectionRule(probe) != null;
    }

    /** 문자열 한 개: 정제(URL·HTML·제어문자 제거 + 마스킹) 뒤 길이·빈 값 재검사. 못 쓰면 null, 의심 문장이면 SUSPECT. */
    static final String SUSPECT = "\u0000suspect";
    static String str(JsonNode n, int max, boolean allowEmpty) {
        if (n == null || !n.isString()) return null;
        String raw = n.asString();
        if (suspicious(raw)) return SUSPECT;
        String s = OutputGuard.scrubField(raw);
        if (suspicious(s)) return SUSPECT;
        if (s.length() > max || (!allowEmpty && s.isEmpty())) return null;
        return s;
    }

    static Result validate(JsonNode root, Set<String> inputIds) {
        if (root == null || !root.isObject()) throw bad();
        Set<String> keys = new LinkedHashSet<>();
        root.propertyNames().forEach(keys::add);
        if (!keys.equals(TOP)) throw bad();
        int wModules = 0, wDocs = 0, wIssues = 0, wSuspect = 0;
        String summary = str(root.get("summary"), 300, true), notes = str(root.get("tech_notes"), 300, true);
        if (summary == null || notes == null || SUSPECT.equals(summary) || SUSPECT.equals(notes)) throw bad();
        if (!root.get("stack").isString() || !STACKS.contains(root.get("stack").asString())) throw bad();
        if (!root.get("modules").isArray() || !root.get("docs").isArray() || !root.get("issues").isArray()
                || !root.get("risks").isArray() || !root.get("open_questions").isArray()) throw bad();

        List<Map<String, Object>> modules = new ArrayList<>();
        Set<String> files = new HashSet<>();
        for (JsonNode m : root.get("modules")) {
            if (modules.size() >= 8) { wModules++; continue; }
            Map<String, Object> v = module(m, files, root.get("stack").asString());
            if (v == null) { wModules++; continue; }
            if (v == SUSPECT_MAP) { wSuspect++; wModules++; continue; }
            modules.add(v);
        }
        List<Map<String, Object>> docs = new ArrayList<>();
        Set<String> docPaths = new HashSet<>();
        for (JsonNode d : root.get("docs")) {
            if (docs.size() >= 6) { wDocs++; continue; }
            Map<String, Object> v = doc(d, docPaths);
            if (v == null) { wDocs++; continue; }
            if (v == SUSPECT_MAP) { wSuspect++; wDocs++; continue; }
            docs.add(v);
        }
        if (modules.isEmpty()) throw bad();

        // 이슈: 항목 단위로 검증하고, 버려진 뒤 남은 것을 i0.. 로 다시 번호 매긴다(depends_on 도 따라 바꾼다).
        List<Map<String, Object>> raw = new ArrayList<>();
        List<String> oldRefs = new ArrayList<>();
        int idx = 0;
        for (JsonNode i : root.get("issues")) {
            if (raw.size() >= 15) { wIssues++; continue; }
            int pos = idx++;
            Map<String, Object> v = issue(i, pos, inputIds);
            if (v == null) { wIssues++; continue; }
            if (v == SUSPECT_MAP) { wSuspect++; wIssues++; continue; }
            raw.add(v); oldRefs.add("i" + pos);
        }
        List<Map<String, Object>> issues = new ArrayList<>();
        for (int k = 0; k < raw.size(); k++) {
            Map<String, Object> m = new LinkedHashMap<>(raw.get(k));
            List<String> deps = new ArrayList<>();
            for (Object d : (List<?>) m.get("depends_on")) { int at = oldRefs.indexOf((String) d); if (at >= 0 && at < k) deps.add("i" + at); }
            m.put("ref", "i" + k); m.put("depends_on", deps);
            if (DEPLOY.matcher(m.get("title") + " " + m.get("desc")).find()) m.put("deploy_flagged", true);
            issues.add(m);
        }
        if (issues.size() < 5) throw bad();

        List<String> risks = strings(root.get("risks"), 5, 150), questions = strings(root.get("open_questions"), 5, 150);
        if (risks == null || questions == null) throw bad();

        Map<String, Object> d = new LinkedHashMap<>();   // 키 순서 고정 = 정규화(해시 대상)
        d.put("summary", summary); d.put("stack", root.get("stack").asString()); d.put("tech_notes", notes);
        d.put("modules", modules); d.put("docs", docs); d.put("issues", issues); d.put("risks", risks); d.put("open_questions", questions);
        Map<String, Object> w = new LinkedHashMap<>();
        int assurance = 0;
        var am = ASSURANCE.matcher(d.toString());
        while (am.find()) assurance++;
        w.put("assurance", assurance);   // 보증 문구("안전합니다" 등) 개수. 폐기하지 않고 알리기만 한다(D-5)
        w.put("modules", wModules); w.put("docs", wDocs); w.put("issues", wIssues); w.put("suspected", wSuspect);
        return new Result(d, w);
    }

    private static final Pattern ASSURANCE = Pattern.compile("안전합니다|안전해요|안전하다|문제\\s?없|걱정\\s?없|괜찮아요|괜찮습니다");
    private static final Map<String, Object> SUSPECT_MAP = Map.of();

    private static List<String> strings(JsonNode a, int max, int len) {
        List<String> out = new ArrayList<>();
        for (JsonNode n : a) {
            if (out.size() >= max) break;
            String s = str(n, len, false);
            if (s != null && !SUSPECT.equals(s)) out.add(s);   // 의심·길이 초과 항목은 버린다
        }
        return out;
    }

    private static boolean onlyKeys(JsonNode o, Set<String> allowed) {
        if (!o.isObject()) return false;
        for (String k : o.propertyNames()) if (!allowed.contains(k)) return false;
        return true;
    }

    private static Map<String, Object> module(JsonNode m, Set<String> usedFiles, String stack) {
        if (!onlyKeys(m, MODULE)) return null;
        String name = str(m.get("name"), 40, false), purpose = str(m.get("purpose"), 150, false);
        if (SUSPECT.equals(name) || SUSPECT.equals(purpose)) return SUSPECT_MAP;
        if (name == null || purpose == null || !m.path("files").isArray() || m.get("files").isEmpty() || m.get("files").size() > 12) return null;
        List<String> files = new ArrayList<>();
        for (JsonNode f : m.get("files")) {
            if (!f.isString() || !PathRules.valid(f.asString(), stack) || usedFiles.contains(f.asString().toLowerCase(java.util.Locale.ROOT)) || files.stream().anyMatch(x -> x.equalsIgnoreCase(f.asString()))) return null;   // 대소문자만 다른 경로는 같은 파일(D-4)
            files.add(f.asString());
        }
        for (String f : files) usedFiles.add(f.toLowerCase(java.util.Locale.ROOT));
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("name", name); o.put("purpose", purpose); o.put("files", files);
        return o;
    }

    private static Map<String, Object> doc(JsonNode d, Set<String> used) {
        if (!onlyKeys(d, DOC)) return null;
        String title = str(d.get("title"), 60, false);
        if (SUSPECT.equals(title)) return SUSPECT_MAP;
        if (title == null || !d.path("path").isString() || !PathRules.validDoc(d.get("path").asString()) || !used.add(d.get("path").asString().toLowerCase(java.util.Locale.ROOT))) return null;
        if (!d.path("sections").isArray() || d.get("sections").size() > 8) return null;
        List<String> sec = new ArrayList<>();
        for (JsonNode s : d.get("sections")) {
            String v = str(s, 60, false);
            if (SUSPECT.equals(v)) return SUSPECT_MAP;
            if (v == null) return null;
            sec.add(v);
        }
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("path", d.get("path").asString()); o.put("title", title); o.put("sections", sec);
        return o;
    }

    private static Map<String, Object> issue(JsonNode i, int pos, Set<String> inputIds) {
        if (!onlyKeys(i, ISSUE)) return null;
        if (!i.path("ref").isString() || !REF.matcher(i.get("ref").asString()).matches() || !i.get("ref").asString().equals("i" + pos)) return null;
        String title = str(i.get("title"), 80, false), desc = str(i.get("desc"), 300, true);
        if (SUSPECT.equals(title) || SUSPECT.equals(desc)) return SUSPECT_MAP;
        String type = i.path("type").isString() ? i.get("type").asString() : null, pr = i.path("priority").isString() ? i.get("priority").asString() : null;
        if (title == null || desc == null || !V.TYPES.contains(type) || !V.PRIORITIES.contains(pr)) return null;
        List<String> deps = new ArrayList<>();
        if (!i.path("depends_on").isArray() || i.get("depends_on").size() > 14) return null;
        for (JsonNode d : i.get("depends_on")) {
            if (!d.isString() || !REF.matcher(d.asString()).matches()) return null;
            int at = Integer.parseInt(d.asString().substring(1));
            if (at >= pos || deps.contains(d.asString())) return null;   // 순환·자기참조·앞서지 않은 ref
            deps.add(d.asString());
        }
        JsonNode ex = i.get("existing_id");
        if (ex == null) return null;
        String existing = null;
        if (!ex.isNull()) {
            if (!ex.isString() || !inputIds.contains(ex.asString())) return null;   // 입력에 없던 id 는 그 항목 폐기
            existing = ex.asString();
        }
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("ref", "i" + pos); o.put("title", title); o.put("type", type); o.put("priority", pr); o.put("desc", desc); o.put("depends_on", deps); o.put("existing_id", existing);
        return o;
    }
}
