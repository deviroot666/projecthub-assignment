package com.projecthub;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

/** T-39 (security LR-1): 로그의 PC 사용자명·홈·작업 폴더 경로 마스킹. 시험에는 가짜 이름만 쓴다. */
@SpringBootTest(properties = { "spring.datasource.url=jdbc:h2:mem:logmasktest;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false" })
@ExtendWith(OutputCaptureExtension.class)
class LogMaskTest {
    static final String DIR = "C:\\work\\hubapp\\server", HOME = "C:\\Users\\testuser", USER = "testuser";

    static String m(String s) { return LogMask.apply(s, DIR, HOME, USER); }

    @Test @DisplayName("스프링 시작 줄(started by 계정 in 작업 폴더)과 홈·작업 폴더 경로가 <USER>·<HOME>·<DIR> 로 바뀐다(슬래시·역슬래시·대소문자 무관)")
    void masksPathsAndUser() {
        assertEquals("Starting App using Java 21 with PID 1 (<DIR>\\build\\classes started by <USER> in <DIR>)",
                m("Starting App using Java 21 with PID 1 (C:\\work\\hubapp\\server\\build\\classes started by testuser in C:\\work\\hubapp\\server)"));
        assertEquals("cli=<HOME>\\AppData\\claude.exe", m("cli=C:\\Users\\testuser\\AppData\\claude.exe"));
        assertEquals("cli=<HOME>/AppData/claude.exe", m("cli=c:/users/TestUser/AppData/claude.exe"));
        assertEquals("dir=<DIR>/db", m("dir=C:/work/hubapp/server/db"));
        String t = m("a C:\\Users\\testuser\\x b C:\\work\\hubapp\\server c testuser d");
        assertFalse(t.contains("testuser") || t.contains("hubapp"), t);
    }

    @Test @DisplayName("경로·계정명이 없는 줄은 그대로 나가고, 사용자명이 다른 낱말 속에 든 경우는 건드리지 않는다")
    void plainLinesUntouched() {
        for (String s : new String[] { "news yna-all ok seen=120 new=3", "llm rid=ab12 user=7 project=3 mode=planner result=ok", "서버가 3001 포트에서 시작됐어요", "mytestuserdata 와 testusers" })
            assertEquals(s, m(s));
        assertEquals("", m(""));
        assertNull(LogMask.apply(null));
    }

    @Test @DisplayName("2글자 같은 짧은 사용자명도 낱말 경계에서만 가린다(table·cabbage 가 깨지지 않음)")
    void shortUserName() {
        assertEquals("table <USER> cabbage", LogMask.apply("table ab cabbage", "C:\\w\\app", "C:\\Users\\ab", "ab"));
    }

    @Test @DisplayName("기존 마스킹(이메일·C:\\Users 경로)도 함께 적용된다")
    void reusesOutputGuard() {
        String t = m("문의 someone@example.com 경로 D:\\Users\\other\\x");
        assertFalse(t.contains("someone@") || t.contains("other"), t);
    }

    @Test @DisplayName("실제 로그 출력: 현재 JVM 의 작업 폴더·홈·계정명이 메시지와 예외 스택에서 가려진다(logback-spring.xml 변환기)")
    void logOutputMasked(CapturedOutput out) {
        Logger log = LoggerFactory.getLogger("lr1.test");
        String dir = System.getProperty("user.dir"), home = System.getProperty("user.home");
        log.warn("cli path {} home {} dir {}", home + "\\AppData\\claude.exe", home, dir);
        log.error("boom", new IllegalStateException("bad file " + dir + "\\x.db owner " + home));
        // JVM 이 직접 찍는 "WARNING: A Java agent has been loaded…" 같은 줄은 로그 설정 밖이라 제외한다(보고에 한계로 적음)
        String o = java.util.Arrays.stream(out.getAll().split("\\R")).filter(l -> !l.startsWith("WARNING:") && !l.startsWith("OpenJDK")).collect(java.util.stream.Collectors.joining(" "));
        assertTrue(o.contains("cli path"), o);
        assertFalse(o.contains(dir), "작업 폴더 원문이 로그에 있으면 안 됨");
        assertFalse(o.toLowerCase().contains(home.toLowerCase()), "홈 경로 원문이 로그에 있으면 안 됨");
        assertTrue(o.contains("<DIR>") || o.contains("<HOME>"), o);
        assertTrue(o.contains("bad file <DIR>") || o.contains("bad file <HOME>"), "예외 메시지도 가려져야 함");
    }
}
