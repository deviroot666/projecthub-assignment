package com.projecthub.llm;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

import com.projecthub.ApiException;
import com.projecthub.RateLimiter;

import org.springframework.stereotype.Component;

/** 호출 허가: 켜짐 여부, 쿨다운, 한도 선제 차단, 사용자·전역 제한, 전역 동시 실행·대기열. 메모리 방식(재시작하면 초기화). */
@Component
public class LlmGate {
    public static final class Ticket {
        public final long userId;
        public final int position;   // 0 = 바로 실행, 1.. = 대기 순번
        boolean slotHeld, released;
        Ticket(long userId, int position) { this.userId = userId; this.position = position; }
    }

    private final LlmProps props;
    private final RateLimiter userRate, userDay, proposalDay, designDay, execDay;
    private final Set<Long> activeUsers = new HashSet<>();
    private final Semaphore slots;
    private int inFlight;
    private LocalDate day = LocalDate.now();
    private int globalToday;
    private LocalDate designDayOf = LocalDate.now();
    private int designToday, execToday;
    private volatile long quotaCooldownUntil, unavailCooldownUntil, lastRateSeenMs;
    private volatile double last5 = -1, last7 = -1;
    private volatile long reset5, reset7;

    public LlmGate(LlmProps props) {
        this.props = props;
        this.userRate = new RateLimiter(props.userRate, props.userRateWindowSec);
        this.userDay = new RateLimiter(props.userDaily, 86400);
        this.proposalDay = new RateLimiter(props.proposalDaily, 86400);
        this.designDay = new RateLimiter(props.designDaily, 86400);
        this.execDay = new RateLimiter(props.execDaily, 86400);
        this.slots = new Semaphore(props.maxConcurrent, true);
    }

    private static ApiException unavailable() { return new ApiException(503, "llm_unavailable", Messages.of("llm_unavailable")); }

    private static ApiException limited(String scope, String kind, long retry) {
        ApiException e = new ApiException(429, "rate_limited", "요청이 너무 많아요. " + Math.max(1, (retry + 59) / 60) + "분 뒤에 다시 시도해 주세요.");
        e.retryAfter = Math.max(1, retry);
        e.details = Map.of("scope", scope, "kind", kind, "retryAfterSec", Math.max(1, retry));
        return e;
    }

    /** 꺼짐이면 입력을 읽기 전에 503. */
    public void requireEnabled() { if (!props.enabled) throw unavailable(); }

    public boolean available() { return props.enabled && System.currentTimeMillis() >= unavailCooldownUntil; }
    public int queueLength() { synchronized (this) { return Math.max(0, inFlight - props.maxConcurrent); } }

    /** 요청 시작 전 검사. 통과하면 자리를 예약한 Ticket. 실패하면 ApiException(HTTP 상태 포함). */
    public synchronized Ticket admit(long userId) { return admit(userId, false); }

    /** proposal=true: 프로젝트 제안 생성(사용자당 하루 proposalDaily 회, 대화 한도와 별도 집계). 전역 일일 상한·동시 실행·선제 차단은 같이 쓴다. */
    public synchronized Ticket admit(long userId, boolean proposal) { return admit(userId, proposal ? Kind.PROPOSAL : Kind.CHAT); }

    /** EXEC: 실행 시작(일일·전역 상한을 쓴다). EXEC_CALL: 한 실행의 두 번째 이후 호출(일일 횟수를 더 쓰지 않는다, 동시·선제 차단·전역 총량은 그대로). */
    public enum Kind { CHAT, PROPOSAL, DESIGN, EXEC, EXEC_CALL }

    /** 설계 에이전트가 켜져 있어야 한다(스위치 둘 다). 꺼짐이면 입력을 읽기 전에 503(B-7). */
    public void requireExecEnabled() { requireEnabled(); if (!props.execEnabled) throw unavailable(); }

    public void requireDesignEnabled() { requireEnabled(); if (!props.designEnabled) throw unavailable(); }

