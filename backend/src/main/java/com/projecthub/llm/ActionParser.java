package com.projecthub.llm;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.projecthub.V;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 기획 도우미 응답 끝의 제안 액션 블록 파싱·검증 (product-flow §3.2·§3-A P1~P5).
 * 모델이 쓴 것은 믿지 않는다: nonce 정확 일치, 응답 맨 끝 1개, 정규화 사본에서 마커가 다른 곳에 보이면 전부 폐기,
 * id 는 이번 요청 컨텍스트의 (projectId, id) 집합에 있어야 하고 카드 대상 제목은 서버가 보드에서 읽은 값으로 채운다.
 */
public final class ActionParser {
    private ActionParser() {}

    public static final int MAX_ACTIONS = 5, MAX_DELETES = 2;
    private static final Pattern ID = Pattern.compile("^[A-Z]{2,5}-[0-9]{1,6}$");
    private static final Pattern START = Pattern.compile("<{2,}\\s*ACTIONS", Pattern.CASE_INSENSITIVE);
    private static final Pattern END = Pattern.compile("<{2,}\\s*END(?![_A-Za-z0-9])", Pattern.CASE_INSENSITIVE);
    private static final Pattern INVISIBLE = Pattern.compile("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u200B-\\u200F\\u2060\\uFEFF\\u202A-\\u202E\\u2066-\\u2069]");
    private static final Set<String> OPS = Set.of("add_issue", "remove_issue", "update_issue", "move_issue");
    private static final Set<String> ADD_KEYS = Set.of("op", "title", "type", "priority", "desc", "reason");
    private static final Set<String> REMOVE_KEYS = Set.of("op", "id", "reason");
    private static final Set<String> UPDATE_KEYS = Set.of("op", "id", "fields", "reason");
    private static final Set<String> MOVE_KEYS = Set.of("op", "id", "status", "reason");
    private static final Set<String> FIELD_KEYS = Set.of("title", "type", "priority", "desc");

    /** text: 블록을 제거한 본문. actions: 서버가 검증한 액션만. invalid: 마커가 있었지만 구조 위반으로 전부 폐기. */
    public record Result(String text, List<Map<String, Object>> actions, boolean invalid) {}

    /** 정규화 사본(NFKC, 보이지 않는 문자 제거)과 사본 인덱스 → 원문 인덱스 대응. */
    private record Norm(String text, int[] map) {}

    private static Norm normalize(String raw) {
        StringBuilder sb = new StringBuilder();
        List<Integer> map = new ArrayList<>();
        for (int i = 0; i < raw.length(); ) {
            int cp = raw.codePointAt(i);
            String piece = Normalizer.normalize(new String(Character.toChars(cp)), Normalizer.Form.NFKC);
            piece = INVISIBLE.matcher(piece).replaceAll("");
            for (int k = 0; k < piece.length(); k++) { sb.append(piece.charAt(k)); map.add(i); }
            i += Character.charCount(cp);
        }
        int[] m = new int[map.size() + 1];
        for (int i = 0; i < map.size(); i++) m[i] = map.get(i);
        m[map.size()] = raw.length();
        return new Norm(sb.toString(), m);
    }

