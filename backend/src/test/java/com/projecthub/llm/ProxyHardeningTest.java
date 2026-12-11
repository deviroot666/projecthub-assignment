package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.projecthub.ApiException;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

/** T-13: security 프록시 점검(T-11) 반영 시험. 실제 claude 는 실행하지 않는다. */
class ProxyHardeningTest {
    final JsonMapper json = JsonMapper.builder().build();
    Path work;
    LlmProps props;
    ProcessRunner runner;
    LlmGate gate;
    ChatService svc;

    @BeforeEach void setUp() throws Exception {
        work = StubKit.newWorkDir();
        props = StubKit.props(work);
        rebuild();
    }

    void rebuild() {
        runner = new ProcessRunner();
        gate = new LlmGate(props);
        svc = new ChatService(props, gate, runner, json, new DebugLog(props, json));
    }

    @AfterEach void tearDown() { OutputGuard.setLiterals(List.of()); runner.shutdownAll(); StubKit.deleteTree(work); }

    static String fin(String raw) { return OutputGuard.finish(raw, Set.of(), 1500, "planner", null, 0).text(); }

    @Test @DisplayName("#1 마스킹 순서: 태그·마크다운 링크·스크립트로 쪼갠 이메일과 경로는 제거 뒤에 되살아나도 마지막 마스킹이 가린다")
    void maskAfterStripping() {
        String[] split = {
                "연락처 ab<i></i>c@x.com 입니다",
                "연락처 [a](u)b@x.com 입니다",
                "연락처 a<script>x</script>bc@x.com 입니다",
                "연락처 abc<b>@</b>x.com 입니다",
                "연락처 ab![img](http://i/x.png)c@x.com 입니다",
                "경로 C:\\Users\\ab<i></i>c\\Desktop 입니다",
                "경로 C:\\Us<b></b>ers\\abc\\Desktop 입니다",
        };
        for (String s : split) {
            String t = fin(s);
            assertFalse(t.contains("@x.com") || t.contains("abc@") || t.contains("Users\\abc") || t.contains("Users\\ab"), s + " → " + t);
            assertTrue(t.contains("숨김"), s + " → " + t);
        }
        assertEquals("연락처 [숨김] 입니다", fin("연락처 abc@x.com 입니다"));
    }

    @Test @DisplayName("#2 짧은 리터럴(2글자 사용자명)은 낱말 경계에서만 가려져 다른 단어가 깨지지 않는다")
    void shortLiteralBoundary() {
        OutputGuard.setLiterals(List.of("ab"));
        assertEquals("cabbage 와 [숨김] 와 table", OutputGuard.mask("cabbage 와 ab 와 table"));
        assertEquals("ab님 안녕", OutputGuard.mask("ab님 안녕"), "글자가 바로 붙은 곳은 가리지 않는다");
        OutputGuard.setLiterals(List.of("abcdef"));
        assertEquals("x[숨김]y", OutputGuard.mask("xABCDEFy"));
    }

    @Test @DisplayName("#3 tool_use 블록·assistant 의 tool_use·permission_denials·두 번째 init 은 즉시 종료되고 llm_unavailable + 쿨다운")
    void toolUseAndSecondInit() throws Exception {
        long uid = 1;
        for (String sc : List.of("tool_use_block", "assistant_tool", "second_init", "perm_denials")) {
            gate.clearCooldownsForTest();
            String stdin = "SCEN=" + sc + "\n";
            var p = new ChatService.Prepared("rid-" + System.nanoTime(), 1, "planner", LlmProcessTest.SYSTEM, stdin, Set.of(), List.of(), null, 0, stdin.length());
            var c = new LlmProcessTest.Collect();
            long t0 = System.currentTimeMillis();
            svc.execute(p, gate.admit(uid), uid, c);
            assertEquals("llm_unavailable", c.errorCode(), sc);
            assertEquals(0, c.count("done"), sc + ": 정상 완료로 보이면 안 됨");
            assertTrue(System.currentTimeMillis() - t0 < 8000, sc + ": 즉시 종료");
            ApiException e = assertThrows(ApiException.class, () -> gate.admit(99), sc + ": 쿨다운");
            assertEquals("llm_unavailable", e.code);
            LlmProcessTest.assertNoChildrenSoon();
            uid++;
        }
    }

    @Test @DisplayName("#6 한도 오분류 좁히기: 429·한도 문구만 한도 소진, 'usage' 가 우연히 든 일반 오류는 사용 불가(전역 10분 쿨다운 안 걸림)")
    void classifyNarrow() {
        assertEquals("llm_quota_exhausted", ChatService.classify(new StreamParser.Result(true, "api_error", 429, "x")));
        assertEquals("llm_quota_exhausted", ChatService.classify(new StreamParser.Result(true, "api_error", 500, "Claude usage limit reached")));
        assertEquals("llm_quota_exhausted", ChatService.classify(new StreamParser.Result(true, "api_error", 0, "rate_limit exceeded")));
        assertEquals("llm_unavailable", ChatService.classify(new StreamParser.Result(true, "api_error", 500, "token usage was fine but server broke")));
        assertEquals("llm_unavailable", ChatService.classify(new StreamParser.Result(true, "api_error", 500, "the limit of my patience")));
        assertEquals("llm_unavailable", ChatService.classify(new StreamParser.Result(true, "api_error", 404, "model not found")));
    }