    public synchronized Ticket admit(long userId, Kind kind) {
        boolean proposal = kind == Kind.PROPOSAL, design = kind == Kind.DESIGN, exec = kind == Kind.EXEC, execCall = kind == Kind.EXEC_CALL;
        long now = System.currentTimeMillis();
        if (!props.enabled) throw unavailable();
        if (now < unavailCooldownUntil) { ApiException e = unavailable(); e.retryAfter = (unavailCooldownUntil - now + 999) / 1000; throw e; }
        if (activeUsers.contains(userId)) {
            ApiException e = new ApiException(429, "rate_limited", "이전 요청이 끝난 뒤에 다시 보내 주세요.");
            e.retryAfter = 5; e.details = Map.of("scope", "user", "kind", "busy", "retryAfterSec", 5);
            throw e;
        }
        String k = String.valueOf(userId);
        if (exec) {
            try { execDay.check(k); } catch (ApiException e) { throw limited("user", "exec_day", e.retryAfter); }
        } else if (execCall) {
            // 일일 횟수는 시작 때 한 번만 쓴다
        } else if (design) {
            try { designDay.check(k); } catch (ApiException e) { throw limited("user", "design_day", e.retryAfter); }
        } else if (proposal) {
            try { proposalDay.check(k); } catch (ApiException e) { throw limited("user", "proposal_day", e.retryAfter); }
        } else {
            try { userRate.check(k); } catch (ApiException e) { throw limited("user", "burst", e.retryAfter); }
            try { userDay.check(k); } catch (ApiException e) { throw limited("user", "day", e.retryAfter); }
        }
        if (!LocalDate.now().equals(day)) { day = LocalDate.now(); globalToday = 0; }
        if (!LocalDate.now().equals(designDayOf)) { designDayOf = LocalDate.now(); designToday = 0; execToday = 0; }
        if (exec && execToday >= Math.min(props.execGlobalDaily, LlmProps.EXEC_GLOBAL_DAILY_MAX)) throw limited("global", "exec_day", 3600);
        if (design && designToday >= Math.min(props.designGlobalDaily, LlmProps.DESIGN_GLOBAL_DAILY_MAX)) throw limited("global", "design_day", 3600);
        if (globalToday >= Math.min(props.globalDaily, LlmProps.GLOBAL_DAILY_MAX)) throw limited("global", "day", 3600);
        if (inFlight >= props.maxConcurrent + props.queueMax) {
            ApiException e = new ApiException(503, "llm_busy", Messages.of("llm_busy"));
            e.retryAfter = 10; e.details = Map.of("retryAfterSec", 10);
            throw e;
        }
        if (now < quotaCooldownUntil) throw quota((quotaCooldownUntil - now + 999) / 1000);
        if (lastRateSeenMs > 0 && now - lastRateSeenMs < 30 * 60_000L) {
            if (last5 >= props.quotaBlock5h && reset5 > now / 1000) throw quota(retryFromReset(reset5, now));
            if (last7 >= props.quotaBlock7d && reset7 > now / 1000) throw quota(retryFromReset(reset7, now));
        }
        if (exec) { execDay.hit(k); execToday++; } else if (execCall) { /* 시작에서 이미 셈 */ } else if (design) { designDay.hit(k); designToday++; } else if (proposal) proposalDay.hit(k); else { userRate.hit(k); userDay.hit(k); }
        globalToday++;
        activeUsers.add(userId);
        inFlight++;
        return new Ticket(userId, Math.max(0, inFlight - props.maxConcurrent));
    }

    private static long retryFromReset(long resetEpochSec, long nowMs) { return Math.max(60, resetEpochSec - nowMs / 1000); }

    private static ApiException quota(long retry) {
        ApiException e = new ApiException(503, "llm_quota_exhausted", Messages.of("llm_quota_exhausted"));
        e.retryAfter = Math.max(1, retry); e.details = Map.of("retryAfterSec", Math.max(1, retry));
        return e;
    }

    /** 실행 자리(전역 동시 상한) 확보. 대기가 끝나지 않으면 false. */
    public boolean acquireSlot(Ticket t, java.util.function.IntConsumer onQueued) throws InterruptedException {
        if (slots.tryAcquire()) { t.slotHeld = true; return true; }
        if (onQueued != null) onQueued.accept(Math.max(1, t.position));
        if (slots.tryAcquire(props.queueWaitSec, TimeUnit.SECONDS)) { t.slotHeld = true; return true; }
        return false;
    }

    public void release(Ticket t) {
        synchronized (this) {
            if (t.released) return;
            t.released = true;
            inFlight--; activeUsers.remove(t.userId);
        }
        if (t.slotHeld) slots.release();
    }

    /** rate_limit_event 값을 기억해 다음 요청 전에 비교한다. status 가 allowed 가 아니면 쿨다운(단 allowed_warning 은 quotaWarningCooldown=false 일 때 쿨다운 없음, T-34). */
    public void noteRate(double five, double seven, long r5, long r7, String status) {
        last5 = five; last7 = seven; reset5 = r5; reset7 = r7; lastRateSeenMs = System.currentTimeMillis();
        if ("allowed".equals(status)) return;
        // 상태 문자열 원문만 남긴다(값 종류 확인용, 개인정보 없음). 길이·문자는 제한.
        String shown = status == null ? "null" : status.replaceAll("[^A-Za-z0-9_.-]", "?");
        if (shown.length() > 40) shown = shown.substring(0, 40);
        boolean warning = "allowed_warning".equals(status);
        if (warning && !props.quotaWarningCooldown) {
            org.slf4j.LoggerFactory.getLogger(LlmGate.class).info("llm rate status={} (경고: 쿨다운 없음, 사용률 임계값 검사만)", shown);
            return;
        }
        org.slf4j.LoggerFactory.getLogger(LlmGate.class).warn("llm rate status={} → 쿨다운 10분", shown);
        quotaCooldownUntil = System.currentTimeMillis() + 10 * 60_000L;
    }

    public void quotaCooldown() { quotaCooldownUntil = System.currentTimeMillis() + 10 * 60_000L; }
    /** init 격리 검사 실패 등: 5분간 모든 요청을 거절한다. */
    public void unavailableCooldown() { unavailCooldownUntil = System.currentTimeMillis() + 5 * 60_000L; }
    public synchronized void clearCooldownsForTest() { execToday = 0; quotaCooldownUntil = 0; unavailCooldownUntil = 0; last5 = last7 = -1; lastRateSeenMs = 0; }
}
