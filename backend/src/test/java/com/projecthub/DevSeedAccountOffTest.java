package com.projecthub;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

/** T-45: 스위치 기본값(꺼짐)이면 환경변수가 다 있어도 계정을 만들지 않는다. */
@SpringBootTest(properties = { "spring.datasource.url=jdbc:h2:mem:seedofftest;MODE=MariaDB;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "news.scheduler.enabled=false" })
class DevSeedAccountOffTest {
    @Autowired DevSeedAccount seed;
    @Autowired JdbcTemplate jdbc;

    @Test @DisplayName("스위치 기본값은 꺼짐: 환경변수 3개가 다 있어도 계정이 없다")
    void offByDefault() {
        var env = Map.of(DevSeedAccount.ENV_EMAIL, "seed.off@example.com", DevSeedAccount.ENV_PASSWORD, "seed-Pass-1234", DevSeedAccount.ENV_NAME, "꺼짐");
        assertEquals(DevSeedAccount.Result.OFF, seed.apply(env));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, "seed.off@example.com"));
    }
}
