package com.projecthub.news;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.OffsetDateTime;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

/** 뉴스 규칙 V2 적용 시험 (T-8). 같은 엔진에 V1/V2 규칙 파일을 각각 넣어 결과 차이를 본다. 스프링 없이 실행. */
class NewsRulesTest {
    static NewsClassifier v1, v2, v31;
    static final OffsetDateTime DEC = OffsetDateTime.parse("2026-12-06T10:00:00+09:00");

    @BeforeAll
    static void load() throws Exception {
        var json = JsonMapper.builder().build();
        v2 = new NewsClassifier(json, "news-rules-v2.json"); // V2 규칙(시험용 사본, T-15 전 운영 규칙)
        v31 = new NewsClassifier(json);                      // 운영 규칙(news-rules.json = V3.1)
        v1 = new NewsClassifier(json, "news-rules-v1.json"); // 시험용 V1
    }

    private static boolean has(NewsClassifier c, String title, String sum, String kw) {
        return c.classify(title, sum, DEC, "기타").keywords().containsKey(kw);
    }

    @Test @DisplayName("V2 규칙 파일은 V2이고 키워드 5개")
    void productionIsV2() {
        assertEquals("V2", v2.rulesVersion());
        assertEquals("V1", v1.rulesVersion());
        assertEquals(5, v2.keywordNames().size());
        assertNotNull(v2.keywordNames());
    }

    @Test @DisplayName("V1은 놓치고 V2는 잡는 기사 (실제 표본 제목)")
    void v2CatchesWhatV1Misses() {
        // 호우·겨울비·강수량·㎜ 단위·잠수교 방류는 V2 강한 단어/조합/단위 규칙
        String[][] cases = {
                {"겨울비 내린 가나다시…낙뢰 추정 화재·도로 침수 잇따라", "", "겨울 폭우"},
                {"라마시·바사군 12월 하루 강수량 역대 최고…비 피해 19건", "", "겨울 폭우"},
                {"가나군 87.4㎜·다라군 72.7㎜ 비…가나소방본부 \"안전조치 11건\"", "도로 침수·나무 쓰러짐", "겨울 폭우"},
                {"가나다시, 극한 호우 대응 강화…위험 지역 관리 체계 개선", "", "겨울 폭우"},
                {"가나시 다라강 마바잠수교 통행 차단…\"상류 댐 빗물 방류 영향\"", "", "겨울 폭우"},
                {"가나구서 쓰레기 수거 작업 30대, 청소차량 끼임 사고로 숨져", "", "시공 품질·산업재해"},
                {"건설 추락사고 줄일 공모 아이디어 선정…현장 적용 검토", "", "시공 품질·산업재해"},
        };
        for (String[] c : cases) {
            assertFalse(has(v1, c[0], c[1], c[2]), "V1은 놓침: " + c[0]);
            assertTrue(has(v2, c[0], c[1], c[2]), "V2는 잡음: " + c[0]);
        }
    }

    @Test @DisplayName("V1은 잘못 잡고 V2는 거르는 기사: 이 시각 헤드라인, 캠핑 용품, 남중국해, 영업정지 사전통지만")
    void v2RejectsWhatV1Accepts() {
        // 이 시각 헤드라인 제목: V2 excludeTitle
        String head = "[가나다통신 이 시각 헤드라인] - 10:30";
        assertTrue(has(v1, head, "■ 가상 지역 주말 폭우·강풍 피해 속출", "겨울 폭우"));
        assertFalse(has(v2, head, "■ 가상 지역 주말 폭우·강풍 피해 속출", "겨울 폭우"));
        // 캠핑 단어 + 약한 단어만 있는 상업 기사: V2는 안전 낱말 필수
        assertTrue(has(v1, "캠핑 용품 할인 행사", "텐트 특가", "캠핑 안전"));
        assertFalse(has(v2, "캠핑 용품 할인 행사", "텐트 특가", "캠핑 안전"));
        assertTrue(has(v2, "캠핑장 텐트 화재로 2명 부상", "", "캠핑 안전"), "안전 낱말이 있으면 V2도 부여");
        // 영업정지 사전통지는 V1 강한 단어였으나 V2에서 뺌 (약한 단어 없으면 점수 2 미만이 아니라 제목 강한 단어 +2 → V1만 부여)
        assertTrue(has(v1, "건설사 영업정지 사전통지", "", "시공 품질·산업재해"));
        assertFalse(has(v2, "건설사 영업정지 사전통지", "", "시공 품질·산업재해"));
        // 남중국해: V2 excludeTitle
        assertTrue(has(v1, "남중국해 방중 일정 논란", "", "북중 관계"));
        assertFalse(has(v2, "남중국해 방중 일정 논란", "", "북중 관계"));
    }

