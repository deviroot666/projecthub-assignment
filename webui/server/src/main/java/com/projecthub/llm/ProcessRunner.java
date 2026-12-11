package com.projecthub.llm;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import jakarta.annotation.PreDestroy;

import org.springframework.stereotype.Component;

/**
 * claude 프로세스 실행·감시. 셸 없이 ProcessBuilder 로 직접 실행하고, 환경은 비운 뒤 허용 목록만 넣는다.
 * stdout 은 바이트 단위로 읽어 한 줄 maxLine, 전체 maxTotal 을 넘기면 중단하고, stderr 는 8KB 까지만 별도 스레드가 비운다.
 */
@Component
public class ProcessRunner {
    public enum Kind { LINE, EOF, LINE_TOO_LONG, TOTAL_TOO_LONG }
    public record Item(Kind kind, String text) {}

    private final Set<Run> active = ConcurrentHashMap.newKeySet();

    public Run start(List<String> command, Map<String, String> env, Path workDir, String stdin, int maxLine, int maxTotal) throws IOException {
        ProcessBuilder pb = new ProcessBuilder(command);
        pb.environment().clear();
        pb.environment().putAll(env);
        pb.directory(workDir.toFile());
        Process p = pb.start();
        Run r = new Run(p, maxLine, maxTotal);
        active.add(r);
        r.begin(stdin);
        return r;
    }

    public int activeCount() { return (int) active.stream().filter(Run::alive).count(); }

    /** 서버 종료 시 남은 자식 프로세스를 모두 정리한다. */
    @PreDestroy
    public void shutdownAll() { for (Run r : List.copyOf(active)) r.kill(); }

    public final class Run implements AutoCloseable {
        private final Process process;
        private final int maxLine, maxTotal;
        private final BlockingQueue<Item> queue = new LinkedBlockingQueue<>(1024);
        private final StringBuilder stderr = new StringBuilder();
        private volatile boolean closed;
        public final long startedAtMs = System.currentTimeMillis();

        Run(Process p, int maxLine, int maxTotal) { this.process = p; this.maxLine = maxLine; this.maxTotal = maxTotal; }

        void begin(String stdin) {
            Thread w = new Thread(() -> {
                try (OutputStream o = process.getOutputStream()) { o.write(stdin.getBytes(StandardCharsets.UTF_8)); } catch (IOException ignored) { }
            }, "llm-stdin");
            w.setDaemon(true); w.start();
            Thread out = new Thread(this::readStdout, "llm-stdout"); out.setDaemon(true); out.start();
            Thread err = new Thread(this::readStderr, "llm-stderr"); err.setDaemon(true); err.start();
        }

        private void put(Item i) throws InterruptedException {
            while (!closed) if (queue.offer(i, 200, TimeUnit.MILLISECONDS)) return;
        }

        private void readStdout() {
            byte[] buf = new byte[8192];
            java.io.ByteArrayOutputStream line = new java.io.ByteArrayOutputStream();
            long total = 0;
            try (InputStream in = process.getInputStream()) {
                int n;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > maxTotal) { put(new Item(Kind.TOTAL_TOO_LONG, "")); kill(); return; }
                    for (int i = 0; i < n; i++) {
                        if (buf[i] == '\n') {
                            put(new Item(Kind.LINE, line.toString(StandardCharsets.UTF_8)));
                            line.reset();
                        } else {
                            line.write(buf[i]);
                            if (line.size() > maxLine) { put(new Item(Kind.LINE_TOO_LONG, "")); kill(); return; }
                        }
                    }
                }
                if (line.size() > 0) put(new Item(Kind.LINE, line.toString(StandardCharsets.UTF_8)));
                put(new Item(Kind.EOF, ""));
            } catch (IOException | InterruptedException e) {
                try { put(new Item(Kind.EOF, "")); } catch (InterruptedException ignored) { }
            }
        }

        private void readStderr() {
            byte[] buf = new byte[1024];
            try (InputStream in = process.getErrorStream()) {
                int n;
                while ((n = in.read(buf)) > 0) {
                    synchronized (stderr) { if (stderr.length() < 8192) stderr.append(new String(buf, 0, n, StandardCharsets.UTF_8)); }
                }
            } catch (IOException ignored) { }
        }

        /** 다음 항목. 시간 안에 없으면 null. */
        public Item next(long timeoutMs) throws InterruptedException { return queue.poll(Math.max(1, timeoutMs), TimeUnit.MILLISECONDS); }

        public boolean alive() { return process.isAlive(); }
        public long pid() { return process.pid(); }
        public String stderrTail() { synchronized (stderr) { return stderr.length() > 2000 ? stderr.substring(0, 2000) : stderr.toString(); } }

        /** 종료 코드(끝나지 않았으면 -1). */
        public int exitCode(long waitMs) {
            try { if (process.waitFor(waitMs, TimeUnit.MILLISECONDS)) return process.exitValue(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            return -1;
        }

        /** 자손 프로세스를 먼저, 그다음 본체를 강제 종료한다. */
        public void kill() {
            ProcessHandle h = process.toHandle();
            List<ProcessHandle> kids = new ArrayList<>(h.descendants().toList());
            for (ProcessHandle k : kids) k.destroyForcibly();
            process.destroyForcibly();
        }

        @Override public void close() {
            closed = true;
            if (process.isAlive()) kill();
            active.remove(this);
        }
    }
}
