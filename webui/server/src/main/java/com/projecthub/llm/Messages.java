package com.projecthub.llm;

import java.util.Map;

/** 화면에 보내는 한국어 문구(proxy-design §5). 내부 상세는 절대 넣지 않는다. */
public final class Messages {
    private Messages() {}
    private static final Map<String, String> M = Map.of(
            "llm_busy", "지금 다른 요청을 처리 중이에요. 잠시 후 다시 시도해 주세요.",
            "llm_unavailable", "기획 도우미를 지금 쓸 수 없어요. 개발자에게 알려 주세요.",
            "llm_quota_exhausted", "AI 사용 한도에 도달했어요. 잠시 뒤(한도가 초기화된 뒤)에 다시 써 주세요.",
            "llm_timeout", "응답이 너무 오래 걸려 멈췄어요. 질문을 짧게 줄여서 다시 시도해 주세요.",
            "llm_bad_output", "답변을 정리하지 못했어요. 다시 시도해 주세요.",
            "internal_error", "서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.");
    public static String of(String code) { return M.getOrDefault(code, M.get("internal_error")); }
}
