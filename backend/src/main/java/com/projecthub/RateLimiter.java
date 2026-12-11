package com.projecthub;

import java.util.HashMap;
import java.util.Map;

/** 메모리 시도 횟수 제한 (로컬 데모용, 재시작하면 초기화). */
public class RateLimiter {
    private final int max;
    private final long windowMs;
    private final Map<String, long[]> hits = new HashMap<>(); // key -> {count, resetAtMs}

    public RateLimiter(int max, long windowSeconds) {
        this.max = max;
        this.windowMs = windowSeconds * 1000;
    }

    private long[] get(String key) {
        long now = System.currentTimeMillis();
        long[] h = hits.get(key);
        if (h == null || h[1] <= now) {
            if (hits.size() > 10_000) hits.values().removeIf(v -> v[1] <= now);
            h = new long[] { 0, now + windowMs };
            hits.put(key, h);
        }
        return h;
    }

    /** 한도 초과면 429 예외. 횟수는 올리지 않는다. */
    public synchronized void check(String key) {
        long[] h = get(key);
        if (h[0] >= max) {
            ApiException e = new ApiException(429, "rate_limited", "시도가 너무 많아요. 잠시 후 다시 해주세요.");
            e.retryAfter = Math.max(1, (h[1] - System.currentTimeMillis() + 999) / 1000);
            throw e;
        }
    }

    public synchronized void hit(String key) { get(key)[0]++; }

    public synchronized void clear(String key) { hits.remove(key); }
}
