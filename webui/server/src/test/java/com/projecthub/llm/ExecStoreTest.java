package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import com.projecthub.ApiException;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

/** T-27: 실행 폴더·쓰기·읽기·삭제·zip(스텁·모델 없음). E1·E4~E8·E14·E15·E22~E25·E32·E37b·E38·E39·E42·E47. */
class ExecStoreTest {
    Path tmp;
    ExecStore store;
    static final Set<String> TARGETS = Set.of("index.html", "src/app.js", "docs/overview.md");

    @BeforeEach void setUp() throws Exception { tmp = Files.createTempDirectory("exectest"); store = new ExecStore(tmp, JsonMapper.builder().build()); }
    @AfterEach void tearDown() { StubKit.deleteTree(tmp); }

    static String out(String... pathContent) {
        StringBuilder b = new StringBuilder("{\"files\":[");
        for (int i = 0; i < pathContent.length; i += 2) b.append(i > 0 ? "," : "").append("{\"path\":\"").append(pathContent[i]).append("\",\"content\":\"").append(pathContent[i + 1].replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n")).append("\"}");
        return b.append("]}").toString();
    }

    @Test @DisplayName("E4·E25: exec-root 요건 — 비어 있음·없는 폴더·드라이브 루트·UNC·repo/홈 안 또는 품는 폴더·webui 안·data/logs 형제는 기동 거부, 정상 폴더는 통과")
    void rootRules() throws Exception {
        Path repo = Files.createDirectories(tmp.resolve("repo")), home = Files.createDirectories(tmp.resolve("home"));
        Path ok = Files.createDirectories(tmp.resolve("work").resolve("execroot"));
        assertEquals(ok.toRealPath(), ExecStore.validateRoot(ok.toString(), repo, home));
        for (String bad : new String[] {"", "  ", "\\\\\\\\server\\\\share", tmp.resolve("nope").toString(), repo.toString(), repo.resolve("sub").toString(), home.toString(), tmp.toString()})
            assertThrows(IllegalStateException.class, () -> ExecStore.validateRoot(bad, repo, home), bad);
        Path root = tmp.toRealPath().getRoot();
        assertThrows(IllegalStateException.class, () -> ExecStore.validateRoot(root.toString(), repo, home), "드라이브 루트");
        Path inWebui = Files.createDirectories(tmp.resolve("other").resolve("webui").resolve("x"));
        assertThrows(IllegalStateException.class, () -> ExecStore.validateRoot(inWebui.toString(), null, null), "webui 안");
        Path sib = Files.createDirectories(tmp.resolve("srv").resolve("exec"));
        Files.createDirectories(tmp.resolve("srv").resolve("data"));
        assertThrows(IllegalStateException.class, () -> ExecStore.validateRoot(sib.toString(), null, null), "data 형제");
    }

    @Test @DisplayName("정상 적용: targets 3개 쓰기, README 는 서버 템플릿(고정 문구 포함), 목록·읽기·zip 은 목록 안의 파일만")
    void applyAndRead() throws Exception {
        var run = store.create(7, 3);
        var a = store.apply(run, TARGETS, Set.of(), out("index.html", "<!doctype html><title>x</title><script src=\"src/app.js\"></script>", "src/app.js", "const a = 1;\n", "docs/overview.md", "# 개요\n화면 소개"));
        assertEquals(3, a.written.size(), a.dropped.toString());
        var fin = store.finish(run, a.written, "겨울 점검판");
        assertEquals("배포는 직접 해요.", fin.get("notice"));
        assertEquals(4, ((List<?>) fin.get("files")).size());
        assertTrue(store.read(run, "README.md").contains("배포는 직접 해요.") && store.read(run, "README.md").contains("검토 전"));
        assertEquals("const a = 1;\n", store.read(run, "src/app.js"));
        Files.writeString(run.dir().resolve("secret.txt"), "몰래");   // 목록 밖 파일(E15)
        assertNull(store.read(run, "secret.txt"));
        var names = new java.util.ArrayList<String>();
        try (var z = new ZipInputStream(new java.io.ByteArrayInputStream(store.zip(run)))) { for (ZipEntry e; (e = z.getNextEntry()) != null; ) names.add(e.getName()); }
        assertEquals(Set.of("README.md", "index.html", "src/app.js", "docs/overview.md"), Set.copyOf(names));
        assertFalse(names.stream().anyMatch(n -> n.contains("..") || n.startsWith("/") || n.contains(":")));
    }

