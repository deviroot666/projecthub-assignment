package com.projecthub.llm;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 설계(모듈·문서)와 이후 실행기가 같이 쓰는 파일 경로 규칙 — design-agent-spec §3.2.
 * 상대 경로·허용 문자·길이·깊이·확장자 목록·배포용/설치용 이름·Windows 예약 이름을 모두 거른다. 안전한 쪽으로 거부한다.
 */
public final class PathRules {
    private PathRules() {}

    static final Set<String> EXT = Set.of("html", "css", "js", "json", "md", "txt");   // svg 는 스크립트를 담을 수 있어 v1 에서 제외
    private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9._-]+");
    private static final Pattern RESERVED = Pattern.compile("(?i)^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])$");
    private static final Pattern DEPLOY = Pattern.compile("(?i)^(deploy.*|publish.*|release.*|dockerfile|docker-compose.*|procfile|vercel\\.json|netlify\\.toml|firebase\\.json)$");
    /** 지시·비밀 파일 이름(Claude Code 가 지시·설정으로 읽거나 비밀을 담는 이름). 대소문자 무시, 경로의 모든 칸.
     *  칸 전체가 이름이거나 "이름." 뒤에 무엇이 와야 걸린다: claude.md, CLAUDE.MD, secrets/x.json 은 막고 claudette.js, agentsList.js, secretary.md 는 통과. */
    private static final Pattern BAD_NAME = Pattern.compile("(?i)^(?:claude|agents|gemini|copilot-instructions|secrets?|\\.?env)(?:\\..*)?$");
    private static final Set<String> INSTALL = Set.of("package.json", "package-lock.json", "manifest.json", "sw.js", "service-worker.js");

    /** 스택 프로필(D-93): static-web 은 기본(기존 동작), python 은 .py·.toml 추가(설치 파일 이름은 막음), docs 는 md·txt 만. */
    static final Set<String> EXT_PYTHON = Set.of("html", "css", "js", "json", "md", "txt", "py", "toml");
    static final Set<String> EXT_DOCS = Set.of("md", "txt");
    private static final Set<String> INSTALL_PYTHON = Set.of("setup.py", "pyproject.toml", "requirements.txt");

    static Set<String> extFor(String profile) {
        return "python".equals(profile) ? EXT_PYTHON : "docs".equals(profile) ? EXT_DOCS : EXT;
    }

    public static boolean valid(String path) { return valid(path, "static-web"); }

    public static boolean valid(String path, String profile) {
        if (path == null || path.isEmpty() || path.length() > 120) return false;
        if (path.indexOf('\\') >= 0 || path.indexOf(':') >= 0 || path.startsWith("/") || path.endsWith("/")) return false;
        String[] t = path.split("/", -1);
        if (t.length > 4) return false;
        for (String s : t) {
            if (s.isEmpty() || s.length() > 40 || !TOKEN.matcher(s).matches() || s.startsWith(".")) return false;
            String low = s.toLowerCase(Locale.ROOT);
            String base = low.contains(".") ? low.substring(0, low.indexOf('.')) : low;
            if (BAD_NAME.matcher(s).matches() || RESERVED.matcher(base).matches() ||DEPLOY.matcher(s).matches() || INSTALL.contains(low) || ("python".equals(profile) && INSTALL_PYTHON.contains(low))
                    || low.endsWith(".lock") || low.endsWith(".webmanifest")) return false;
        }
        String file = t[t.length - 1];
        int dot = file.lastIndexOf('.');
        return dot > 0 && extFor(profile).contains(file.substring(dot + 1));   // 대문자 확장자(A.JS)는 목록 밖으로 본다
    }

    public static boolean validDoc(String path) { return valid(path) && path.startsWith("docs/") && path.endsWith(".md"); }
}
