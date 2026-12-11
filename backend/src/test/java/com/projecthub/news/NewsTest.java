package com.projecthub.news;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import jakarta.servlet.http.Cookie;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 뉴스 수집·분류·조회. 실제 네트워크는 쓰지 않고, 기사 문장 대신 만들어 낸 제목·고정 XML 만 쓴다. */
@SpringBootTest(properties = { "spring.datasource.url=jdbc:h2:mem:newstest;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false",
        "app.rate.signup-max=1000", "app.rate.login-ip-max=1000" })
@AutoConfigureMockMvc
class NewsTest {
    static final OffsetDateTime NOW = OffsetDateTime.parse("2026-12-06T15:00:00+09:00");
    static final FeedSource YNA = FeedSource.ALL.get(0), KHAN = FeedSource.ALL.get(2), HANI = FeedSource.ALL.get(3);

    /** 테스트용 수집기: 소스별 고정 응답 또는 오류 */
    static class Stub implements FeedFetcher {
        final Map<String, byte[]> xml = new java.util.HashMap<>();
        final Map<String, String> errors = new java.util.HashMap<>();
        final AtomicInteger calls = new AtomicInteger();
        String lastEtag;
        public Result fetch(FeedSource s, String etag, String lastModified) throws FetchException {
            calls.incrementAndGet(); lastEtag = etag;
            if (errors.containsKey(s.id())) throw new FetchException(errors.get(s.id()));
            return new Result(false, xml.getOrDefault(s.id(), rss().getBytes(UTF_8)), "\"v1\"", null);
        }
    }

    @TestConfiguration
    static class Cfg {
        @Bean @Primary FeedFetcher stubFetcher() { return new Stub(); }
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired NewsService service;
    @Autowired NewsClassifier classifier;
    @Autowired FeedFetcher stub;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper om;

    Stub stub() { return (Stub) stub; }
    NewsCollector collector() { return new NewsCollector(stub, service, 0, 300, 14); }

    @BeforeEach
    void clean() {
        jdbc.update("DELETE FROM news_items");
        jdbc.update("DELETE FROM news_source_status");
        stub().xml.clear(); stub().errors.clear(); stub().calls.set(0);
    }

    static String item(String title, String link, String desc, String date) {
        return "<item><title>" + title + "</title><link>" + link + "</link><description><![CDATA[" + desc + "]]></description>"
                + (date == null ? "" : date.startsWith("dc:") ? "<dc:date>" + date.substring(3) + "</dc:date>" : "<pubDate>" + date + "</pubDate>") + "</item>";
    }

    static String rss(String... items) {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\"?><rss version=\"2.0\" xmlns:content=\"http://purl.org/rss/1.0/modules/content/\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\"><channel><title>t</title>"
                + String.join("", items) + "</channel></rss>";
    }

    int count(String sql, Object... args) { return jdbc.queryForObject(sql, Integer.class, args); }

    /* ───────── 파싱: 날짜, 요약, 본문 미저장 ───────── */

    @Test
    @DisplayName("날짜 형식: RFC-822(앞자리 0 없음, +0900, +09:00, GMT), ISO(dc:date), 없음 → 수집 시각")
    void dateFormats() throws Exception {
        String xml = rss(
                item("가짜 제목 하나", "https://www.yna.co.kr/view/A1", "", "Sun, 6 Dec 2026 10:00:00 +0900"),
                item("가짜 제목 둘", "https://www.yna.co.kr/view/A2", "", "Sun, 6 Dec 2026 11:00:00 +09:00"),
                item("가짜 제목 셋", "https://www.yna.co.kr/view/A3", "", "dc:2026-12-06T12:30:00+09:00"),
                item("가짜 제목 넷", "https://www.yna.co.kr/view/A4", "", "Sun, 6 Dec 2026 04:00:00 GMT"),
                item("가짜 제목 다섯", "https://www.yna.co.kr/view/A5", "", null),
                item("가짜 제목 여섯", "https://www.yna.co.kr/view/A6", "", "엉터리 날짜"));
        List<NewsText.Item> items = NewsText.parseRss(xml.getBytes(UTF_8), NOW);
        assertEquals(6, items.size());
        assertEquals("2026-12-06T10:00:00+09:00", items.get(0).published().format(NewsText.ISO_KST));
        assertEquals("2026-12-06T11:00:00+09:00", items.get(1).published().format(NewsText.ISO_KST));
        assertEquals("2026-12-06T12:30:00+09:00", items.get(2).published().format(NewsText.ISO_KST));
        assertEquals("2026-12-06T13:00:00+09:00", items.get(3).published().format(NewsText.ISO_KST));
        assertEquals("2026-12-06T15:00:00+09:00", items.get(4).published().format(NewsText.ISO_KST));
        assertEquals("2026-12-06T15:00:00+09:00", items.get(5).published().format(NewsText.ISO_KST));
    }

