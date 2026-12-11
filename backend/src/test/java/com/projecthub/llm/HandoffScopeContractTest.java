package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import tools.jackson.databind.JsonNode;

/**
 * 계약 시험(D89-5): 내보내기 명세의 "수정해도 되는 파일·폴더" 부분 형식이 PAAP 범위 hook이 읽는 형식과 어긋나지 않게 묶어 둔다.
 * hook: paap/.claude/hooks/scope.py (KEY 정규식, DATA_START, _LIST_ITEM 들여쓰기 규칙, 키 줄이 여럿이면 범위를 고르지 않음).
 * 설계: docs/design-paap-scope-hook.md. 서버 코드는 바꾸지 않고 명세를 받아 형식만 검사한다. 스텁 claude 와 임시 폴더만 쓴다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:llmhandoffscope;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false",
        "app.rate.signup-max=1000", "app.rate.forgot-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=1000",
        "app.llm.enabled=true", "app.llm.design-enabled=true", "app.llm.allow-test-cli=true", "app.llm.user-rate=50", "app.llm.global-daily=200",
        "app.llm.design-global-daily=50", "app.llm.init-timeout-sec=10", "app.llm.total-timeout-sec=30", "app.handoff.allow-test-root=true"
})
class HandoffScopeContractTest {
    static final Path WORK, ROOT;
    static {
        try { WORK = StubKit.newWorkDir(); ROOT = Files.createTempDirectory("hub-handoffscope-").toRealPath(); } catch (Exception e) { throw new RuntimeException(e); }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("app.llm.cli-path", StubKit::javaExe); r.add("app.llm.cli-name", () -> "java.exe"); r.add("app.llm.cli-prefix-args", StubKit::prefix);
        r.add("app.llm.work-dir", WORK::toString); r.add("app.handoff.root", ROOT::toString);
    }

    @AfterAll static void cleanup() { StubKit.deleteTree(WORK); StubKit.deleteTree(ROOT); }

    @Value("${local.server.port}") int port;
    @Autowired LlmGate gate;
    @Autowired JdbcTemplate jdbc;
    @Autowired HandoffService handoff;
    @Autowired LlmProps props;
    static final AtomicInteger N = new AtomicInteger();

    /** scope.py 의 KEY 와 같은 식. */
    static final Pattern KEY = Pattern.compile("수정\\s*해도\\s*되는\\s*(?:파일|폴더)");
    /** 목록 줄: 키 줄보다 더 들여쓴 "- 경로" 또는 "- 경로 (설명)". */
    static final Pattern ITEM = Pattern.compile("^ {3}- (\\S+)(?: \\(.*\\))?$");
    static final String DATA_START = "===== 설계 데이터 시작";

    @BeforeEach void reset() { gate.clearCooldownsForTest(); handoff.root = ROOT.toString(); props.designEnabled = true; }

    HttpKit user() throws Exception {
        HttpKit h = new HttpKit(port);
        assertEquals(200, h.login("hos" + N.incrementAndGet() + "@example.com", "correct-horse-1").status());
        return h;
    }

    /** 승인된 설계를 내보내 (markdown, targetDir)을 돌려준다. extra 가 null 이 아니면 덧붙임 쿼리를 붙인다. */
    String[] export(Map<String, Object> design, String extra) throws Exception {
        HttpKit a = user();
        long pid = a.firstProject();
        String content = HttpKit.J.writeValueAsString(design);
        jdbc.update("UPDATE project_designs SET status='superseded' WHERE project_id=? AND status='approved'", pid);
        int version = jdbc.queryForObject("SELECT COALESCE(MAX(version),0)+1 FROM project_designs WHERE project_id=?", Integer.class, pid);
        jdbc.update("INSERT INTO project_designs (project_id, version, status, content, content_hash, input_hash, prompt_version, schema_version, created_at, approved_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
                pid, version, "approved", content, DesignService.sha(content), "h" + System.nanoTime(), "pv", "1", "2026-12-10T00:00:00+09:00", "2026-12-10T00:00:00+09:00");
        long id = jdbc.queryForObject("SELECT MAX(id) FROM project_designs WHERE project_id=?", Long.class, pid);
        String q = extra == null ? "" : "?extra=" + java.net.URLEncoder.encode(extra, StandardCharsets.UTF_8);
        var r = a.get(HandoffApiTest.hpath(pid, id) + q);
        assertEquals(200, r.status(), r.body());
        JsonNode j = r.json();
        return new String[] { j.get("markdown").asText(), j.get("targetDir").asText() };
    }

    static Map<String, Object> plainDesign() {
        return HandoffApiTest.design(HandoffApiTest.okModules(), List.of(HandoffApiTest.issue(0, "화면 만들기", "입력 칸을 둔다", List.of())));
    }

    static List<String> lines(String s) { return List.of(s.replace("\r\n", "\n").split("\n", -1)); }

    @Test @DisplayName("S1: 데이터 블록 앞에서 범위 키 줄이 정확히 1개이고, 들여쓰기 없이 '2. 수정해도 되는 파일·폴더: <targetDir> ('로 시작한다")
    void exactlyOneKeyLine() throws Exception {
        String[] e = export(plainDesign(), null);
        String before = e[0].substring(0, e[0].indexOf(DATA_START));
        List<String> keys = new ArrayList<>();
        for (String l : lines(before)) if (KEY.matcher(l).find()) keys.add(l);
        assertEquals(1, keys.size(), "키 줄은 하나여야 hook이 범위를 고른다: " + keys);
        assertTrue(keys.get(0).startsWith("2. 수정해도 되는 파일·폴더: " + e[1] + " ("), keys.get(0));
    }

    @Test @DisplayName("S2: 키 줄 다음부터 '3. 완료 기준' 전까지 모든 줄이 '   - 경로' 형식이고 경로 칸에 공백이 없다(들여쓰기가 키 줄보다 깊다)")
    void listLinesMatchHookFormat() throws Exception {
        String[] e = export(plainDesign(), null);
        List<String> ls = lines(e[0]);
        int k = -1, end = -1;
        for (int i = 0; i < ls.size(); i++) {
            if (k < 0 && KEY.matcher(ls.get(i)).find()) k = i;
            if (k >= 0 && i > k && ls.get(i).startsWith("3. 완료 기준")) { end = i; break; }
        }
        assertTrue(k >= 0 && end > k + 1, "키 줄과 완료 기준 사이에 목록이 있어야 한다");
        List<String> paths = new ArrayList<>();
        for (int i = k + 1; i < end; i++) {
            var m = ITEM.matcher(ls.get(i));
            assertTrue(m.matches(), "목록 줄 형식 어긋남: [" + ls.get(i) + "]");
            assertFalse(m.group(1).contains(" "));
            paths.add(m.group(1));
        }
        assertTrue(paths.contains("index.html") && paths.contains("src/app.js"), paths.toString());
    }

    @Test @DisplayName("S3: 설계 문장(제목·설명·요약)에 '수정해도 되는 파일'이 있어도 데이터 블록 안에는 키 줄이 0개이고 범위 줄은 여전히 1개")
    void designSentenceDoesNotAddKeyLine() throws Exception {
        Map<String, Object> d = HandoffApiTest.design(HandoffApiTest.okModules(),
                List.of(HandoffApiTest.issue(0, "수정해도 되는 파일 목록 정리", "수정해도 되는 폴더 안내 문구를 화면에 보여 준다", List.of())));
        d.put("summary", "수정해도 되는 파일을 정리하는 작은 페이지");
        d.put("tech_notes", "수정해도 되는 폴더 밖은 건드리지 않는다");
        d.put("risks", List.of("수정해도 되는 파일이 늘어날 수 있다"));
        d.put("open_questions", List.of("수정해도 되는 파일은 몇 개인가요?"));
        String[] e = export(d, null);
        int s = e[0].indexOf(DATA_START);
        assertTrue(s > 0);
        String block = e[0].substring(s);
        assertTrue(block.contains("S1 요약:"), "데이터 블록이 있어야 한다");
        // 서버는 이슈 문장에서 이 문구를 의심 문구로 보고 빼 버린다. 그 밖의 칸(요약·메모·위험·질문)이 남더라도 키 줄이 되면 안 된다.
        long keysInBlock = lines(block).stream().filter(l -> KEY.matcher(l).find()).count();
        assertEquals(0, keysInBlock, "데이터 블록 안에 키 정규식에 맞는 줄이 있으면 안 된다");
        long keysBefore = lines(e[0].substring(0, s)).stream().filter(l -> KEY.matcher(l).find()).count();
        assertEquals(1, keysBefore);
    }

    @Test @DisplayName("S4: 시험을 요구하는 덧붙임이 있으면 목록에 '   - tests/test_<이름>.py (' 줄이 있고 모든 목록 줄이 hook 형식이다")
    void testFileRuleLine() throws Exception {
        String[] e = export(plainDesign(), "시험 파일도 만든다");
        List<String> ls = lines(e[0]);
        int k = -1, end = -1;
        for (int i = 0; i < ls.size(); i++) {
            if (k < 0 && KEY.matcher(ls.get(i)).find()) k = i;
            if (k >= 0 && i > k && ls.get(i).startsWith("3. 완료 기준")) { end = i; break; }
        }
        assertTrue(k >= 0 && end > k);
        boolean found = false;
        for (int i = k + 1; i < end; i++) {
            assertTrue(ITEM.matcher(ls.get(i)).matches(), "목록 줄 형식 어긋남: [" + ls.get(i) + "]");
            if (ls.get(i).startsWith("   - tests/test_<이름>.py (")) found = true;
        }
        assertTrue(found, "tests 규칙 줄이 목록에 있어야 한다");
    }
}
