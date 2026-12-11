package com.projecthub;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import ch.qos.logback.classic.LoggerContext;
import ch.qos.logback.classic.joran.JoranConfigurator;

/** T-40: System.out/err 직접 출력과 파일 로그(LOG_FILE 이 정해졌을 때)도 경로·계정명이 가려진다. */
class LogMaskRestTest {
    @Test @DisplayName("파일 로그: LOG_FILE 이 정해지면 같은 설정(logback-spring.xml)으로 파일에도 쓰이고, 작업 폴더·홈 경로가 파일에 남지 않는다(메시지·예외 모두)")
    void fileLogMasked() throws Exception {
        Path log = Path.of(System.getProperty("java.io.tmpdir"), "hub-logmask-" + System.nanoTime() + ".log");
        LoggerContext ctx = new LoggerContext();
        ctx.setMDCAdapter(new ch.qos.logback.classic.util.LogbackMDCAdapter());   // 독립 컨텍스트에는 MDC 어댑터가 없다
        ctx.putProperty("LOG_FILE", log.toString());
        try {
            JoranConfigurator jc = new JoranConfigurator();
            jc.setContext(ctx);
            jc.doConfigure(LogMaskRestTest.class.getResource("/logback-spring.xml"));
            String dir = System.getProperty("user.dir"), home = System.getProperty("user.home");
            ch.qos.logback.classic.Logger l = ctx.getLogger("lr1.file");
            l.warn("file check dir {} home {}", dir, home);
            l.error("file boom", new IllegalStateException("bad " + dir + "/x.db " + home));
            ctx.stop();   // 파일을 닫는다
            assertTrue(Files.exists(log), "파일이 만들어져야 함: " + log);
            String all = Files.readString(log, StandardCharsets.UTF_8);
            assertTrue(all.contains("file check"), "내용: [" + all + "] 상태: " + ctx.getStatusManager().getCopyOfStatusList().stream().filter(x -> x.getLevel() >= 1).toList());
            assertFalse(all.contains(dir), "작업 폴더 원문이 파일 로그에 있으면 안 됨");
            assertFalse(all.toLowerCase().contains(home.toLowerCase()), "홈 경로 원문이 파일 로그에 있으면 안 됨");
            assertTrue(all.contains("bad <DIR>") || all.contains("bad <HOME>"), "예외 메시지도 파일에서 가려져야 함: " + all);
        } finally {
            ctx.stop();
            Files.deleteIfExists(log);
        }
    }

    @Test @DisplayName("파일을 정하지 않으면 파일 appender 는 아무것도 하지 않고 정상 기동한다(파일이 생기지 않음)")
    void noFileWhenUnset() {
        var a = new OptionalFileAppender();
        a.setContext(new LoggerContext());
        a.start();
        assertTrue(a.isStarted());
        a.stop();
    }

    @Test @DisplayName("System.out/err 감싸기: 줄 단위로 가리고, 한글·경로 없는 줄은 그대로, 여러 조각으로 나눠 써도 줄이 완성되면 가린다")
    void maskingPrintStream() throws Exception {
        String home = System.getProperty("user.home");
        ByteArrayOutputStream sink = new ByteArrayOutputStream();
        PrintStream ps = MaskingPrintStream.wrap(new PrintStream(sink, true, StandardCharsets.UTF_8), StandardCharsets.UTF_8);
        ps.println("Exception in thread main: 파일 " + home + "\\a.txt 없음");
        ps.println("평범한 한글 줄 abc");
        ps.print("조각 ");
        ps.print(home);
        ps.println(" 끝");
        ps.flush();
        String o = sink.toString(StandardCharsets.UTF_8);
        assertFalse(o.toLowerCase().contains(home.toLowerCase()), o);
        assertTrue(o.contains("<HOME>") || o.contains("<DIR>"), o);
        assertTrue(o.contains("평범한 한글 줄 abc"), o);
        assertTrue(o.contains("파일 ") && o.contains("없음"), o);
        assertEquals(3, o.split("\\R").length, o);
    }

