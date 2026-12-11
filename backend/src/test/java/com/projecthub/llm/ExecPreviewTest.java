package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** T-35: 미리보기 한 문서 합치기 단위 시험(§6 서버 ⑦). */
class ExecPreviewTest {
    static String merge(String html, Map<String, String> files) { return ExecPreview.merge(html, files::get); }

    @Test @DisplayName("목록 경로와 정확히 일치하는 link·script 참조만 인라인으로 바꾸고, 일치하지 않는 참조(../, 다른 철자, 외부)는 그대로 둔다")
    void onlyExactManifestRefs() {
        String html = "<html><head><link rel=\"stylesheet\" href=\"src/style.css\"><link rel=\"stylesheet\" href=\"../secret.css\"><link rel=\"stylesheet\" href=\"SRC/style.css\"></head>"
                + "<body><script src=\"src/app.js\"></script><script src=\"other.js\"></script><script src=\"https://x.example/a.js\"></script></body></html>";
        String out = merge(html, Map.of("src/style.css", "body{margin:0}", "src/app.js", "const a=1;"));
        assertTrue(out.contains("<style>body{margin:0}</style>"), out);
        assertTrue(out.contains("<script>const a=1;</script>"), out);
        assertTrue(out.contains("href=\"../secret.css\"") && out.contains("href=\"SRC/style.css\""), "일치하지 않는 참조는 그대로");
        assertTrue(out.contains("src=\"other.js\"") && out.contains("src=\"https://x.example/a.js\""), "목록에 없는 스크립트는 그대로");
    }

    @Test @DisplayName("합칠 때 내용 속 </script·</style·<!-- 는 이스케이프돼 태그를 빠져나가지 못한다(대소문자 변형 포함)")
    void escapesBreakouts() {
        String out = merge("<script src=\"a.js\"></script><link rel=stylesheet href=\"b.css\">",
                Map.of("a.js", "var s='</script><img src=x>'; var t='</SCRIPT>'; // <!-- x", "b.css", "a{} </style><p>x</p> /* <!-- */"));
        assertFalse(out.substring(out.indexOf("<script>") + 8, out.indexOf("</script>")).toLowerCase().contains("</script"), out);
        assertEquals(1, out.split("(?i)</script", -1).length - 1, "닫는 script 태그는 우리가 붙인 하나뿐: " + out);
        assertEquals(1, out.split("(?i)</style", -1).length - 1, "닫는 style 태그는 우리가 붙인 하나뿐: " + out);
        assertFalse(out.contains("<!--"), out);
        assertTrue(out.contains("<\\/script") && out.contains("<\\/style") && out.contains("<\\!--"));
    }

    @Test @DisplayName("replacement 특수문자($·\\)가 들어 있는 파일 내용도 그대로 들어간다")
    void dollarAndBackslash() {
        String out = merge("<script src=\"a.js\"></script>", Map.of("a.js", "var p = '$1 \\\\ $0';"));
        assertTrue(out.contains("var p = '$1 \\\\ $0';"), out);
    }

    @Test @DisplayName("PI-1: 같은 큰 파일을 수천 번 참조해도 누적 크기·참조 수 상한에서 즉시 413(메모리가 불어나기 전에 거부)")
    void repeatedRefsRejected() {
        String big = "x".repeat(100_000);
        String many = "<script src=\"a.js\"></script>".repeat(3000);
        var e = org.junit.jupiter.api.Assertions.assertThrows(com.projecthub.ApiException.class, () -> merge(many, Map.of("a.js", big)));
        assertEquals(413, e.status);
        assertEquals("too_large", e.code);
        // 크기만으로도: 참조 수는 한도 안이어도 누적이 1.1MB 를 넘으면 거부
        String few = "<script src=\"a.js\"></script>".repeat(ExecPreview.MAX_INLINE_REFS);
        var e2 = org.junit.jupiter.api.Assertions.assertThrows(com.projecthub.ApiException.class, () -> merge(few, Map.of("a.js", "y".repeat(60_000))));
        assertEquals(413, e2.status);
    }

    @Test @DisplayName("PI-1: 한도 안(참조 30개 이하, 합계 1.1MB 이하)은 그대로 합쳐지고, 같은 경로는 한 번만 읽는다")
    void withinLimitsAndReadOnce() {
        int[] reads = {0};
        String html = "<script src=\"a.js\"></script>".repeat(ExecPreview.MAX_INLINE_REFS);
        String out = ExecPreview.merge(html, p -> { reads[0]++; return "a=1;"; });
        assertEquals(ExecPreview.MAX_INLINE_REFS, out.split("<script>a=1;</script>", -1).length - 1);
        assertEquals(1, reads[0], "같은 경로는 한 번만 읽는다");
        assertThrows413(html + "<script src=\"a.js\"></script>");
    }

    static void assertThrows413(String html) {
        var e = org.junit.jupiter.api.Assertions.assertThrows(com.projecthub.ApiException.class, () -> merge(html, Map.of("a.js", "a=1;")));
        assertEquals(413, e.status);
    }

    @Test @DisplayName("PI-4: type=module 스크립트는 합쳐도 module 로 남는다(고전 스크립트로 바뀌지 않음)")
    void moduleKept() {
        String out = merge("<script type=\"module\" src=\"m.js\"></script><script defer src=\"c.js\"></script>", Map.of("m.js", "const m=1;", "c.js", "const c=1;"));
        assertTrue(out.contains("<script type=\"module\">const m=1;</script>"), out);
        assertTrue(out.contains("<script>const c=1;</script>"), out);
    }

    @Test @DisplayName("확장자가 .js/.css 가 아닌 참조·rel 이 stylesheet 가 아닌 link 는 바꾸지 않는다")
    void extensionAndRel() {
        String out = merge("<link rel=\"icon\" href=\"a.css\"><script src=\"data.json\"></script>", Map.of("a.css", "x", "data.json", "{}"));
        assertTrue(out.contains("rel=\"icon\"") && out.contains("src=\"data.json\""), out);
        assertFalse(out.contains("<style>") || out.contains("<script>"), out);
    }
}
