package com.projecthub;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;

/**
 * System.out·System.err 로 Java 코드가 직접 찍는 줄(예: 처리 안 된 예외의 스택, 라이브러리의 printStackTrace)도 {@link LogMask}로 가린다(T-40).
 * 줄 단위로 모았다가 줄바꿈이 오면 가려서 원래 스트림에 쓴다. JVM 이 직접 stderr 에 쓰는 줄(네이티브 경고)은 여기를 거치지 않아 못 가린다.
 * logback 콘솔 출력은 이미 변환기가 가렸으므로 한 번 더 지나가도 결과가 같다(멱등).
 */
public final class MaskingPrintStream extends PrintStream {
    private static final int MAX_LINE = 64 * 1024;
    private final PrintStream target;
    private final Charset cs;
    private final ByteArrayOutputStream line = new ByteArrayOutputStream();

    private MaskingPrintStream(PrintStream target, Charset cs) {
        super(new ByteArrayOutputStream(), true, cs);   // 실제 쓰기는 write 재정의가 한다
        this.target = target;
        this.cs = cs;
    }

    /** System.out·System.err 를 가리는 스트림으로 바꾼다. 서버 main 에서 한 번만 부른다. */
    public static void install() {
        if (!(System.out instanceof MaskingPrintStream)) System.setOut(new MaskingPrintStream(System.out, charset("stdout.encoding")));
        if (!(System.err instanceof MaskingPrintStream)) System.setErr(new MaskingPrintStream(System.err, charset("stderr.encoding")));
    }

    private static Charset charset(String key) {
        for (String k : new String[] { key, "native.encoding" }) {
            String v = System.getProperty(k);
            if (v != null) { try { return Charset.forName(v); } catch (RuntimeException ignored) { /* 다음 후보 */ } }
        }
        return Charset.defaultCharset();
    }

    /** 시험용: 대상 스트림과 문자셋을 직접 준다. */
    static MaskingPrintStream wrap(PrintStream target, Charset cs) { return new MaskingPrintStream(target, cs); }

    @Override public synchronized void write(int b) {
        line.write(b);
        if (b == '\n' || line.size() >= MAX_LINE) emit();
    }

    @Override public synchronized void write(byte[] buf, int off, int len) {
        for (int i = off; i < off + len; i++) write(buf[i]);
    }

    @Override public void write(byte[] buf) { write(buf, 0, buf.length); }

    /**
     * 한 줄을 가려서 내보낸다. 들어온 바이트의 문자셋은 logback(CONSOLE_LOG_CHARSET)·Gradle(bootRun 이 자식 JVM 에 file.encoding=UTF-8 을 줌)·JVM 기본값에 따라
     * 달라서 추정이 틀리면 한글이 깨진다(T-44). 그래서 UTF-8 로 엄격히 디코딩해 보고, 안 되면 콘솔 문자셋(cs), 그것도 안 되면 ISO-8859-1(바이트 그대로)로 읽고,
     * 읽은 문자셋 그대로 다시 인코딩한다. 어느 경우에도 가릴 것이 없으면 바이트가 그대로 나간다.
     */
    private void emit() {
        byte[] raw = line.toByteArray();
        line.reset();
        Charset used = StandardCharsets.UTF_8;
        String s = strict(raw, used);
        if (s == null) { used = cs; s = strict(raw, used); }
        if (s == null) { used = StandardCharsets.ISO_8859_1; s = new String(raw, used); }
        byte[] out = LogMask.apply(s).getBytes(used);
        target.write(out, 0, out.length);
        target.flush();
    }

    private static String strict(byte[] raw, Charset c) {
        try {
            return c.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(raw)).toString();
        } catch (CharacterCodingException e) { return null; }
    }

    /** 줄바꿈 없이 남은 조각도 flush 때는 내보낸다(경로가 조각 사이에 걸릴 수 있는 드문 경우는 한계). */
    @Override public synchronized void flush() {
        if (line.size() > 0 && target != null) emit();
        if (target != null) target.flush();
    }

    @Override public synchronized void close() { flush(); }
}