    @Test @DisplayName("한 기사에 키워드 여러 개 허용, cat은 점수가 가장 높은 키워드 하나")
    void multiKeywordTopScoreCat() {
        // 제목: 호우(+2, 겨울 폭우 강한 단어) + 약한 단어 침수(+1) = 3, 같은 기사에 캠핑카(+2)+고립(+1)=3 → 동점이면 JSON 순서(겨울 폭우)
        var r = v2.classify("겨울 호우로 캠핑카 고립…도로 침수", "", DEC, "사회");
        assertTrue(r.keywords().containsKey("겨울 폭우"));
        assertTrue(r.keywords().containsKey("캠핑 안전"));
        assertEquals(2, r.keywords().size());
        assertEquals("날씨·재난", r.cat(), "동점이면 규칙 파일 순서가 앞선 키워드");
        // 캠핑이 더 높은 점수면 캠핑의 cat: 폭우는 요약에만 있어 +1+침수 약한 단어 없음 → 1(미달). 약한 단어를 하나 더 넣어 2점 만들기
        var r2 = v2.classify("캠핑카 고립 구조", "지난밤 호우 영향", DEC, "사회");
        assertEquals(3, r2.keywords().get("캠핑 안전"));
        assertEquals(1, r2.keywords().size(), "호우가 요약에만 있고 약한 단어가 없으면 폭우는 1점이라 미부여");
        assertEquals("사고", r2.cat());
        // 폭우 요약(+1) + 약한 단어(+1)=2 이고 캠핑은 3 → 둘 다 붙지만 cat은 높은 쪽(사고)
        var r3 = v2.classify("캠핑카 고립 구조", "지난밤 호우로 도로 침수", DEC, "사회");
        assertEquals(2, r3.keywords().get("겨울 폭우"));
        assertEquals(3, r3.keywords().get("캠핑 안전"));
        assertEquals("사고", r3.cat());
    }

    @Test @DisplayName("키워드가 없으면 낱말 보조 규칙과 피드 기본 분류")
    void fallbackWithoutKeyword() {
        assertEquals("사고", v2.classify("교차로 추돌 사고", "", DEC, "사회").cat());
        assertEquals("정치", v2.classify("국회 본회의 일정", "", DEC, "기타").cat());
        assertEquals("사회", v2.classify("평범한 소식", "", DEC, "사회").cat());
    }

    @Test @DisplayName("계절 조건과 ㎜ 단위 규칙은 파일에서 읽는다")
    void seasonAndUnit() {
        OffsetDateTime jul = OffsetDateTime.parse("2026-07-06T10:00:00+09:00");
        assertFalse(v2.classify("장마철 집중호우 피해", "", jul, "기타").keywords().containsKey("겨울 폭우"));
        // 단위 규칙: 제목에 ㎜ 와 비 낱말이 함께 있어야 한다
        assertTrue(has(v2, "남부 최대 80㎜ 비", "", "겨울 폭우"));
        assertFalse(has(v2, "카메라 렌즈 85㎜ 신제품", "", "겨울 폭우"));
    }

