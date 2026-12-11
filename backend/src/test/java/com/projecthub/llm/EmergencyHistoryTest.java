package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** T-19 B-3 키워드 판별 단위 시험. */
class EmergencyHistoryTest {
    @Test @DisplayName("B-3: 위급 표현은 띄어쓰기·전각·기호 변형까지 잡고, 평범한 질문은 안 잡는다")
    void keywords() {
        for (String s : new String[] {"일산화탄소 중독 같아요", "일 산 화 탄 소 경보가 울려요", "ＣＯ 일산화탄소", "의식이 없어요", "의 식 없 어요", "아이가 물에 빠졌어요", "벌에 쏘인 뒤 쇼크가 와요", "호흡곤란이 와요", "화·상을 입었어요"})
            assertTrue(EmergencyDetector.matches(s), s);
        for (String s : new String[] {"텐트 어디에 칠까요?", "비 오는데 강가 야영 괜찮나요?", "점검 결과를 설명해 줘", "", null})
            assertFalse(EmergencyDetector.matches(s), String.valueOf(s));
        assertEquals(false, EmergencyDetector.KEYWORDS.isEmpty());
    }
}
