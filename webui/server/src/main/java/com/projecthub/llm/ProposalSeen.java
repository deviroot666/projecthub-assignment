package com.projecthub.llm;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * 사용자별 "이미 제안한·만든 뉴스 묶음" 기록(news-cluster-spec §4). 묶음 id 와 사용자 id 와 시각만 저장하고 제안 내용은 저장하지 않는다.
 * 모든 조회·기록은 user_id 로 걸러 다른 사용자의 기록은 보지도 바꾸지도 못한다.
 */
@Component
public class ProposalSeen {
    public static final String PROPOSED = "proposed", CREATED = "created";
    /** 보관 기간(뉴스 보관 14일과 같음). 이보다 오래된 기록은 기록할 때 지운다. */
    static final long KEEP_DAYS = 14;

    private final JdbcTemplate jdbc;

    public ProposalSeen(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** 묶음 id → (상태 → 시각). */
    public Map<String, Map<String, OffsetDateTime>> load(long userId) {
        Map<String, Map<String, OffsetDateTime>> out = new HashMap<>();
        jdbc.query("SELECT cluster_id, status, at FROM proposal_seen WHERE user_id = ?",
                (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
                    try { out.computeIfAbsent(rs.getString(1), k -> new HashMap<>()).put(rs.getString(2), OffsetDateTime.parse(rs.getString(3))); }
                    catch (RuntimeException ignored) { }
                }, userId);
        return out;
    }

    public void record(long userId, List<String> clusterIds, String status, OffsetDateTime now) {
        String at = com.projecthub.news.NewsText.ISO_KST.format(now);
        for (String c : clusterIds) {
            jdbc.update("DELETE FROM proposal_seen WHERE user_id = ? AND cluster_id = ? AND status = ?", userId, c, status);
            jdbc.update("INSERT INTO proposal_seen (user_id, cluster_id, status, at) VALUES (?,?,?,?)", userId, c, status, at);
        }
        String cutoff = com.projecthub.news.NewsText.ISO_KST.format(now.minusDays(KEEP_DAYS));
        jdbc.update("DELETE FROM proposal_seen WHERE at < ?", cutoff);
    }

    /** 뉴스 기사 id → 묶음 id (없는 id 는 무시). */
    public List<String> clustersOf(List<String> newsIds) {
        java.util.LinkedHashSet<String> out = new java.util.LinkedHashSet<>();
        for (String id : newsIds) out.addAll(jdbc.query("SELECT cluster_id FROM news_items WHERE id = ?", (rs, i) -> rs.getString(1), id));
        return List.copyOf(out);
    }
}
