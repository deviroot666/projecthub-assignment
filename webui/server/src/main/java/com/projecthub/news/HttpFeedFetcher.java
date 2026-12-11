package com.projecthub.news;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Predicate;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** 실제 HTTP 수집. 리다이렉트는 직접 따라가며 매번 허용 목록을 검사한다. */
@Component
public class HttpFeedFetcher implements FeedFetcher {
    static final String UA = "ProjectHubNewsBot/0.1";
    static final int MAX_BYTES = 2 * 1024 * 1024;
    static final int MAX_HOPS = 3;
    static final Duration TOTAL = Duration.ofSeconds(25);

    /**
     * 본문 읽기 워치독. HttpRequest.timeout 은 응답 헤더까지만 적용되고 ofInputStream 본문 읽기에는 걸리지 않아,
     * in.read() 가 영원히 막힐 수 있다. 전체 제한 시간이 되면 이 스레드가 스트림을 닫아 read() 를 IOException 으로 깨운다.
     */
    private static final ScheduledExecutorService WATCHDOG = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "news-fetch-watchdog");
        t.setDaemon(true);
        return t;
    });

    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();
    private final Duration total;
    private final Predicate<URI> allow;

    @Autowired
    public HttpFeedFetcher() { this(TOTAL, FeedSource::allowed); }

    /** 시험용: 전체 시간 제한과 허용 검사를 바꿔 로컬 가짜 서버로 시험한다. */
    HttpFeedFetcher(Duration total, Predicate<URI> allow) { this.total = total; this.allow = allow; }

    @Override
    public Result fetch(FeedSource s, String etag, String lastModified) throws FetchException {
        long deadline = System.nanoTime() + total.toNanos();
        URI uri = URI.create(s.url());
        for (int hop = 0; hop <= MAX_HOPS; hop++) {
            if (!allow.test(uri)) throw new FetchException("blocked_host");
            long left = deadline - System.nanoTime();
            if (left <= 0) throw new FetchException("timeout");
            HttpRequest.Builder b = HttpRequest.newBuilder(uri).timeout(Duration.ofNanos(Math.min(left, Duration.ofSeconds(20).toNanos()))).GET()
                    .header("User-Agent", UA).header("Accept", "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5");
            if (hop == 0) {
                if (etag != null) b.header("If-None-Match", etag);
                if (lastModified != null) b.header("If-Modified-Since", lastModified);
            }
            AtomicBoolean timedOut = new AtomicBoolean(false);
            ScheduledFuture<?> guard = null;
            try {
                HttpResponse<InputStream> r = client.send(b.build(), HttpResponse.BodyHandlers.ofInputStream());
                InputStream body = r.body();
                guard = WATCHDOG.schedule(() -> {
                    timedOut.set(true);
                    try { body.close(); } catch (IOException ignored) { }
                }, Math.max(1, deadline - System.nanoTime()), TimeUnit.NANOSECONDS);
                try (InputStream in = body) {
                    int sc = r.statusCode();
                    if (sc == 304) return new Result(true, null, etag, lastModified);
                    if (sc == 301 || sc == 302 || sc == 303 || sc == 307 || sc == 308) {
                        String loc = r.headers().firstValue("Location").orElse(null);
                        if (loc == null) throw new FetchException("redirect_no_location");
                        uri = uri.resolve(loc);
                        continue;
                    }
                    if (sc != 200) throw new FetchException("http_" + sc);
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        if (out.size() > MAX_BYTES) throw new FetchException("too_large");
                        if (System.nanoTime() > deadline) throw new FetchException("timeout");
                    }
                    if (timedOut.get()) throw new FetchException("timeout");
                    return new Result(false, out.toByteArray(), r.headers().firstValue("ETag").orElse(null),
                            r.headers().firstValue("Last-Modified").orElse(null));
                }
            } catch (HttpTimeoutException e) {
                throw new FetchException("timeout");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new FetchException("interrupted");
            } catch (IOException e) {
                throw new FetchException(timedOut.get() ? "timeout" : "network_error");
            } finally {
                if (guard != null) guard.cancel(false);
            }
        }
        throw new FetchException("too_many_redirects");
    }
}
