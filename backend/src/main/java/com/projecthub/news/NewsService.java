package com.projecthub.news;

import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 뉴스 저장·조회. 기사 본문은 다루지 않는다(제목·링크·140자 요약만). */
@Service
public class NewsService {
    public static final List<String> CATS = List.of("날씨·재난", "사고", "경제·산업", "정치", "사회", "기타");
    /** 같은 사건으로 묶는 제목 유사도(2-gram Jaccard) 기본값. 설정 news.cluster-similarity 로 바꾼다(T-15: 0.8 → 0.6, 정형 제목 가드와 함께). */
    static final double DEFAULT_CLUSTER_SIMILARITY = 0.45;   // T-22: 0.6 → 0.45(research/cluster-threshold-calibration.md, 정밀도 100%·묶인 기사 +68%). 롤백 기준: 섞인 묶음 2건 이상이면 0.5
    @org.springframework.beans.factory.annotation.Value("${news.cluster-similarity:0.45}")
    double clusterSimilarity = DEFAULT_CLUSTER_SIMILARITY;

    public record Status(String sourceId, String lastOkAt, String lastTryAt, int failCount, String lastError, String etag, String lastModified, String bodyHash) {}
    public record Ingest(int seen, int added) {}

    private final JdbcTemplate jdbc;
    private final NewsClassifier classifier;

    public NewsService(JdbcTemplate jdbc, NewsClassifier classifier) {
        this.jdbc = jdbc;
        this.classifier = classifier;
    }

    static String fmt(OffsetDateTime t) { return t.withOffsetSameInstant(NewsText.KST).format(NewsText.ISO_KST); }

    static String idFor(String urlKey) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-1").digest(urlKey.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return "n" + HexFormat.of().formatHex(h).substring(0, 12);
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    /* ───────── 저장 ───────── */

    @Transactional
    public Ingest ingest(FeedSource s, List<NewsText.Item> items, OffsetDateTime now) {
        int added = 0;
        String fetchedAt = fmt(now);
        for (NewsText.Item it : items) {
            String urlKey = NewsText.normalizeUrl(it.link());
            if (urlKey == null) continue;
            String id = idFor(urlKey);
            NewsClassifier.Result c = classifier.classify(it.title(), it.summary(), it.published(), s.defaultCat());
            boolean exists = !jdbc.query("SELECT id FROM news_items WHERE url_key = ?", (rs, i) -> rs.getString(1), urlKey).isEmpty();
            if (exists) {   // 같은 링크: 제목·요약·분류만 갱신
                jdbc.update("UPDATE news_items SET title = ?, summary = ?, cat = ? WHERE url_key = ?", it.title(), it.summary(), c.cat(), urlKey);
                jdbc.update("DELETE FROM news_keywords WHERE news_id = ?", id);
            } else {
                String titleKey = NewsText.titleKey(it.title());
                String cluster = findCluster(it.title(), s.name(), titleKey, it.published());
                jdbc.update("INSERT INTO news_items (id, source_id, src, title, url, url_key, summary, cat, published_at, fetched_at, title_key, cluster_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        id, s.id(), s.name(), it.title(), it.link(), urlKey, it.summary(), c.cat(), fmt(it.published()), fetchedAt, titleKey, cluster == null ? id : cluster);
                added++;
            }
            for (var k : c.keywords().entrySet()) jdbc.update("INSERT INTO news_keywords (news_id, keyword, score) VALUES (?,?,?)", id, k.getKey(), k.getValue());
        }
        return new Ingest(items.size(), added);
    }

    /** 발행 24시간 안의 기존 항목 중 제목 유사도가 임계값 이상이고 정형 제목 가드에 안 걸리면 그 묶음 id. 한 번 정해진 cluster_id 는 다시 계산하지 않는다. */
    private String findCluster(String title, String src, String titleKey, OffsetDateTime published) {
        if (NewsText.templateTitle(title, titleKey)) return null;
        var rows = jdbc.query("SELECT title_key, cluster_id, title, src FROM news_items WHERE published_at BETWEEN ? AND ?",
                (rs, i) -> new String[] { rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4) }, fmt(published.minusHours(24)), fmt(published.plusHours(24)));
        for (String[] r : rows) {
            if (NewsText.templateTitle(r[2], r[0]) || NewsText.photoSeries(title, src, r[2], r[3])) continue;
            if (NewsText.similarity(titleKey, r[0]) >= clusterSimilarity) return r[1];
        }
        return null;
    }