    @Test @DisplayName("T-15·T-22·T-38·T-41 운영 규칙은 V3.4(V3.3 + 해외 지명 일반화·수위 상승+대피 조합)이고 키워드 5개, 규칙 변경 전(V2)→후 예시 제목")
    void productionIsV31() {
        assertEquals("V3.4", v31.rulesVersion());
        assertFalse(has(v31, "나이지리아, 북중부서 연쇄 공격으로 사망자 발생", "", "북중 관계"), "북중부는 지리 표현");
        assertEquals(5, v31.keywordNames().size());
        // 우박 제외어: V2는 호우가 있어도 제외, V3.1은 호우·폭우·겨울비가 있으면 잡고 우박만 있으면 여전히 제외
        String hail = "겨울 호우·우박에 과수 피해 신고…관계 부처 긴급점검";
        assertFalse(has(v2, hail, "", "겨울 폭우"));
        assertTrue(has(v31, hail, "", "겨울 폭우"));
        assertFalse(has(v31, "우박 쏟아진 제주 강풍 강수량 집계", "", "겨울 폭우"));
        // 김정은+중국 조합은 넣지 않는다(master 결정)
        assertFalse(has(v31, "김정은 중국 방문설", "", "북중 관계"), "김정은+중국 조합 없음");
    }

    @Test @DisplayName("V3.1 회귀: data-news 시험 표본(research/news-rules-testcases.json) 전체에서 키워드 결과가 ruleKeywords 와 같다")
    void v31Regression() throws Exception {
        var root = JsonMapper.builder().build().readTree(getClass().getResourceAsStream("/news-rules-testcases.json"));
        int n = 0;
        for (var c : root.get("cases")) {
            java.util.Set<String> want = new java.util.TreeSet<>();
            for (var k : c.get("ruleKeywords")) want.add(k.asString());
            var got = new java.util.TreeSet<>(v31.classify(c.get("title").asString(), c.get("sum").asString(), DEC, "기타").keywords().keySet());
            assertEquals(want, got, c.get("id").asString() + " " + c.get("title").asString());
            n++;
        }
        assertTrue(n >= 50, "표본 수 " + n);
    }

    @Test @DisplayName("클러스터 임계값 0.6 + 정형 제목 가드: 표본 쌍이 expectedMergeAt0_6 과 같고, 가드가 없으면 달라지는 쌍이 있다")
    void clusterPairs() throws Exception {
        var root = JsonMapper.builder().build().readTree(getClass().getResourceAsStream("/news-rules-testcases.json"));
        int n = 0, guardMatters = 0;
        for (var p : root.get("clusterPairs")) {
            String ta = p.get("a").get("title").asString(), tb = p.get("b").get("title").asString();
            String ka = NewsText.titleKey(ta), kb = NewsText.titleKey(tb);
            boolean sim = NewsText.similarity(ka, kb) >= 0.6;   // expectedMergeAt0_6 는 0.6 기준 기대값(운영 기본값은 T-22 에서 0.45)
            boolean merge = sim && !NewsText.templateTitle(ta, ka) && !NewsText.templateTitle(tb, kb)
                    && !NewsText.photoSeries(ta, p.get("a").get("src").asString(), tb, p.get("b").get("src").asString());
            assertEquals(p.get("expectedMergeAt0_6").asBoolean(), merge, ta + " | " + tb);
            if (sim && !merge) guardMatters++;
            n++;
        }
        assertTrue(n >= 10 && guardMatters >= 1, n + " " + guardMatters);
    }

    @Test @DisplayName("정형 제목 가드: 중간순위·헤드라인·날짜 알림·짧은 제목·같은 출처 사진 연작은 묶지 않는다")
    void templateGuard() throws Exception {
        String[][] templ = { {"[가상농구 중간순위] 6일"}, {"[가나다통신 이 시각 헤드라인] - 15:00"}, {"12월7일 인사"}, {"[여자농구 전적] 6일"}, {"[운세] 오늘의 운세 12월 7일"}, {"짧은 제목"} };
        for (String[] t : templ) assertTrue(NewsText.templateTitle(t[0], NewsText.titleKey(t[0])), t[0]);
        String ok = "가나다 특별조사단, 라마바 소환 조사…‘가상 방송사 매각 부당개입’ 의혹";
        assertFalse(NewsText.templateTitle(ok, NewsText.titleKey(ok)));
        assertTrue(NewsText.photoSeries("[사진] 가누리, 밀어넣기 공격", "yna", "[사진] 나라미, 밀어넣기 공격", "yna"));
        assertFalse(NewsText.photoSeries("[사진] 가누리, 밀어넣기 공격", "yna", "[사진] 나라미, 밀어넣기 공격", "khan"));
        // 0.6 은 0.8 보다 느슨하다: 표본 중 0.6 이상 0.8 미만인데 같은 사건인 쌍이 있어 이제 묶인다
        var root = JsonMapper.builder().build().readTree(getClass().getResourceAsStream("/news-rules-testcases.json"));
        int mid = 0;
        for (var p : root.get("clusterPairs")) {
            double j = NewsText.similarity(NewsText.titleKey(p.get("a").get("title").asString()), NewsText.titleKey(p.get("b").get("title").asString()));
            if (j >= 0.6 && j < 0.8 && p.get("sameEvent").asBoolean()) mid++;
        }
        assertTrue(mid >= 3, "0.6~0.8 같은 사건 쌍 " + mid);
    }

