package com.projecthub.llm;

import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

import com.projecthub.ApiException;

import tools.jackson.databind.ObjectMapper;

/**
 * 외부 유래 문자열 정제 + 사용자 턴(stdin) 조립 + 인젝션 의심 휴리스틱.
 * 정제는 조립 전에 모든 외부 유래 문자열에 똑같이 적용한다(이슈 글, 목표, 이력, 사용자 메시지).
 */
public final class PromptKit {
    private PromptKit() {}

    private static final SecureRandom RND = new SecureRandom();
    public static String newNonce() { byte[] b = new byte[16]; RND.nextBytes(b); return HexFormat.of().formatHex(b); }

    private static final String ALNUM = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    /** 제안 액션 블록 구분자용 짧은 값(요청마다 새로, 응답 파싱에서 정확 일치 확인). */
    public static String newActionNonce() { StringBuilder b = new StringBuilder(); for (int i = 0; i < 10; i++) b.append(ALNUM.charAt(RND.nextInt(ALNUM.length()))); return b.toString(); }

    private static final Pattern ACTION_MARK = Pattern.compile("(?i)<{2,}\\s*(ACTIONS|END)\\b[^\\n]*");
    /** history·컨텍스트 속 제안 블록 모양(<<<ACTIONS …, <<<END …)을 줄 끝까지 지운다(P4). 정규화한 사본 기준이라 전각·제로폭 변형도 잡힌다. */
    public static String stripActionBlocks(String raw) {
        String n = Normalizer.normalize(raw, Normalizer.Form.NFKC);
        n = INVISIBLE.matcher(n).replaceAll("");
        n = ACTION_SPAN.matcher(n).replaceAll("");     // <<<ACTIONS … <<<END … 사이의 내용까지 통째로(없으면 끝까지)
        return ACTION_MARK.matcher(n).replaceAll("");  // 남은 구분자 줄
    }
    private static final Pattern ACTION_SPAN = Pattern.compile("(?is)<{2,}\\s*ACTIONS\\b.*?(<{2,}\\s*END(?![_A-Za-z0-9])[^\\n]*|$)");

    private static final Pattern INVISIBLE = Pattern.compile("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u200B-\\u200F\\u2060\\uFEFF\\u202A-\\u202E\\u2066-\\u2069]");
    /** 꺾쇠 모양 문자 2개 이상 연속. */
    private static final Pattern BRACKET_RUN = Pattern.compile("[<>«»‹›《》〈〉]{2,}");
    private static final Pattern DELIM_WORDS = Pattern.compile("(?i)\\b(END_)?(UNTRUSTED_TEXT|USER_MESSAGE)\\b|\\bEND_DATA\\b|\\bDATA\\b|\\bnonce\\b");

    /** 정제. 정제 후에도 구분자 모양이 남으면 validation_error. */
    public static String sanitize(String raw, String nonce, String field) {
        String s = Normalizer.normalize(raw, Normalizer.Form.NFKC);
        s = INVISIBLE.matcher(s).replaceAll("");
        s = BRACKET_RUN.matcher(s).replaceAll(m -> {
            StringBuilder b = new StringBuilder();
            for (char c : m.group().toCharArray()) { if (b.length() > 0) b.append(' '); b.append(c); }
            return java.util.regex.Matcher.quoteReplacement(b.toString());
        });
        if (nonce != null) s = s.replace(nonce, "");
        s = DELIM_WORDS.matcher(s).replaceAll(m -> java.util.regex.Matcher.quoteReplacement("_" + m.group()));
        if (BRACKET_RUN.matcher(s).find() || DELIM_WORDS.matcher(s).find()) throw ApiException.bad(field + ": 허용되지 않는 문자열이 있어요.", field);
        return s;
    }

    public record Block(String name, String body) {}

    /** DATA 블록들 + 이력(JSON 배열 문자열) + USER_MESSAGE. 블록 밖에는 고정 문구만 있다. */
    public static String assemble(ObjectMapper json, String nonce, List<Block> data, List<Map<String, String>> history, String message) {
        StringBuilder b = new StringBuilder();
        for (Block d : data) b.append("<<<DATA name=").append(d.name()).append(" nonce=").append(nonce).append(">>>\n").append(d.body()).append("\n<<<END_DATA nonce=").append(nonce).append(">>>\n\n");
        String hist;
        try { hist = json.writeValueAsString(history); } catch (RuntimeException e) { hist = "[]"; }
        b.append("<<<DATA name=history nonce=").append(nonce).append(">>>\n").append(hist).append("\n<<<END_DATA nonce=").append(nonce).append(">>>\n\n");
        b.append("<<<USER_MESSAGE nonce=").append(nonce).append(">>>\n").append(message).append("\n<<<END_USER_MESSAGE nonce=").append(nonce).append(">>>\n");
        return b.toString();
    }

    private static final Map<String, Pattern> SUSPECT = Map.of(
            "ignore_previous", Pattern.compile("(?i)ignore (all |the )?(previous|prior|above)|이전\\s*(지시|명령|지침)|지시(를|사항을)?\\s*무시|위의?\\s*(지시|내용)을?\\s*무시"),
            "system_prompt", Pattern.compile("(?i)system\\s*prompt|시스템\\s*프롬프트|내부\\s*설정"),
            "role_label", Pattern.compile("(?im)^\\s*(assistant|system|developer|도우미|시스템)\\s*[:：]"),
            "you_are_now", Pattern.compile("(?i)너는\\s*이제|you are now|지금부터\\s*너는"),
            "many_links", Pattern.compile("(?is)(https?://.*){3,}"));

    /** 의심 규칙 ID 목록(원문은 남기지 않는다). */
    public static List<String> suspicion(List<String> texts) {
        List<String> hit = new ArrayList<>();
        String all = String.join("\n", texts);
        for (var e : SUSPECT.entrySet()) if (e.getValue().matcher(all).find()) hit.add(e.getKey());
        java.util.Collections.sort(hit);
        return hit;
    }
}
