package com.projecthub.llm;

import static java.nio.charset.StandardCharsets.UTF_8;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** 실제 HTTP(임시 포트) 시험용 작은 클라이언트: 쿠키 유지, JSON·SSE 읽기. */
class HttpKit {
    static final JsonMapper J = JsonMapper.builder().build();
    final HttpClient http = HttpClient.newBuilder().cookieHandler(new CookieManager()).build();
    final String base;

    HttpKit(int port) { base = "http://127.0.0.1:" + port; }

    record Resp(int status, String body, HttpResponse<?> raw) {
        JsonNode json() { return J.readTree(body); }
        String header(String n) { return raw.headers().firstValue(n).orElse(null); }
    }

    Resp send(String method, String path, String body, String accept) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(base + path));
        if (accept != null) b.header("Accept", accept);
        if (body != null) b.header("Content-Type", "application/json");
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body, UTF_8));
        HttpResponse<byte[]> r = http.send(b.build(), HttpResponse.BodyHandlers.ofByteArray());
        return new Resp(r.statusCode(), new String(r.body(), UTF_8), r);
    }

    /** 추가 헤더를 붙인 GET(Sec-Fetch-* 시험용). */
    Resp getWith(String path, String... headerPairs) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(base + path)).header("Accept", "text/html");
        for (int i = 0; i + 1 < headerPairs.length; i += 2) b.header(headerPairs[i], headerPairs[i + 1]);
        HttpResponse<byte[]> r = http.send(b.GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        return new Resp(r.statusCode(), new String(r.body(), UTF_8), r);
    }

    Resp get(String p) throws Exception { return send("GET", p, null, "application/json"); }
    Resp post(String p, String body) throws Exception { return send("POST", p, body, "application/json"); }
    Resp delete(String p) throws Exception { return send("DELETE", p, null, "application/json"); }

    Resp login(String email, String pw) throws Exception {
        post("/api/auth/signup", "{\"email\":\"" + email + "\",\"password\":\"" + pw + "\"}");
        return post("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"" + pw + "\"}");
    }

    long firstProject() throws Exception { return get("/api/projects").json().at("/projects/0/id").asLong(); }

    record Event(String name, List<String> dataLines) {
        JsonNode data() { return J.readTree(dataLines.get(0)); }
    }

    /** SSE 스트림을 열고 (본문 InputStream, 응답)을 돌려준다. */
    HttpResponse<InputStream> openStream(String path, String body) throws Exception {
        HttpRequest r = HttpRequest.newBuilder(URI.create(base + path)).header("Accept", "text/event-stream").header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body, UTF_8)).build();
        return http.send(r, HttpResponse.BodyHandlers.ofInputStream());
    }

    /** 스트림을 끝까지 읽어 이벤트 목록으로 만든다. ': ping' 같은 주석 줄은 건너뛴다. */
    static List<Event> readAll(InputStream in) throws IOException {
        List<Event> out = new ArrayList<>();
        BufferedReader r = new BufferedReader(new InputStreamReader(in, UTF_8));
        String name = null; List<String> data = new ArrayList<>(); String line;
        while ((line = r.readLine()) != null) {
            if (line.isEmpty()) { if (name != null || !data.isEmpty()) out.add(new Event(name, data)); name = null; data = new ArrayList<>(); }
            else if (line.startsWith(":")) continue;
            else if (line.startsWith("event:")) name = line.substring(6).trim();
            else if (line.startsWith("data:")) data.add(line.substring(5).trim());
        }
        if (name != null) out.add(new Event(name, data));
        return out;
    }

    /** 첫 이벤트 하나만 읽는다(끊기 시험용). */
    static Event readOne(BufferedReader r, String wantName) throws IOException {
        String name = null; List<String> data = new ArrayList<>(); String line;
        while ((line = r.readLine()) != null) {
            if (line.isEmpty()) { if (name != null && (wantName == null || wantName.equals(name))) return new Event(name, data); name = null; data = new ArrayList<>(); }
            else if (line.startsWith("event:")) name = line.substring(6).trim();
            else if (line.startsWith("data:")) data.add(line.substring(5).trim());
        }
        return null;
    }

    /** 원시 소켓으로 임의의 Host 헤더를 보낸다(HttpClient 는 Host 를 못 바꿈). 상태 줄과 본문을 돌려준다. */
    static String rawRequest(int port, String requestLine, String host, String extraHeaders, String body) throws IOException {
        try (var s = new java.net.Socket("127.0.0.1", port)) {
            s.setSoTimeout(5000);
            byte[] b = body == null ? new byte[0] : body.getBytes(UTF_8);
            String req = requestLine + " HTTP/1.1\r\nHost: " + host + "\r\nConnection: close\r\n" + extraHeaders
                    + (body == null ? "" : "Content-Type: application/json\r\nContent-Length: " + b.length + "\r\n") + "\r\n";
            s.getOutputStream().write(req.getBytes(UTF_8));
            if (body != null) s.getOutputStream().write(b);
            s.getOutputStream().flush();
            return new String(s.getInputStream().readAllBytes(), UTF_8);
        }
    }
}