    @Test @DisplayName("T-44 문자셋 불일치: 콘솔 문자셋을 MS949 로 잡아도 들어온 바이트가 UTF-8 이면 한글이 그대로 나가고 경로만 가려진다(이전엔 ?·U+FFFD 로 깨졌다)")
    void utf8BytesSurviveCp949Guess() throws Exception {
        String home = System.getProperty("user.home");
        ByteArrayOutputStream sink = new ByteArrayOutputStream();
        PrintStream ps = MaskingPrintStream.wrap(new PrintStream(sink, true, StandardCharsets.UTF_8), java.nio.charset.Charset.forName("MS949"));
        byte[] in = ("개발 단계 로컬 관리자 모드 켜짐 경로 " + home + " 끝\n").getBytes(StandardCharsets.UTF_8);
        ps.write(in, 0, in.length);
        ps.flush();
        String o = sink.toString(StandardCharsets.UTF_8);
        assertTrue(o.startsWith("개발 단계 로컬 관리자 모드 켜짐 경로 "), o);
        assertTrue(o.trim().endsWith("끝"), o);
        assertFalse(o.contains("�") || o.contains("?"), o);
        assertFalse(o.toLowerCase().contains(home.toLowerCase()), o);
    }

    @Test @DisplayName("T-44 문자셋 불일치: 들어온 바이트가 MS949 면 MS949 그대로, UTF-8 도 MS949 도 아닌 바이트는 가릴 것이 없으면 바이트 그대로 나간다")
    void cp949AndRawBytesPreserved() throws Exception {
        java.nio.charset.Charset cp = java.nio.charset.Charset.forName("MS949");
        ByteArrayOutputStream sink = new ByteArrayOutputStream();
        PrintStream ps = MaskingPrintStream.wrap(new PrintStream(sink, true, StandardCharsets.ISO_8859_1), cp);
        byte[] a = "개발 단계 경고\n".getBytes(cp);
        ps.write(a, 0, a.length);
        byte[] raw = { (byte) 0xff, (byte) 0xfe, 'a', 'b', '\n' };
        ps.write(raw, 0, raw.length);
        ps.flush();
        byte[] got = sink.toByteArray();
        byte[] expect = new byte[a.length + raw.length];
        System.arraycopy(a, 0, expect, 0, a.length);
        System.arraycopy(raw, 0, expect, a.length, raw.length);
        assertEquals(java.util.Arrays.toString(expect), java.util.Arrays.toString(got));
    }

    @Test @DisplayName("T-44 LogCharset: 리다이렉트(콘솔 없음)면 logging.charset.console=UTF-8, 터미널이거나 사용자가 이미 정했으면 건드리지 않는다")
    void logCharsetInit() {
        var p = new java.util.Properties();
        assertTrue(LogCharset.init(p, null, false));
        assertEquals("UTF-8", p.getProperty(LogCharset.KEY));
        var q = new java.util.Properties();
        assertFalse(LogCharset.init(q, null, true));
        assertTrue(q.isEmpty());
        var r = new java.util.Properties();
        r.setProperty(LogCharset.KEY, "MS949");
        assertFalse(LogCharset.init(r, null, false));
        assertEquals("MS949", r.getProperty(LogCharset.KEY));
        assertFalse(LogCharset.init(new java.util.Properties(), "UTF-16", false));
    }

    @Test @DisplayName("T-44 실제 자식 JVM: stdout 을 파이프로 받아도(Gradle bootRun 처럼 file.encoding=UTF-8, 또는 기본값) 한글 줄이 깨지지 않고 홈 경로는 가려진다")
    void realChildJvmRedirect() throws Exception {
        String javaBin = Path.of(System.getProperty("java.home"), "bin", "java").toString();
        for (String enc : new String[] { "-Dfile.encoding=UTF-8", "-Dfile.encoding=MS949" }) {
            Process pr = new ProcessBuilder(javaBin, enc, "-Dstdout.encoding=" + (enc.endsWith("UTF-8") ? "UTF-8" : "MS949"), "-cp", System.getProperty("java.class.path"), "com.projecthub.LogCharsetProbe").start();
            byte[] out = pr.getInputStream().readAllBytes();
            pr.getErrorStream().readAllBytes();
            assertEquals(0, pr.waitFor());
            String s = new String(out, enc.endsWith("UTF-8") ? StandardCharsets.UTF_8 : java.nio.charset.Charset.forName("MS949"));
            assertTrue(s.contains("한글 로그 줄: 서버 시작 경고 abc"), enc + " " + s);
            assertFalse(s.toLowerCase().contains(System.getProperty("user.home").toLowerCase()), enc + " " + s);
            assertTrue(s.contains("끝"), enc + " " + s);
        }
    }
}
