package com.projecthub;

/** T-44 시험용 자식 JVM 진입점: 리다이렉트된 stdout 으로 한글 줄과 홈 경로 줄을 낸다. LogMaskRestTest 가 바이트를 검사한다. */
public final class LogCharsetProbe {
    public static void main(String[] args) {
        MaskingPrintStream.install();
        System.out.println("한글 로그 줄: 서버 시작 경고 abc");
        System.out.println("경로 줄 " + System.getProperty("user.home") + "/x 끝");
        System.err.println("에러 한글 줄 " + System.getProperty("user.dir"));
    }
}
