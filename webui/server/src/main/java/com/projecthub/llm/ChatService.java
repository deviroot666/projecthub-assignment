package com.projecthub.llm;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import tools.jackson.databind.ObjectMapper;

/** 한 요청 실행: 슬롯 대기 → 프로세스 → init 격리 검사 → 스트림 해석 → 출력 검증 → Sink 로 이벤트 전달. */
@Component
public class ChatService {
    private static final Logger log = LoggerFactory.getLogger(ChatService.class);

    public interface Sink {
        void queued(int position);
        void meta(String requestId, String mode);
        void delta(String text);
        void done(String text, String footer, boolean truncated, boolean suspected, boolean emergency, boolean refusal, List<Map<String, Object>> actions);
        void error(String code, String message, Map<String, Object> details);
        /** 모델이 말이 없는 동안 주기적으로 불린다. 연결이 끊겼으면 ClientGone 을 던져 프로세스 정리로 이어지게 한다. */
        default void heartbeat() { }
        /** done 직전에 불린다: B-4 이력 잘림 여부와 무시된 점검 id 개수. */
        default void notes(boolean truncatedHistory, int ignoredIds) { }
    }

    /** 클라이언트가 끊었을 때 Sink 가 던진다. */
    public static class ClientGone extends RuntimeException { public ClientGone() { super(null, null, false, false); } }

    /** 컨트롤러가 검증·조립을 마친 요청. */
    public record Prepared(String requestId, long projectId, String mode, String systemPrompt, String stdin, Set<String> allowedUrls,
                           List<String> suspicion, String finalGrade, int score, int inputChars,
                           String actionNonce, Map<String, Map<String, String>> board, boolean truncatedHistory, int ignoredIds, int histTurns, int histChars) {
        /** B-14: histTurns·histChars 는 개수만(내용 아님) — 로그로 history 가 실제로 전달됐는지 가린다. */
        public Prepared(String requestId, long projectId, String mode, String systemPrompt, String stdin, Set<String> allowedUrls,
                        List<String> suspicion, String finalGrade, int score, int inputChars, String actionNonce, Map<String, Map<String, String>> board, boolean truncatedHistory, int ignoredIds) {
            this(requestId, projectId, mode, systemPrompt, stdin, allowedUrls, suspicion, finalGrade, score, inputChars, actionNonce, board, truncatedHistory, ignoredIds, 0, 0);
        }
        public Prepared(String requestId, long projectId, String mode, String systemPrompt, String stdin, Set<String> allowedUrls,
                        List<String> suspicion, String finalGrade, int score, int inputChars) {
            this(requestId, projectId, mode, systemPrompt, stdin, allowedUrls, suspicion, finalGrade, score, inputChars, null, null, false, 0, 0, 0);
        }
        public Prepared(String requestId, long projectId, String mode, String systemPrompt, String stdin, Set<String> allowedUrls,
                        List<String> suspicion, String finalGrade, int score, int inputChars, String actionNonce, Map<String, Map<String, String>> board) {
            this(requestId, projectId, mode, systemPrompt, stdin, allowedUrls, suspicion, finalGrade, score, inputChars, actionNonce, board, false, 0, 0, 0);
        }
    }

    private final LlmProps props;
    private final LlmGate gate;
    private final ProcessRunner runner;
    private final ObjectMapper json;
    private final DebugLog debug;

    public ChatService(LlmProps props, LlmGate gate, ProcessRunner runner, ObjectMapper json, DebugLog debug) {
        this.props = props; this.gate = gate; this.runner = runner; this.json = json; this.debug = debug;
    }

    /** 말미 토큰은 다음 조각과 이어질 수 있어(이메일·경로 마스킹) 공백이 나올 때까지 붙잡아 둔다. */
    private static final class DeltaBuffer {
        private final StringBuilder held = new StringBuilder();
        private final boolean guardMarkers;      // 제안 액션 블록(<<<ACTIONS)이 델타로 새지 않게(P2)
        private boolean stopped;
        DeltaBuffer(boolean guardMarkers) { this.guardMarkers = guardMarkers; }
        String push(String chunk) {
            if (stopped) return "";
            held.append(chunk);
            int cut = -1;
            for (int i = held.length() - 1; i >= 0; i--) if (Character.isWhitespace(held.charAt(i))) { cut = i + 1; break; }
            if (cut <= 0) return "";
            String out = held.substring(0, cut);
            held.delete(0, cut);
            return emit(out);
        }
        private String emit(String out) {
            if (guardMarkers) {
                int m = ActionParser.markerStart(out);
                if (m >= 0) { stopped = true; held.setLength(0); out = out.substring(0, m); }
            }
            return OutputGuard.mask(out);
        }
        String flush() {
            if (stopped) return "";
            String out = emit(held.toString());
            held.setLength(0);
            return out;
        }
    }