    @Test
    @DisplayName("요약은 140자 이하로 절단, 태그 제거, content:encoded 와 이미지는 저장하지 않음, 위험한 링크 제외")
    void summaryTruncationAndNoBody() {
        String longDesc = "<table><tr><td><img src=\"https://x/y.jpg\"></td></tr></table><p>" + "첫 문장은 이렇게 끝난다. ".repeat(3) + "두번째 문장도 길게 이어진다. ".repeat(20) + "</p>";
        String xml = "<?xml version=\"1.0\"?><rss version=\"2.0\" xmlns:content=\"http://purl.org/rss/1.0/modules/content/\"><channel>"
                + "<item><title>긴 요약 항목</title><link>https://www.yna.co.kr/view/L1</link><description><![CDATA[" + longDesc + "]]></description>"
                + "<content:encoded><![CDATA[BODY_MARKER_SHOULD_NOT_BE_STORED 본문 전체]]></content:encoded><pubDate>Sun, 6 Dec 2026 09:00:00 +0900</pubDate></item>"
                + "<item><title>위험 링크</title><link>javascript:alert(1)</link><description>x</description></item>"
                + "<item><title></title><link>https://www.yna.co.kr/view/L3</link></item></channel></rss>";
        stub().xml.put("yna-all", xml.getBytes(UTF_8));
        assertEquals("ok", collector().collect(YNA, NOW).result());
        assertEquals(1, count("SELECT COUNT(*) FROM news_items"));
        String sum = jdbc.queryForObject("SELECT summary FROM news_items", String.class);
        assertTrue(sum.length() <= 140, "길이 " + sum.length());
        assertTrue(sum.endsWith("…") && !sum.contains("<") && !sum.contains("img"), sum);
        int hits = count("SELECT COUNT(*) FROM news_items WHERE title LIKE '%BODY_MARKER%' OR summary LIKE '%BODY_MARKER%' OR url LIKE '%BODY_MARKER%'");
        assertEquals(0, hits);
        assertEquals("짧은 요약", NewsText.summarize("<p>짧은&nbsp;요약</p>"));
    }

    @Test
    @DisplayName("링크 정규화: utm_*·cp·from·ref·프래그먼트·www·끝 슬래시 제거, 같은 링크는 하나로")
    void urlNormalizeAndDedupe() {
        assertEquals("https://yna.co.kr/view/A?id=1", NewsText.normalizeUrl("http://WWW.yna.co.kr/view/A/?utm_source=a&id=1&cp=2&from=x&ref=y#top"));
        assertEquals("https://yna.co.kr/view/A", NewsText.normalizeUrl("https://www.yna.co.kr/view/A/"));
        assertNotEquals(NewsText.normalizeUrl("https://www.yna.co.kr/view/A?id=1"), NewsText.normalizeUrl("https://www.yna.co.kr/view/A?id=2"));
        String xml = rss(item("같은 기사 가짜", "https://www.yna.co.kr/view/D1?utm_source=a", "요약", "Sun, 6 Dec 2026 10:00:00 +0900"),
                item("같은 기사 가짜", "https://www.yna.co.kr/view/D1/?cp=3", "요약", "Sun, 6 Dec 2026 10:00:00 +0900"));
        stub().xml.put("yna-all", xml.getBytes(UTF_8));
        NewsCollector.Outcome o = collector().collect(YNA, NOW);
        assertEquals(1, count("SELECT COUNT(*) FROM news_items"));
        assertEquals(2, o.seen());
        assertEquals(1, o.added());
    }

