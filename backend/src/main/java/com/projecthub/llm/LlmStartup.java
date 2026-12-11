package com.projecthub.llm;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import jakarta.annotation.PostConstruct;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** 시작 자체 점검. 인자 상수는 항상, 나머지는 app.llm.enabled=true 일 때만. 하나라도 실패하면 서버 기동을 거부한다. */
@Component
public class LlmStartup {
    private static final Logger log = LoggerFactory.getLogger(LlmStartup.class);
    private final LlmProps props;

    public LlmStartup(LlmProps props) { this.props = props; }

    @PostConstruct
    void check() {
        OutputGuard.setLiterals(java.util.Arrays.stream(props.maskLiterals == null ? new String[0] : props.maskLiterals.split(",")).map(String::trim).filter(x -> !x.isEmpty()).toList());
        List<String> bad = new ArrayList<>(LlmArgs.selfCheck(LlmArgs.build("sonnet", "low", "x")));
        if (props.enabled) bad.addAll(problemsWhenEnabled(props, System.getenv()));
        if (!bad.isEmpty()) throw new IllegalStateException("LLM 설정 점검 실패: " + String.join("; ", bad));
        if (props.enabled) log.warn("app.llm.enabled=true — cli={} model={} (구독 사용량이 소모돼요)", props.cliPath, props.model);
    }

    /** 켜는 데 필요한 조건 검사(단위 시험 가능). */
    static List<String> problemsWhenEnabled(LlmProps p, java.util.Map<String, String> parentEnv) {
        List<String> bad = new ArrayList<>();
        if (!LlmArgs.MODEL_ALIASES.contains(p.model)) bad.add("model 별칭 불허: " + p.model);
        if (!LlmArgs.EFFORTS.contains(p.effort)) bad.add("effort 불허: " + p.effort);
        if (p.globalDaily < 1 || p.globalDaily > LlmProps.GLOBAL_DAILY_MAX) bad.add("global-daily 는 1~" + LlmProps.GLOBAL_DAILY_MAX);
        if (p.maxConcurrent < 1 || p.maxConcurrent > 4) bad.add("max-concurrent 는 1~4");
        if (p.quotaBlock5h <= 0 || p.quotaBlock5h > 1 || p.quotaBlock7d <= 0 || p.quotaBlock7d > 1) bad.add("quota-block 은 0~1");
        String lowerCli = p.cliPath == null ? "" : p.cliPath.toLowerCase(java.util.Locale.ROOT);
        if (!lowerCli.isBlank() && !lowerCli.endsWith(".exe"))   // allow-test-cli 와 무관: .cmd/.bat 은 cmd.exe 를 거쳐 시스템 프롬프트의 % ^ & | 가 해석될 수 있다(T-17 B-1)
            bad.add("cli-path 는 실행 파일(.exe)이어야 해요. claude.cmd 말고 node_modules/…/bin/claude.exe 를 가리키세요.");
        if (p.allowTestCli) log.warn("app.llm.allow-test-cli=true — 시험 전용 설정이에요. 운영에서는 꺼야 해요.");
        else {
            if (!"claude.exe".equalsIgnoreCase(p.cliName)) bad.add("cli-name 은 claude.exe 여야 해요(시험용은 allow-test-cli)");
            if (p.cliPrefixArgs != null && !p.cliPrefixArgs.isBlank()) bad.add("cli-prefix-args 는 비어 있어야 해요(시험용은 allow-test-cli)");
        }
        List<String> fb = LlmArgs.forbiddenIn(p.cliPrefixArgs == null || p.cliPrefixArgs.isBlank() ? List.of() : List.of(p.cliPrefixArgs.split("\\|")));
        if (!fb.isEmpty()) bad.add("cli-prefix-args 에 금지 인자: " + fb);
        Path server = Path.of("").toAbsolutePath();
        Path work = p.workDir == null || p.workDir.isBlank() ? null : Path.of(p.workDir);
        bad.addAll(CliGuard.checkWorkDir(work, server));
        bad.addAll(CliGuard.checkCli(p.cliPath, p.cliName, server, work));
        for (String k : parentEnv.keySet()) if (k.equalsIgnoreCase("ANTHROPIC_API_KEY") || k.equalsIgnoreCase("ANTHROPIC_AUTH_TOKEN"))
            log.warn("서버 환경에 {} 가 있어요. 자식 프로세스에는 넘기지 않아요.", k);
        return bad;
    }
}