    public void execute(Prepared p, LlmGate.Ticket ticket, long userId, Sink sink) {
        long t0 = System.currentTimeMillis();
        String code = "ok";
        int exit = -2;
        boolean initOk = false;
        int outChars = 0;
        try {
            boolean got;
            try { got = gate.acquireSlot(ticket, sink::queued); } catch (InterruptedException e) { Thread.currentThread().interrupt(); got = false; }
            if (!got) { code = "llm_busy"; fail(sink, "llm_busy", Map.of("retryAfterSec", 10)); return; }

            Path cli = Path.of(props.cliPath);
            Path workDir = Path.of(props.workDir);
            List<String> cmd = new java.util.ArrayList<>();
            cmd.add(cli.toString());
            if (props.cliPrefixArgs != null && !props.cliPrefixArgs.isBlank()) cmd.addAll(List.of(props.cliPrefixArgs.split("\\|")));
            cmd.addAll(LlmArgs.build(props.model, props.effort, p.systemPrompt()));
            List<String> forbidden = LlmArgs.forbiddenIn(cmd);
            if (!forbidden.isEmpty()) { code = "llm_unavailable"; initFailure("금지 인자: " + forbidden, p); fail(sink, code, null); return; }
            Map<String, String> env = CliGuard.childEnv(System.getenv(), cli);

            ProcessRunner.Run run;
            try { run = runner.start(cmd, env, workDir, p.stdin(), props.maxLineBytes, props.maxTotalBytes); }
            catch (IOException e) { code = "llm_unavailable"; log.warn("llm start failed rid={} type={}", p.requestId(), e.getClass().getSimpleName()); gate.unavailableCooldown(); fail(sink, code, null); return; }

            try (run) {
                long total = t0 + props.totalTimeoutSec * 1000L;
                long phaseEnd = System.currentTimeMillis() + props.initTimeoutSec * 1000L;
                boolean inited = false, truncated = false;
                StringBuilder raw = new StringBuilder();
                DeltaBuffer buf = new DeltaBuffer(p.actionNonce() != null);
                final int rawLimit = "exec_files".equals(p.mode()) ? props.execMaxChars : "design".equals(p.mode()) ? props.designMaxChars : "proposal".equals(p.mode()) ? props.proposalMaxChars : p.actionNonce() != null ? props.maxAnswerChars + 4000 : props.maxAnswerChars;
                StreamParser.Result result = null;
                boolean eof = false;
                while (!eof) {
                    long now = System.currentTimeMillis();
                    long limit = Math.min(phaseEnd, total);
                    ProcessRunner.Item it = run.next(Math.min(limit - now, 2000L));
                    if (it == null) {
                        if (System.currentTimeMillis() < limit) { sink.heartbeat(); continue; }
                        if (!inited) { code = "llm_unavailable"; initFailure("init 시한 초과", p); fail(sink, code, null); return; }
                        code = "llm_timeout"; fail(sink, code, null); return;
                    }
                    switch (it.kind()) {
                        case EOF -> eof = true;
                        case LINE_TOO_LONG, TOTAL_TOO_LONG -> { code = "llm_bad_output"; log.warn("llm output cap rid={} kind={}", p.requestId(), it.kind()); fail(sink, code, null); return; }
                        case LINE -> {
                            if (it.text().isBlank()) break;
                            StreamParser.Ev ev = StreamParser.parse(json, it.text());
                            if (!inited) {
                                if (!(ev instanceof StreamParser.Init init)) { code = "llm_unavailable"; initFailure("init 전에 다른 이벤트", p); fail(sink, code, null); return; }
                                List<String> bad = StreamParser.checkInit(init.node(), workDir, props.allowedCliVersionList());
                                if (!bad.isEmpty()) { code = "llm_unavailable"; initFailure(String.join("; ", bad), p); fail(sink, code, null); return; }
                                inited = initOk = true;
                                phaseEnd = System.currentTimeMillis() + props.firstTokenTimeoutSec * 1000L;
                                sink.meta(p.requestId(), p.mode());
                                break;
                            }
                            if (ev instanceof StreamParser.Violation || ev instanceof StreamParser.Init) {   // 도구 사용 흔적·두 번째 init: 즉시 종료 + 쿨다운
                                code = "llm_unavailable";
                                initFailure(ev instanceof StreamParser.Violation v ? v.why() : "init 이 두 번 옴", p);
                                fail(sink, code, null); return;
                            }
                            if (ev instanceof StreamParser.Delta d) {
                                if (raw.length() == 0 && d.text().isEmpty()) break;
                                phaseEnd = Long.MAX_VALUE;
                                raw.append(d.text());
                                if (raw.length() >= rawLimit + 1) { truncated = true; eof = true; break; }
                                String out = buf.push(d.text());
                                if (!out.isEmpty()) { sink.delta(out); outChars += out.length(); }
                            } else if (ev instanceof StreamParser.Rate r) {
                                gate.noteRate(r.fiveHour(), r.sevenDay(), r.fiveReset(), r.sevenReset(), r.status());
                            } else if (ev instanceof StreamParser.Result r) {
                                result = r; eof = true;
                            }
                        }
                    }
                }
                if (result != null && result.isError()) {
                    code = classify(result);
                    if (code.equals("llm_quota_exhausted")) gate.quotaCooldown();
                    log.warn("llm result error rid={} code={} status={} reason={}", p.requestId(), code, result.apiStatus(), result.terminalReason());
                    fail(sink, code, null);
                    return;
                }
                if (!inited) { code = "llm_unavailable"; initFailure("init 없이 종료", p); fail(sink, code, null); return; }
                String text = raw.length() > 0 ? raw.toString() : (result != null ? result.text() : "");
                if (result == null && !truncated && raw.length() == 0) { code = "llm_unavailable"; fail(sink, code, null); return; }
                String tail = buf.flush();
                if (!tail.isEmpty() && !truncated) { sink.delta(tail); outChars += tail.length(); }
                List<Map<String, Object>> actions = List.of();
                if (p.actionNonce() != null && !truncated) {
                    ActionParser.Result ar = ActionParser.parse(json, text, p.actionNonce(), p.board());
                    text = ar.text(); actions = ar.actions();
                    if (ar.invalid()) log.warn("llm actions discarded rid={}", p.requestId());
                } else if (p.actionNonce() != null) {
                    int mk = ActionParser.markerStart(text);
                    if (mk >= 0) text = text.substring(0, mk);      // 잘린 응답의 블록 조각은 본문에서 제거, 액션은 없음
                }
                boolean refusal = false, emergency = false;
                int nlAt = text.indexOf('\n');
                String first = nlAt < 0 ? text : text.substring(0, nlAt);
                if (first.endsWith("\r")) first = first.substring(0, first.length() - 1);
                if (OutputGuard.REFUSAL_MARK.equals(first)) { refusal = true; text = nlAt < 0 ? "" : text.substring(nlAt + 1); }
                if ("camp-safety".equals(p.mode()) && OutputGuard.EMERGENCY_LINE.equals(text.trim().replaceAll("\\s+", " "))) emergency = true;
                OutputGuard.Final fin = "proposal".equals(p.mode()) || "design".equals(p.mode()) || "exec_files".equals(p.mode()) ? new OutputGuard.Final(text, false)
                        : OutputGuard.finish(text, p.allowedUrls(), props.maxAnswerChars, p.mode(), p.finalGrade(), p.score());
                String footer = "camp-safety".equals(p.mode()) ? OutputGuard.CAMP_FOOTER : null;
                sink.notes(p.truncatedHistory(), p.ignoredIds());
                sink.done(fin.text(), footer, fin.truncated() || truncated, !p.suspicion().isEmpty(), emergency, refusal, actions);
                debug.write(p.requestId(), userId, p.mode(), p.stdin(), fin.text());
                exit = run.exitCode(200);
            }
        } catch (ClientGone e) {
            code = "client_abort";
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); code = "interrupted";
        } catch (RuntimeException e) {
            code = "internal_error";
            log.error("llm internal error rid={} type={}", p.requestId(), e.getClass().getSimpleName());
            try { fail(sink, code, null); } catch (RuntimeException ignored) { }
        } finally {
            gate.release(ticket);
            log.info("llm rid={} user={} project={} mode={} model={} inChars={} outChars={} ms={} result={} exit={} initOk={} suspicion={} histTurns={} histChars={}",
                    p.requestId(), userId, p.projectId(), p.mode(), props.model, p.inputChars(), outChars, System.currentTimeMillis() - t0, code, exit, initOk, p.suspicion(), p.histTurns(), p.histChars());
        }
    }

    private void initFailure(String why, Prepared p) {
        gate.unavailableCooldown();
        log.warn("llm init check failed rid={} reason={}", p.requestId(), why.length() > 300 ? why.substring(0, 300) : why);
    }

    private static void fail(Sink sink, String code, Map<String, Object> details) { sink.error(code, Messages.of(code), details); }

    /** 오류 결과 분류(proxy-design §5): 429·한도 문구 → 한도 소진, 그 밖 → 사용 불가. */
    private static final java.util.regex.Pattern QUOTA_TEXT = java.util.regex.Pattern.compile("usage limit|rate[ _]limit|quota (exceeded|exhausted)|limit reached");

    static String classify(StreamParser.Result r) {
        String t = r.text() == null ? "" : r.text().toLowerCase();
        if (r.apiStatus() == 429 || QUOTA_TEXT.matcher(t).find()) return "llm_quota_exhausted";
        return "llm_unavailable";
    }
}