    /* ───────── 재수집: 변경 없음, 같은 링크 갱신 ───────── */

    @Test
    @DisplayName("같은 내용 재수집은 건너뛰고(unchanged), 같은 링크의 제목 변경은 새 항목 없이 갱신, ETag 재전송")
    void recollectUnchangedAndUpdate() {
        String v1 = rss(item("처음 가짜 제목", "https://www.yna.co.kr/view/U1", "요약", "Sun, 6 Dec 2026 10:00:00 +0900"));
        stub().xml.put("yna-all", v1.getBytes(UTF_8));
        assertEquals("ok", collector().collect(YNA, NOW).result());
        assertEquals("unchanged", collector().collect(YNA, NOW.plusMinutes(15)).result());
        assertEquals("\"v1\"", stub().lastEtag);   // 두 번째 요청에 저장된 ETag 를 보냈다
        String v2 = rss(item("바뀐 가짜 제목", "https://www.yna.co.kr/view/U1", "요약", "Sun, 6 Dec 2026 10:00:00 +0900"));
        stub().xml.put("yna-all", v2.getBytes(UTF_8));
        NewsCollector.Outcome o = collector().collect(YNA, NOW.plusMinutes(30));
        assertEquals(0, o.added());
        assertEquals("바뀐 가짜 제목", jdbc.queryForObject("SELECT title FROM news_items", String.class));
        assertEquals(1, count("SELECT COUNT(*) FROM news_items"));
    }

    /* ───────── 분류 ───────── */

    @Test
    @DisplayName("분류: 겨울 폭우·캠핑·북중 등 맞는 것은 부여하고 오탐 형태(하자, 추락, 중국 단독, 콘서트)는 부여하지 않는다")
    void classification() {
        OffsetDateTime dec = NOW, jul = OffsetDateTime.parse("2026-07-06T10:00:00+09:00");
        var rain = classifier.classify("겨울 폭우에 도로 침수 정전 잇따라", "", dec, "기타");
        assertTrue(rain.keywords().containsKey("겨울 폭우")); assertEquals("날씨·재난", rain.cat());
        var camp = classifier.classify("캠핑카 3대가 불어난 강물에 고립", "텐트 철수", dec, "사회");
        assertTrue(camp.keywords().containsKey("캠핑 안전")); assertEquals("사고", camp.cat());
        var nk = classifier.classify("노동신문 사설 김정은 방중 평가", "", dec, "기타");
        assertTrue(nk.keywords().containsKey("북중 관계"));
        var transit = classifier.classify("서울교통공사 임단협 타결", "지하철 정상 운행", dec, "사회");
        assertTrue(transit.keywords().containsKey("대중교통 운행")); assertEquals("경제·산업", transit.cat());
        var build = classifier.classify("아파트 부실시공 영업정지 사전통지", "", dec, "사회");
        assertTrue(build.keywords().containsKey("시공 품질·산업재해"));
        // 오탐 방지
        assertTrue(classifier.classify("친구가 약속을 어기자 하자가 있다며 따졌다", "", dec, "사회").keywords().isEmpty());
        assertTrue(classifier.classify("전투기 훈련 중 추락 사고", "엔화 추락", dec, "사회").keywords().isEmpty());
        assertTrue(classifier.classify("뉴욕에서 중국인 대상 사건", "남중국해 충돌", dec, "사회").keywords().isEmpty());
        assertTrue(classifier.classify("폭우 뚫고 콘서트 열려", "", dec, "기타").keywords().isEmpty());
        assertTrue(classifier.classify("버스 운행 시작", "관광 버스 신규 노선", dec, "기타").keywords().isEmpty());
        assertTrue(classifier.classify("산재보험 재정 적자 확대", "산업재해 보상", dec, "기타").keywords().isEmpty());
        // V2: 캠핑 단어만 있고 안전 낱말(사고·고립 등)이 없으면 부여하지 않는다(V1의 알려진 한계가 V2에서 줄어듦, NewsRulesTest 참고)
        assertTrue(classifier.classify("캠핑 용품 할인 행사", "", dec, "기타").keywords().isEmpty());
        assertTrue(classifier.classify("텐트 고립 일산화탄소", "", dec, "기타").keywords().isEmpty(), "약한 단어만으론 부여 안 됨");
        // 계절 조건: 7월 + 겨울/12월 단어 없음 → 폭우 키워드 미부여
        assertFalse(classifier.classify("장마철 집중호우 피해", "", jul, "기타").keywords().containsKey("겨울 폭우"));
        assertTrue(classifier.classify("겨울 같은 집중호우 피해", "", jul, "기타").keywords().containsKey("겨울 폭우"));
        // 피드 기본 분류
        assertEquals("사회", classifier.classify("평범한 지역 소식", "", dec, "사회").cat());
        assertEquals("정치", classifier.classify("국회 본회의 일정 조율", "", dec, "기타").cat());
    }

