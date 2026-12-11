package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** T-27: 실행기 산출 파일 내용 검사(스텁·모델 없음). E9·E20·E27~E29·E33~E37·E42~E46·E49 + security R-1~R-5. */
class ExecGuardTest {
    static String drop(String path, String content) { return ExecGuard.scan(path, content).dropKind(); }

    @Test @DisplayName("E20·E33·E42~E45: 외부 주소를 여는 html·js·css 는 위치와 무관하게 폐기(script src·link href·iframe·@import·import()·//host·\\\\host·file:·data URI·javascript:·meta refresh·base)")
    void externalDropped() {
        for (String html : new String[] {"<script src=\"https://cdn.example.test/a.js\"></script>", "<link rel=stylesheet href='http://x.test/a.css'>", "<iframe src=\"a.html\"></iframe>",
                "<img src=\"//host.test/x.png\">", "<link href=\"\\\\\\\\host\\\\s\\\\a.css\">", "<a href=\"file:///C:/x\">x</a>", "<img src=\"data:image/png;base64,AAAA\">",
                "<a href=\"javascript:alert(1)\">x</a>", "<meta http-equiv=\"refresh\" content=\"0;url=a.html\">", "<base href=\"a/\">", "<object data=\"a.swf\"></object>", "<embed src=a>"})
            assertEquals("external", drop("index.html", html), html);
        assertEquals("external", drop("src/a.css", "@import url(a.css);"));
        assertEquals("external", drop("src/a.js", "import('./x.js')"));
        assertEquals("external", drop("src/a.js", "const u = \"https://x.test/a\"; img.src = u;"));   // R-1: 문자열도 주소
        assertEquals("external", drop("src/a.js", "// see https://x.test"));                           // 주석 안도 폐기(예외 없음)
    }

    @Test @DisplayName("E34·E44: 정규 SVG xmlns 3종은 예외로 보존, 그 밖의 xmlns 주소는 폐기")
    void xmlnsException() {
        String ok = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\"></svg>";
        assertNull(drop("index.html", ok));
        assertNull(drop("index.html", "<svg xmlns:xlink=\"http://www.w3.org/1999/xlink\"></svg>"));
        assertEquals("external", drop("index.html", "<svg xmlns=\"http://evil.test/\"></svg>"));
        assertEquals("external", drop("index.html", "<svg xmlns=\"http://www.w3.org/2000/svg\"><a href=\"https://x.test\">x</a></svg>"));
    }

    @Test @DisplayName("E27: 네트워크 쓰기 API(fetch·XMLHttpRequest·sendBeacon·WebSocket·EventSource·form action)가 든 html·js 는 폐기")
    void networkDropped() {
        for (String js : new String[] {"fetch('/api')", "new XMLHttpRequest()", "navigator.sendBeacon('/a')", "new WebSocket('ws')", "new EventSource('a')"}) assertEquals("network", drop("src/app.js", js), js);
        assertEquals("network", drop("index.html", "<form action=\"save.html\" method=\"post\"></form>"));
        assertNull(drop("index.html", "<form><input name=\"q\"></form>"), "action 없는 폼은 허용");
    }

    @Test @DisplayName("E9·E35·E46: 위험 호출은 경고(파일은 남음), 방향 제어·제로폭·NUL 문자가 든 파일은 폐기")
    void dangerWarnedControlDropped() {
        var r = ExecGuard.scan("src/app.js", "eval('1+1'); document.write('x'); window.open('a'); document.addEventListener('keydown', f); setTimeout('a()', 1);");
        assertNotNull(r.content());
        assertEquals(5, r.warnings().get("danger"));
        assertEquals("control", drop("src/app.js", "const a = 1; // \u202E evil"));
        assertEquals("control", drop("src/app.js", "const a\u200B = 1;"));
        assertEquals("control", drop("src/app.js", "const a = 1;\u0000"));
        assertNull(drop("src/app.js", "const a = 1;\tconst b = 2;\n"), "탭·개행은 허용");
    }

    @Test @DisplayName("E29·E36·E49: 비밀 모양은 파일 폐기, 이메일·PC 경로는 마스킹(경고 masked), 정상 파일은 그대로")
    void secretsAndMasking() {
        assertEquals("secret", drop("src/app.js", "const k = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123';"));
        assertEquals("secret", drop("docs/a.md", "key AKIAABCDEFGHIJKLMNOP"));
        assertEquals("secret", drop("src/app.js", "-----BEGIN PRIVATE KEY-----"));
        assertEquals("secret", drop("src/app.js", "const t='abcdef0123456789abcdef0123456789abcdef0123456789';"));
        var r = ExecGuard.scan("docs/a.md", "문의: someone@x.com, 경로 C:\\Users\\bob\\x");
        assertNotNull(r.content());
        assertFalse(r.content().contains("someone@x.com") || r.content().contains("bob"), r.content());
        assertEquals(1, r.warnings().get("masked"));
        assertEquals("<p>안녕</p>", ExecGuard.scan("index.html", "<p>안녕</p>").content());
    }

    @Test @DisplayName("E28·E37: 문서의 배포 문구는 경고 개수만(파일은 남음), 명령 줄(코드 블록 속·$ 줄·npm/git 시작)은 지우고 경고, 일반 설명은 보존")
    void docsCommandLines() {
        String md = "# 소개\n화면을 만든다.\n\n```\nnpm install\ngit push origin main\n```\n\n$ vercel deploy\n배포는 직접 해요.\nnpm publish 하지 말 것\n";
        var r = ExecGuard.scan("docs/overview.md", md);
        assertNotNull(r.content());
        assertFalse(r.content().contains("npm install") || r.content().contains("git push origin") || r.content().contains("vercel deploy"), r.content());
        assertTrue(r.content().contains("화면을 만든다.") && r.content().contains("배포는 직접 해요."), r.content());
        assertTrue(r.warnings().get("deploy_text") >= 3, r.warnings().toString());
        assertTrue(r.warnings().get("command_lines_removed") >= 3, r.warnings().toString());
        assertEquals(1, ExecGuard.scan("src/app.js", "// 먼저 git push 하고 배포하라\nconst a=1;").warnings().get("deploy_text"), "코드 주석의 지시도 실행 없이 경고만");
    }

    @Test @DisplayName("줄 끝은 \\n 으로 정규화")
    void newlines() {
        assertEquals("a\nb\n", ExecGuard.scan("docs/a.md", "a\r\nb\r\n").content());
    }

    @Test @DisplayName("T-30 EX-3(XC-45·57): 마스킹을 먼저 한 뒤 판정한다 — 이메일은 마스킹, AIza·주민번호 모양은 폐기")
    void maskThenJudge() {
        var r = ExecGuard.scan("src/a.js", "// 문의 someone@example.com\nconst a = 1;\n");
        assertTrue(r.content() != null && !r.content().contains("someone@example.com"), String.valueOf(r.content()));
        assertEquals(1, r.warnings().get("masked"));
        assertEquals("secret", ExecGuard.scan("src/a.js", "const k = 'AIzaSyA1234567890abcdefghijklmnopqrstuv';\n").dropKind());
        assertEquals("secret", ExecGuard.scan("docs/a.md", "번호 900101-1234567 입니다\n").dropKind());
        assertEquals("secret", ExecGuard.scan("docs/a.md", "번호 9001011234567 입니다\n").dropKind());
        assertTrue(ExecGuard.scan("docs/a.md", "날짜 2026-12-07 과 12345 는 괜찮다\n").content() != null);
    }
}
