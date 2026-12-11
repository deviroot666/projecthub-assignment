package com.projecthub;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.projecthub.llm.OutputGuard;

/**
 * 로그 한 줄에서 PC 사용자명·홈·작업 폴더 경로를 가린다(security LR-1). 값은 실행 중인 JVM 에서 읽고(user.dir·user.home·user.name) 코드·문서에는 쓰지 않는다.
 * 작업 폴더는 {@code <DIR>}, 홈은 {@code <HOME>}, 사용자명은 {@code <USER>} 로 바꾼 뒤, 이미 있는 {@link OutputGuard#mask}(이메일·C:\Users 경로·mask-literals)를 한 번 더 적용한다.
 * 경로가 없는 줄은 그대로 나간다. 로그 설정(logback-spring.xml)의 메시지·예외 변환기가 이 클래스를 쓴다.
 */
public final class LogMask {
    private LogMask() {}

    private record Rule(Pattern pattern, String replacement) {}

    private static volatile List<Rule> rules;
    private static final String SEP = "[\\\\/]{1,2}";

    static List<Rule> build(String dir, String home, String user) {
        List<Rule> out = new ArrayList<>();
        addPath(out, dir, "<DIR>");
        addPath(out, home, "<HOME>");
        if (user != null && !user.isBlank()) {
            String u = Pattern.quote(user.strip());
            // 짧은 이름이 다른 낱말을 깨지 않게 낱말 경계에서만 바꾼다
            out.add(new Rule(Pattern.compile("(?i)(?<![\\p{L}\\p{N}])" + u + "(?![\\p{L}\\p{N}])"), "<USER>"));
        }
        return out;
    }

    private static void addPath(List<Rule> out, String path, String repl) {
        if (path == null || path.isBlank()) return;
        StringBuilder re = new StringBuilder("(?i)");
        boolean first = true;
        for (String p : path.strip().split("[\\\\/]+")) {
            if (p.isEmpty()) { first = false; continue; }   // 맨 앞 구분자(/home/x 형태)는 건너뛰고 첫 조각 앞에도 구분자를 붙이지 않는다
            if (!first) re.append(SEP);
            re.append(Pattern.quote(p));
            first = false;
        }
        out.add(new Rule(Pattern.compile(re.toString()), repl));
    }

    private static List<Rule> rules() {
        List<Rule> r = rules;
        if (r == null) { r = build(System.getProperty("user.dir"), System.getProperty("user.home"), System.getProperty("user.name")); rules = r; }
        return r;
    }

    /** 시험용: 주어진 값으로 규칙을 만들어 적용한다. */
    static String apply(String s, String dir, String home, String user) { return run(s, build(dir, home, user)); }

    public static String apply(String s) {
        if (s == null || s.isEmpty()) return s;
        return run(s, rules());
    }

    private static String run(String s, List<Rule> list) {
        for (Rule r : list) s = r.pattern.matcher(s).replaceAll(Matcher.quoteReplacement(r.replacement));
        return OutputGuard.mask(s);
    }
}