    @Test
    @DisplayName("T-11 A-3: 소스 도메인(및 하위 도메인) 밖 링크 항목은 저장하지 않는다")
    void linkHostRestriction() {
        assertTrue(FeedSource.linkAllowed("yna-all", "https://www.yna.co.kr/view/A1"));
        assertTrue(FeedSource.linkAllowed("yna-all", "https://m.yna.co.kr/view/A1"));
        assertTrue(FeedSource.linkAllowed("donga-society", "https://www.donga.com/news/x"));
        assertFalse(FeedSource.linkAllowed("yna-all", "https://www.khan.co.kr/a/1"), "다른 소스의 도메인");
        assertFalse(FeedSource.linkAllowed("yna-all", "https://yna.co.kr.evil.example/a"));
        assertFalse(FeedSource.linkAllowed("yna-all", "https://evilyna.co.kr/a"));
        assertFalse(FeedSource.linkAllowed("nope", "https://www.yna.co.kr/a"), "모르는 소스");
        stub().xml.put("yna-all", rss(item("안쪽 링크 정상 기사", "https://www.yna.co.kr/view/H1", "요약", "Sun, 6 Dec 2026 10:00:00 +0900"),
                item("바깥 링크 수상한 기사", "https://phish.example/view/H2", "요약", "Sun, 6 Dec 2026 10:10:00 +0900")).getBytes(UTF_8));
        collector().collect(YNA, NOW);
        assertEquals(1, count("SELECT COUNT(*) FROM news_items"));
        assertEquals(0, count("SELECT COUNT(*) FROM news_items WHERE url LIKE '%phish%'"));
    }

    /* ───────── 묶기와 조회 ───────── */

