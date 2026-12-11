package com.projecthub.llm;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;

import com.projecthub.ApiException;
import com.projecthub.HubService;
import com.projecthub.V;
import com.projecthub.news.NewsText;

import jakarta.annotation.PostConstruct;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import tools.jackson.databind.ObjectMapper;

/**
 * 개발 에이전트(실행기) 실행 흐름 — executor-design §3·§7, security/executor-impl-checklist 단계 S.
 * 시작(검증·승인 소진·잠금) → 파일 묶음마다 `exec_files` 모드로 모델 호출(도구 없음) → 서버 검사·쓰기 → README·목록. 서버는 만든 파일을 실행하지 않는다.
 * 모델은 파일을 못 쓰고 JSON 만 낸다. 한 실행에 전역 1·사용자 1(대기열 없음), 호출 최대 8회, 전체 15분.
 */
@Component
public class ExecRunner {
    private static final Logger log = LoggerFactory.getLogger(ExecRunner.class);
    static final Pattern FENCE = Pattern.compile("<{2,}|>{2,}");

    /** 실행 한 건의 진행을 받는 쪽(SSE). 보내기가 실패하면 cancel 이 켜진다. */
    public interface Events {
        void meta(String runId);
        void progress(int step, int of, int files);
        void done(Map<String, Object> result);
        void error(String code, String message);
    }

    /** prepare 가 끝낸 시작 준비물. */
    public record Start(HubService.User user, long projectId, long designId, ExecStore.Run run, LlmGate.Ticket ticket, List<String> targets, Map<String, Object> input, String projectName) {}

    private final LlmProps props;
    private final LlmGate gate;
    private final ChatService chat;
    private final ExecService exec;
    private final DesignService designs;
    private final HubService hub;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final String systemPrompt;
    private final AtomicReference<String> active = new AtomicReference<>();   // 전역 1(대기열 없음)
    private final Map<String, AtomicBoolean> cancels = new ConcurrentHashMap<>();

    public ExecRunner(LlmProps props, LlmGate gate, ChatService chat, ExecService exec, DesignService designs, HubService hub, JdbcTemplate jdbc, ObjectMapper json) throws IOException {
        this.props = props; this.gate = gate; this.chat = chat; this.exec = exec; this.designs = designs; this.hub = hub; this.jdbc = jdbc; this.json = json;
        try (InputStream in = new ClassPathResource("agent-prompts/exec_files.txt").getInputStream()) { this.systemPrompt = new String(in.readAllBytes(), StandardCharsets.UTF_8); }
    }

    private static String now() { return NewsText.ISO_KST.format(OffsetDateTime.now(ZoneOffset.ofHours(9))); }

    /** 기동 시 고아 running 정리(XC-73): 프로세스·잠금은 서버와 함께 사라졌으니 interrupted 로 표시하고, 오래된 폴더를 정리한다. */
    @PostConstruct
    void startup() { jdbc.update("UPDATE exec_runs SET status='interrupted', finished_at=? WHERE status='running'", now()); }

    /* ───────── 시작 ───────── */