    /** T-22: 추가 시험(research/news-rules-testcases-add.json 36건). 알려진 불일치(별도 결정 대기)는 목록으로만 허용한다. */
    @Test @DisplayName("V3.2 회귀: 추가 시험 36건에서 키워드 결과가 expectedKeywords 와 같다(알려진 불일치 외 0건), T5-5:7028 은 북중 관계가 아니다")
    void v32AddedRegression() throws Exception {
        var root = JsonMapper.builder().build().readTree(getClass().getResourceAsStream("/news-rules-testcases-add.json"));
        java.util.Set<String> known = java.util.Set.of("T5-3:4217", "T5-2:3268", "T4:325");
        int n = 0;
        for (var c : root.get("cases")) {
            java.util.Set<String> want = new java.util.TreeSet<>();
            for (var k : c.get("expectedKeywords")) want.add(k.asString());
            var got = new java.util.TreeSet<>(v31.classify(c.get("title").asString(), c.get("sum").asString(), DEC, "기타").keywords().keySet());
            String id = c.get("id").asString();
            if (!known.contains(id)) assertEquals(want, got, id + " " + c.get("title").asString());
            if (id.equals("T5-5:7028")) assertTrue(got.isEmpty(), got.toString());
            n++;
        }
        assertEquals(36, n);
    }

    @Test @DisplayName("T-22 임계값 0.45: 기본값이 0.45 이고, 표본 쌍에서 0.45 로 묶이는 쌍은 같은 사건(알려진 풍랑 특보 지역 차이 1건 외)이며 0.6 이상의 묶임은 그대로 유지된다")
    void clusterPairsAt045() throws Exception {
        assertEquals(0.45, NewsService.DEFAULT_CLUSTER_SIMILARITY, 1e-9);
        var root = JsonMapper.builder().build().readTree(getClass().getResourceAsStream("/news-rules-testcases.json"));
        int merged = 0, newlyMerged = 0, ambiguous = 0;
        for (var p : root.get("clusterPairs")) {
            String ta = p.get("a").get("title").asString(), tb = p.get("b").get("title").asString();
            String ka = NewsText.titleKey(ta), kb = NewsText.titleKey(tb);
            double j = NewsText.similarity(ka, kb);
            boolean guard = NewsText.templateTitle(ta, ka) || NewsText.templateTitle(tb, kb)
                    || NewsText.photoSeries(ta, p.get("a").get("src").asString(), tb, p.get("b").get("src").asString());
            boolean m045 = j >= NewsService.DEFAULT_CLUSTER_SIMILARITY && !guard;
            if (p.get("expectedMergeAt0_6").asBoolean()) assertTrue(m045, "0.6 에서 묶이던 쌍은 0.45 에서도 묶여야 함: " + ta);
            if (m045) {
                merged++;
                if (!p.get("sameEvent").asBoolean()) {   // 알려진 애매한 경우(research/cluster-threshold-calibration.md): 같은 유형 특보의 지역만 다름 — 1건까지만, 풍랑 특보 한정
                    assertTrue((ta + tb).contains("풍랑"), "다른 사건이 묶임: " + ta + " | " + tb);
                    ambiguous++;
                }
                if (!p.get("expectedMergeAt0_6").asBoolean()) newlyMerged++;
            }
        }
        assertEquals(0, ambiguous, "T-38 가드 뒤에는 지역만 다른 특보 쌍이 묶이지 않는다");
        assertTrue(merged >= 5, "묶인 쌍 " + merged);
    }