    @Test
    @DisplayName("제목이 거의 같은 기사는 한 묶음: 대표는 먼저 발행된 것, 다른 언론사는 alsoIn")
    void clusteringAndQuery() {
        stub().xml.put("yna-all", rss(item("겨울 폭우에 도로 침수 정전 잇따라", "https://www.yna.co.kr/view/C1", "요약", "Sun, 6 Dec 2026 10:00:00 +0900")).getBytes(UTF_8));
        stub().xml.put("khan-society", rss(item("[속보] 겨울 폭우에 도로 침수…정전 잇따라", "https://www.khan.co.kr/a/C2", "요약", "Sun, 6 Dec 2026 10:20:00 +0900"),
                item("전혀 다른 지역 행사 소식입니다", "https://www.khan.co.kr/a/C3", "", "Sun, 6 Dec 2026 11:00:00 +0900")).getBytes(UTF_8));
        collector().collect(KHAN, NOW);       // 늦게 발행된 쪽을 먼저 저장해도 대표는 먼저 발행된 연합이어야 한다
        collector().collect(YNA, NOW);
        assertEquals(3, count("SELECT COUNT(*) FROM news_items"));
        assertEquals(2, count("SELECT COUNT(DISTINCT cluster_id) FROM news_items"));
        Map<String, Object> res = service.query(LocalDate.of(2026, 12, 6), 1, null, null, 30, NOW);
        List<Map<String, Object>> items = (List<Map<String, Object>>) res.get("items");
        assertEquals(2, items.size());
        Map<String, Object> rain = items.stream().filter(i -> ((String) i.get("title")).contains("폭우")).findFirst().orElseThrow();
        assertEquals("연합뉴스", rain.get("src"));
        assertEquals(List.of("경향신문"), rain.get("alsoIn"));
        assertEquals(List.of("겨울 폭우"), rain.get("keywords"));
        assertEquals("날씨·재난", rain.get("cat"));
        assertTrue(((String) items.get(0).get("publishedAt")).compareTo((String) items.get(1).get("publishedAt")) >= 0, "최신순");
        List<Map<String, Object>> kws = (List<Map<String, Object>>) res.get("keywords");
        assertEquals(5, kws.size());
        assertEquals(1, kws.stream().filter(k -> k.get("k").equals("겨울 폭우")).findFirst().orElseThrow().get("n"));
        // 필터
        assertEquals(1, ((List<?>) service.query(LocalDate.of(2026, 12, 6), 1, "날씨·재난", null, 30, NOW).get("items")).size());
        assertEquals(0, ((List<?>) service.query(LocalDate.of(2026, 12, 6), 1, null, "캠핑 안전", 30, NOW).get("items")).size());
        assertEquals(1, ((List<?>) service.query(LocalDate.of(2026, 12, 6), 1, null, null, 1, NOW).get("items")).size());
        assertEquals(0, ((List<?>) service.query(LocalDate.of(2026, 12, 5), 1, null, null, 30, NOW).get("items")).size());
    }

    @Test
    @DisplayName("T-15 묶기: 유사도 0.6~0.8 도 한 묶음, 정형 제목(중간순위·날짜 알림)과 같은 출처 [사진] 연작은 안 묶고, 정해진 cluster_id 는 바뀌지 않는다")
    void clusterThresholdAndGuard() throws Exception {
        // 표본에서 유사도 0.6~0.8(0.8 이상이 아님)인 같은 사건 쌍 하나
        String t1 = null, t2 = null;
        for (var p : tools.jackson.databind.json.JsonMapper.builder().build().readTree(getClass().getResourceAsStream("/news-rules-testcases.json")).get("clusterPairs")) {
            String a = p.get("a").get("title").asString(), b = p.get("b").get("title").asString();
            double j = NewsText.similarity(NewsText.titleKey(a), NewsText.titleKey(b));
            if (j >= 0.6 && j < 0.8 && p.get("sameEvent").asBoolean()) { t1 = a; t2 = b; break; }
        }
        assertTrue(t1 != null);
        stub().xml.put("yna-all", rss(
                item(t1, "https://www.yna.co.kr/view/D1", "", "Sun, 6 Dec 2026 10:00:00 +0900"),
                item("[가상농구 중간순위] 6일", "https://www.yna.co.kr/view/D2", "", "Sun, 6 Dec 2026 10:01:00 +0900"),
                item("[사진] 가누리, 밀어넣기 공격 성공", "https://www.yna.co.kr/view/D3", "", "Sun, 6 Dec 2026 10:02:00 +0900"),
                item("12월6일 인사", "https://www.yna.co.kr/view/D4", "", "Sun, 6 Dec 2026 10:03:00 +0900")).getBytes(UTF_8));
        stub().xml.put("khan-society", rss(
                item(t2, "https://www.khan.co.kr/a/D5", "", "Sun, 6 Dec 2026 10:20:00 +0900"),
                item("[가상농구 중간순위] 7일", "https://www.khan.co.kr/a/D6", "", "Sun, 6 Dec 2026 10:21:00 +0900"),
                item("[사진] 서울 도심 눈 덮인 설경 풍경", "https://www.khan.co.kr/a/D7", "", "Sun, 6 Dec 2026 10:22:00 +0900"),
                item("12월7일 인사", "https://www.khan.co.kr/a/D8", "", "Sun, 6 Dec 2026 10:23:00 +0900")).getBytes(UTF_8));
        collector().collect(YNA, NOW);
        collector().collect(KHAN, NOW);
        // 정치 기사 2건은 한 묶음(0.6~0.8), 나머지 6건은 각자 따로 → 묶음 7개
        assertEquals(7, count("SELECT COUNT(DISTINCT cluster_id) FROM news_items"));
        assertEquals(1, count("SELECT COUNT(*) FROM (SELECT cluster_id FROM news_items GROUP BY cluster_id HAVING COUNT(*) = 2)"));
        String before = jdbc.queryForObject("SELECT cluster_id FROM news_items WHERE url LIKE '%D5'", String.class);
        collector().collect(KHAN, NOW);       // 다시 수집해도 cluster_id 는 그대로
        assertEquals(before, jdbc.queryForObject("SELECT cluster_id FROM news_items WHERE url LIKE '%D5'", String.class));
    }

