package com.projecthub;

import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** 테스트 전용: 보호 표시 없이 새 /api 경로를 추가해도 기본으로 로그인이 필요한지 확인하려고 둔다. */
@RestController
class ZzTestController {
    @GetMapping("/api/zz-test")
    Map<String, Object> zz() { return Map.of("ok", true); }
}