    /**
     * 검사 순서: 스위치 503 → 본문 400 → 소유권 404 → 확인 문구 400 → 승인된 설계 409(design_not_approved·exec_exists·design_changed) → 보관 개수 409 →
     * 실행 한도·전역(429/503) → 잠금(409 exec_busy / 503 llm_busy) → 승인 소진(원자적) → 폴더. 실패하면 한도·잠금·승인을 되돌릴 수 있는 만큼 되돌린다.
     */
    public Start prepare(HubService.User u, long pid, Map<String, Object> body) {
        gate.requireExecEnabled();
        if (body == null) throw ApiException.bad("본문이 필요해요.");
        V.noExtra(body, Set.of("designId", "confirmKey"));
        if (!(body.get("designId") instanceof Number dn) || dn.longValue() <= 0) throw ApiException.bad("designId가 필요해요.", "designId");
        long designId = dn.longValue();
        Map<String, Object> project = hub.getProject(u, pid);   // 남의 것·없는 것은 404
        if (!(body.get("confirmKey") instanceof String ck) || !ck.equals(String.valueOf(project.get("key")))) throw ApiException.bad("확인 문구가 맞지 않아요.", "confirmKey");   // 값은 응답에 없다
        long[] st = designs.approvedState(u, pid);
        if (st == null || st[0] != designId) throw new ApiException(409, "design_not_approved", "승인된 설계로만 시작할 수 있어요.");
        if (st[1] != 0) throw new ApiException(409, "exec_exists", "이미 이 설계로 실행했어요. 다시 하려면 설계를 새로 승인해 주세요.");
        List<String> targets = exec.targets(u, pid);            // 경로 규칙 위반이면 409 design_changed(모델 호출 0)
        Map<String, Object> input = designs.executorInput(u, pid);   // 해시 재확인·재정제
        purgeOld();
        Integer kept = jdbc.queryForObject("SELECT COUNT(*) FROM exec_runs WHERE user_id=?", Integer.class, u.id());
        if (kept != null && kept >= props.execKeepRuns) throw new ApiException(409, "exec_limit", "보관 중인 실행 결과가 많아요. 하나를 버리고 다시 시작해 주세요.");
        if (!active.compareAndSet(null, "pending")) throw busy(u.id());
        LlmGate.Ticket ticket = null;
        ExecStore.Run run = null;
        boolean ok = false, consumed = false;
        try {
            ticket = gate.admit(u.id(), LlmGate.Kind.EXEC);   // 일일·전역 한도, 동시, 선제 차단
            if (!designs.consume(designId)) throw new ApiException(409, "exec_exists", "이미 이 설계로 실행했어요. 다시 하려면 설계를 새로 승인해 주세요.");
            consumed = true;
            run = exec.store().create(u.id(), pid);
            jdbc.update("INSERT INTO exec_runs (id, user_id, project_id, design_id, status, started_at) VALUES (?,?,?,?,?,?)", run.runId(), u.id(), pid, designId, "running", now());
            active.set(run.runId());
            cancels.put(run.runId(), new AtomicBoolean(false));
            ok = true;
            return new Start(u, pid, designId, run, ticket, targets, input, String.valueOf(project.get("name")));
        } finally {
            if (!ok) {
                if (ticket != null) gate.release(ticket);
                active.set(null);
                if (run != null) { cancels.remove(run.runId()); try { exec.store().delete(run); } catch (RuntimeException ignored) { } jdbc.update("DELETE FROM exec_runs WHERE id=?", run.runId()); }
                if (consumed) designs.unconsume(designId);   // EX-6: 폴더 생성 등이 실패하면 승인을 되돌린다
            }
        }
    }

    private ApiException busy(long userId) {
        ApiException e = new ApiException(503, "llm_busy", Messages.of("llm_busy"));
        e.retryAfter = 10; e.details = Map.of("retryAfterSec", 10);
        return e;
    }

    /* ───────── 실행(작업 스레드) ───────── */

