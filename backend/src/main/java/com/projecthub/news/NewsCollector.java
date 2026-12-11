package com.projecthub.news;

import java.security.MessageDigest;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.projecthub.ApiException;

/** 수집 실행: 소스별 주기·백오프를 지키며 한 번에 하나씩, 요청 사이에 간격을 둔다. 로그에는 건수와 실패 사유만 남긴다. */
@Component
public class NewsCollector {
    private static final Logger log = LoggerFactory.getLogger(NewsCollector.class);

    /** 한 소스의 수집 결과 (테스트·로그용) */
    public record Outcome(String sourceId, String result, int seen, int added) {}

    private final FeedFetcher fetcher;
    private final NewsService news;
    private final long requestGapMs;
    private final long manualMinIntervalSeconds;
    private final int retentionDays;
    private final AtomicBoolean running = new AtomicBoolean(false);
    private volatile long runStartedMs;
    static final long STUCK_MS = 10 * 60_000L;
    private final ExecutorService manual = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "news-manual"); t.setDaemon(true); return t; });
    private final Map<String, Long> jitterMs = new ConcurrentHashMap<>();
    private volatile OffsetDateTime lastManual;
    private volatile OffsetDateTime lastPurge;

    public NewsCollector(FeedFetcher fetcher, NewsService news,
                         @Value("${news.request-gap-ms:1000}") long requestGapMs,
                         @Value("${news.manual-min-interval-seconds:300}") long manualMinIntervalSeconds,
                         @Value("${news.retention-days:14}") int retentionDays) {
        this.fetcher = fetcher;
        this.news = news;
        this.requestGapMs = requestGapMs;
        this.manualMinIntervalSeconds = manualMinIntervalSeconds;
        this.retentionDays = retentionDays;
    }

    /** 실패 횟수에 따른 대기: 1~2회는 정상 주기, 3회부터 주기×2^(n-2), 최대 120분. */
    static Duration delayFor(FeedSource s, int failCount) {
        long base = s.intervalMinutes();
        if (failCount >= 3) base = Math.min(120, base * (1L << Math.min(failCount - 2, 10)));
        return Duration.ofMinutes(base);
    }

    boolean due(FeedSource s, OffsetDateTime now) {
        NewsService.Status st = news.status(s.id());
        if (st.lastTryAt() == null) return true;
        String jk = s.id() + ":" + st.lastTryAt();
        jitterMs.keySet().removeIf(k -> k.startsWith(s.id() + ":") && !k.equals(jk));
        long jitter = jitterMs.computeIfAbsent(jk, k -> ThreadLocalRandom.current().nextLong(-120_000, 120_001));
        return !OffsetDateTime.parse(st.lastTryAt()).plus(delayFor(s, st.failCount())).plusNanos(jitter * 1_000_000).isAfter(now);
    }

    /** 주기가 된 소스만 수집 (스케줄러가 1분마다 부른다). */
    public List<Outcome> runDue(OffsetDateTime now) { return run(now, false); }

    private List<Outcome> run(OffsetDateTime now, boolean force) {
        if (!running.compareAndSet(false, true)) {
            // 방어: 10분 넘게 끝나지 않은 실행은 멈춘 것으로 보고 플래그를 되돌려 새 실행이 영구히 막히지 않게 한다.
            if (System.currentTimeMillis() - runStartedMs < STUCK_MS) return List.of();
            log.warn("news collector run stuck > {} min; resetting running flag", STUCK_MS / 60_000);
        }
        runStartedMs = System.currentTimeMillis();
        try {
            List<Outcome> out = new java.util.ArrayList<>();
            boolean first = true;
            for (FeedSource s : FeedSource.ALL) {
                if (!force && !due(s, now)) continue;
                if (!first && requestGapMs > 0) sleep(requestGapMs);   // 요청 사이 간격
                first = false;
                out.add(collect(s, now));
            }
            maybePurge(now);
            return out;
        } finally { running.set(false); }
    }

    private static void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }

    /** 소스 하나를 수집한다. 실패해도 예외를 밖으로 던지지 않고 상태에 기록한다(다른 소스에 영향 없음). */
    public Outcome collect(FeedSource s, OffsetDateTime now) {
        NewsService.Status st = news.status(s.id());
        String nowS = NewsService.fmt(now);
        try {
            FeedFetcher.Result r = fetcher.fetch(s, st.etag(), st.lastModified());
            if (r.notModified()) {
                news.save(new NewsService.Status(s.id(), nowS, nowS, 0, null, st.etag(), st.lastModified(), st.bodyHash()));
                log.info("news {} 304", s.id());
                return new Outcome(s.id(), "not_modified", 0, 0);
            }
            String hash = sha256(r.body());
            if (hash.equals(st.bodyHash())) {      // 내용이 그대로면 파싱·저장을 건너뜀
                news.save(new NewsService.Status(s.id(), nowS, nowS, 0, null, r.etag(), r.lastModified(), hash));
                log.info("news {} unchanged", s.id());
                return new Outcome(s.id(), "unchanged", 0, 0);
            }
            List<NewsText.Item> items;
            try { items = NewsText.parseRss(r.body(), now); } catch (Exception | StackOverflowError e) { throw new FeedFetcher.FetchException("parse_error"); }
            int before = items.size();
            items = items.stream().filter(it -> FeedSource.linkAllowed(s.id(), it.link())).toList();   // A-3: 소스 도메인 밖 링크 항목은 제외
            if (items.size() < before) log.warn("news {} 링크 호스트 불일치 {}건 제외 (전체 {}건)", s.id(), before - items.size(), before);
            NewsService.Ingest ing = news.ingest(s, items, now);
            news.save(new NewsService.Status(s.id(), nowS, nowS, 0, null, r.etag(), r.lastModified(), hash));
            log.info("news {} ok seen={} new={}", s.id(), ing.seen(), ing.added());
            return new Outcome(s.id(), "ok", ing.seen(), ing.added());
        } catch (FeedFetcher.FetchException e) {
            news.save(new NewsService.Status(s.id(), st.lastOkAt(), nowS, st.failCount() + 1, e.code, st.etag(), st.lastModified(), st.bodyHash()));
            log.warn("news {} fail {} (count {})", s.id(), e.code, st.failCount() + 1);
            return new Outcome(s.id(), e.code, 0, 0);
        } catch (RuntimeException e) {
            news.save(new NewsService.Status(s.id(), st.lastOkAt(), nowS, st.failCount() + 1, "internal_error", st.etag(), st.lastModified(), st.bodyHash()));
            log.warn("news {} fail internal_error ({})", s.id(), e.getClass().getSimpleName());
            return new Outcome(s.id(), "internal_error", 0, 0);
        }
    }

    private void maybePurge(OffsetDateTime now) {
        if (lastPurge != null && lastPurge.isAfter(now.minusHours(24))) return;
        int n = news.purge(now, retentionDays);
        lastPurge = now;
        if (n > 0) log.info("news purge removed={}", n);
    }

    private static String sha256(byte[] b) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(b)); } catch (Exception e) { throw new IllegalStateException(e); }
    }

    /**
     * 수동 새로고침 요청. 모든 소스를 한 번 수집(백그라운드). 서버 전체에서 최소 간격 manualMinIntervalSeconds,
     * 이미 수집 중이면 409. 반환값은 다음 허용 시각까지 남은 초가 아니라 시작 여부만.
     */
    public synchronized void requestManualRefresh(OffsetDateTime now) {
        if (lastManual != null && lastManual.plusSeconds(manualMinIntervalSeconds).isAfter(now)) {
            ApiException e = new ApiException(429, "rate_limited", "방금 새로고침했어요. 잠시 후 다시 해주세요.");
            e.retryAfter = Math.max(1, Duration.between(now, lastManual.plusSeconds(manualMinIntervalSeconds)).toSeconds());
            throw e;
        }
        if (running.get()) throw new ApiException(409, "refresh_running", "지금 수집 중이에요.");
        lastManual = now;
        manual.submit(() -> {
            try { run(OffsetDateTime.now(), true); } catch (RuntimeException e) { log.warn("news manual refresh failed {}", e.getClass().getSimpleName()); }
        });
    }
}
