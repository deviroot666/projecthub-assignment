package com.projecthub.news;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** 수집 대상 RSS 한 곳. 설정은 코드에 고정하고 사용자 입력으로 URL 을 받지 않는다(SSRF 방지). */
public record FeedSource(String id, String name, String url, String defaultCat, int intervalMinutes) {

    public static final List<FeedSource> ALL = List.of(
            new FeedSource("yna-all", "연합뉴스", "https://www.yna.co.kr/rss/news.xml", "기타", 15),
            new FeedSource("yna-society", "연합뉴스", "https://www.yna.co.kr/rss/society.xml", "사회", 15),
            new FeedSource("khan-society", "경향신문", "https://www.khan.co.kr/rss/rssdata/society_news.xml", "사회", 15),
            new FeedSource("hani-society", "한겨레", "https://www.hani.co.kr/rss/society/", "사회", 15),
            new FeedSource("donga-society", "동아일보", "https://rss.donga.com/national.xml", "사회", 15),
            new FeedSource("mk-all", "매일경제", "https://www.mk.co.kr/rss/30000001/", "기타", 15),
            new FeedSource("sbs-society", "SBS", "https://news.sbs.co.kr/news/SectionRssFeed.do?sectionId=02&plink=RSSREADER", "사회", 15),
            new FeedSource("newsis-flash", "뉴시스", "https://www.newsis.com/RSS/sokbo.xml", "기타", 30));

    /** 서버가 접속해도 되는 호스트 (소스 URL 과 리다이렉트 목적지 모두 여기 안이어야 한다). */
    public static final Set<String> ALLOWED_HOSTS = Set.of("www.yna.co.kr", "www.khan.co.kr", "www.hani.co.kr",
            "rss.donga.com", "www.mk.co.kr", "news.sbs.co.kr", "www.newsis.com");

    /** 기사 링크로 허용하는 도메인(소스별). 이 도메인과 그 하위 도메인만. 실측(2026-12-06, 8개 피드 549건)은 전부 이 안이었다. */
    public static final java.util.Map<String, java.util.Set<String>> LINK_DOMAINS = java.util.Map.of(
            "yna-all", Set.of("yna.co.kr"), "yna-society", Set.of("yna.co.kr"), "khan-society", Set.of("khan.co.kr"),
            "hani-society", Set.of("hani.co.kr"), "donga-society", Set.of("donga.com"), "mk-all", Set.of("mk.co.kr"),
            "sbs-society", Set.of("sbs.co.kr"), "newsis-flash", Set.of("newsis.com"));

    /** 항목 링크가 이 소스의 도메인(또는 하위 도메인)인가. 모르는 소스 ID 는 거부. */
    public static boolean linkAllowed(String sourceId, String link) {
        try {
            String h = URI.create(link).getHost();
            if (h == null) return false;
            h = h.toLowerCase(Locale.ROOT);
            for (String d : LINK_DOMAINS.getOrDefault(sourceId, Set.of())) if (h.equals(d) || h.endsWith("." + d)) return true;
            return false;
        } catch (IllegalArgumentException e) { return false; }
    }

    /** https, 기본 포트, userinfo 없음, 호스트가 허용 목록에 정확히 일치. */
    public static boolean allowed(URI u) {
        if (u == null || u.getScheme() == null || u.getHost() == null) return false;
        if (!u.getScheme().equalsIgnoreCase("https")) return false;
        if (u.getUserInfo() != null) return false;
        if (u.getPort() != -1 && u.getPort() != 443) return false;
        return ALLOWED_HOSTS.contains(u.getHost().toLowerCase(Locale.ROOT));
    }
}