    /** 보관 기간(일)이 지난 항목 삭제 (published_at 기준). 삭제한 건수. */
    @Transactional
    public int purge(OffsetDateTime now, int retentionDays) {
        return jdbc.update("DELETE FROM news_items WHERE published_at < ?", fmt(now.minusDays(retentionDays)));
    }

    /* ───────── 소스 상태 ───────── */

    public Status status(String sourceId) {
        return jdbc.query("SELECT * FROM news_source_status WHERE source_id = ?",
                (rs, i) -> new Status(rs.getString("source_id"), rs.getString("last_ok_at"), rs.getString("last_try_at"), rs.getInt("fail_count"),
                        rs.getString("last_error"), rs.getString("etag"), rs.getString("last_modified"), rs.getString("body_hash")), sourceId)
                .stream().findFirst().orElse(new Status(sourceId, null, null, 0, null, null, null, null));
    }

    public void save(Status s) {
        jdbc.update("INSERT INTO news_source_status (source_id, last_ok_at, last_try_at, fail_count, last_error, etag, last_modified, body_hash) VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE last_ok_at=VALUES(last_ok_at), last_try_at=VALUES(last_try_at), fail_count=VALUES(fail_count), last_error=VALUES(last_error), etag=VALUES(etag), last_modified=VALUES(last_modified), body_hash=VALUES(body_hash)",
                s.sourceId(), s.lastOkAt(), s.lastTryAt(), s.failCount(), s.lastError(), s.etag(), s.lastModified(), s.bodyHash());
    }

    /* ───────── 조회 ───────── */

    private record Row(String id, String src, String title, String url, String summary, String cat, String publishedAt, String clusterId) {}

    /**
     * date 부터 거슬러 days 일(KST) 동안 발행된 대표 기사들. 같은 사건(cluster)은 가장 먼저 발행된 1건만 보이고 다른 언론사는 alsoIn 에 담는다.
     * 키워드 건수는 cat·keyword 필터와 무관하게 같은 범위의 대표 기사 기준.
     */
    public Map<String, Object> query(LocalDate date, int days, String cat, String keyword, int limit, OffsetDateTime now) {
        String start = date.minusDays(days - 1L) + "T00:00:00+09:00", end = date + "T23:59:59+09:00";
        List<Row> rows = jdbc.query("SELECT id, src, title, url, summary, cat, published_at, cluster_id FROM news_items WHERE cluster_id IN (SELECT cluster_id FROM news_items WHERE published_at BETWEEN ? AND ?) ORDER BY published_at, id",
                (rs, i) -> new Row(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8)), start, end);
        Map<String, List<Row>> clusters = new LinkedHashMap<>();
        for (Row r : rows) clusters.computeIfAbsent(r.clusterId(), k -> new ArrayList<>()).add(r);
        Map<String, List<String>> kw = new HashMap<>();
        jdbc.query("SELECT news_id, keyword FROM news_keywords WHERE news_id IN (SELECT id FROM news_items WHERE published_at BETWEEN ? AND ?)",
                (org.springframework.jdbc.core.RowCallbackHandler) rs -> { kw.computeIfAbsent(rs.getString(1), k -> new ArrayList<>()).add(rs.getString(2)); }, start, end);

        List<Map<String, Object>> items = new ArrayList<>();
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (String k : classifier.keywordNames()) counts.put(k, 0);
        for (List<Row> members : clusters.values()) {
            Row rep = members.get(0);                                  // published_at 오름차순이므로 가장 먼저 발행된 것
            if (rep.publishedAt().compareTo(start) < 0 || rep.publishedAt().compareTo(end) > 0) continue;   // 대표가 범위 밖이면 제외
            List<String> keys = kw.getOrDefault(rep.id(), List.of());
            for (String k : keys) counts.merge(k, 1, Integer::sum);
            if (cat != null && !cat.equals(rep.cat())) continue;
            if (keyword != null && !keys.contains(keyword)) continue;
            List<String> also = new ArrayList<>();
            for (Row m : members.subList(1, members.size())) if (!m.src().equals(rep.src()) && !also.contains(m.src())) also.add(m.src());
            Map<String, Object> o = new LinkedHashMap<>();
            o.put("id", rep.id()); o.put("cat", rep.cat()); o.put("title", rep.title()); o.put("sum", rep.summary()); o.put("url", rep.url());
            o.put("src", rep.src()); o.put("publishedAt", rep.publishedAt()); o.put("keywords", keys); o.put("alsoIn", also);
            items.add(o);
        }
        items.sort((a, b) -> ((String) b.get("publishedAt")).compareTo((String) a.get("publishedAt")));
        if (items.size() > limit) items = new ArrayList<>(items.subList(0, limit));

