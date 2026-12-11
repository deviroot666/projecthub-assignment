package com.projecthub.llm;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;

import org.springframework.core.io.ClassPathResource;

/**
 * PAAP Planning 에이전트(paap/.claude/agents/planning-planner.md)의 "하는 일"·"하지 않는 일" 구획만 뽑아
 * 설계 프롬프트에 덧붙인다(방식 A, 방법 1'-b). 원본은 paap/ 한 곳이고, 빌드가 클래스패스(paap-rules/)로 복사한다.
 * 제목이 없거나 비어 있으면 예외로 서버 시작을 막는다(조용히 규칙이 빠지는 것을 막음).
 */
final class PaapRules {
    static final String RESOURCE = "paap-rules/planning-planner.md";
    static final String[] HEADINGS = {"## 하는 일", "## 하지 않는 일"};

    private PaapRules() {}

    static String load(String path) {
        try (InputStream in = new ClassPathResource(path).getInputStream()) { return new String(in.readAllBytes(), StandardCharsets.UTF_8); }
        catch (java.io.IOException e) { throw new IllegalStateException("PAAP 규칙 파일을 읽을 수 없어요: " + path, e); }
    }

    /** CRLF 를 LF 로 맞춘 뒤 각 제목 아래(다음 "## " 제목 전까지)를 이어 붙인다. */
    static String extract(String md) {
        String s = md.replace("\r\n", "\n").replace('\r', '\n');
        StringBuilder out = new StringBuilder();
        for (String h : HEADINGS) {
            int i = s.indexOf("\n" + h + "\n");
            if (i < 0) throw new IllegalStateException("PAAP 규칙 구획을 찾지 못했어요: " + h);
            int from = i + 1;
            int next = s.indexOf("\n## ", from + h.length());
            String sec = (next < 0 ? s.substring(from) : s.substring(from, next)).strip();
            if (sec.length() <= h.length() + 10) throw new IllegalStateException("PAAP 규칙 구획이 비어 있어요: " + h);
            out.append(sec).append("\n\n");
        }
        return out.toString().strip();
    }

    /** 설계 프롬프트 + 봉투 + 추출한 규칙. */
    static String compose(String design, String envelope, String plannerMd) {
        return design.stripTrailing() + "\n\n" + envelope.strip() + "\n\n" + extract(plannerMd) + "\n";
    }
}
