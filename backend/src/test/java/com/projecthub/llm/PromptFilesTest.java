package com.projecthub.llm;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** T-28: 운영 프롬프트 파일에 prompts.md '▲' 적용 표 항목이 들어 있는지(모델 호출 없음). 크기는 시스템 프롬프트 8KB 상한 안. */
class PromptFilesTest {
    static String read(String n) throws Exception { return new String(new ClassPathResource("agent-prompts/" + n).getInputStream().readAllBytes(), StandardCharsets.UTF_8); }

    @Test @DisplayName("P11: 제안 프롬프트는 이름 금지 대상에 이슈 title·desc 와 모든 사람(가해자·피해자·공인)을 포함하고 직책 대체·직함 조건부 허용을 말한다, 옛 줄은 없다")
    void proposalNames() throws Exception {
        String p = read("proposal.txt");
        assertTrue(p.contains("이슈의 title·desc 모두") && p.contains("가해자·피의자·피해자·유가족·일반 개인·공인 이름") && p.contains("직책·역할로 바꿔 쓴다") && p.contains("사람을 특정하는 서술"));
        assertFalse(p.contains("name·goal·why에는 사건명·인물·지명·기관명을 쓰지 않는다"));
        assertTrue(p.contains("한글·숫자·공백·6글자 이상은 오류") && p.contains("건너뛴다") && p.contains("제목에 나온 사실 한 가지"), "P7·P8·P9 는 그대로");
        assertFalse(p.contains("배포 전 점검·준비 이슈는 괜찮다"), "P6");
        assertTrue(p.getBytes(StandardCharsets.UTF_8).length < 8 * 1024);
    }

    @Test @DisplayName("D3: 설계 프롬프트는 입력의 사람 이름을 설계 문자열에 쓰지 않고 open_questions 로 돌린다, D1·D2 도 유지")
    void designNames() throws Exception {
        String d = read("design.txt");
        assertTrue(d.contains("사람 이름이 있어도 설계 문자열") && d.contains("개인 이름 없이 다룰 방법을 정해 주세요"));
        assertTrue(d.contains("위 키만 쓴다") && d.contains("[문자열 규칙"));
        assertTrue(d.getBytes(StandardCharsets.UTF_8).length < 8 * 1024);
    }

    @Test @DisplayName("X1~X3: 개발 프롬프트는 키 한정·외부 주소 금지·README 서버 작성·20KB 를 말한다")
    void execPrompt() throws Exception {
        String e = read("exec_files.txt");
        assertTrue(e.contains("위 키(files, path, content)만") && e.contains("외부 주소를 어디에도 쓰지 않는다") && e.contains("README.md는 서버가 만들므로") && e.contains("20KB"));
        assertTrue(e.getBytes(StandardCharsets.UTF_8).length < 8 * 1024);
    }
}