    public void execute(Start s, Events ev) {
        long t0 = System.currentTimeMillis();
        String runId = s.run().runId();
        AtomicBoolean cancelled = cancels.get(runId);
        List<String> written = new ArrayList<>();
        Map<String, Integer> warnings = new LinkedHashMap<>(), dropped = new LinkedHashMap<>();
        String stopped = null;
        int calls = 0;
        long writtenBytes = 0;
        boolean ticketUsed = false;
        try {
            ev.meta(runId);
            List<List<String>> batches = new ArrayList<>();
            for (int i = 0; i < s.targets().size(); i += props.execBatch()) batches.add(s.targets().subList(i, Math.min(s.targets().size(), i + props.execBatch())));
            outer:
            for (int bi = 0; bi < batches.size(); bi++) {
                Set<String> batch = new LinkedHashSet<>(batches.get(bi));
                boolean ok = false;
                for (int attempt = 0; attempt < 2 && !ok; attempt++) {
                    if (cancelled.get()) { stopped = "cancelled"; break outer; }
                    if (System.currentTimeMillis() - t0 > props.execSeconds() * 1000L) { stopped = "time"; break outer; }
                    if (calls >= props.execCalls()) { stopped = "calls"; break outer; }
                    LlmGate.Ticket t;
                    if (!ticketUsed) { t = s.ticket(); ticketUsed = true; }
                    else {
                        try { t = gate.admit(s.user().id(), LlmGate.Kind.EXEC_CALL); }   // 선제 차단·동시 상한은 호출 직전마다 다시 본다
                        catch (ApiException e) { stopped = "llm_quota_exhausted".equals(e.code) ? "quota" : e.code; break outer; }
                    }
                    calls++;
                    String[] text = new String[1];
                    String[] err = new String[1];
                    ChatService.Prepared p = prepared(s, batch, written);
                    chat.execute(p, t, s.user().id(), new ChatService.Sink() {
                        @Override public void queued(int position) { }
                        @Override public void meta(String id, String mode) { }
                        @Override public void delta(String x) { }
                        @Override public void heartbeat() { if (cancelled.get()) throw new ChatService.ClientGone(); }
                        @Override public void done(String x, String footer, boolean truncated, boolean suspected, boolean emergency, boolean refusal, List<Map<String, Object>> actions) { text[0] = truncated ? null : x; }
                        @Override public void error(String code, String message, Map<String, Object> details) { err[0] = code; }
                    });
                    if (cancelled.get()) { stopped = "cancelled"; break outer; }
                    if (err[0] != null && !"llm_bad_output".equals(err[0])) { stopped = "llm_quota_exhausted".equals(err[0]) ? "quota" : err[0]; break outer; }
                    if (text[0] == null) continue;   // 잘렸거나 잘못된 출력: 한 번 재시도
                    try {
                        ExecStore.Applied a = exec.store().apply(s.run(), batch, new LinkedHashSet<>(written), text[0], writtenBytes);
                        written.addAll(a.written);
                        writtenBytes += a.bytes;
                        a.warnings.forEach((k, v) -> warnings.merge(k, v, Integer::sum));
                        a.dropped.forEach((k, v) -> dropped.merge(k, v, Integer::sum));
                        ok = true;
                        if ("limit".equals(a.stoppedReason)) { stopped = "limit"; break outer; }
                    } catch (ApiException e) { /* llm_bad_output: 한 번 재시도 */ }
                }
                if (!ok) { stopped = "bad_output"; break; }
                ev.progress(bi + 1, batches.size(), written.size());
            }
            if (!ticketUsed) gate.release(s.ticket());
            Map<String, Object> fin = exec.store().finish(s.run(), written, s.projectName());
            String status = stopped == null && written.size() == s.targets().size() ? "done" : "cancelled".equals(stopped) ? "cancelled" : written.isEmpty() ? "failed" : "partial";
            if (stopped == null && !"done".equals(status)) stopped = "missing";
            jdbc.update("UPDATE exec_runs SET status=?, stopped_reason=?, calls=?, files=?, finished_at=?, warnings=?, dropped=? WHERE id=?", status, stopped, calls, written.size(), now(), packCounts(warnings), packCounts(dropped), runId);
            Map<String, Object> res = new LinkedHashMap<>(fin);
            res.put("status", status); res.put("stoppedReason", stopped); res.put("calls", calls);
            res.put("warnings", warnings); res.put("dropped", dropped);
            res.put("missing", s.targets().size() - written.size());
            res.put("summary", "파일 " + written.size() + "개를 만들었어요(검토 전). " + ("done".equals(status) ? "" : "일부만 만들어졌어요. "));   // 서버가 만든 평문(모델 문장 아님)
            log.info("exec run runId={} userId={} projectId={} designId={} calls={} files={} dropped={} warnings={} status={} reason={} ms={}",
                    runId, s.user().id(), s.projectId(), s.designId(), calls, written.size(), dropped, warnings, status, stopped, System.currentTimeMillis() - t0);
            ev.done(res);
        } catch (RuntimeException e) {
            log.error("exec run internal error runId={} type={}", runId, e.getClass().getSimpleName());
            if (!ticketUsed) { try { gate.release(s.ticket()); } catch (RuntimeException ignored) { } }
            try { jdbc.update("UPDATE exec_runs SET status='failed', stopped_reason='internal', calls=?, files=?, finished_at=? WHERE id=?", calls, written.size(), now(), runId); } catch (RuntimeException ignored) { }
            try { ev.error("internal_error", Messages.of("internal_error")); } catch (RuntimeException ignored) { }
        } finally {
            cancels.remove(runId);
            active.set(null);   // 실패·취소·예외에서도 반드시 해제(XC-15)
        }
    }

