package com.projecthub;

import ch.qos.logback.classic.pattern.MessageConverter;
import ch.qos.logback.classic.pattern.ThrowableProxyConverter;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.IThrowableProxy;
import ch.qos.logback.core.CoreConstants;

/** logback 변환기: 로그 메시지·예외 출력을 {@link LogMask}로 가린다(logback-spring.xml 에서 등록). */
public final class LogMaskConverters {
    private LogMaskConverters() {}

    public static final class Message extends MessageConverter {
        @Override public String convert(ILoggingEvent event) { return LogMask.apply(super.convert(event)); }
    }

    /** Spring 기본 %wEx(앞뒤 줄바꿈)와 같은 모양에 마스킹만 더한다. */
    public static final class Throwable extends ThrowableProxyConverter {
        @Override protected String throwableProxyToString(IThrowableProxy tp) {
            return CoreConstants.LINE_SEPARATOR + LogMask.apply(super.throwableProxyToString(tp)) + CoreConstants.LINE_SEPARATOR;
        }
    }
}