    @Test @DisplayName("#8 켜짐 검사: 운영 설정은 cli-name=claude.exe·prefix 비어 있어야 하고, 최종 명령(접두 인자 포함)의 금지 플래그는 실행 전에 거부")
    void productionCliChecks() throws Exception {
        LlmProps p = StubKit.props(work);
        assertTrue(LlmStartup.problemsWhenEnabled(p, Map.of()).isEmpty(), "시험 허용(allow-test-cli) 설정은 통과");
        p.allowTestCli = false;
        var bad = LlmStartup.problemsWhenEnabled(p, Map.of());
        assertTrue(bad.stream().anyMatch(s -> s.contains("cli-name")), bad.toString());
        assertTrue(bad.stream().anyMatch(s -> s.contains("cli-prefix-args")), bad.toString());
        p = StubKit.props(work);
        p.cliPrefixArgs = "--dangerously-skip-permissions";
        assertTrue(LlmStartup.problemsWhenEnabled(p, Map.of()).stream().anyMatch(s -> s.contains("금지 인자")));
        assertEquals(List.of("--mcp-config"), LlmArgs.forbiddenIn(List.of("x", "--mcp-config", "y")));
        // 실행 단계: 접두 인자에 금지 플래그가 있으면 프로세스를 띄우지 않는다
        props.cliPrefixArgs = props.cliPrefixArgs + "|--allowedTools";
        rebuild();
        String stdin = "SCEN=ok\n";
        var c = new LlmProcessTest.Collect();
        svc.execute(new ChatService.Prepared("rid", 1, "planner", LlmProcessTest.SYSTEM, stdin, Set.of(), List.of(), null, 0, 8), gate.admit(5), 5, c);
        assertEquals("llm_unavailable", c.errorCode());
        assertEquals(0, c.count("meta"));
        LlmProcessTest.assertNoChildrenSoon();
    }

    @Test @DisplayName("T-17 B-1: cli-path 가 .exe 가 아니면(.cmd·.bat·.ps1) allow-test-cli 와 관계없이 기동 거부, .exe 는 통과")
    void cliMustBeExe() throws Exception {
        for (String ext : List.of("cmd", "bat", "ps1")) {
            java.nio.file.Path f = work.resolveSibling("claude-" + System.nanoTime() + "." + ext);
            java.nio.file.Files.writeString(f, "@echo off");
            try {
                LlmProps p = StubKit.props(work);
                p.cliPath = f.toString();
                var bad = LlmStartup.problemsWhenEnabled(p, Map.of());
                assertTrue(bad.stream().anyMatch(s -> s.contains("실행 파일(.exe)")), ext + " " + bad);
            } finally { java.nio.file.Files.deleteIfExists(f); }
        }
        assertTrue(LlmStartup.problemsWhenEnabled(StubKit.props(work), Map.of()).stream().noneMatch(s -> s.contains("실행 파일(.exe)")));
    }

    @Test @DisplayName("T-17: init-timeout-sec 기본값은 20초(실제 claude.exe 기동 약 5초 + 여유), 이전 5초 기본으로는 init 시간 초과로 닫혔다")
    void initTimeoutDefault() throws Exception {
        var v = LlmProps.class.getField("initTimeoutSec").getAnnotation(org.springframework.beans.factory.annotation.Value.class);
        assertEquals("${app.llm.init-timeout-sec:20}", v.value());
        // 기동이 느린 CLI(init 가 제한 직전에 옴)는 제한 안이면 통과, 제한을 넘기면 llm_unavailable
        props.initTimeoutSec = 6;   // 스텁 1.8초 + JVM 기동 여유(3초는 부하 때 드물게 모자랐음)
        rebuild();
        var ok = new LlmProcessTest.Collect();
        svc.execute(new ChatService.Prepared("rid", 1, "planner", LlmProcessTest.SYSTEM, "SCEN=slow_init\n", Set.of(), List.of(), null, 0, 8), gate.admit(6), 6, ok);
        assertEquals(1, ok.count("meta"), "느린 init 도 제한 안이면 통과");
        gate.clearCooldownsForTest();
        props.initTimeoutSec = 1;
        var late = new LlmProcessTest.Collect();
        svc.execute(new ChatService.Prepared("rid", 1, "planner", LlmProcessTest.SYSTEM, "SCEN=slow_init\n", Set.of(), List.of(), null, 0, 8), gate.admit(7), 7, late);
        assertEquals("llm_unavailable", late.errorCode());
        LlmProcessTest.assertNoChildrenSoon();
    }

    @Test @DisplayName("#10 디버그 로그의 입력도 마스킹된다")
    void debugLogMasksInput() throws Exception {
        props.debugLog = true;
        props.logDir = work.resolve("dbg").toString();
        new DebugLog(props, json).write("r", 1, "planner", "메일은 owner@example.com 입니다", "답: 경로 C:\\Users\\testuser\\x");
        String all;
        try (var s = java.nio.file.Files.list(work.resolve("dbg"))) {
            all = java.nio.file.Files.readString(s.findFirst().orElseThrow());
        }
        assertFalse(all.contains("owner@example.com") || all.contains("testuser"), all);
        assertTrue(all.contains("숨김"));
    }
}