    @Test @DisplayName("T-38 정형 제목 가드: 기상 특보 알림 시험 13건(research/cluster-guard-testcases-t31.json) — 지역별 발효·해제 8건은 가드, 뉴스 문장 5건은 가드 아님")
    void weatherAlertGuard() throws Exception {
        var root = JsonMapper.builder().build().readTree(getClass().getResourceAsStream("/cluster-guard-testcases-t31.json"));
        int n = 0, on = 0;
        for (var c : root.get("cases")) {
            String t = c.get("title").asString();
            boolean want = c.get("expectGuard").asBoolean();
            assertEquals(want, NewsText.weatherAlert(t), t);
            assertEquals(want, NewsText.templateTitle(t, NewsText.titleKey(t)) && NewsText.weatherAlert(t), t);
            if (want) on++;
            n++;
        }
        assertEquals(13, n);
        assertEquals(8, on);
        // 40자 초과면 같은 끝맺음이어도 가드 아님
        assertFalse(NewsText.weatherAlert("기상청은 오늘 오후부터 내일 아침까지 제주도 전 해상과 남해 서부 먼바다에 걸쳐 풍랑주의보"));
    }

    @Test @DisplayName("T-38 가드: 지역만 다른 풍랑주의보 발효·해제는 유사도가 높아도 묶이지 않고, 같은 사건 기사 묶음(가드 아님)은 그대로 유지된다")
    void guardKeepsRealClusters() {
        String a = "전남 서해 먼바다에 풍랑주의보 발효", b = "인천 서해 먼바다에 풍랑주의보 발효";
        assertTrue(NewsText.templateTitle(a, NewsText.titleKey(a)) && NewsText.templateTitle(b, NewsText.titleKey(b)));
        String e1 = "가나군 저수지 제방 일부 유실…주민 대피 명령", e2 = "가나군 저수지 제방 일부 유실, 주민 대피";
        assertFalse(NewsText.templateTitle(e1, NewsText.titleKey(e1)) || NewsText.templateTitle(e2, NewsText.titleKey(e2)));
        assertTrue(NewsText.similarity(NewsText.titleKey(e1), NewsText.titleKey(e2)) >= NewsService.DEFAULT_CLUSTER_SIMILARITY);
        assertEquals(0.45, NewsService.DEFAULT_CLUSTER_SIMILARITY, 1e-9, "임계값은 0.45 그대로");
    }

    @Test @DisplayName("T-38 V3.3 ①: 해외 폭우·기후 전망 제외어(에콰도르·가자지구·지구 N도) — 양/음")
    void v33Overseas() {
        assertFalse(has(v31, "에콰도르서 폭우·산사태…사망자 발생", "", "겨울 폭우"));
        assertFalse(has(v31, "가자지구 폭우로 난민 천막 침수", "", "겨울 폭우"));
        assertFalse(has(v31, "지구 3도 오르면 폭우 늘어난다", "", "겨울 폭우"));
        assertTrue(has(v31, "서울 폭우로 도로 침수…지하철 운행 중단", "", "겨울 폭우"), "국내 폭우는 그대로");
    }

    @Test @DisplayName("T-38 V3.3 ②: ㎜ 단위 규칙은 제목 수치가 30 이상일 때만 — 5∼10㎜ 일상 예보는 제외, 80㎜·130㎜·30.5㎜ 는 유지, 강한 단어가 있으면 수치와 무관하게 유지")
    void v33SmallMm() {
        assertFalse(has(v31, "가나도 흐리고 5∼10㎜ 비…낮 최고 12도", "", "겨울 폭우"));
        assertFalse(has(v31, "내일 전국 가끔 비 3.5㎜ 안팎", "", "겨울 폭우"));
        assertTrue(has(v31, "남부 최대 80㎜ 비", "", "겨울 폭우"));
        assertTrue(has(v31, "제주 산지 130㎜ 비", "", "겨울 폭우"));
        assertTrue(has(v31, "강원 영동 30.5㎜ 눈비", "", "겨울 폭우"));
        assertFalse(has(v31, "수도권 5.30㎜ 비 소식", "", "겨울 폭우"), "5.30 은 30 이 아니다");
        assertTrue(has(v31, "겨울비 5㎜ 안팎에도 빗길 사고 주의", "", "겨울 폭우"), "강한 단어는 수치와 무관");
    }

