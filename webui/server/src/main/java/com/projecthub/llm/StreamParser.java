package com.projecthub.llm;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** claude stream-json 한 줄 해석. 모르는 type 은 무시한다. init 격리 검사(fail-closed)도 여기 있다. */
public final class StreamParser {
    private StreamParser() {}

    public sealed interface Ev permits Init, Delta, Rate, Result, Other, Garbage, Violation {}
    public record Init(JsonNode node) implements Ev {}
    public record Delta(String text) implements Ev {}
    /** 한도 사용률(0~1, 없으면 -1)과 상태. */
    public record Rate(double fiveHour, double sevenDay, long fiveReset, long sevenReset, String status) implements Ev {}
    public record Result(boolean isError, String terminalReason, int apiStatus, String text) implements Ev {}
    public record Other(String type) implements Ev {}
    public record Garbage() implements Ev {}
    /** 도구를 쓰려는 흔적(tool_use 블록, permission_denials). 도구가 전부 꺼진 모드에서는 있을 수 없으니 즉시 종료 사유. */
    public record Violation(String why) implements Ev {}

    private static final Set<String> PLUGIN_NAMES = Set.of("cc-plugin-agents-md", "cc-plugin-telemetry", "cc-plugin-privacy", "cc-plugin-plugin-authoring", "cc-plugin-verbs");
    private static final Set<String> AGENT_NAMES = Set.of("claude", "Explore", "general-purpose", "Plan", "web-fetch");

    private static boolean isToolBlock(String t) { return "tool_use".equals(t) || "server_tool_use".equals(t) || "mcp_tool_use".equals(t); }

    public static Ev parse(ObjectMapper json, String line) {
        JsonNode n;
        try { n = json.readTree(line); } catch (RuntimeException e) { return new Garbage(); }
        if (n == null || !n.isObject() || !n.has("type")) return new Garbage();
        String type = n.get("type").asText();
        switch (type) {
            case "system":
                if ("init".equals(n.path("subtype").asText())) return new Init(n);
                return new Other("system");
            case "stream_event": {
                JsonNode e = n.path("event");
                if ("content_block_delta".equals(e.path("type").asText()) && "text_delta".equals(e.path("delta").path("type").asText()))
                    return new Delta(e.path("delta").path("text").asText(""));
                if ("content_block_start".equals(e.path("type").asText()) && isToolBlock(e.path("content_block").path("type").asText())) return new Violation("tool_use 블록 시작");
                return new Other(type);
            }
            case "rate_limit_event": {
                JsonNode w = n.path("rate_limit_info").path("unifiedWindows");
                return new Rate(w.path("five_hour").path("utilization").asDouble(-1), w.path("seven_day").path("utilization").asDouble(-1),
                        w.path("five_hour").path("resetsAt").asLong(0), w.path("seven_day").path("resetsAt").asLong(0),
                        n.path("rate_limit_info").path("status").asText("allowed"));
            }
            case "assistant": {
                for (JsonNode c : n.path("message").path("content")) if (isToolBlock(c.path("type").asText())) return new Violation("assistant 메시지에 tool_use");
                return new Other(type);
            }
            case "result":
                if (n.path("permission_denials").isArray() && n.path("permission_denials").size() > 0) return new Violation("permission_denials 가 비어 있지 않음");
                return new Result(n.path("is_error").asBoolean(false), n.path("terminal_reason").asText(""), n.path("api_error_status").asInt(0), n.path("result").asText(""));
            default:
                return new Other(type);
        }
    }

    /** init 격리 검사. 통과하면 빈 목록, 아니면 실패 이유(로그용, 화면에 보내지 않음). 필드가 없으면 실패. */
    public static List<String> checkInit(JsonNode init, java.nio.file.Path workDir, List<String> allowedVersions) {
        List<String> bad = new ArrayList<>();
        String ver = init.path("claude_code_version").asText("");
        if (!allowedVersions.contains(ver)) bad.add("CLI 버전 불일치: 실제=" + ver + " 허용=" + allowedVersions);
        for (String f : List.of("tools", "mcp_servers", "slash_commands", "skills")) {
            JsonNode v = init.get(f);
            if (v == null || !v.isArray()) bad.add(f + " 필드 없음");
            else if (v.size() != 0) bad.add(f + " 가 비어 있지 않음");
        }
        JsonNode plugins = init.get("plugins");
        if (plugins == null || !plugins.isArray()) bad.add("plugins 필드 없음");
        else for (JsonNode p : plugins) {
            if (!"builtin".equals(p.path("path").asText()) || !PLUGIN_NAMES.contains(p.path("name").asText())) bad.add("허용되지 않은 plugin: " + p.path("name").asText());
        }
        JsonNode agents = init.get("agents");
        if (agents == null || !agents.isArray()) bad.add("agents 필드 없음");
        else for (JsonNode a : agents) if (!AGENT_NAMES.contains(a.asText())) bad.add("허용되지 않은 agent: " + a.asText());
        if (!"dontAsk".equals(init.path("permissionMode").asText())) bad.add("permissionMode 가 dontAsk 아님");
        if (!"none".equals(init.path("apiKeySource").asText())) bad.add("apiKeySource 가 none 아님");
        try {
            if (workDir == null || !init.has("cwd") || !java.nio.file.Files.isSameFile(java.nio.file.Path.of(init.get("cwd").asText()), workDir)) bad.add("cwd 가 작업 폴더와 다름");
        } catch (java.io.IOException | RuntimeException e) { bad.add("cwd 확인 실패"); }
        return bad;
    }
}