    /* ───────── 실패 격리, 백오프 ───────── */

    @Test
    @DisplayName("한 소스가 실패해도 다른 소스는 수집되고, 실패 횟수·사유·stale 이 기록되며 3회부터 백오프")
    void failureIsolationAndBackoff() {
        stub().errors.put("khan-society", "http_503");
        stub().xml.put("yna-all", rss(item("정상 소스의 가짜 기사", "https://www.yna.co.kr/view/F1", "요약", "Sun, 6 Dec 2026 10:00:00 +0900")).getBytes(UTF_8));
        NewsCollector c = collector();
        assertEquals("http_503", c.collect(KHAN, NOW).result());
        assertEquals("ok", c.collect(YNA, NOW).result());
        assertEquals(1, count("SELECT COUNT(*) FROM news_items"));
        assertEquals(1, service.status("khan-society").failCount());
        assertEquals("http_503", service.status("khan-society").lastError());
        c.collect(KHAN, NOW.plusMinutes(15)); c.collect(KHAN, NOW.plusMinutes(30));
        assertEquals(3, service.status("khan-society").failCount());
        assertEquals(15, NewsCollector.delayFor(KHAN, 2).toMinutes());
        assertEquals(30, NewsCollector.delayFor(KHAN, 3).toMinutes());
        assertEquals(60, NewsCollector.delayFor(KHAN, 4).toMinutes());
        assertEquals(120, NewsCollector.delayFor(KHAN, 5).toMinutes());
        assertEquals(120, NewsCollector.delayFor(KHAN, 20).toMinutes());
        assertFalse(c.due(KHAN, NOW.plusMinutes(30).plusMinutes(20)), "백오프 중에는 아직 아님");
        assertTrue(c.due(KHAN, NOW.plusMinutes(30).plusMinutes(40)));
        // 성공하면 실패 횟수 초기화
        stub().errors.clear();
        stub().xml.put("khan-society", rss(item("복구된 가짜 기사", "https://www.khan.co.kr/a/F2", "", "Sun, 6 Dec 2026 12:00:00 +0900")).getBytes(UTF_8));
        assertEquals("ok", c.collect(KHAN, NOW.plusHours(2)).result());
        assertEquals(0, service.status("khan-society").failCount());
        // API 상태: 성공 소스 ok, 한 번도 성공 못 한 소스는 stale
        Map<String, Object> res = service.query(LocalDate.of(2026, 12, 6), 1, null, null, 30, NOW.plusHours(2));
        List<Map<String, Object>> sources = (List<Map<String, Object>>) res.get("sources");
        assertEquals(8, sources.size());
        assertEquals(true, sources.stream().filter(s -> s.get("id").equals("yna-all")).findFirst().orElseThrow().get("stale"), "2시간 전 성공이라 stale");
        assertEquals(false, sources.stream().filter(s -> s.get("id").equals("khan-society")).findFirst().orElseThrow().get("stale"));
        assertEquals(true, sources.stream().filter(s -> s.get("id").equals("hani-society")).findFirst().orElseThrow().get("stale"));
    }

