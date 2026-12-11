package com.projecthub;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** 입력 검증 도우미. 모르는 필드는 거부하고, 실패하면 ApiException(400). */
public final class V {
    private V() {}

    public static final List<String> TYPES = List.of("story", "bug", "task");
    public static final List<String> STATUSES = List.of("todo", "doing", "done");
    public static final List<String> PRIORITIES = List.of("높음", "중간", "낮음");
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final Pattern SPRINT = Pattern.compile("^[A-Za-z0-9._-]{1,20}$");
    private static final Pattern KEY = Pattern.compile("^[A-Z][A-Z0-9]{1,4}$");

    public static String str(Object v, String field, int min, int max, boolean trim) {
        if (!(v instanceof String s0)) throw ApiException.bad(field + ": 문자열이어야 해요.", field);
        String s = trim ? s0.trim() : s0;
        if (s.length() < min) throw ApiException.bad(min == 1 ? field + ": 비워둘 수 없어요." : field + ": " + min + "자 이상이어야 해요.", field);
        if (s.length() > max) throw ApiException.bad(field + ": " + max + "자 이하여야 해요.", field);
        return s;
    }

    public static String email(Object v) {
        String s = str(v, "email", 3, 254, true).toLowerCase();
        if (!EMAIL.matcher(s).matches()) throw ApiException.bad("email: 형식이 올바르지 않아요.", "email");
        return s;
    }

    /** 8~72자 (BCrypt 는 72바이트까지만 쓰므로 바이트 수도 확인). */
    public static String password(Object v) {
        String s = str(v, "password", 8, 72, false);
        if (s.getBytes(StandardCharsets.UTF_8).length > 72) throw ApiException.bad("password: 72바이트 이하여야 해요.", "password");
        return s;
    }

    public static void noExtra(Map<String, Object> b, Set<String> allowed) {
        for (String k : b.keySet()) if (!allowed.contains(k)) throw ApiException.bad(k + ": 알 수 없는 필드예요.", k);
    }

    private static String oneOf(Object v, List<String> list, String field) {
        if (!(v instanceof String s) || !list.contains(s)) throw ApiException.bad(field + ": " + String.join(", ", list) + " 중 하나여야 해요.", field);
        return s;
    }

    /** 키가 있는 필드만 담아 돌려준다. 값은 이미 검증·정리된 것. 키 이름은 API 필드명(desc 포함). */
    public static Map<String, Object> issueFields(Map<String, Object> b, boolean partial) {
        noExtra(b, Set.of("title", "type", "status", "priority", "assignee", "sprint", "desc"));
        Map<String, Object> o = new LinkedHashMap<>();
        if (!partial && !b.containsKey("title")) throw ApiException.bad("title: 필수예요.", "title");
        if (b.containsKey("title")) o.put("title", str(b.get("title"), "title", 1, 200, true));
        if (b.containsKey("type")) o.put("type", oneOf(b.get("type"), TYPES, "type"));
        if (b.containsKey("status")) o.put("status", oneOf(b.get("status"), STATUSES, "status"));
        if (b.containsKey("priority")) o.put("priority", oneOf(b.get("priority"), PRIORITIES, "priority"));
        if (b.containsKey("assignee")) o.put("assignee", str(b.get("assignee"), "assignee", 1, 40, true));
        if (b.containsKey("sprint")) {
            Object sp = b.get("sprint");
            if (sp != null && !(sp instanceof String s && SPRINT.matcher(s).matches()))
                throw ApiException.bad("sprint: null 또는 영숫자 20자 이하여야 해요.", "sprint");
            o.put("sprint", sp);
        }
        if (b.containsKey("desc")) o.put("desc", str(b.get("desc"), "desc", 0, 5000, false));
        if (partial && o.isEmpty()) throw ApiException.bad("바꿀 필드가 없어요.");
        return o;
    }

    public static Map<String, Object> projectFields(Map<String, Object> b, boolean partial) {
        noExtra(b, partial ? Set.of("name", "short", "profile") : Set.of("key", "name", "short", "profile", "origin"));
        Map<String, Object> o = new LinkedHashMap<>();
        if (!partial) {
            if (!b.containsKey("key")) throw ApiException.bad("key: 필수예요.", "key");
            if (!(b.get("key") instanceof String k) || !KEY.matcher(k).matches())
                throw ApiException.bad("key: 영문 대문자·숫자 2~5자(대문자로 시작)여야 해요.", "key");
            o.put("key", b.get("key"));
            if (!b.containsKey("name")) throw ApiException.bad("name: 필수예요.", "name");
        }
        if (b.containsKey("name")) o.put("name", str(b.get("name"), "name", 1, 100, true));
        if (b.containsKey("short")) o.put("short", str(b.get("short"), "short", 0, 40, true));
        if (b.containsKey("profile")) {
            if (!(b.get("profile") instanceof Map<?, ?>)) throw ApiException.bad("profile: 객체여야 해요.", "profile");
            o.put("profile", b.get("profile")); // 크기(20KB)는 직렬화 후 서비스에서 확인
        }
        if (b.containsKey("origin")) {   // D-93: 프로젝트가 어디서 왔는지(news·manual·afk). 따로 칸을 두지 않고 profile.origin 에 넣는다
            String org = oneOf(b.get("origin"), List.of("news", "manual", "afk"), "origin");
            Map<String, Object> prof = new LinkedHashMap<>();
            if (o.get("profile") instanceof Map<?, ?> pm) for (var e : pm.entrySet()) prof.put(String.valueOf(e.getKey()), e.getValue());
            prof.put("origin", org);
            o.put("profile", prof);
        }
        if (partial && o.isEmpty()) throw ApiException.bad("바꿀 필드가 없어요.");
        return o;
    }
}
