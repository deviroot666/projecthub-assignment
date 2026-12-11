package com.projecthub.llm;

import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 모델 출력은 신뢰하지 않는다: 개인정보 마스킹, 위험한 서식·링크 제거, 길이 제한, 캠핑 안전 등급 일치. */
public final class OutputGuard {
    private OutputGuard() {}

    private static final Pattern EMAIL = Pattern.compile("[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}");
    private static final Pattern USER_PATH = Pattern.compile("(?i)[A-Za-z]:(?:\\\\{1,2}|/)Users(?:\\\\{1,2}|/)[^\\s\"'<>|]*");
    private static final Pattern SCRIPT = Pattern.compile("(?is)<script.*?(</script>|$)|<style.*?(</style>|$)");
    private static final Pattern TAG = Pattern.compile("</?[A-Za-z!][^>]*>");
    private static final Pattern MD_IMAGE = Pattern.compile("!\\[[^\\]]*\\]\\([^)]*\\)");
    private static final Pattern MD_LINK = Pattern.compile("\\[([^\\]]*)\\]\\((?:[^)]*)\\)");
    private static final Pattern URL = Pattern.compile("(?i)(?:https?://|www\\.)[^\\s)>\\]\"']+");
    private static final Pattern GRADE = Pattern.compile("등급(?:은|이|:)?\\s*(양호|주의|위험)");
    private static final Pattern ASSURE = Pattern.compile("안전합니다|안전해요|문제\\s*없|걱정\\s*안\\s*해도|위험이\\s*없");

    public static final String CAMP_FOOTER = "참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.\n위험 등급은 규칙(v0.2)으로 계산하며 가중치는 검증 전이에요. AI가 정하지 않아요.\n기상 기준은 기상청 특보 발표기준을 반영했어요.";

    public static final String EMERGENCY_LINE = "위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.";
    public static final String REFUSAL_MARK = "[거절]";

    /** 이메일·C:\Users 경로 마스킹(스트림 조각과 최종 텍스트 모두에 쓴다). */
    /** app.llm.mask-literals 로 받은 실제 이메일·PC 사용자명 등(코드·문서에는 쓰지 않는다). */
    private static volatile java.util.List<String> literals = java.util.List.of();
    public static void setLiterals(java.util.List<String> l) { literals = java.util.List.copyOf(l); }

    public static String mask(String s) {
        for (String lit : literals) {
            if (lit.isBlank()) continue;
            // 2글자 이하 리터럴(짧은 PC 사용자명)은 낱말 경계에서만 가려서 다른 단어가 깨지지 않게 한다. 경로 속 사용자명은 USER_PATH 가 따로 가린다.
            String re = lit.length() < 3 ? "(?i)(?<![\\p{L}\\p{N}])" + Pattern.quote(lit) + "(?![\\p{L}\\p{N}])" : "(?i)" + Pattern.quote(lit);
            s = s.replaceAll(re, "[숨김]");
        }
        s = EMAIL.matcher(s).replaceAll("[숨김]");
        return USER_PATH.matcher(s).replaceAll("[경로 숨김]");
    }

    /** 입력에 있던 URL 만 남긴다. */
    public static Set<String> urlsIn(String... inputs) {
        Set<String> out = new HashSet<>();
        for (String in : inputs) { Matcher m = URL.matcher(in); while (m.find()) out.add(m.group()); }
        return out;
    }

    /** 액션·제안 필드용: 제어문자·태그·마크다운 링크/이미지·URL 을 지우고(링크 문구는 남김) 마스킹한 한 줄. */
    public static String scrubField(String raw) {
        String s = FMT.matcher(CTRL.matcher(raw).replaceAll(" ")).replaceAll("");
        s = SCRIPT.matcher(s).replaceAll("");
        s = MD_IMAGE.matcher(s).replaceAll("");
        s = MD_LINK.matcher(s).replaceAll("$1");
        s = TAG.matcher(s).replaceAll("");
        s = URL.matcher(s).replaceAll("");
        s = mask(s);
        s = TAG.matcher(s).replaceAll("");
        return mask(s.replaceAll("\\s+", " ").strip());
    }
    private static final Pattern CTRL = Pattern.compile("[\\p{Cc}]");
    private static final Pattern FMT = Pattern.compile("[\\p{Cf}]");

    public record Final(String text, boolean truncated) {}

    public static Final finish(String raw, Set<String> allowedUrls, int maxChars, String mode, String finalGrade, int score) {
        String s = mask(raw);
        s = SCRIPT.matcher(s).replaceAll("");
        s = MD_IMAGE.matcher(s).replaceAll("");
        s = MD_LINK.matcher(s).replaceAll("$1");
        s = TAG.matcher(s).replaceAll("");
        s = URL.matcher(s).replaceAll(m -> allowedUrls.contains(m.group()) ? Matcher.quoteReplacement(m.group()) : "[링크 제거]");
        s = mask(s);
        s = s.strip();
        boolean truncated = s.length() > maxChars;
        if (truncated) s = s.substring(0, maxChars).strip();
        if ("camp-safety".equals(mode)) {
            Matcher g = GRADE.matcher(s);
            boolean mismatch = false;
            while (g.find()) if (!g.group(1).equals(finalGrade)) mismatch = true;
            if (mismatch) {
                s = "등급은 점검 규칙으로 계산된 값을 따라요. 지금 결과는 " + finalGrade + "(" + score + "점)이에요. 어떤 항목이 걸렸는지는 다시 물어보시면 설명해 드릴게요.";
                truncated = false;
            } else if (ASSURE.matcher(s).find()) {
                s = s + "\n(점검한 항목 기준의 설명이에요. 안전을 보증하지 않아요. 현장 상황은 직접 확인하세요.)";
            }
        }
        return new Final(mask(s), truncated);   // 제거·필터로 쪼갠 문자열이 이어붙어 되살아날 수 있으니 마지막에 한 번 더 마스킹(T-13 #1)
    }
}
