package com.projecthub.llm;

import java.nio.file.Files;
import java.nio.file.Path;

/** 시험용 설정 도우미: java.exe 를 "cli" 로, StubClaude 를 접두 인자로 지정한다. */
final class StubKit {
    private StubKit() {}

    static String javaExe() { return Path.of(System.getProperty("java.home"), "bin", "java.exe").toString(); }
    static String prefix() { return "-Xshare:auto|-XX:TieredStopAtLevel=1|-cp|" + System.getProperty("java.class.path") + "|com.projecthub.llm.StubClaude"; }

    static Path newWorkDir() throws java.io.IOException { return Files.createTempDirectory("llm-test-work-"); }

    static LlmProps props(Path work) {
        LlmProps p = new LlmProps();
        p.enabled = true; p.cliPath = javaExe(); p.cliName = "java.exe"; p.cliPrefixArgs = prefix(); p.workDir = work.toString();
        p.model = "sonnet"; p.effort = "low"; p.firstTokenTimeoutSec = 10; p.totalTimeoutSec = 30; p.initTimeoutSec = 10; p.maxConcurrent = 2;
        p.maxLineBytes = 65536; p.maxTotalBytes = 262144; p.queueMax = 5; p.queueWaitSec = 20; p.userRate = 100; p.userRateWindowSec = 600; p.userDaily = 100;
        p.allowTestCli = true; p.globalDaily = 100; p.quotaBlock5h = 0.70; p.quotaBlock7d = 0.75; p.debugLog = false; p.logDir = "logs"; p.maxAnswerChars = 1500;
        return p;
    }

    static void deleteTree(Path dir) {
        try (var s = Files.walk(dir)) { s.sorted(java.util.Comparator.reverseOrder()).forEach(f -> f.toFile().delete()); } catch (Exception ignored) { }
    }
}
