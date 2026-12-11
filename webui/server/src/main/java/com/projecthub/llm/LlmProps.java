package com.projecthub.llm;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** app.llm.* 설정. 기본값은 꺼짐(enabled=false). */
@Component
public class LlmProps {
    @Value("${app.llm.enabled:false}") public boolean enabled;
    @Value("${app.llm.cli-path:}") public String cliPath;
    /** 실행 파일 이름 검사값. 운영은 claude.exe. 시험에서만 java.exe 로 바꿔 스텁을 돌린다. */
    @Value("${app.llm.cli-name:claude.exe}") public String cliName;
    /** CLI 앞에 붙는 고정 인자(설정 값, 사용자 입력 아님). 운영은 비움. 시험에서만 스텁 클래스 지정에 쓴다. */
    @Value("${app.llm.cli-prefix-args:}") public String cliPrefixArgs;
    /** 시험 전용: 가짜 claude(cli-name·cli-prefix-args)를 enabled=true 와 함께 허용. 운영에서는 켜지 않는다(켜면 기동 때 경고). */
    @Value("${app.llm.allow-test-cli:false}") public boolean allowTestCli;
    @Value("${app.llm.work-dir:}") public String workDir;
    @Value("${app.llm.model:sonnet}") public String model;
    @Value("${app.llm.effort:low}") public String effort;
    @Value("${app.llm.first-token-timeout-sec:30}") public int firstTokenTimeoutSec;
    @Value("${app.llm.total-timeout-sec:90}") public int totalTimeoutSec;
    @Value("${app.llm.init-timeout-sec:20}") public int initTimeoutSec;
    @Value("${app.llm.max-concurrent:2}") public int maxConcurrent;
    @Value("${app.llm.max-line-bytes:65536}") public int maxLineBytes;
    @Value("${app.llm.max-total-bytes:262144}") public int maxTotalBytes;
    @Value("${app.llm.queue-max:5}") public int queueMax;
    @Value("${app.llm.queue-wait-sec:20}") public int queueWaitSec;
    @Value("${app.llm.allowed-cli-versions:2.1.337}") public String allowedCliVersions = "2.1.337";
    public java.util.List<String> allowedCliVersionList() {
        return java.util.Arrays.stream(allowedCliVersions.split(",")).map(String::trim).filter(x -> !x.isEmpty()).toList();
    }
    @Value("${app.llm.user-rate:10}") public int userRate;
    @Value("${app.llm.user-rate-window-sec:600}") public int userRateWindowSec;
    @Value("${app.llm.user-daily:60}") public int userDaily;
    @Value("${app.llm.global-daily:100}") public int globalDaily;
    /** T-35: 렌더링 미리보기(`…/preview`) 스위치. 기본 꺼짐(실행기를 켜도 따로 켠다, R-10). */
    @Value("${app.llm.exec.preview:false}") public boolean execPreview = false;

    /** T-34: true(기본, 지금 동작)면 `allowed_warning` 같은 경고 상태도 10분 쿨다운을 건다. false 면 경고는 사용률 임계값 검사만 쓰고 쿨다운은 실제 거절(rejected 등)일 때만. */
    @Value("${app.llm.quota-warning-cooldown:true}") public boolean quotaWarningCooldown = true;
    @Value("${app.llm.quota-block-5h:0.70}") public double quotaBlock5h;
    @Value("${app.llm.quota-block-7d:0.75}") public double quotaBlock7d;
    @Value("${app.llm.debug-log:false}") public boolean debugLog;
    @Value("${app.llm.log-dir:logs}") public String logDir;
    @Value("${app.llm.max-answer-chars:1500}") public int maxAnswerChars;
    @Value("${app.llm.proposal-daily:5}") public int proposalDaily = 5;
    @Value("${app.llm.proposal-max-chars:24000}") public int proposalMaxChars = 24000;

    /** 설계 에이전트(T-23): 별도 스위치(기본 꺼짐, 켜기는 사용자 결정). app.llm.enabled 와 둘 다 true 여야 열린다. */
    @Value("${app.llm.design-enabled:false}") public boolean designEnabled;
    /** 제안 입력 묶음(cid·분류·제목·출처)을 채점용으로 저장할지. 기본 꺼짐. 보관 일수는 1~30(기본 14). */
    @Value("${app.llm.save-proposal-input:false}") public boolean saveProposalInput;
    @Value("${app.llm.proposal-input-days:14}") public int proposalInputDays;
    @Value("${app.llm.design-daily:3}") public int designDaily = 3;
    /** 설계 전역 하위 상한(전역 일일 상한 안에서 설계가 채팅을 밀어내지 못하게). */
    @Value("${app.llm.design-global-daily:20}") public int designGlobalDaily = 20;
    @Value("${app.llm.design-max-chars:24000}") public int designMaxChars = 24000;
    public static final int DESIGN_GLOBAL_DAILY_MAX = 50;

    /** 개발 에이전트(실행기, T-27): 별도 스위치(기본 꺼짐, 켜기는 사용자 결정). app.llm.enabled 와 둘 다 true 여야 열린다. 이름은 master 결정(K-8). */
    @Value("${app.llm.exec.enabled:false}") public boolean execEnabled;
    /** 결과 폴더의 뿌리. 기본값 없음(필수). repo·홈·webui 안, 드라이브 루트, 네트워크 경로, 서버 data·logs 형제는 기동 거부. */
    @Value("${app.llm.exec.root:}") public String execRoot;
    /** 시험 전용: repo·홈 안 검사를 건너뛴다(임시 폴더를 쓰려고). 나머지 요건은 그대로. */
    @Value("${app.llm.exec.allow-test-root:false}") public boolean execAllowTestRoot;
    /** 실행 시작 횟수: 사용자 하루 execDaily, 전역 execGlobalDaily(하드 상한 EXEC_GLOBAL_DAILY_MAX). 호출 수는 별개(실행당 최대 execMaxCalls). */
    @Value("${app.llm.exec.daily:2}") public int execDaily = 2;
    @Value("${app.llm.exec.global-daily:10}") public int execGlobalDaily = 10;
    public static final int EXEC_GLOBAL_DAILY_MAX = 20;
    /** EX-7: 설정으로 올려도 코드 상한을 넘지 못한다. */
    public static final int EXEC_CALLS_MAX = 16, EXEC_SEC_MAX = 1800, EXEC_BATCH_MAX = 8;
    public int execCalls() { return Math.max(1, Math.min(execMaxCalls, EXEC_CALLS_MAX)); }
    public int execSeconds() { return Math.max(1, Math.min(execTotalSec, EXEC_SEC_MAX)); }
    public int execBatch() { return Math.max(1, Math.min(execBatchSize, EXEC_BATCH_MAX)); }
    @Value("${app.llm.exec.max-calls:8}") public int execMaxCalls = 8;
    @Value("${app.llm.exec.total-sec:900}") public int execTotalSec = 900;
    @Value("${app.llm.exec.max-chars:20000}") public int execMaxChars = 20000;
    @Value("${app.llm.exec.batch-size:4}") public int execBatchSize = 4;
    @Value("${app.llm.exec.keep-days:7}") public int execKeepDays = 7;
    @Value("${app.llm.exec.keep-runs:5}") public int execKeepRuns = 5;

    /** 쉼표로 구분. 실제 계정 이메일·PC 사용자명은 여기(설정)로만 받는다. */
    @Value("${app.llm.mask-literals:}") public String maskLiterals;

    public static final int GLOBAL_DAILY_MAX = 300;
}
