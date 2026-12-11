package com.projecthub;

import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.rolling.RollingFileAppender;

/**
 * logging.file.name(또는 logging.file.path)을 줘서 LOG_FILE 이 정해졌을 때만 파일에 쓰는 롤링 파일 appender(T-40).
 * 파일이 정해지지 않았으면 아무것도 하지 않는다(기본은 콘솔만, logback-spring.xml 이 항상 참조해도 파일이 생기지 않는다).
 * 파일 줄의 모양은 Spring 기본 FILE_LOG_PATTERN 이고 메시지·예외 변환기가 같은 마스킹을 하므로 파일에도 경로·계정명이 안 남는다.
 */
public class OptionalFileAppender extends RollingFileAppender<ILoggingEvent> {
    private boolean disabled;

    @Override public void start() {
        String f = rawFileProperty();
        if (f == null || f.isBlank() || f.contains("${")) { disabled = true; started = true; return; }
        super.start();
    }

    @Override public void stop() { if (!disabled) super.stop(); else started = false; }

    /** 꺼진 상태에서는 부모의 doAppend(start 에서 만드는 재진입 방지 객체가 필요)를 부르지 않는다. */
    @Override public void doAppend(ILoggingEvent event) { if (!disabled) super.doAppend(event); }

    @Override protected void subAppend(ILoggingEvent event) { if (!disabled) super.subAppend(event); }
}
