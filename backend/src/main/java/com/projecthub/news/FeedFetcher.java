package com.projecthub.news;

/** RSS 를 가져오는 부분. 테스트에서는 고정 XML 을 돌려주는 구현으로 바꾼다. */
public interface FeedFetcher {
    record Result(boolean notModified, byte[] body, String etag, String lastModified) {}

    /** 실패하면 FetchException(code) — code 는 http_503, timeout, blocked_host 같은 짧은 문자열. */
    Result fetch(FeedSource source, String etag, String lastModified) throws FetchException;

    class FetchException extends Exception {
        public final String code;
        public FetchException(String code) { super(code); this.code = code; }
    }
}
