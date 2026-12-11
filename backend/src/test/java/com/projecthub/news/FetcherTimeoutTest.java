package com.projecthub.news;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.net.ServerSocket;
import java.net.Socket;
import java.time.Duration;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** T-9: 본문을 보내다 멈추거나 아주 느리게 흘리는 서버에서도 수집이 제한 시간 안에 끝나는지 (로컬 가짜 서버, 외부 호출 없음). */
class FetcherTimeoutTest {
    /** 헤더(Content-Length 큼)만 보내고 본문 전에 멈추거나(dripMs=0) 한 바이트씩 흘리는 서버. */
    static ServerSocket serve(long dripMs) throws Exception {
        ServerSocket ss = new ServerSocket(0, 5, java.net.InetAddress.getLoopbackAddress());
        Thread t = new Thread(() -> {
            try (Socket s = ss.accept()) {
                s.getInputStream().read(new byte[4096]);
                var o = s.getOutputStream();
                o.write("HTTP/1.1 200 OK\r\nContent-Type: application/xml\r\nContent-Length: 1000000\r\n\r\n<rss>".getBytes());
                o.flush();
                for (int i = 0; i < 600; i++) {
                    if (dripMs == 0) Thread.sleep(1000); else { o.write('x'); o.flush(); Thread.sleep(dripMs); }
                }
            } catch (Exception ignored) { }
        }, "fake-feed");
        t.setDaemon(true); t.start();
        return ss;
    }

    FeedSource src(ServerSocket ss) { return new FeedSource("t", "테스트", "http://127.0.0.1:" + ss.getLocalPort() + "/rss", "기타", 15); }

    @Test @DisplayName("헤더만 보내고 본문이 멈추면 제한 시간(여기선 2초) 안에 timeout 으로 끝난다")
    void stalledBody() throws Exception {
        try (ServerSocket ss = serve(0)) {
            var f = new HttpFeedFetcher(Duration.ofSeconds(2), u -> true);
            var e = assertTimeoutPreemptively(Duration.ofSeconds(8), () -> assertThrows(FeedFetcher.FetchException.class, () -> f.fetch(src(ss), null, null)));
            assertEquals("timeout", e.code);
        }
    }

    @Test @DisplayName("한 바이트씩 아주 느리게 흘려도 전체 제한 시간에서 끊긴다")
    void drippingBody() throws Exception {
        try (ServerSocket ss = serve(500)) {
            var f = new HttpFeedFetcher(Duration.ofSeconds(2), u -> true);
            var e = assertTimeoutPreemptively(Duration.ofSeconds(8), () -> assertThrows(FeedFetcher.FetchException.class, () -> f.fetch(src(ss), null, null)));
            assertEquals("timeout", e.code);
        }
    }
}