    @Test @DisplayName("E5·E37b·E42·E47: targets 밖·경로 규칙 위반·정규화 변형·대소문자·중복·README·package.json 은 그 항목만 폐기되고 폴더에 안 생긴다")
    void pathsDropped() throws Exception {
        var run = store.create(7, 3);
        var a = store.apply(run, TARGETS, Set.of(), out("../x.js", "1", "/abs/y.js", "1", "Src/App.js", "1", "src\\\\app.js", "1", "./src/app.js", "1", "package.json", "{}", "README.md", "x", ".env", "x",
                "deploy.sh", "x", "index.html", "<p>1</p>", "index.html", "<p>2</p>", "INDEX.HTML", "<p>3</p>"));
        assertEquals(List.of("index.html"), a.written);
        assertEquals(1, a.dropped.get("duplicate"), a.dropped.toString());   // 두 번째 index.html
        assertTrue(a.dropped.get("path") >= 9, a.dropped.toString());      // 목록 밖·규칙 위반·변형(INDEX.HTML 포함)
        try (var s = Files.walk(run.dir())) { assertEquals(List.of("index.html"), s.filter(Files::isRegularFile).map(p -> run.dir().relativize(p).toString().replace('\\', '/')).toList()); }
    }

    @Test @DisplayName("E32·E38·E39: 모르는 키·코드펜스·JSON 오류·20KB 초과·files 가 배열 아님은 호출 거부(llm_bad_output), 빠진 targets 는 쓰이지 않을 뿐")
    void badCalls() {
        var run = store.create(7, 3);
        for (String bad : new String[] {"{\"files\":[],\"notes\":\"x\"}", "```json\n{\"files\":[]}\n```", "{\"files\":[{\"path\":\"index.html\",\"content\":\"a\\\"}]}", "{\"files\":{}}",
                "{\"files\":[{\"path\":\"index.html\",\"content\":\"a\",\"extra\":1}]}", "{\"files\":[{\"path\":\"index.html\",\"content\":5}]}", out("index.html", "a".repeat(21 * 1024)), "", null})
            assertEquals("llm_bad_output", assertThrows(ApiException.class, () -> store.apply(run, TARGETS, Set.of(), bad)).code, String.valueOf(bad));
        var a = store.apply(run, TARGETS, Set.of(), out("index.html", "<p>x</p>"));
        assertEquals(List.of("index.html"), a.written);
    }

