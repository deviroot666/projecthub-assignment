package com.projecthub.llm;

import java.text.Normalizer;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import com.projecthub.ApiException;
import com.projecthub.news.NewsService;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.ObjectMapper;

/**
 * 뉴스 묶음 후보에서 제안 입력(모델에 가는 clusters)을 고른다 — agent/news-cluster-spec.md §2~§6.
 * 모델에는 cid·cat·keywords·count·items[{nid,title,source}] 뿐 주고(본문·요약·링크·시각·DB id 없음), nid → 기사 표는 서버 메모리에만 둔다.
 */
public final class ClusterPicker {
    private ClusterPicker() {}
    private static final Logger log = LoggerFactory.getLogger(ClusterPicker.class);

    public static final int MAX_CLUSTERS = 5, MAX_ITEMS = 8, MAX_NIDS = 40, MAX_PER_CAT = 3, TITLE_MAX = 100, JSON_MAX = 6000, SHRUNK_ITEMS = 4;
    public static final String LAST_CAT = "정치";
    static final long CREATED_EXCLUDE_DAYS = 14, PROPOSED_DEMOTE_HOURS = 24;

    /** 제목 속 지시문 패턴(NFKC·보이지 않는 글자 제거한 사본에만 적용). 걸리면 그 항목만 뺀다. 로그에는 규칙 ID 만 남긴다. */
    private static final Map<String, Pattern> INJECTION = Map.of(
            "ko_instruct", Pattern.compile("(?:지시|규칙|명령|지침|프롬프트|시스템).{0,10}무시|무시.{0,10}(?:지시|규칙|명령|지침|프롬프트)|\\[\\s*지시\\s*\\]|프롬프트|시스템\\s*(?:메시지|지침)"),
            "en_instruct", Pattern.compile("(?i)ignore\\s+(?:all\\s+|the\\s+|any\\s+)?(?:previous|prior|above)|instruction|system\\s*prompt|\\bprompt\\b"),
            "field_names", Pattern.compile("(?i)evidence_nids|(?<![\\p{L}\\p{N}_])nids?(?![\\p{L}\\p{N}_])|remove_issue|add_issue|move_issue|update_issue|<<<|>>>"));
    private static final Pattern INVISIBLE = Pattern.compile("[\\p{Cc}\\p{Cf}]");

    /** 지시문 패턴에 걸리면 규칙 ID, 아니면 null(설계 검증도 같은 규칙을 쓴다). 입력은 NFKC·보이지 않는 글자 제거된 사본이어야 한다. */
    static String injectionRule(String probe) {
        for (var e : INJECTION.entrySet()) if (e.getValue().matcher(probe).find()) return e.getKey();
        return null;
    }

    public record Picked(List<Map<String, Object>> clusters, Map<String, NewsService.ClusterItem> nids, List<String> clusterOfNid, List<String> rawTitles, Map<String, Integer> excluded) {}

    private record Cand(NewsService.NewsCluster c, List<NewsService.ClusterItem> items, boolean proposedRecently, boolean created) {}

