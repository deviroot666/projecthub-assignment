package com.projecthub.news;

import java.io.IOException;
import java.io.InputStream;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 규칙 기반 분류 (LLM 없음). 규칙 내용은 전부 news-rules.json(현재 V2)에 있고, 이 클래스는 계산만 한다.
 * 점수(research/news_rules_eval.py 와 같음):
 *  - 강한 단어·조합 단어(모두 포함)·단위 규칙(㎜) 중 하나가 제목(또는 조합이면 제목+요약)에 있으면 +2, 요약에만 강한 단어가 있으면 +1
 *  - 약한 단어가 제목·요약 어디든 하나라도 있으면 +1 (한 번만)
 *  - 합이 threshold(2) 이상이고 제외어(excludeTitle)·필수어(need)·계절 조건을 통과하면 키워드 부여
 * 한 기사에 여러 키워드가 붙을 수 있다(keywords). cat 은 점수가 가장 높은 키워드 하나의 cat 이고, 동점이면 JSON 순서가 앞선 것.
 * 키워드가 없으면 fallback 낱말(제목)로 사고/정치, 아니면 피드 기본 분류.
 */
@Component
public class NewsClassifier {
    public record Rule(String name, String cat, List<String> strong, List<List<String>> combo, Pattern unitHit, Pattern unitAlso,
                       List<String> weak, Pattern excludeTitle, Pattern need, List<Integer> seasonMonths, List<String> seasonWords) {}

    public record Result(String cat, Map<String, Integer> keywords) {}

    private final List<Rule> rules = new ArrayList<>();
    private final int threshold;
    private final String version;
    private final List<String> accidentWords, politicsWords;

    @Autowired
    public NewsClassifier(ObjectMapper json) throws IOException { this(json, "news-rules.json"); }

    /** 시험에서 다른 규칙 파일(V1 등)로 같은 엔진을 돌릴 때 쓴다. */
    public NewsClassifier(ObjectMapper json, String resource) throws IOException {
        JsonNode root;
        try (InputStream in = new ClassPathResource(resource).getInputStream()) { root = json.readTree(in); }
        version = root.has("version") ? root.get("version").asText() : "?";
        threshold = root.has("threshold") ? root.get("threshold").asInt() : 2;
        for (JsonNode k : root.get("keywords")) {
            List<Integer> months = new ArrayList<>();
            if (k.has("seasonMonths")) for (JsonNode m : k.get("seasonMonths")) months.add(m.asInt());
            List<List<String>> combo = new ArrayList<>();
            if (k.has("combo")) for (JsonNode c : k.get("combo")) combo.add(list(c));
            Pattern unit = null, also = null;
            if (k.has("unitHit")) {
                unit = Pattern.compile(k.get("unitHit").get("pattern").asText());
                also = Pattern.compile(k.get("unitHit").get("alsoInTitleOrSummary").asText());
            }
            rules.add(new Rule(k.get("name").asText(), k.has("cat") ? k.get("cat").asText() : null, list(k.get("strong")), combo, unit, also,
                    list(k.get("weak")), regex(k, "excludeTitle"), regex(k, "need"), months,
                    k.has("seasonWords") ? list(k.get("seasonWords")) : List.of()));
        }
        JsonNode f = root.get("fallback");
        accidentWords = list(f.get("accidentWords"));
        politicsWords = list(f.get("politicsWords"));
    }

    private static Pattern regex(JsonNode n, String field) {
        return n.has(field) ? Pattern.compile(n.get(field).asText(), Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE) : null;
    }

    private static List<String> list(JsonNode arr) {
        List<String> out = new ArrayList<>();
        if (arr != null) for (JsonNode v : arr) out.add(v.asText().toLowerCase(Locale.ROOT));
        return out;
    }

    public String rulesVersion() { return version; }

    public List<String> keywordNames() { return rules.stream().map(Rule::name).toList(); }

    private static boolean anyIn(List<String> words, String text) {
        for (String w : words) if (text.contains(w)) return true;
        return false;
    }

    public Result classify(String rawTitle, String rawSummary, OffsetDateTime published, String feedDefaultCat) {
        String title = rawTitle.toLowerCase(Locale.ROOT), summary = rawSummary.toLowerCase(Locale.ROOT);
        String all = title + " " + summary;
        Map<String, Integer> found = new LinkedHashMap<>();
        String topCat = null;
        int topScore = 0;
        for (Rule r : rules) {
            if (r.excludeTitle != null && r.excludeTitle.matcher(title).find()) continue;
            if (r.need != null && !r.need.matcher(all).find()) continue;
            if (!r.seasonMonths.isEmpty() && !r.seasonMonths.contains(published.getMonthValue()) && !anyIn(r.seasonWords, all)) continue;
            boolean strongTitle = anyIn(r.strong, title), strongSummary = anyIn(r.strong, summary);
            for (List<String> c : r.combo) if (c.stream().allMatch(all::contains)) strongTitle = true;
            if (r.unitHit != null && r.unitHit.matcher(title).find() && r.unitAlso.matcher(all).find()) strongTitle = true;
            int score = strongTitle ? 2 : strongSummary ? 1 : 0;
            if (anyIn(r.weak, all)) score += 1;
            if (score >= threshold) {
                found.put(r.name, score);
                if (score > topScore) { topScore = score; topCat = r.cat; }   // 동점이면 먼저 나온 키워드 유지
            }
        }
        if (topCat != null) return new Result(topCat, found);
        if (anyIn(accidentWords, title)) return new Result("사고", found);
        if (anyIn(politicsWords, title)) return new Result("정치", found);
        return new Result(feedDefaultCat, found);
    }
}
