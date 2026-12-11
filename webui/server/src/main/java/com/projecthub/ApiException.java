package com.projecthub;

/** 오류 응답 { error: { code, message, details? } } 로 바뀌는 예외. */
public class ApiException extends RuntimeException {
    public final int status;
    public final String code;
    public final String field;
    public long retryAfter = 0;
    /** 추가 details(예: scope). field 와 함께 쓸 수 있다. */
    public java.util.Map<String, Object> details;

    public ApiException(int status, String code, String message, String field) {
        super(message);
        this.status = status;
        this.code = code;
        this.field = field;
    }

    public ApiException(int status, String code, String message) { this(status, code, message, null); }

    public static ApiException bad(String message) { return new ApiException(400, "validation_error", message, null); }
    public static ApiException bad(String message, String field) { return new ApiException(400, "validation_error", message, field); }
    public static ApiException notFound(String message) { return new ApiException(404, "not_found", message); }
}
