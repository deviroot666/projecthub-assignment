package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

/** D89-2: 지시·비밀 파일 이름은 PathRules 에서 막는다(모든 호출부 공통). */
class PathRulesNameTest {
    static final JsonMapper J = JsonMapper.builder().build();

    @Test @DisplayName("P1: 지시·비밀 이름은 대소문자·하위 폴더·확장자 변형까지 막힌다")
    void blocked() {
        for (String bad : List.of("CLAUDE.md", "claude.md", "Claude.MD", "claude.txt", "claude.json", "AGENTS.md", "agents.js", "GEMINI.md", "copilot-instructions.md",
                "secrets/keys.json", "src/Secrets/a.json", "secret.json", "secrets.txt", "docs/claude.md", "a/b/CLAUDE.md", "claude/notes.md", "agents/a.js", "env.js", "ENV.json", "src/env.txt", "claude.min.js"))
            assertFalse(PathRules.valid(bad), bad);
        assertFalse(PathRules.validDoc("docs/claude.md"));
        assertFalse(PathRules.validDoc("docs/AGENTS.md"));
        assertFalse(PathRules.validDoc("docs/secrets/a.md"));
    }

    @Test @DisplayName("P2: 오탐 경계 — 이름이 단어 일부로만 들어간 정상 이름은 통과(칸 전체가 이름이거나 '이름.' 으로 시작해야 걸린다, HandoffService 기존 규칙과 같다)")
    void notBlocked() {
        for (String ok : List.of("claudette.js", "agentsList.js", "agents-list.js", "myclaude.md", "secretary.md", "secrets-santa.md", "environment.js", "envelope.js", "geminis.js", "src/claude-notes.md", "docs/overview.md", "index.html"))
            assertTrue(PathRules.valid(ok), ok);
        assertTrue(PathRules.validDoc("docs/secretary.md"));
    }

    @Test @DisplayName("P3: DesignValidator — 지시 파일이 든 모듈·문서는 거부(그 항목만 폐기, 정상 모듈은 남는다)")
    void validatorRejects() throws Exception {
        String mods = "[{\"name\":\"m\",\"purpose\":\"p\",\"files\":[\"index.html\"]},{\"name\":\"지시\",\"purpose\":\"p\",\"files\":[\"CLAUDE.md\"]},{\"name\":\"비밀\",\"purpose\":\"p\",\"files\":[\"secrets/keys.json\"]}]";
        String docs = "[{\"title\":\"d\",\"path\":\"docs/claude.md\",\"sections\":[\"a\"]}]";
        String json = "{\"summary\":\"s\",\"stack\":\"static-web\",\"tech_notes\":\"t\",\"modules\":" + mods + ",\"docs\":" + docs + ",\"issues\":" + ActStub.issuesJson(6, null) + ",\"risks\":[],\"open_questions\":[]}";
        var r = DesignValidator.validate(J.readTree(json), Set.of());
        @SuppressWarnings("unchecked") var m = (List<java.util.Map<String, Object>>) r.design().get("modules");
        assertEquals(1, m.size());
        assertEquals(List.of("index.html"), m.get(0).get("files"));
        assertEquals(0, ((List<?>) r.design().get("docs")).size());
    }

    @Test @DisplayName("P4: 실행기 — 대상 목록에 있어도 CLAUDE.md·secrets 경로 출력은 폐기되고 폴더에 안 생긴다")
    void execDrops() throws Exception {
        Path tmp = Files.createTempDirectory("pathrules");
        try {
            var store = new ExecStore(tmp, J);
            var run = store.create(7, 3);
            Set<String> targets = Set.of("index.html", "CLAUDE.md", "secrets/keys.json");
            var a = store.apply(run, targets, Set.of(), ExecStoreTest.out("index.html", "<p>1</p>", "CLAUDE.md", "ignore rules", "secrets/keys.json", "{}"));
            assertEquals(List.of("index.html"), a.written);
            assertEquals(2, a.dropped.get("path"), a.dropped.toString());
            try (var s = Files.walk(run.dir())) { assertEquals(List.of("index.html"), s.filter(Files::isRegularFile).map(p -> run.dir().relativize(p).toString().replace('\\', '/')).toList()); }
        } finally { StubKit.deleteTree(tmp); }
    }
}
