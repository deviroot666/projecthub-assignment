package com.projecthub;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import com.projecthub.llm.OutputGuard;

/**
 * 로컬 개발용 로그인 계정 자동 생성(T-45, 사용자 요청). **기본 꺼짐**(app.dev-seed-account=true 일 때만).
 * 이메일·비밀번호·표시 이름은 코드·application.properties·저장소 파일에 두지 않고 프로세스 환경변수에서만 받는다
 * (APP_SEED_EMAIL·APP_SEED_PASSWORD·APP_SEED_NAME). 하나라도 비면 만들지 않고 비어 있는 변수 이름만 로그에 남긴다.
 * 기존 가입과 같은 검증(V.email·V.password·V.str, 예약 도메인 거부)과 같은 BCrypt 저장(HubService.signup)을 쓴다 — 규칙을 우회하지 않는다.
 * 같은 이메일이 이미 있으면 아무것도 바꾸지 않는다(INSERT 만 있고 UPDATE 없음 → 비밀번호 덮어쓰기 없음).
 * 서버가 loopback(127.0.0.1·localhost·::1)에만 바인딩된 경우에만 동작한다. app.dev-admin(로그인 없는 관리자 모드)과는 별개이며 그것을 켜지 않는다.
 * 만들어지는 계정은 일반 사용자 계정이다(서버에 별도 권한 체계가 없고, is_system 행은 dev-admin 전용이라 쓰지 않는다).
 * 로그에는 비밀번호·해시를 찍지 않고 이메일은 OutputGuard.mask 를 거친다.
 */
@Component
public class DevSeedAccount {
    private static final Logger log = LoggerFactory.getLogger(DevSeedAccount.class);
    public static final String PROP = "app.dev-seed-account";
    public static final String ENV_EMAIL = "APP_SEED_EMAIL", ENV_PASSWORD = "APP_SEED_PASSWORD", ENV_NAME = "APP_SEED_NAME";
    private static final Set<String> LOOPBACK = Set.of("127.0.0.1", "localhost", "::1", "[::1]");

    private final HubService hub;
    private final Environment env;
    private final boolean enabled;

    public DevSeedAccount(HubService hub, Environment env, @Value("${" + PROP + ":false}") boolean enabled) {
        this.hub = hub; this.env = env; this.enabled = enabled;
    }

    /** 기동이 끝난 뒤(스키마 준비 후) 한 번. 환경변수는 System.getenv 에서만 읽는다. */
    @EventListener(ApplicationReadyEvent.class)
    void onReady() { apply(System.getenv()); }

    public enum Result { OFF, NOT_LOOPBACK, MISSING, INVALID, EXISTS, CREATED }

    /** 시험에서 환경변수 맵을 직접 줄 수 있게 분리했다. 값은 어디에도 남기지 않는다. */
    Result apply(Map<String, String> processEnv) {
        if (!enabled) return Result.OFF;
        String addr = env.getProperty("server.address", "");
        if (!LOOPBACK.contains(addr.strip().toLowerCase())) {
            log.warn("{}=true 이지만 서버 주소(server.address)가 loopback 이 아니라서 로그인 계정을 만들지 않아요.", PROP);
            return Result.NOT_LOOPBACK;
        }
        String email = processEnv.get(ENV_EMAIL), pw = processEnv.get(ENV_PASSWORD), name = processEnv.get(ENV_NAME);
        List<String> empty = new ArrayList<>();
        if (email == null || email.isBlank()) empty.add(ENV_EMAIL);
        if (pw == null || pw.isEmpty()) empty.add(ENV_PASSWORD);
        if (name == null || name.isBlank()) empty.add(ENV_NAME);
        if (!empty.isEmpty()) {
            log.warn("{}=true 이지만 환경변수 {} 가 비어 있어서 로그인 계정을 만들지 않아요.", PROP, empty);
            return Result.MISSING;
        }
        String e, p, n;
        try {
            e = V.email(email);
            p = V.password(pw);
            n = V.str(name, "name", 1, 40, true);
            if (DevAdmin.reservedEmail(e)) throw ApiException.bad("email: 예약된 도메인이라 쓸 수 없어요.", "email");
        } catch (ApiException ex) {
            log.warn("로그인 계정을 만들지 않아요: 환경변수 값이 가입 규칙에 맞지 않아요(항목 {}).", ex.field);   // 값·메시지는 남기지 않는다
            return Result.INVALID;
        }
        var created = hub.signup(e, p, n);
        if (created == null) {
            log.info("로그인 계정 {} 은 이미 있어서 아무것도 바꾸지 않았어요(비밀번호도 그대로).", OutputGuard.mask(e));
            return Result.EXISTS;
        }
        log.info("로컬 개발용 로그인 계정을 만들었어요 userId={} email={} (환경변수 {} 로 받음).", created.id(), OutputGuard.mask(e), "APP_SEED_*");
        return Result.CREATED;
    }
}
