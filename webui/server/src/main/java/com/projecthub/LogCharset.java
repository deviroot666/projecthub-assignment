package com.projecthub;

/**
 * 표준 출력이 터미널이 아니라 파일·파이프로 리다이렉트된 경우(server.log 등) 콘솔 로그 문자셋을 UTF-8 로 정한다(T-44).
 * Windows + JDK 17 은 기본 문자셋이 MS949 라 리다이렉트한 로그를 UTF-8 로 열면 한글이 깨져 보인다. 사용자가 logging.charset.console 을
 * 직접 줬으면(시스템 속성·환경 변수) 건드리지 않고, 터미널에 직접 찍을 때는 기본값(터미널 코드 페이지)을 그대로 둔다.
 */
public final class LogCharset {
    private LogCharset() {}

    public static final String KEY = "logging.charset.console";

    /** @return 속성을 새로 정했으면 true */
    public static boolean init() { return init(System.getProperties(), System.getenv("LOGGING_CHARSET_CONSOLE"), System.console() != null); }

    static boolean init(java.util.Properties props, String env, boolean hasConsole) {
        if (hasConsole || props.getProperty(KEY) != null || (env != null && !env.isBlank())) return false;
        props.setProperty(KEY, "UTF-8");
        return true;
    }
}
