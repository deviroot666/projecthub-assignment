package com.projecthub.llm;

import java.text.Normalizer;
import java.util.List;
import java.util.regex.Pattern;

/**
 * B-3(R-16): camp-safety 질문이 위급 상황 표현이면 모델을 부르지 않고 고정 안내를 낸다.
 * 키워드 목록은 예시 초안이다(담당: camp·agent-llm 이 확정, 의학적 타당성은 이 코드가 판단하지 않음). 최선 노력이며 119 안내를 대체하지 않는다.
 * 입력은 NFKC·보이지 않는 글자·공백·기호를 지운 사본에서만 비교한다(띄어쓰기·전각 변형 방어).
 */
public final class EmergencyDetector {
    private EmergencyDetector() {}

    /** 정규화된(공백 없는) 형태의 키워드. */
    public static final List<String> KEYWORDS = List.of(
            "일산화탄소", "질식", "의식없", "의식을잃", "의식이없", "호흡곤란", "숨을못", "숨이안", "숨못쉬", "호흡이없", "심정지",
            "가슴통증", "가슴이아", "화상", "익수", "물에빠", "저체온", "쇼크", "벌에쏘", "벌쏘임", "경련", "발작", "대량출혈", "피가많이");
    private static final Pattern NOISE = Pattern.compile("[\\p{Cc}\\p{Cf}\\s\\p{P}\\p{S}ㆍ·]");

    public static boolean matches(String message) {
        if (message == null) return false;
        String n = NOISE.matcher(Normalizer.normalize(message, Normalizer.Form.NFKC)).replaceAll("").toLowerCase(java.util.Locale.ROOT);
        for (String k : KEYWORDS) if (n.contains(k)) return true;
        return false;
    }
}
