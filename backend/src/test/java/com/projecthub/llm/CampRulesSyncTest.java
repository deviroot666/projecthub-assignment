package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 서버 camp-rules.json 이 App.jsx(읽기만)의 규칙 상수와 같은 값인지 확인한다. */
class CampRulesSyncTest {
    static final Path ROOT = Path.of(System.getProperty("user.dir")).getParent(); // backend/ 의 부모 = 저장소 맨 위

    /**
     * `const NAME = [` 로 시작하는 줄(들여쓰기만 허용)부터 첫 `];` 까지. 줄 시작을 요구해서 샘플 코드 문자열 안의
     * `export const GRADES = [...]`(App.jsx 의 예시 파일 내용)에 속지 않는다. 이름 뒤에 ` = [` 가 바로 와야 한다.
     */
    static String block(String src, String name) {
        Matcher m = Pattern.compile("(?m)^[ \\t]*const " + name + " = \\[").matcher(src);
        assertTrue(m.find(), "App.jsx 에서 줄 시작의 const " + name + " = [ 를 못 찾음");
        int start = m.start();
        int end = src.indexOf("];", m.end());
        assertTrue(end > start, name + " 블록 끝(];)을 못 찾음");
        assertFalse(m.find(), "줄 시작의 const " + name + " 가 둘 이상이라 어느 것이 실제 상수인지 모호함");
        return src.substring(start, end);
    }

    @Test @DisplayName("T-42 block(): 문자열 속 샘플 const 는 건너뛰고 줄 시작의 실제 상수만 잡는다, 없거나 둘이면 실패")
    void blockIgnoresSampleCode() {
        String src = "x = [['a.js', ['export const GRADES = [\"양호\"];']]];\n    const GRADES = [\n      { name: '양호', min: 0 },\n    ];\n";
        String b = block(src, "GRADES");
        assertTrue(b.contains("name: '양호', min: 0") && !b.contains("export"), b);
        assertThrows(AssertionError.class, () -> block(src, "CHECKS"));
        assertThrows(AssertionError.class, () -> block(src + "  const GRADES = [\n];\n", "GRADES"));
    }

    @Test @DisplayName("T-11 규칙 v0.2: App.jsx 의 CHECKS 가중치·GRADES·OVERRIDES(id·floor·causes)가 camp-rules.json 과 같다")
    void constantsMatchIndexHtml() throws Exception {
        Path html = ROOT.resolve("frontend/src/pages/prototype.jsx");
        assumeTrue(Files.exists(html), "App.jsx 없음");
        String src = Files.readString(html, StandardCharsets.UTF_8);
        String checks = block(src, "CHECKS");
        Matcher m = Pattern.compile("id: '(\\w+)'.*?w: (\\d)").matcher(checks);
        List<String> ui = new ArrayList<>();
        while (m.find()) ui.add(m.group(1) + "=" + m.group(2));
        List<String> srv = new ArrayList<>();
        CampRules.SCORES.forEach((k, v) -> srv.add(k + "=" + v));
        assertEquals(12, ui.size());
        assertEquals(ui, srv, "체크 항목 ID·가중치·순서");
        String g = block(src, "GRADES");
        assertTrue(g.contains("name: '양호', min: 0") && g.contains("name: '주의', min: 3") && g.contains("name: '위험', min: 6"), g);
        String ov = block(src, "OVERRIDES");
        Matcher o = Pattern.compile("id: '(O\\d)'.*?floor: (\\d).*?causes: \\[(.*?)\\]").matcher(ov);
        List<String> uiOv = new ArrayList<>();
        while (o.find()) uiOv.add(o.group(1) + "|" + o.group(2) + "|" + o.group(3).replace("'", "").replace(" ", ""));
        var root = tools.jackson.databind.json.JsonMapper.builder().build().readTree(CampRules.class.getResourceAsStream("/camp-rules.json"));
        List<String> srvOv = new ArrayList<>();
        for (var x : root.get("overrides")) {
            List<String> cs = new ArrayList<>();
            x.get("causes").forEach(c -> cs.add(c.asText()));
            srvOv.add(x.get("id").asText() + "|" + x.get("floor").asInt() + "|" + String.join(",", cs));
        }
        assertEquals(4, uiOv.size());
        assertEquals(uiOv, srvOv);
    }

    @Test @DisplayName("T-11 규칙 v0.2: 4096가지 조합 전부에서 App.jsx evaluate 와 서버 CampRules 의 최종 등급·미검증 표시가 같다(node 필요)")
    void allCombinationsMatch() throws Exception {
        Path script = Path.of(System.getProperty("user.dir")).resolve("scripts/check-camp-rules.mjs");
        assumeTrue(Files.exists(script) && Files.exists(ROOT.resolve("frontend/src/pages/prototype.jsx")));
        Process p;
        try { p = new ProcessBuilder("node", script.toString(), "--grades").redirectErrorStream(true).start(); }
        catch (java.io.IOException e) { assumeTrue(false, "node 없음"); return; }
        String all = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        assertEquals(0, p.waitFor(), all);
        String[] lines = all.strip().split("\\R");
        List<String> ids = List.of(lines[0].split(","));
        String[] exp = lines[1].split(" ");
        assertEquals(1 << ids.size(), exp.length);
        String[] names = { "양호", "주의", "위험" };
        for (int mask = 0; mask < exp.length; mask++) {
            List<String> checked = new ArrayList<>();
            for (int i = 0; i < ids.size(); i++) if ((mask & (1 << i)) != 0) checked.add(ids.get(i));
            var a = CampRules.compute(checked);
            boolean unv = a.overrides().stream().anyMatch(CampRules.Override::unverified);
            assertEquals(exp[mask], java.util.Arrays.asList(names).indexOf(a.finalGrade()) + (unv ? "u" : ""), "조합 " + mask + " " + checked);
        }
    }
}
