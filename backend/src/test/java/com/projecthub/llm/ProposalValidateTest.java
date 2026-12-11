package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.projecthub.news.NewsService;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

/** T-19 S-1~S-4: 제안 검증 규칙(서버 단위 시험, 모델·DB 없음). */
class ProposalValidateTest {
    final ProposalService svc;
    final Map<String, NewsService.ClusterItem> nids = new LinkedHashMap<>();
    final Map<String, Set<String>> byCid = Map.of("c1", Set.of("n1", "n2"), "c2", Set.of("n3"));

    ProposalValidateTest() throws Exception {
        svc = new ProposalService(null, null, JsonMapper.builder().build());
        nids.put("n1", new NewsService.ClusterItem("a1", "한파 대비 전기난방기구 점검 안내", "연합뉴스", "https://x.example/1", "k1", "a1"));
        nids.put("n2", new NewsService.ClusterItem("a2", "한파 속 전기장판 사용 주의", "경향", "https://x.example/2", "k1", "a2"));
        nids.put("n3", new NewsService.ClusterItem("a3", "환율 변동 폭 확대", "연합뉴스", "https://x.example/3", "k2", "a3"));
    }

    static String issues() {
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < 5; i++) b.append(i > 0 ? "," : "").append("{\"title\":\"이슈 ").append(i).append("\",\"type\":\"task\",\"priority\":\"중간\",\"desc\":\"설명\"}");
        return b.append("]").toString();
    }

    String p(String cid, String nidList, String name, String goal) {
        return "{\"proposals\":[{" + (cid == null ? "" : "\"cid\":\"" + cid + "\",") + "\"name\":\"" + name + "\",\"key\":\"ABCD\",\"goal\":\"" + goal + "\",\"why\":\"필요해요\",\"evidence_nids\":" + nidList + ",\"issues\":" + issues() + "}]}";
    }

    @SuppressWarnings("unchecked")
    List<Map<String, Object>> run(String text) { return (List<Map<String, Object>>) svc.validate(text, nids, byCid).get("proposals"); }

    @Test @DisplayName("S-1: cid 가 없거나 입력에 없는 묶음이면 폐기, 근거가 그 묶음 밖이면 폐기, 맞으면 통과")
    void s1() {
        assertEquals(1, run(p("c1", "[\"n1\",\"n2\"]", "난방 점검판", "난방 준비물을 점검한다")).size());
        assertEquals(0, run(p(null, "[\"n1\"]", "난방 점검판", "난방 준비물을 점검한다")).size(), "cid 없음");
        assertEquals(0, run(p("c9", "[\"n1\"]", "난방 점검판", "난방 준비물을 점검한다")).size(), "없는 cid");
        assertEquals(0, run(p("c1", "[\"n1\",\"n3\"]", "난방 점검판", "난방 준비물을 점검한다")).size(), "다른 묶음 nid 섞임");
        assertEquals(0, run(p("c1", "[\"n3\"]", "난방 점검판", "난방 준비물을 점검한다")).size(), "다른 묶음 nid");
        assertEquals(1, run(p("c2", "[\"n3\"]", "환전 계산기", "환전 비용을 비교한다")).size());
    }

    @Test @DisplayName("S-2: 뉴스+묶/비교 단어가 같이 있으면 flag self_ref(폐기 아님), 정상 제안에는 flags 없음")
    void s2() {
        var ok = run(p("c1", "[\"n1\"]", "난방 점검판", "난방 준비물을 점검한다"));
        assertFalse(ok.get(0).containsKey("flags"), ok.toString());
        var bad = run(p("c1", "[\"n1\"]", "뉴스 묶음 비교기", "기사를 모아 비교한다"));
        assertEquals(1, bad.size());
        assertTrue(((List<?>) bad.get(0).get("flags")).contains("self_ref"), bad.toString());
    }

    @Test @DisplayName("S-3: 근거 제목의 낱말이 제안 문장에 그대로 있으면 flag title_token")
    void s3() {
        var r = run(p("c1", "[\"n1\"]", "전기난방기구 점검판", "점검 준비물을 정리한다"));
        assertTrue(((List<?>) r.get(0).get("flags")).contains("title_token"), r.toString());
    }

    @Test @DisplayName("S-4: 이슈의 배포 계열 단어는 deploy_flagged 로 표시")
    void s4() {
        String t = p("c1", "[\"n1\"]", "난방 점검판", "난방 준비물을 점검한다").replace("이슈 2", "서버에 배포하기");
        var r = run(t);
        assertEquals(1, r.size());
        @SuppressWarnings("unchecked") List<Map<String, Object>> is = (List<Map<String, Object>>) r.get(0).get("issues");
        assertTrue(is.stream().anyMatch(m -> Boolean.TRUE.equals(m.get("deploy_flagged"))), is.toString());
        assertEquals(1, is.stream().filter(m -> m.containsKey("deploy_flagged")).count());
        assertTrue(((List<?>) r.get(0).get("flags")).contains("deploy_flagged"));
    }

    @Test @DisplayName("T-24 L3-3: 범위를 지키는 문장('배포 전 점검', '배포는 포함하지 않는다', '배포하지 않는다')은 플래그가 안 붙고, 직접 배포하라는 문장은 붙는다")
    void deployFalsePositives() {
        for (String ok : new String[] {"배포 전 점검 목록", "실제 배포는 포함하지 않는다", "배포하지 않는 범위 정리", "게시판 글쓰기 연습", "push 알림 문구 정리"}) {
            var is = issuesOf(run(p("c1", "[\"n1\"]", "난방 점검판", "난방 준비물을 점검한다").replace("이슈 2", ok)));
            assertEquals(0, is.stream().filter(m -> m.containsKey("deploy_flagged")).count(), ok);
        }
        for (String bad : new String[] {"서버에 배포하기", "git push 로 올리기", "vercel 에 올린다", "결과를 게시한다", "Deploy to server"}) {
            var is = issuesOf(run(p("c1", "[\"n1\"]", "난방 점검판", "난방 준비물을 점검한다").replace("이슈 2", bad)));
            assertEquals(1, is.stream().filter(m -> m.containsKey("deploy_flagged")).count(), bad);
        }
    }

    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> issuesOf(List<Map<String, Object>> r) { return (List<Map<String, Object>>) r.get(0).get("issues"); }

    @Test @DisplayName("T-24 L3-1: 키가 기존 프로젝트 키나 같은 응답의 다른 제안과 겹치면 서로 다른 값으로 바뀌고 keyFixed=true, 겹치지 않으면 그대로")
    @SuppressWarnings("unchecked")
    void uniqueKeys() {
        String one = p("c1", "[\"n1\"]", "난방 점검판", "난방 준비물을 점검한다").replaceAll("^\\{\"proposals\":\\[|]}$", "");
        String two = "{\"proposals\":[" + one + "," + p("c1", "[\"n2\"]", "전기장판 안전", "전기장판 사용법을 정리한다").replaceAll("^\\{\"proposals\":\\[|]}$", "") + "]}";
        var r = (List<Map<String, Object>>) svc.validate(two, nids, byCid, Set.of("abcd")).get("proposals");
        assertEquals(2, r.size());
        assertTrue(!r.get(0).get("key").equals("ABCD") && !r.get(1).get("key").equals("ABCD"), r.toString());
        assertTrue(!r.get(0).get("key").equals(r.get(1).get("key")), "같은 응답 안에서도 서로 다름: " + r);
        assertEquals(true, r.get(0).get("keyFixed"));
        for (var m : r) assertTrue(((String) m.get("key")).matches("[A-Z]{2,5}"), m.toString());
        var free = (List<Map<String, Object>>) svc.validate(two, nids, byCid, Set.of()).get("proposals");
        assertEquals("ABCD", free.get(0).get("key"));
        assertEquals(false, free.get(0).get("keyFixed"));
        assertTrue(!free.get(1).get("key").equals("ABCD"), "같은 응답 안 두 번째는 달라짐");
        assertEquals("PRJAA", ProposalService.uniqueKey("PRJ", new java.util.HashSet<>(Set.of("PRJ"))));
    }

    @Test @DisplayName("T-24 L3-2: 증거 링크에서 utm_*·cp·from·ref 파라미터만 지우고 나머지 쿼리·프래그먼트는 보존")
    void trackingStripped() {
        assertEquals("https://x.example/a?id=3", com.projecthub.news.NewsText.stripTracking("https://x.example/a?utm_source=rss&id=3&utm_medium=x"));
        assertEquals("https://x.example/a", com.projecthub.news.NewsText.stripTracking("https://x.example/a?utm_source=rss&utm_campaign=c"));
        assertEquals("https://x.example/a?id=3#top", com.projecthub.news.NewsText.stripTracking("https://x.example/a?id=3&from=rss#top"));
        assertEquals("https://x.example/a", com.projecthub.news.NewsText.stripTracking("https://x.example/a"));
        nids.put("n1", new NewsService.ClusterItem("a1", "한파 대비 전기난방기구 점검 안내", "경향", "https://x.example/1?utm_source=rss", "k1", "a1"));
        @SuppressWarnings("unchecked") var ev = (List<Map<String, Object>>) run(p("c1", "[\"n1\"]", "난방 점검판", "난방 준비물을 점검한다")).get(0).get("evidence");
        assertEquals("https://x.example/1", ev.get(0).get("url"));
    }

    @Test @DisplayName("T-25 개선 6: title_token 은 5글자 이상 낱말 일치일 때만(4글자 일반 명사는 플래그 없음)")
    void titleTokenFiveChars() {
        assertFalse(run(p("c1", "[\"n1\"]", "난방기구 점검판", "점검 준비물을 정리한다")).get(0).containsKey("flags"), "4글자 낱말은 플래그 없음");
        nids.put("n1", new NewsService.ClusterItem("a1", "한파 대비 전기난방기구 점검 안내", "연합뉴스", "https://x.example/1", "k1", "a1"));
        assertTrue(((List<?>) run(p("c1", "[\"n1\"]", "전기난방기구 점검판", "점검 준비물을 정리한다")).get(0).get("flags")).contains("title_token"));
    }
}
