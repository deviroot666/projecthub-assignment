package com.projecthub.llm;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * claude 실행 인자. 고정 목록(FIXED_ARGS)은 상수이고, 바뀌는 값은 모델 별칭·effort·시스템 프롬프트(서버 리소스)뿐이다.
 * 사용자 입력은 인자에 들어가지 않는다(stdin 으로만 전달).
 */
public final class LlmArgs {
    private LlmArgs() {}

    /** 값이 없는 고정 인자(--model/--effort/--system-prompt 제외). 순서도 고정. */
    public static final List<String> FIXED_ARGS = List.of(
            "-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
            "--tools", "", "--disable-slash-commands", "--safe-mode", "--restricted", "--setting-sources", "",
            "--strict-mcp-config", "--no-chrome", "--no-session-persistence",
            "--permission-mode", "dontAsk", "--permission-prompts", "none",
            "--disallowedTools", "Bash PowerShell Edit Write Read Glob Grep WebFetch WebSearch Task NotebookEdit");

    public static final Set<String> MODEL_ALIASES = Set.of("sonnet", "haiku", "opus");
    public static final Set<String> EFFORTS = Set.of("low", "medium");

    /** 어떤 경로로도 인자에 들어가면 안 되는 플래그. */
    public static final Set<String> FORBIDDEN = Set.of(
            "--dangerously-skip-permissions", "--allow-dangerously-skip-permissions", "bypassPermissions", "acceptEdits", "auto", "plan", "manual",
            "--add-dir", "--mcp-config", "--plugin-dir", "--plugin-url", "--agents", "--agent", "--settings", "--allowedTools", "--allowed-tools",
            "--resume", "--continue", "--fork-session", "--session-id", "--from-pr", "--worktree", "--chrome", "--file", "--cloud", "--environment",
            "--bg", "--debug", "--debug-file", "-r", "-c");

    /** 최종 명령 전체(접두 인자 포함)에서 금지 플래그를 찾는다. */
    public static List<String> forbiddenIn(List<String> cmd) {
        List<String> hit = new java.util.ArrayList<>();
        for (String a : cmd) if (FORBIDDEN.contains(a)) hit.add(a);
        return hit;
    }

    public static List<String> build(String model, String effort, String systemPrompt) {
        if (!MODEL_ALIASES.contains(model)) throw new IllegalArgumentException("model 별칭이 허용 목록에 없음");
        if (!EFFORTS.contains(effort)) throw new IllegalArgumentException("effort 값이 허용 목록에 없음");
        // Windows 에서 Java 는 인자 안의 큰따옴표를 이스케이프하지 않아 시스템 프롬프트가 잘린다(시험으로 확인). 작은따옴표로 바꾸고 끝의 역슬래시를 없앤다.
        String sp = systemPrompt.replace('"', '\'');
        while (sp.endsWith("\\")) sp = sp.substring(0, sp.length() - 1);
        List<String> a = new ArrayList<>(FIXED_ARGS);
        a.add("--model"); a.add(model);
        a.add("--effort"); a.add(effort);
        a.add("--system-prompt"); a.add(sp);
        return List.copyOf(a);
    }

    /** 시작 자체 점검: 고정 목록에 금지 플래그가 없고 필수 격리 플래그가 모두 있는지. 문제를 문자열로 돌려준다(없으면 빈 목록). */
    public static List<String> selfCheck(List<String> args) {
        List<String> problems = new ArrayList<>();
        for (String a : args) if (FORBIDDEN.contains(a)) problems.add("금지 인자: " + a);
        for (String need : List.of("--tools", "--disable-slash-commands", "--safe-mode", "--restricted", "--setting-sources", "--strict-mcp-config",
                "--no-session-persistence", "--permission-mode", "--permission-prompts", "--disallowedTools", "-p"))
            if (!args.contains(need)) problems.add("필수 인자 없음: " + need);
        int i = args.indexOf("--tools");
        if (i >= 0 && (i + 1 >= args.size() || !args.get(i + 1).isEmpty())) problems.add("--tools 값은 빈 문자열이어야 함");
        i = args.indexOf("--setting-sources");
        if (i >= 0 && (i + 1 >= args.size() || !args.get(i + 1).isEmpty())) problems.add("--setting-sources 값은 빈 문자열이어야 함");
        i = args.indexOf("--permission-mode");
        if (i >= 0 && (i + 1 >= args.size() || !args.get(i + 1).equals("dontAsk"))) problems.add("--permission-mode 는 dontAsk 여야 함");
        i = args.indexOf("--model");
        if (i >= 0 && (i + 1 >= args.size() || !MODEL_ALIASES.contains(args.get(i + 1)))) problems.add("--model 별칭 불허");
        return problems;
    }
}
