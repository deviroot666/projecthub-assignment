package com.projecthub;

import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/** 모든 오류를 { error: { code, message, details? } } 한 가지 형식으로 만든다. */
@RestControllerAdvice
public class ErrorHandler {
    private static final Logger log = LoggerFactory.getLogger(ErrorHandler.class);

    public static Map<String, Object> body(String code, String message, String field) {
        Map<String, Object> err = new LinkedHashMap<>();
        err.put("code", code);
        err.put("message", message);
        if (field != null) err.put("details", Map.of("field", field));
        return new LinkedHashMap<>(Map.of("error", err));
    }

    private static ResponseEntity<Map<String, Object>> of(int status, String code, String message) {
        return ResponseEntity.status(status).contentType(org.springframework.http.MediaType.APPLICATION_JSON).body(body(code, message, null));
    }

    @ExceptionHandler(ApiException.class)
    ResponseEntity<Map<String, Object>> api(ApiException e) {
        var b = ResponseEntity.status(e.status).contentType(org.springframework.http.MediaType.APPLICATION_JSON);
        if (e.retryAfter > 0) b = b.header("Retry-After", String.valueOf(e.retryAfter));
        var out = body(e.code, e.getMessage(), e.field);
        if (e.details != null) {
            @SuppressWarnings("unchecked") Map<String, Object> err = (Map<String, Object>) out.get("error");
            Map<String, Object> d = new LinkedHashMap<>();
            if (err.get("details") instanceof Map<?, ?> old) old.forEach((k, v) -> d.put(String.valueOf(k), v));
            d.putAll(e.details);
            err.put("details", d);
        }
        return b.body(out);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<Map<String, Object>> unreadable(HttpMessageNotReadableException e) {
        return of(400, "validation_error", "JSON 객체를 올바른 형식으로 보내주세요.");
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<Map<String, Object>> mediaType(HttpMediaTypeNotSupportedException e) {
        return of(415, "unsupported_media_type", "Content-Type은 application/json 이어야 해요.");
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<Map<String, Object>> method(HttpRequestMethodNotSupportedException e) {
        return of(405, "method_not_allowed", "지원하지 않는 메서드예요.");
    }

    @ExceptionHandler({ NoHandlerFoundException.class, NoResourceFoundException.class })
    ResponseEntity<Map<String, Object>> noHandler(Exception e) {
        return of(404, "not_found", "없는 API 경로예요.");
    }

    @ExceptionHandler(org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class)
    ResponseEntity<Map<String, Object>> badPath(Exception e) {
        return of(404, "not_found", "찾을 수 없어요.");
    }

    @ExceptionHandler(org.springframework.dao.DuplicateKeyException.class)
    ResponseEntity<Map<String, Object>> conflict(Exception e) {
        return of(409, "conflict", "동시에 바뀌었어요. 다시 시도해 주세요.");
    }

    /** 쿼리 문자열이 UTF-8 이 아닌 바이트를 담은 경우(Tomcat 디코딩 실패)는 서버 오류가 아니라 잘못된 요청이다. */
    @ExceptionHandler(org.apache.tomcat.util.http.InvalidParameterException.class)
    ResponseEntity<Map<String, Object>> badParameterEncoding(Exception e) {
        return of(400, "validation_error", "요청 파라미터를 UTF-8 로 읽을 수 없어요.");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<Map<String, Object>> other(Exception e) {
        log.error("server error", e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(body("internal_error", "서버 오류가 났어요.", null));
    }
}