    @Test @DisplayName("E7: 31번째 파일부터 중단(stoppedReason=limit). 파일당 100KB·합계 1MB 는 호출당 20KB 상한 때문에 한 호출로는 닿지 않는다(방어용 코드, R-10)")
    void limits() {
        var run = store.create(7, 3);
        Set<String> many = new java.util.LinkedHashSet<>();
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < 32; i++) { many.add("docs/f" + i + ".md"); b.append(i > 0 ? "," : "").append("\"docs/f").append(i).append(".md\",\"x\""); }
        var run2 = store.create(7, 4);
        var a = store.apply(run2, many, Set.of(), out(many.stream().flatMap(p -> java.util.stream.Stream.of(p, "x")).toArray(String[]::new)));
        assertEquals(30, a.written.size());
        assertEquals("limit", a.stoppedReason);
    }

    @Test @DisplayName("E8: 내용의 제어문자·방향문자 파일은 폐기, 외부 주소 파일은 폐기·개수만, 경고는 합산")
    void contentChecksApplied() {
        var run = store.create(7, 3);
        var a = store.apply(run, TARGETS, Set.of(), out("index.html", "<script src=\"https://x.test/a.js\"></script>", "src/app.js", "eval('1');\nconst a=1;", "docs/overview.md", "문의 me@x.com\n"));
        assertEquals(List.of("src/app.js", "docs/overview.md"), a.written);
        assertEquals(1, a.dropped.get("external"));
        assertEquals(1, a.warnings.get("danger"));
        assertEquals(1, a.warnings.get("masked"));
        store.finish(run, a.written, "p");
        assertTrue(store.read(run, "docs/overview.md").contains("[숨김]"));
    }

    @Test @DisplayName("E14·E22: 읽기는 디코딩 뒤 목록의 원소와 정확히 같을 때만, 변형(../, %2e%2e, \\, 대소문자, 앞뒤 공백)은 null(404)")
    void readExactMatch() {
        var run = store.create(7, 3);
        var a = store.apply(run, TARGETS, Set.of(), out("index.html", "<p>x</p>", "src/app.js", "1"));
        store.finish(run, a.written, "p");
        assertNotNull(store.read(run, "index.html"));
        for (String bad : new String[] {"../index.html", "%2e%2e/index.html", "src\\app.js", "INDEX.HTML", " index.html", "index.html ", "./index.html", "src//app.js", "", "docs/overview.md", null})
            assertNull(store.read(run, bad), String.valueOf(bad));
        assertNull(store.find(7, 3, "../../etc"), "runId 모양이 아니면 폴더를 찾지 않는다");
        assertNull(store.find(8, 3, run.runId()), "다른 사용자 폴더는 못 찾는다");
        assertNull(store.find(7, 4, run.runId()), "다른 프로젝트도");
    }

    @Test @DisplayName("E6·E24(K-7): 실행 폴더 안의 링크(정션·심볼릭)로는 쓰지 않고, 삭제는 링크를 따라가지 않아 바깥 canary 가 보존된다")
    void linksNotFollowed() throws Exception {
        Path canaryDir = Files.createDirectories(tmp.resolveSibling(tmp.getFileName() + "-canary"));
        try {
            Path canary = Files.writeString(canaryDir.resolve("keep.txt"), "살아 있어야 함");
            var run = store.create(7, 3);
            Path link = run.dir().resolve("src");
            boolean made = makeLink(link, canaryDir);
            Assumptions.assumeTrue(made, "이 환경에서는 링크를 만들 수 없음");
            var a = store.apply(run, Set.of("src/app.js"), Set.of(), out("src/app.js", "const a=1;"));
            assertTrue(a.written.isEmpty(), "링크 아래로는 쓰지 않는다");
            assertFalse(Files.exists(canaryDir.resolve("app.js")));
            store.delete(run);
            assertTrue(Files.exists(canary), "삭제가 링크를 따라가 바깥 파일을 지우면 안 된다");
            assertFalse(Files.exists(run.dir()));
        } finally { StubKit.deleteTree(canaryDir); }
    }

    static boolean makeLink(Path link, Path target) {
        try { Files.createSymbolicLink(link, target); return true; } catch (Exception e) { /* 권한 없음: 정션 시도 */ }
        try {
            Process p = new ProcessBuilder("cmd", "/c", "mklink", "/J", link.toString(), target.toString()).redirectErrorStream(true).start();
            p.getInputStream().readAllBytes();
            return p.waitFor() == 0 && Files.exists(link);
        } catch (Exception e) { return false; }
    }

    @Test @DisplayName("삭제: 폴더와 목록이 사라진다")
    void deleteRemoves() {
        var run = store.create(7, 3);
        var a = store.apply(run, TARGETS, Set.of(), out("index.html", "<p>x</p>"));
        store.finish(run, a.written, "p");
        store.delete(run);
        assertNull(store.find(7, 3, run.runId()));
    }

    @Test @DisplayName("T-30 EX-2: 뒤쪽 항목의 형식이 틀리면 앞 항목도 쓰기 전에 호출 전체가 거부돼 폴더에 아무것도 안 남는다")
    void formatCheckedBeforeWriting() throws Exception {
        var run = store.create(1, 1);
        String bad = "{\"files\":[{\"path\":\"index.html\",\"content\":\"<p>a</p>\"},{\"path\":\"src/app.js\",\"content\":\"x\",\"extra\":1}]}";
        assertEquals("llm_bad_output", assertThrows(ApiException.class, () -> store.apply(run, Set.of("index.html", "src/app.js"), Set.of(), bad)).code);
        assertFalse(Files.exists(run.dir().resolve("index.html")), "앞 항목이 폴더에 남지 않는다");
        var ap = store.apply(run, Set.of("index.html", "src/app.js"), Set.of(), out("index.html", "<p>a</p>", "src/app.js", "const a = 1;\n"));
        assertEquals(2, ap.written.size(), "같은 목록으로 다시 쓰면 둘 다 써진다");
    }

    @Test @DisplayName("T-30 EX-4: 호출 사이 누적 바이트(priorBytes)가 합계 상한에 들어간다")
    void priorBytesCounted() throws Exception {
        var run = store.create(1, 2);
        var ap = store.apply(run, Set.of("index.html"), Set.of(), out("index.html", "<p>a</p>"), ExecStore.MAX_TOTAL_BYTES - 3);
        assertEquals(0, ap.written.size());
        assertEquals("limit", ap.stoppedReason);
        assertEquals(1, (int) ap.dropped.get("limit"));
    }

    @Test @DisplayName("T-30 EX-1: DB·로그 경로와 겹치는 exec-root 는 기동 거부, 시험용 플래그는 임시 폴더 안에서만 인정된다")
    void rootAvoidsDbAndLogs() throws Exception {
        Path ok = Files.createDirectories(tmp.resolve("okroot"));
        Path db = Files.createDirectories(tmp.resolve("dbdir"));
        Path sub = Files.createDirectories(db.resolve("sub"));
        assertEquals(ok.toRealPath(), ExecStore.validateRoot(ok.toString(), null, null, List.of(db)));
        assertThrows(IllegalStateException.class, () -> ExecStore.validateRoot(db.toString(), null, null, List.of(db)), "DB 폴더 그 자체");
        assertThrows(IllegalStateException.class, () -> ExecStore.validateRoot(sub.toString(), null, null, List.of(db)), "DB 폴더 안");
        assertThrows(IllegalStateException.class, () -> ExecStore.validateRoot(ok.toString(), null, null, List.of(tmp)), "root 를 품는 DB 상위");
        assertTrue(ExecService.underTemp(ok.toString()));
        assertFalse(ExecService.underTemp(System.getProperty("java.io.tmpdir")), "임시 폴더 자체는 안 됨");
        assertFalse(ExecService.underTemp(System.getProperty("user.home")), "홈은 안 됨");
        assertFalse(ExecService.underTemp("C:/does/not/exist"));
    }
}