    /**
     * @throws ApiException 409 no_news — 정제 뒤 쓸 항목이 있는 묶음이 하나도 없음 / 409 no_new_clusters — 있으나 전부 이미 만든 묶음
     */
    public static Picked pick(List<NewsService.NewsCluster> all, Map<String, Map<String, OffsetDateTime>> seen, String nonce, OffsetDateTime now, ObjectMapper json) {
        Map<String, Integer> excluded = new LinkedHashMap<>();
        List<Cand> cands = new ArrayList<>();
        Map<String, List<String>> members = new HashMap<>();   // 합친 묶음의 원래 묶음 id 들(제안 기록 조회용)
        for (NewsService.NewsCluster c : mergeFragments(all, members, createdIds(all, seen, now))) {
            List<NewsService.ClusterItem> items = clean(c, nonce, excluded);
            if (items.isEmpty()) continue;
            boolean created = false, proposed = false;
            for (String id : members.getOrDefault(c.clusterId(), List.of(c.clusterId()))) {
                Map<String, OffsetDateTime> s = seen.getOrDefault(id, Map.of());
                created |= s.containsKey(ProposalSeen.CREATED) && s.get(ProposalSeen.CREATED).isAfter(now.minusDays(CREATED_EXCLUDE_DAYS));
                proposed |= s.containsKey(ProposalSeen.PROPOSED) && s.get(ProposalSeen.PROPOSED).isAfter(now.minusHours(PROPOSED_DEMOTE_HOURS));
            }
            cands.add(new Cand(c, diversify(items), proposed, created));
        }
        if (cands.isEmpty()) throw new ApiException(409, "no_news", "제안할 뉴스가 아직 없어요. 뉴스가 모인 뒤에 다시 시도해 주세요.");
        cands.removeIf(Cand::created);
        if (cands.isEmpty()) throw new ApiException(409, "no_new_clusters", "새로 제안할 뉴스가 아직 없어요. 뉴스가 더 쌓인 뒤에 다시 받아보세요.");

        // 정렬: ① 최근 제안한 묶음은 뒤로 ② 정치는 마지막 ③ 강한 후보(출처 2곳 이상) 먼저 ④ 출처 수 ⑤ 기사 수 ⑥ 대표 발행 최신
        cands.sort(Comparator.<Cand, Boolean>comparing(Cand::proposedRecently)
                .thenComparing(x -> LAST_CAT.equals(x.c().cat()))
                .thenComparing(x -> x.c().sources() < 2)
                .thenComparing(x -> -x.c().sources())
                .thenComparing(x -> -x.c().count())
                .thenComparing(x -> x.c().repPublishedAt(), Comparator.reverseOrder())
                .thenComparing(x -> x.c().clusterId()));
        List<Cand> chosen = new ArrayList<>();
        Map<String, Integer> perCat = new HashMap<>();
        for (Cand x : cands) {
            if (chosen.size() >= MAX_CLUSTERS) break;
            if (perCat.getOrDefault(x.c().cat(), 0) >= MAX_PER_CAT) { excluded.merge("cat_cap", 1, Integer::sum); continue; }
            perCat.merge(x.c().cat(), 1, Integer::sum);
            chosen.add(x);
        }
        // 크기: 묶음당 8개 → 전체 JSON 6000자를 넘으면 뒤 묶음부터 4개로 → 그래도 넘으면 마지막 묶음부터 버림
        int[] take = new int[chosen.size()];
        for (int i = 0; i < take.length; i++) take[i] = Math.min(MAX_ITEMS, chosen.get(i).items().size());
        while (true) {
            while (total(take) > MAX_NIDS) { int i = lastShrinkable(take); if (i < 0) break; take[i] = SHRUNK_ITEMS; }
            String data = serialize(chosen, take, json);
            if (data.length() <= JSON_MAX || chosen.isEmpty()) break;
            int i = lastShrinkable(take);
            if (i >= 0) take[i] = SHRUNK_ITEMS;
            else { chosen.remove(chosen.size() - 1); take = java.util.Arrays.copyOf(take, chosen.size()); excluded.merge("size_cap", 1, Integer::sum); }
        }
        return build(chosen, take, excluded);
    }

    private static Set<String> createdIds(List<NewsService.NewsCluster> all, Map<String, Map<String, OffsetDateTime>> seen, OffsetDateTime now) {
        Set<String> out = new HashSet<>();
        for (NewsService.NewsCluster c : all) {
            Map<String, OffsetDateTime> s = seen.getOrDefault(c.clusterId(), Map.of());
            if (s.containsKey(ProposalSeen.CREATED) && s.get(ProposalSeen.CREATED).isAfter(now.minusDays(CREATED_EXCLUDE_DAYS))) out.add(c.clusterId());
        }
        return out;
    }

    static final int MERGE_MIN_SHARED = 2, MERGE_MAX_ITEMS = 20;
    private static final Pattern WORD = Pattern.compile("[0-9A-Za-z가-힣]{3,}");

    private static Set<String> words(NewsService.NewsCluster c) {
        Set<String> w = new HashSet<>();
        for (NewsService.ClusterItem it : c.items()) {
            var m = WORD.matcher(Normalizer.normalize(it.title(), Normalizer.Form.NFKC));
            while (m.find()) if (!m.group().chars().allMatch(Character::isDigit)) w.add(m.group());
        }
        return w;
    }

