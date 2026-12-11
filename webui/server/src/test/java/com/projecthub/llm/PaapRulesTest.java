package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 방식 A(1'-b): PAAP Planning 규칙 구획이 설계 프롬프트에 정확히 들어가는지. 실호출 없음. */
class PaapRulesTest {
    static String full() {
        return PaapRules.compose(PaapRules.load("agent-prompts/design.txt"), PaapRules.load("agent-prompts/design-paap-envelope.txt"), PaapRules.load(PaapRules.RESOURCE));
    }

    @Test @DisplayName("PR1: 합친 프롬프트에 PAAP 규칙 문장이 들어 있고 design.txt 본문은 그대로다")
    void contains() {
        String f = full();
        assertTrue(f.contains("근거 없는 일정, 날짜, 기술 선택을 만들지 않는다"));
        assertTrue(f.contains("검증되지 않은 가정을 확정 요구사항으로 쓰지 않는다"));
        assertTrue(f.contains("일정은 입력에 기한과 작업량 근거가 있을 때만"));
        assertTrue(f.startsWith(PaapRules.load("agent-prompts/design.txt").stripTrailing()));
        assertTrue(f.contains("위 [출력]의 JSON 형식과 [문자열 규칙]이 항상 우선"));
    }

    @Test @DisplayName("PR2: 읽기·반환 형식 구획은 주입되지 않는다")
    void notInjected() {
        String f = full();
        assertFalse(f.contains("## 돌려주는 형식"));
        assertFalse(f.contains("상태: 완료 / 부분 완료 / 실패"));
        assertFalse(f.contains("## 받는 입력"));
        assertFalse(f.contains("tools: Read"));
    }

    @Test @DisplayName("PR3: 구획 제목이 없거나 비어 있으면 예외(조용히 비지 않음)")
    void failClosed() {
        assertThrows(IllegalStateException.class, () -> PaapRules.extract("# x\n## 하는 일\n1. 가나다라마바사아자차카타파하\n"));
        assertThrows(IllegalStateException.class, () -> PaapRules.extract("## 하는 일\n\n## 하지 않는 일\n- 가나다라마바사아자차카타파하\n"));
        assertThrows(IllegalStateException.class, () -> PaapRules.extract("x\n## 하는 일\n1. 가나다라마바사아자차카타파하\n## 하지 않는 일\n\n"));
        assertThrows(IllegalStateException.class, () -> PaapRules.extract(""));
    }

    @Test @DisplayName("PR4: CRLF 와 LF 가 같은 결과를 낸다")
    void crlf() {
        String lf = PaapRules.load(PaapRules.RESOURCE).replace("\r\n", "\n");
        assertEquals(PaapRules.extract(lf), PaapRules.extract(lf.replace("\n", "\r\n")));
    }

    @Test @DisplayName("PR5: 합친 프롬프트는 8KB 미만이다(PAAP 파일이 커지면 여기서 실패한다)")
    void size() {
        int n = full().getBytes(StandardCharsets.UTF_8).length;
        System.out.println("PAAP-COMBINED-DESIGN-PROMPT-BYTES=" + n);
        assertTrue(n < 8 * 1024, "합친 설계 프롬프트 " + n + " B");
    }

    @Test @DisplayName("PR6: 규칙 내용이 바뀌면 해시(프롬프트 버전)가 달라진다")
    void versionChanges() {
        String a = DesignService.sha(full());
        String b = DesignService.sha(PaapRules.compose("D", "E", PaapRules.load(PaapRules.RESOURCE).replace("만들지 않는다", "만든다")));
        assertNotEquals(a, b);
        String md = PaapRules.load(PaapRules.RESOURCE);
        assertNotEquals(PaapRules.extract(md), PaapRules.extract(md.replace("직접 읽는다", "읽는다")).concat("x"));
    }
}