    /* ───────── 보안: XXE, allowlist ───────── */

    @Test
    @DisplayName("XXE: DOCTYPE·외부 엔티티가 있는 XML 은 거부(parse_error)되고 로컬 파일 내용은 저장되지 않는다")
    void xxeBlocked() throws Exception {
        Path secret = Files.createTempFile("xxe-secret", ".txt");
        Files.writeString(secret, "XXE_SECRET_MARKER_12345");
        try {
            String xml = "<?xml version=\"1.0\"?><!DOCTYPE rss [<!ENTITY xxe SYSTEM \"" + secret.toUri() + "\">]><rss version=\"2.0\"><channel>"
                    + "<item><title>&xxe;</title><link>https://www.yna.co.kr/view/X1</link><description>&xxe;</description></item></channel></rss>";
            assertThrows(Exception.class, () -> NewsText.parseRss(xml.getBytes(UTF_8), NOW));
            stub().xml.put("yna-all", xml.getBytes(UTF_8));
            assertEquals("parse_error", collector().collect(YNA, NOW).result());
            assertEquals(0, count("SELECT COUNT(*) FROM news_items"));
            assertEquals("parse_error", service.status("yna-all").lastError());
            // 엔티티 확장 폭탄(billion laughs)도 같은 이유로 거부
            String bomb = "<?xml version=\"1.0\"?><!DOCTYPE lolz [<!ENTITY a \"lol\"><!ENTITY b \"&a;&a;&a;&a;\">]><rss><channel><item><title>&b;</title><link>https://www.yna.co.kr/x</link></item></channel></rss>";
            assertThrows(Exception.class, () -> NewsText.parseRss(bomb.getBytes(UTF_8), NOW));
        } finally { Files.deleteIfExists(secret); }
    }

    @Test
    @DisplayName("SSRF: 허용 목록 밖 호스트·http·포트·userinfo·비슷한 이름은 접속하지 않고 blocked_host")
    void allowList() {
        assertTrue(FeedSource.allowed(java.net.URI.create("https://www.yna.co.kr/rss/news.xml")));
        assertTrue(FeedSource.allowed(java.net.URI.create("https://rss.donga.com/national.xml")));
        for (String bad : List.of("http://www.yna.co.kr/rss/news.xml", "https://evil.example/rss", "https://www.yna.co.kr.evil.example/rss",
                "https://www.yna.co.kr@evil.example/rss", "https://evil.example/@www.yna.co.kr", "https://www.yna.co.kr:8443/rss",
                "https://localhost/rss", "https://127.0.0.1/rss", "https://169.254.169.254/latest", "file:///etc/passwd", "ftp://www.yna.co.kr/x"))
            assertFalse(FeedSource.allowed(java.net.URI.create(bad)), bad);
        FeedSource evil = new FeedSource("evil", "x", "https://evil.example/rss", "기타", 15);
        var ex = assertThrows(FeedFetcher.FetchException.class, () -> new HttpFeedFetcher().fetch(evil, null, null));
        assertEquals("blocked_host", ex.code);
        assertEquals(8, FeedSource.ALL.size());
        for (FeedSource s : FeedSource.ALL) assertTrue(FeedSource.allowed(java.net.URI.create(s.url())), s.id());
    }

    /* ───────── 보관 ───────── */

    @Test
    @DisplayName("14일이 지난 기사는 삭제되고 키워드도 함께 지워진다")
    void retention() {
        stub().xml.put("yna-all", rss(
                item("겨울 폭우 가짜 오래된 기사", "https://www.yna.co.kr/view/R1", "", "Sat, 21 Nov 2026 10:00:00 +0900"),
                item("겨울 폭우 가짜 최근 기사 하나", "https://www.yna.co.kr/view/R2", "", "Sun, 6 Dec 2026 10:00:00 +0900")).getBytes(UTF_8));
        collector().collect(YNA, NOW);
        assertEquals(2, count("SELECT COUNT(*) FROM news_items"));
        assertEquals(1, service.purge(NOW, 14));
        assertEquals(1, count("SELECT COUNT(*) FROM news_items"));
        assertEquals(1, count("SELECT COUNT(*) FROM news_keywords"));
    }