    /** 스트리밍 델타 필터용: 정규화했을 때 꺾쇠 2개 이상이 이어지는 첫 위치(없으면 -1). */
    static int markerStart(String s) {
        int run = 0, first = -1;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (INVISIBLE.matcher(String.valueOf(c)).matches()) continue;
            String n = Normalizer.normalize(String.valueOf(c), Normalizer.Form.NFKC);
            if (n.equals("<") || n.equals("«") || n.equals("‹") || n.equals("《") || n.equals("〈")) { if (run == 0) first = i; if (++run >= 2) return first; }
            else run = 0;
        }
        return -1;
    }

    public static Result parse(ObjectMapper json, String raw, String nonce, Map<String, Map<String, String>> board) {
        if (raw == null || raw.isEmpty()) return new Result("", List.of(), false);
        Norm n = normalize(raw);
        List<Integer> starts = new ArrayList<>(), ends = new ArrayList<>();
        Matcher ms = START.matcher(n.text());
        while (ms.find()) starts.add(ms.start());
        Matcher me = END.matcher(n.text());
        while (me.find()) ends.add(me.start());
        if (starts.isEmpty() && ends.isEmpty()) return new Result(raw, List.of(), false);
        int first = Math.min(starts.isEmpty() ? Integer.MAX_VALUE : starts.get(0), ends.isEmpty() ? Integer.MAX_VALUE : ends.get(0));
        int cutAt = n.map()[first];
        String text = raw.substring(0, cutAt).stripTrailing();
        if (starts.size() != 1 || ends.size() != 1 || starts.get(0) > ends.get(0)) return new Result(text, List.of(), true);
        String header = "<<<ACTIONS nonce=" + nonce + ">>>", footer = "<<<END nonce=" + nonce + ">>>";
        int hi = raw.indexOf(header), fi = raw.lastIndexOf(footer);
        if (hi != cutAt || fi < hi + header.length()) return new Result(text, List.of(), true);
        String after = INVISIBLE.matcher(raw.substring(fi + footer.length())).replaceAll("");
        if (!after.isBlank()) return new Result(text, List.of(), true);      // 블록 뒤에 텍스트가 있으면 전부 폐기
        JsonNode arr;
        try { arr = json.readTree(raw.substring(hi + header.length(), fi).trim()); } catch (RuntimeException e) { return new Result(text, List.of(), true); }
        if (arr == null || !arr.isArray()) return new Result(text, List.of(), true);
        List<Map<String, Object>> out = new ArrayList<>();
        int deletes = 0, seen = 0;
        for (JsonNode a : arr) {
            if (seen++ >= MAX_ACTIONS) break;
            Map<String, Object> v = validate(a, board);
            if (v == null) continue;
            if ("remove_issue".equals(v.get("op")) && ++deletes > MAX_DELETES) continue;
            out.add(v);
        }
        return new Result(text, out, false);
    }

    private static boolean keysOk(JsonNode a, Set<String> allowed, int required) {
        int c = 0;
        for (String k : a.propertyNames()) { if (!allowed.contains(k)) return false; c++; }
        return c >= required;
    }

    private static String str(JsonNode a, String k, int max, boolean required) {
        JsonNode v = a.get(k);
        if (v == null || v.isNull()) return required ? null : "";
        if (!v.isString()) return null;
        String s = OutputGuard.scrubField(v.asString());
        if (s.length() > max || (required && s.isEmpty())) return null;
        return s;
    }

    private static Map<String, Object> validate(JsonNode a, Map<String, Map<String, String>> board) {
        if (a == null || !a.isObject() || !a.has("op") || !a.get("op").isString()) return null;
        String op = a.get("op").asString();
        if (!OPS.contains(op)) return null;
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("op", op);
        switch (op) {
            case "add_issue" -> {
                if (!keysOk(a, ADD_KEYS, 5)) return null;
                String title = str(a, "title", 80, true), desc = str(a, "desc", 200, false), reason = str(a, "reason", 120, true);
                String type = a.path("type").isString() ? a.path("type").asString() : null, pr = a.path("priority").isString() ? a.path("priority").asString() : null;
                if (title == null || desc == null || reason == null || !V.TYPES.contains(type) || !V.PRIORITIES.contains(pr)) return null;
                o.put("title", title); o.put("type", type); o.put("priority", pr); o.put("desc", desc); o.put("reason", reason);
            }
            case "remove_issue" -> {
                if (!keysOk(a, REMOVE_KEYS, 3)) return null;
                if (!idOk(a, board)) return null;
                String reason = str(a, "reason", 120, true);
                if (reason == null) return null;
                o.put("id", a.get("id").asString()); o.put("reason", reason); o.put("target", target(board, a.get("id").asString()));
            }
            case "update_issue" -> {
                if (!keysOk(a, UPDATE_KEYS, 4) || !idOk(a, board)) return null;
                JsonNode f = a.get("fields");
                if (f == null || !f.isObject()) return null;
                Map<String, Object> fields = new LinkedHashMap<>();
                for (String k : f.propertyNames()) {
                    if (!FIELD_KEYS.contains(k) || !f.get(k).isString()) return null;
                    String v = f.get(k).asString();
                    switch (k) {
                        case "type" -> { if (!V.TYPES.contains(v)) return null; fields.put(k, v); }
                        case "priority" -> { if (!V.PRIORITIES.contains(v)) return null; fields.put(k, v); }
                        default -> {
                            String s = OutputGuard.scrubField(v);
                            if (s.length() > ("title".equals(k) ? 80 : 200) || ("title".equals(k) && s.isEmpty())) return null;
                            fields.put(k, s);
                        }
                    }
                }
                String reason = str(a, "reason", 120, true);
                if (fields.isEmpty() || reason == null) return null;
                o.put("id", a.get("id").asString()); o.put("fields", fields); o.put("reason", reason); o.put("target", target(board, a.get("id").asString()));
            }
            default -> {   // move_issue
                if (!keysOk(a, MOVE_KEYS, 4) || !idOk(a, board)) return null;
                String st = a.path("status").isString() ? a.path("status").asString() : null;
                String reason = str(a, "reason", 120, true);
                if (st == null || !V.STATUSES.contains(st) || reason == null) return null;
                o.put("id", a.get("id").asString()); o.put("status", st); o.put("reason", reason); o.put("target", target(board, a.get("id").asString()));
            }
        }
        return o;
    }

    private static boolean idOk(JsonNode a, Map<String, Map<String, String>> board) {
        JsonNode id = a.get("id");
        return id != null && id.isString() && ID.matcher(id.asString()).matches() && board.containsKey(id.asString());
    }

    /** 카드에 보여 줄 대상 정보: 모델이 쓴 값이 아니라 서버가 이번 요청에서 보드에서 읽은 값. */
    private static Map<String, Object> target(Map<String, Map<String, String>> board, String id) {
        Map<String, Object> t = new LinkedHashMap<>(board.get(id));
        t.put("id", id);
        return t;
    }
}