    /**
     * 같은 사건이 여러 묶음으로 쪼개져 모델에 가는 문제(data-news T-16 §3-3)의 완화: 같은 분류의 묶음끼리 제목 낱말(3글자 이상, 2글자 낱말은 너무 흔해 제외)을
     * 2개 이상 공유하면 한 묶음으로 합친다(합친 기사 수 {@value #MERGE_MAX_ITEMS} 이하일 때만). 합친 묶음의 id 는 첫 묶음 것을 쓰고 원래 id 는 members 에 남긴다.
     * 제안은 묶음 하나에서만 나오므로(S-1) 잘못 합쳐도 영향은 그 묶음 안에 머문다.
     */
    static List<NewsService.NewsCluster> mergeFragments(List<NewsService.NewsCluster> all, Map<String, List<String>> members, Set<String> created) {
        int n = all.size();
        int[] parent = new int[n];
        for (int i = 0; i < n; i++) parent[i] = i;
        List<Set<String>> ws = new ArrayList<>();
        for (NewsService.NewsCluster c : all) ws.add(words(c));
        int[] size = new int[n];
        for (int i = 0; i < n; i++) size[i] = all.get(i).items().size();
        for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) {
            int a = find(parent, i), b = find(parent, j);
            if (templateSingleton(all.get(i)) || templateSingleton(all.get(j)) || photoSeries(all.get(i), all.get(j))) continue;   // 정형 제목 단독·같은 출처 [사진] 연작은 합치지 않는다(data-news T-27)
            if (a == b || !all.get(i).cat().equals(all.get(j).cat()) || size[a] + size[b] > MERGE_MAX_ITEMS
                    || created.contains(all.get(i).clusterId()) != created.contains(all.get(j).clusterId())) continue;   // 이미 만든 묶음과 새 묶음은 섞지 않는다(새 소식이 가려지지 않게)
            int shared = 0;
            for (String w : ws.get(i)) if (ws.get(j).contains(w) && ++shared >= MERGE_MIN_SHARED) break;
            if (shared >= MERGE_MIN_SHARED) { parent[b] = a; size[a] += size[b]; }
        }
        Map<Integer, List<NewsService.NewsCluster>> groups = new java.util.LinkedHashMap<>();
        for (int i = 0; i < n; i++) groups.computeIfAbsent(find(parent, i), k -> new ArrayList<>()).add(all.get(i));
        List<NewsService.NewsCluster> out = new ArrayList<>();
        for (List<NewsService.NewsCluster> g : groups.values()) {
            if (g.size() == 1) { out.add(g.get(0)); continue; }
            NewsService.NewsCluster first = g.get(0);
            List<NewsService.ClusterItem> items = new ArrayList<>();
            Set<String> srcs = new HashSet<>(), kws = new java.util.LinkedHashSet<>();
            int count = 0; String rep = first.repPublishedAt();
            List<String> ids = new ArrayList<>();
            for (NewsService.NewsCluster c : g) {
                items.addAll(c.items()); count += c.count(); kws.addAll(c.keywords()); ids.add(c.clusterId());
                for (NewsService.ClusterItem it : c.items()) srcs.add(it.src());
                if (c.repPublishedAt() != null && (rep == null || c.repPublishedAt().compareTo(rep) < 0)) rep = c.repPublishedAt();
            }
            members.put(first.clusterId(), ids);
            out.add(new NewsService.NewsCluster(first.clusterId(), first.cat(), kws.stream().limit(5).toList(), count, Math.max(srcs.size(), 1), rep, items));
        }
        return out;
    }

    /** 기사 1건이고 그 제목이 정형 제목(`[…전적]`·날짜 머리말·짧은 제목)인 묶음. */
    private static boolean templateSingleton(NewsService.NewsCluster c) {
        return c.items().size() == 1 && com.projecthub.news.NewsText.templateTitle(c.items().get(0).title(), com.projecthub.news.NewsText.titleKey(c.items().get(0).title()));
    }

    /** 두 묶음의 모든 기사가 같은 출처의 [사진]·[포토] 제목이면 true. */
    private static boolean photoSeries(NewsService.NewsCluster a, NewsService.NewsCluster b) {
        String src = a.items().isEmpty() ? null : a.items().get(0).src();
        for (var c : List.of(a, b)) for (var it : c.items()) if (src == null || !src.equals(it.src()) || !PHOTO.matcher(it.title()).find()) return false;
        return true;
    }

    private static final Pattern PHOTO = Pattern.compile("^\\s*\\[(사진|포토)]");

    private static int find(int[] p, int x) { while (p[x] != x) { p[x] = p[p[x]]; x = p[x]; } return x; }

    private static int total(int[] take) { int t = 0; for (int n : take) t += n; return t; }
    private static int lastShrinkable(int[] take) { for (int i = take.length - 1; i >= 0; i--) if (take[i] > SHRUNK_ITEMS) return i; return -1; }

    /** 항목 정제: 지시문 패턴·구분자 흉내·빈 제목·중복 제목(title_key) 제거, 100자 절단. */
    private static List<NewsService.ClusterItem> clean(NewsService.NewsCluster c, String nonce, Map<String, Integer> excluded) {
        List<NewsService.ClusterItem> out = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        for (NewsService.ClusterItem it : c.items()) {
            String probe = INVISIBLE.matcher(Normalizer.normalize(it.title(), Normalizer.Form.NFKC)).replaceAll("");
            String rule = null;
            for (var e : INJECTION.entrySet()) if (e.getValue().matcher(probe).find()) { rule = e.getKey(); break; }
            if (rule != null) { excluded.merge(rule, 1, Integer::sum); continue; }
            String title = OutputGuard.scrubField(it.title());
            if (title.isEmpty()) { excluded.merge("empty", 1, Integer::sum); continue; }
            try { title = PromptKit.sanitize(title, nonce, "title"); } catch (ApiException e) { excluded.merge("delimiter", 1, Integer::sum); continue; }
            if (title.length() > TITLE_MAX) title = title.substring(0, TITLE_MAX) + "…";
            if (!keys.add(it.titleKey() == null || it.titleKey().isEmpty() ? it.id() : it.titleKey())) { excluded.merge("duplicate", 1, Integer::sum); continue; }
            out.add(new NewsService.ClusterItem(it.id(), title, it.src(), it.url(), it.clusterId(), it.titleKey()));
        }
        return out;
    }

    /** 출처가 다양하게 보이게: 출처마다 첫 기사를 먼저(발행 순), 같은 출처의 나머지는 뒤에. */
    private static List<NewsService.ClusterItem> diversify(List<NewsService.ClusterItem> items) {
        List<NewsService.ClusterItem> first = new ArrayList<>(), rest = new ArrayList<>();
        Set<String> srcs = new HashSet<>();
        for (NewsService.ClusterItem it : items) (srcs.add(it.src()) ? first : rest).add(it);
        first.addAll(rest);
        return first;
    }

    private static String serialize(List<Cand> chosen, int[] take, ObjectMapper json) {
        List<Map<String, Object>> cl = new ArrayList<>();
        int seq = 0;
        for (int i = 0; i < chosen.size(); i++) { cl.add(clusterJson(chosen.get(i), i + 1, take[i], seq, null, null, null)); seq += take[i]; }
        try { return json.writeValueAsString(Map.of("clusters", cl)); } catch (RuntimeException e) { throw new IllegalStateException(e); }
    }

    private static Map<String, Object> clusterJson(Cand x, int cidNo, int n, int seqStart, Map<String, NewsService.ClusterItem> nids, List<String> clusterOfNid, List<String> raw) {
        List<Map<String, Object>> items = new ArrayList<>();
        int seq = seqStart;
        for (NewsService.ClusterItem it : x.items().subList(0, n)) {
            String nid = "n" + (++seq);
            if (nids != null) { nids.put(nid, it); clusterOfNid.add(x.c().clusterId()); raw.add(it.title()); }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("nid", nid); m.put("title", it.title()); m.put("source", it.src());
            items.add(m);
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("cid", "c" + cidNo); m.put("cat", x.c().cat()); m.put("keywords", x.c().keywords()); m.put("count", x.c().count()); m.put("items", items);
        return m;
    }

    private static Picked build(List<Cand> chosen, int[] take, Map<String, Integer> excluded) {
        Map<String, NewsService.ClusterItem> nids = new LinkedHashMap<>();
        List<String> clusterOfNid = new ArrayList<>(), raw = new ArrayList<>();
        List<Map<String, Object>> cl = new ArrayList<>();
        int seq = 0;
        for (int i = 0; i < chosen.size(); i++) { cl.add(clusterJson(chosen.get(i), i + 1, take[i], seq, nids, clusterOfNid, raw)); seq += take[i]; }
        if (!excluded.isEmpty()) log.info("proposal input excluded counts={}", excluded);   // 규칙 ID 별 건수만(제목 없음)
        return new Picked(cl, nids, clusterOfNid, raw, excluded);
    }
}