    /* ───────── API ───────── */

    Cookie login(String email) throws Exception {
        String body = "{\"email\":\"" + email + "\",\"password\":\"correct-horse-1\"}";
        mvc.perform(MockMvcRequestBuilders.post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
        MvcResult r = mvc.perform(MockMvcRequestBuilders.post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
        return r.getResponse().getCookie("sid");
    }

    @Test
    @DisplayName("API: 로그인 필요(401), 응답 형식, 잘못된 파라미터 400")
    void apiAuthAndShape() throws Exception {
        assertEquals(401, mvc.perform(MockMvcRequestBuilders.get("/api/news")).andReturn().getResponse().getStatus());
        assertEquals(401, mvc.perform(MockMvcRequestBuilders.post("/api/news/refresh")).andReturn().getResponse().getStatus());
        stub().xml.put("yna-all", rss(item("겨울 폭우 가짜 소식", "https://www.yna.co.kr/view/P1", "짧은 요약", "Sun, 6 Dec 2026 10:00:00 +0900")).getBytes(UTF_8));
        collector().collect(YNA, NOW);
        Cookie c = login("news-api@example.com");
        MvcResult ok = mvc.perform(MockMvcRequestBuilders.get("/api/news?date=2026-12-06&days=1&limit=10").cookie(c)).andReturn();
        assertEquals(200, ok.getResponse().getStatus());
        JsonNode j = om.readTree(ok.getResponse().getContentAsString(UTF_8));
        assertEquals("2026-12-06", j.get("date").asText());
        JsonNode first = j.get("items").get(0);
        for (String f : List.of("id", "cat", "title", "sum", "url", "src", "publishedAt", "keywords", "alsoIn")) assertTrue(first.has(f), f);
        assertTrue(first.get("id").asText().startsWith("n"));
        assertEquals("연합뉴스", first.get("src").asText());
        assertEquals(5, j.get("keywords").size());
        assertEquals(8, j.get("sources").size());
        assertTrue(j.has("updatedAt") && !j.get("updatedAt").isNull());
        for (String bad : List.of("date=2026-13-45", "date=abc", "days=9", "limit=0", "limit=1000", "limit=x", "cat=없는분류", "keyword=없는키워드"))
            assertEquals(400, mvc.perform(MockMvcRequestBuilders.get("/api/news?" + bad).cookie(c)).andReturn().getResponse().getStatus(), bad);
    }

    @Test
    @DisplayName("API: 수동 새로고침은 로그인 필요, 202 로 시작하고 곧바로 다시 부르면 429(Retry-After)")
    void apiManualRefresh() throws Exception {
        Cookie c = login("news-refresh@example.com");
        stub().xml.put("yna-all", rss(item("겨울 폭우 새로고침 가짜", "https://www.yna.co.kr/view/M1", "요약", "Sun, 6 Dec 2026 10:00:00 +0900")).getBytes(UTF_8));
        MvcResult r1 = mvc.perform(MockMvcRequestBuilders.post("/api/news/refresh").cookie(c)).andReturn();
        assertEquals(202, r1.getResponse().getStatus());
        MvcResult r2 = mvc.perform(MockMvcRequestBuilders.post("/api/news/refresh").cookie(c)).andReturn();
        assertEquals(429, r2.getResponse().getStatus());
        assertNotNull(r2.getResponse().getHeader("Retry-After"));
        // 백그라운드 수집이 끝나면 8개 소스 모두 시도됨
        long deadline = System.currentTimeMillis() + 15_000;
        while (System.currentTimeMillis() < deadline && count("SELECT COUNT(*) FROM news_source_status WHERE last_ok_at IS NOT NULL") < 8) Thread.sleep(100);
        assertEquals(8, count("SELECT COUNT(*) FROM news_source_status WHERE last_ok_at IS NOT NULL"));
        assertTrue(stub().calls.get() >= 8);
    }
}