    @Test @DisplayName("T-38 V3.3 ③: 철도파업은 대중교통 운행 — 양/음")
    void v33RailStrike() {
        assertTrue(has(v31, "가나시, 철도파업 대비 비상수송대책…예비버스 투입", "", "대중교통 운행"));
        assertFalse(has(v31, "철도 차량 신제품 공개", "", "대중교통 운행"));
    }

    @Test @DisplayName("T-38 V3.3 ④: 저수지 + 유실·범람·붕괴·대피는 겨울 폭우 — 양/음")
    void v33Reservoir() {
        assertTrue(has(v31, "가나군 다라저수지 제방 붕괴 우려…주민 대피 명령", "", "겨울 폭우"));
        assertTrue(has(v31, "저수지 범람 위기", "", "겨울 폭우"));
        assertFalse(has(v31, "저수지 둘레길 걷기 행사", "", "겨울 폭우"));
        assertFalse(has(v31, "저수지 낚시터 개장", "", "겨울 폭우"));
    }

    @Test @DisplayName("T-41 가드 확장 ①: 목록형 대괄호 제목(주요일정·국회일정·전국 주요 신문·게시판·동정·인사·부고·알림)은 정형 제목이다 — 양/음")
    void listBracketGuard() {
        String[] yes = { "[전국 주요 신문 톱뉴스](3일 조간)", "[전국 주요 신문 사설](3일 조간)", "[오늘의 주요일정]가상부처(1월3일 금요일)", "[오늘의 국회일정](3일·금)",
                "[게시판] 가상부처, 학생 건강 사업 성과공유회 개최", "[동정] 가상학회 제9대 회장에 홍길동 가나대 교수 연임", "[인사] 기상청", "[부고] 홍길동(가상일보 기자)씨 시부상", "[알림]가상통신 콘텐츠 저작권 고지" };
        for (String t : yes) assertTrue(NewsText.templateTitle(t, NewsText.titleKey(t)), t);
        String[] no = { "[단독] 가상부처, 학생 건강 사업 성과공유회 개최 방침을 밝혔다", "[속보] 가나군 저수지 제방 일부 유실…주민 대피 명령", "주요일정 발표 후 국회 본회의 일정 조율에 들어갔다", "정부, 전국 주요 신문 구독 지원 사업 확대 방침 발표" };
        for (String t : no) assertFalse(NewsText.templateTitle(t, NewsText.titleKey(t)), t);
    }

    @Test @DisplayName("T-41 가드 확장 ②: 지역 날씨 예보 제목(지역 흐리고·맑고·구름 … ㎜·낮 최고·기온)은 정형 제목, 뉴스 문장·같은 사건 기사는 아니다")
    void forecastGuard() {
        String[] yes = { "가나시 흐리고 가끔 비…예상 강수량 5~10㎜", "가나도 흐리고 5∼10㎜ 비…낮 최고 12도", "가나·다라·마바 흐리고 가끔 비…5∼10㎜ 예보", "가나도, 흐리고 비 5~10㎜…낮 기온 10도로 '뚝'" };
        for (String t : yes) assertTrue(NewsText.templateTitle(t, NewsText.titleKey(t)), t);
        String[] no = { "가나시 다라강 마바잠수교 통행 차단…\"하천 수위 상승\"", "기상청, 내일 전국 흐리고 비 예보 정확도 높이기 위한 슈퍼컴 도입", "가나시 다라천 수위 상승…당국, 인근 주민에 대피 안내" };
        for (String t : no) assertFalse(NewsText.templateTitle(t, NewsText.titleKey(t)), t);
        // 같은 지역 예보 두 건은 유사도가 높아도 묶이지 않고(가드), 임계값은 그대로 0.45
        assertEquals(0.45, NewsService.DEFAULT_CLUSTER_SIMILARITY, 1e-9);
    }