        List<Map<String, Object>> keywords = new ArrayList<>();
        counts.forEach((k, n) -> keywords.add(Map.of("k", k, "n", n)));

        List<Map<String, Object>> sources = new ArrayList<>();
        String updatedAt = null;
        for (FeedSource s : FeedSource.ALL) {
            Status st = status(s.id());
            if (st.lastOkAt() != null && (updatedAt == null || st.lastOkAt().compareTo(updatedAt) > 0)) updatedAt = st.lastOkAt();
            boolean stale = st.lastOkAt() == null || OffsetDateTime.parse(st.lastOkAt()).isBefore(now.minusHours(1));
            Map<String, Object> o = new LinkedHashMap<>();
            o.put("id", s.id()); o.put("name", s.name()); o.put("ok", st.lastOkAt() != null && st.failCount() == 0);
            o.put("lastOkAt", st.lastOkAt()); o.put("stale", stale); o.put("failCount", st.failCount()); o.put("lastError", st.lastError());
            sources.add(o);
        }
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("date", date.toString()); res.put("updatedAt", updatedAt); res.put("items", items); res.put("keywords", keywords); res.put("sources", sources);
        return res;
    }

    public record ClusterItem(String id, String title, String src, String url, String clusterId, String titleKey) {}
    /** 같은 사건 묶음 하나. count=묶음 전체 기사 수, sources=서로 다른 출처 수, keywords=묶음 전체 점수 합산 상위 5개. items 는 발행 순. */
    public record NewsCluster(String clusterId, String cat, List<String> keywords, int count, int sources, String repPublishedAt, List<ClusterItem> items) {}

    /**
     * 프로젝트 제안 입력의 후보(news-cluster-spec §2): date 부터 거슬러 days 일(KST) 안에 대표(가장 먼저 발행된 기사)가 있는 묶음 전부.
     * 고르기·정렬·크기 상한은 ClusterPicker 가 한다. 본문·요약은 읽지도 담지도 않는다.
     */
    public List<NewsCluster> candidates(LocalDate date, int days) {
        String start = date.minusDays(days - 1L) + "T00:00:00+09:00", end = date + "T23:59:59+09:00";
        record R(String id, String src, String title, String url, String cat, String published, String clusterId, String titleKey) {}
        List<R> rows = jdbc.query("SELECT id, src, title, url, cat, published_at, cluster_id, title_key FROM news_items WHERE cluster_id IN (SELECT cluster_id FROM news_items WHERE published_at BETWEEN ? AND ?) ORDER BY published_at, id",
                (rs, i) -> new R(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8)), start, end);
        Map<String, List<R>> clusters = new LinkedHashMap<>();
        for (R r : rows) clusters.computeIfAbsent(r.clusterId(), k -> new ArrayList<>()).add(r);
        Map<String, Map<String, Integer>> score = new HashMap<>();   // 기사 id → 키워드 → 점수
        jdbc.query("SELECT k.news_id, k.keyword, k.score FROM news_keywords k JOIN news_items i ON i.id = k.news_id WHERE i.cluster_id IN (SELECT cluster_id FROM news_items WHERE published_at BETWEEN ? AND ?)",
                (org.springframework.jdbc.core.RowCallbackHandler) rs -> { score.computeIfAbsent(rs.getString(1), k -> new HashMap<>()).merge(rs.getString(2), rs.getInt(3), Integer::sum); }, start, end);
        List<NewsCluster> out = new ArrayList<>();
        for (List<R> m : clusters.values()) {
            R rep = m.get(0);
            if (rep.published().compareTo(start) < 0 || rep.published().compareTo(end) > 0) continue;
            Map<String, Integer> sum = new HashMap<>();
            for (R r : m) score.getOrDefault(r.id(), Map.of()).forEach((k, v) -> sum.merge(k, v, Integer::sum));
            List<String> kws = sum.entrySet().stream()
                    .sorted((a, b) -> a.getValue().equals(b.getValue()) ? a.getKey().compareTo(b.getKey()) : Integer.compare(b.getValue(), a.getValue()))
                    .map(Map.Entry::getKey).filter(k -> k.length() <= 12).limit(5).toList();
            List<ClusterItem> items = new ArrayList<>();
            java.util.Set<String> srcs = new java.util.HashSet<>();
            for (R r : m) { srcs.add(r.src()); items.add(new ClusterItem(r.id(), r.title(), r.src(), r.url(), r.clusterId(), r.titleKey())); }
            out.add(new NewsCluster(rep.clusterId(), rep.cat(), kws, m.size(), srcs.size(), rep.published(), items));
        }
        return out;
    }
}
