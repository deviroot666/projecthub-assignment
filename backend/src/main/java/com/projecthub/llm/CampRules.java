package com.projecthub.llm;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 위험 규칙 v0.2 (index.html 의 CHECKS/GRADES/OVERRIDES 와 같아야 한다 — 단일 원본이 아직 없어 사본이다. master 결정 필요).
 * 화면이 보낸 점수·등급은 믿지 않고 checked(허용 ID만)로 서버가 다시 계산한다.
 */
public final class CampRules {
    private CampRules() {}

    /** 규칙은 camp-rules.json(단일 원본 후보, index.html 과 같은 값인지는 scripts/check-camp-rules.mjs 와 CampRulesSyncTest 가 검사). */
    public static final Map<String, Integer> SCORES = new LinkedHashMap<>();
    private record Ov(String id, int floor, List<List<String>> all, String unverifiedUnless) {}
    private static final List<int[]> GRADE_MIN = new ArrayList<>();
    private static final List<String> GRADE_NAMES = new ArrayList<>();
    private static final List<Ov> OVS = new ArrayList<>();
    static {
        try (var in = CampRules.class.getResourceAsStream("/camp-rules.json")) {
            var root = tools.jackson.databind.json.JsonMapper.builder().build().readTree(in);
            for (var c : root.get("checks")) SCORES.put(c.get("id").asText(), c.get("w").asInt());
            for (var g : root.get("grades")) { GRADE_NAMES.add(g.get("name").asText()); GRADE_MIN.add(new int[] { g.get("min").asInt() }); }
            for (var o : root.get("overrides")) {
                List<List<String>> all = new ArrayList<>();
                for (var grp : o.get("all")) { List<String> l = new ArrayList<>(); for (var k : grp) l.add(k.asText()); all.add(l); }
                OVS.add(new Ov(o.get("id").asText(), o.get("floor").asInt(), all, o.has("unverifiedUnless") ? o.get("unverifiedUnless").asText() : null));
            }
        } catch (Exception e) { throw new IllegalStateException("camp-rules.json 을 읽지 못함", e); }
    }

    public record Override(String id, boolean unverified) {}
    public record Assessment(List<String> checked, int score, String gradeByScore, List<Override> overrides, String finalGrade, boolean raisedByOverride) {}

    public static Assessment compute(List<String> checked) {
        int score = 0;
        for (String c : checked) score += SCORES.get(c);
        int byScore = 0;
        for (int i = 0; i < GRADE_MIN.size(); i++) if (score >= GRADE_MIN.get(i)[0]) byScore = i;
        int min = 0;
        List<Override> hit = new ArrayList<>();
        for (Ov o : OVS) {
            if (o.all().stream().allMatch(any -> any.stream().anyMatch(checked::contains))) {
                hit.add(new Override(o.id(), o.unverifiedUnless() != null && !checked.contains(o.unverifiedUnless())));
                min = Math.max(min, o.floor());
            }
        }
        int fin = Math.max(byScore, min);
        return new Assessment(checked, score, GRADE_NAMES.get(byScore), hit, GRADE_NAMES.get(fin), fin > byScore);
    }

    public static Map<String, Object> toMap(Assessment a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("rules_version", "v0.2"); m.put("checked", a.checked()); m.put("score", a.score()); m.put("grade_by_score", a.gradeByScore());
        List<Map<String, Object>> o = new ArrayList<>();
        for (Override x : a.overrides()) o.add(Map.of("id", x.id(), "unverified", x.unverified()));
        m.put("overrides_hit", o); m.put("final_grade", a.finalGrade()); m.put("raised_by_override", a.raisedByOverride());
        return m;
    }
}