    private ChatService.Prepared prepared(Start s, Set<String> batch, List<String> written) {
        String nonce = PromptKit.newNonce();
        Map<String, Object> design = new LinkedHashMap<>(s.input());
        List<Map<String, Object>> done = new ArrayList<>();
        for (String w : written) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("path", w); m.put("head40", head40(s.run(), w));
            done.add(m);
        }
        design.put("files_done", done);
        String d, tg;
        try { d = json.writeValueAsString(design); tg = json.writeValueAsString(new ArrayList<>(batch)); } catch (RuntimeException e) { throw new IllegalStateException(e); }
        String stdin = "<<<DATA name=design nonce=" + nonce + ">>>\n" + d + "\n<<<END_DATA nonce=" + nonce + ">>>\n\n"
                + "<<<DATA name=targets nonce=" + nonce + ">>>\n" + tg + "\n<<<END_DATA nonce=" + nonce + ">>>\n\n위 targets 파일들의 내용을 만들어 줘.\n";
        return new ChatService.Prepared(UUID.randomUUID().toString().replace("-", ""), s.projectId(), "exec_files", systemPrompt, stdin, Set.of(), List.of(), null, 0, stdin.length());
    }

    /** 이미 통과시킨 파일의 첫 40줄(K-4): 구분자 모양·Cf·제어 문자를 정제하고 의심 줄은 뺀다. 폐기된 파일은 written 에 없으니 여기에도 없다. */
    String head40(ExecStore.Run run, String rel) {
        try {
            Path p = exec.store().safeChild(run, rel);
            if (p == null || !Files.isRegularFile(p, LinkOption.NOFOLLOW_LINKS)) return "";
            StringBuilder b = new StringBuilder();
            int n = 0;
            for (String line : Files.readString(p, StandardCharsets.UTF_8).split("\n", -1)) {
                if (n++ >= 40) break;
                String x = java.text.Normalizer.normalize(line, java.text.Normalizer.Form.NFKC).replaceAll("[\\p{Cc}\\p{Cf}]", " ");
                x = FENCE.matcher(x).replaceAll(" ");
                if (DesignValidator.suspicious(x)) continue;
                b.append(x.length() > 200 ? x.substring(0, 200) : x).append('\n');
            }
            return b.toString();
        } catch (IOException e) { return ""; }
    }

    /* ───────── 취소·정리 ───────── */

    /** 진행 중이면 취소 신호(프로세스는 다음 하트비트에서 종료). 진행 중이 아니면 false. */
    public boolean cancel(String runId) {
        AtomicBoolean c = cancels.get(runId);
        if (c == null) return false;
        c.set(true);
        return true;
    }

    public List<Map<String, Object>> list(long userId, long pid) {
        return jdbc.query("SELECT id, status, stopped_reason, calls, files, started_at, finished_at FROM exec_runs WHERE user_id=? AND project_id=? ORDER BY started_at DESC", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("runId", rs.getString(1)); m.put("status", rs.getString(2)); m.put("stoppedReason", rs.getString(3)); m.put("calls", rs.getInt(4)); m.put("files", rs.getInt(5));
            m.put("startedAt", rs.getString(6)); m.put("finishedAt", rs.getString(7));
            return m;
        }, userId, pid);
    }

    /** EX-6: prepare 뒤 작업 스레드를 못 띄운 경우 — 잠금·한도 표·폴더·기록·승인 소진을 되돌린다. */
    public void abandon(Start s) {
        try { gate.release(s.ticket()); } catch (RuntimeException ignored) { }
        cancels.remove(s.run().runId());
        try { exec.store().delete(s.run()); } catch (RuntimeException ignored) { }
        jdbc.update("DELETE FROM exec_runs WHERE id=?", s.run().runId());
        designs.unconsume(s.designId());
        active.set(null);
    }

    /** XC-112: 프로젝트를 지우면 그 프로젝트의 실행 폴더·목록 파일도 지운다(실행 중이면 취소). DB 행은 외래키로 같이 사라진다. */
    @org.springframework.context.event.EventListener
    void onProjectDeleting(HubService.ProjectDeleting e) {
        if (!exec.hasStore()) return;
        var rows = jdbc.query("SELECT id FROM exec_runs WHERE user_id=? AND project_id=?", (rs, i) -> rs.getString(1), e.userId(), e.projectId());
        for (String id : rows) {
            cancel(id);
            try { ExecStore.Run run = exec.store().find(e.userId(), e.projectId(), id); if (run != null) exec.store().delete(run); }
            catch (RuntimeException ex) { log.warn("exec cleanup on project delete failed type={}", ex.getClass().getSimpleName()); }
        }
    }

    public void forget(String runId) { jdbc.update("DELETE FROM exec_runs WHERE id=?", runId); }

    /** G3 결과 리뷰의 [채택]: 끝난(done·partial) 실행만 adopted 로 바꾼다. 이미 채택했으면 그대로 true(멱등). 실행 중·실패·취소·중단은 false. 소유자 기록만 건드린다. */
    public boolean adopt(long userId, String runId) {
        if (jdbc.update("UPDATE exec_runs SET status='adopted' WHERE id=? AND user_id=? AND status IN ('done','partial')", runId, userId) > 0) return true;
        return "adopted".equals(jdbc.queryForList("SELECT status FROM exec_runs WHERE id=? AND user_id=?", String.class, runId, userId).stream().findFirst().orElse(null));
    }

    /** 결과 리뷰 화면용 한 건(상태·정지 이유·호출 수·파일 수·시각). 없으면 null. */
    public Map<String, Object> detail(long userId, long pid, String runId) {
        var rows = jdbc.query("SELECT id, status, stopped_reason, calls, files, started_at, finished_at, warnings, dropped FROM exec_runs WHERE id=? AND user_id=? AND project_id=?", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("runId", rs.getString(1)); m.put("status", rs.getString(2)); m.put("stoppedReason", rs.getString(3)); m.put("calls", rs.getInt(4)); m.put("files", rs.getInt(5));
            m.put("startedAt", rs.getString(6)); m.put("finishedAt", rs.getString(7));
            m.put("warnings", unpackCounts(rs.getString(8))); m.put("dropped", unpackCounts(rs.getString(9)));
            return m;
        }, runId, userId, pid);
        return rows.isEmpty() ? null : rows.get(0);
    }

    /** 범주별 개수를 "danger=2,secret=1" 로 저장한다(범주 이름은 서버가 정한 고정 단어, 300자 제한). */
    static String packCounts(Map<String, Integer> m) {
        StringBuilder b = new StringBuilder();
        for (var e : m.entrySet()) {
            if (e.getValue() == null || e.getValue() <= 0 || !e.getKey().matches("[A-Za-z_]{1,20}")) continue;
            String part = (b.length() > 0 ? "," : "") + e.getKey() + "=" + e.getValue();
            if (b.length() + part.length() > 300) break;
            b.append(part);
        }
        return b.toString();
    }

    static Map<String, Integer> unpackCounts(String s) {
        Map<String, Integer> m = new LinkedHashMap<>();
        if (s == null || s.isBlank()) return m;
        for (String part : s.split(",")) {
            int eq = part.indexOf('=');
            if (eq < 1) continue;
            try { m.put(part.substring(0, eq), Integer.parseInt(part.substring(eq + 1))); } catch (NumberFormatException ignored) { }
        }
        return m;
    }

    public String statusOf(String runId) {
        var r = jdbc.queryForList("SELECT status FROM exec_runs WHERE id=?", String.class, runId);
        return r.isEmpty() ? null : r.get(0);
    }

    /** 보관 기간(기본 7일)이 지난 실행(채택한 것 제외)의 폴더와 기록을 지운다. 링크는 따라가지 않는다(ExecStore.delete). */
    void purgeOld() {
        if (exec.hasStore() == false) return;
        String cutoff = NewsText.ISO_KST.format(OffsetDateTime.now(ZoneOffset.ofHours(9)).minusDays(Math.max(1, props.execKeepDays)));
        var rows = jdbc.query("SELECT id, user_id, project_id FROM exec_runs WHERE started_at < ? AND status NOT IN ('adopted','running')", (rs, i) -> new Object[] {rs.getString(1), rs.getLong(2), rs.getLong(3)}, cutoff);
        for (Object[] r : rows) {
            try {
                ExecStore.Run run = exec.store().find((Long) r[1], (Long) r[2], (String) r[0]);
                if (run != null) exec.store().delete(run);
            } catch (RuntimeException e) { log.warn("exec purge failed type={}", e.getClass().getSimpleName()); }
            jdbc.update("DELETE FROM exec_runs WHERE id=?", (String) r[0]);
        }
    }
}