    @Test @DisplayName("T-41 V3.4 ①: 해외 지명 + 폭우·호우·홍수·산사태는 겨울 폭우에서 제외(합성 제목 포함), 국내 폭우는 그대로 — 양/음")
    void v34Foreign() {
        assertFalse(has(v31, "에콰도르서 폭우·산사태…사망·실종 다수", "", "겨울 폭우"));
        assertFalse(has(v31, "인도네시아 폭우로 홍수…주민 수백 명 대피", "", "겨울 폭우"), "합성 제목");
        assertFalse(has(v31, "브라질 남부 집중호우로 산사태 발생", "", "겨울 폭우"), "합성 제목");
        assertTrue(has(v31, "서울 폭우로 도로 침수…주민 대피", "", "겨울 폭우"));
        // T-43: 제목에 국내 표지(제주 등)가 있으면 해외 지명이 앞에 있어도 제외하지 않는다(T-41 에서는 오제외되던 알려진 한계)
        assertTrue(has(v31, "일본 열도 향하던 태풍 속 제주 호우특보 발효", "", "겨울 폭우"));
        assertTrue(has(v31, "집중호우 피해…남부지방 침수 잇따라…일본 정부 지원 의사", "", "겨울 폭우"), "해외 지명이 …뒤에 있으면 제외하지 않는다");
    }

    @Test @DisplayName("T-41 V3.4 ②: 수위 상승 + 대피 조합은 겨울 폭우, 한쪽만 있으면 아니다 — 양/음")
    void v34WaterLevel() {
        assertTrue(has(v31, "가나시 다라천 수위 상승…당국, 인근 주민에 대피 안내", "", "겨울 폭우"));
        assertFalse(has(v31, "한강 수위 상승 소식 전해", "", "겨울 폭우"));
        assertFalse(has(v31, "지진 우려로 주민 대피 훈련 실시", "", "겨울 폭우"));
    }

    @Test @DisplayName("T-43 해외 지명 규칙 좁히기: 합성 국내 제목 9건은 더 이상 제외되지 않고, 해외 호우 제목 7건은 계속 제외된다(합성 제목 포함)")
    void v34ForeignNarrowed() {
        String[] domestic = { "일본 한파 이어 한국도 폭우…경북 동해안 침수 피해", "인도 위로 물 넘친 폭우…대구 도심 침수 잇따라", "중국발 황사 대신 폭우…서울 전역 호우주의보",
                "미국 유학생도 대피…포항 폭우로 하천 범람", "일본 · 중국 관광객 몰린 제주 호우에 결항", "경북 폭우 피해 복구…일본 자원봉사단 도착",
                "인도적 지원 나선 대구시, 호우 피해 주민 대피소 운영", "호주 출신 유학생 숨져…부산 폭우 속 고립", "미국식 폭우 대응 도입?…서울시 빗물터널 점검" };
        for (String t : domestic) assertTrue(has(v31, t, "", "겨울 폭우"), "합성 국내 제목이 제외되면 안 됨: " + t);
        String[] foreign = { "에콰도르서 폭우·산사태…사망·실종 다수", "인도네시아 폭우로 홍수…수십 명 사망", "일본 규슈 폭우로 홍수…2명 실종", "미국 서부 폭우로 산사태…도로 끊겨",
                "필리핀 태풍 이어 폭우…이재민 10만", "수개월 기다림 끝에···네팔 대홍수 희생자 DNA로 신원 확인", "국제기구 \"가자지구 폭우·홍수로 임시 피난처 긴급히 필요\"" };
        for (String t : foreign) assertFalse(has(v31, t, "", "겨울 폭우"), "해외 호우 제목은 계속 제외: " + t);
        // 낱말 단위: 인도·미국 이 낱말 일부일 때는 지명으로 보지 않는다
        assertTrue(has(v31, "인도주의 단체도 폭우 피해 돕는다…침수 가구 지원", "", "겨울 폭우"));
        assertTrue(has(v31, "미국산 소고기 판매점도 폭우 영향…물류 지연", "", "겨울 폭우"));
    }
}
