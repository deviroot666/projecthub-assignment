package com.projecthub;

import java.net.InetAddress;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import jakarta.servlet.http.HttpServletRequest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.web.server.context.WebServerInitializedEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * 로컬 1인 모드(F-8, D-94). 기본 꺼짐(app.local-single-user=false).
 * 켜면 세션 없는 요청을 "나" 사용자 한 명으로 처리한다. Origin 검사·Host 허용 목록·속도 제한은 그대로다.
 * 루프백이 아닌 곳에 바인딩돼 있거나 관리자 모드(app.dev-admin)와 같이 켜면 서버가 뜨지 않는다.
 * 이 PC의 다른 프로그램이 로그인 없이 API를 부를 수 있다: server/README.md 참고.
 */
@Component
public class LocalSingleUser implements ApplicationListener<WebServerInitializedEvent> {
    private static final Logger log = LoggerFactory.getLogger(LocalSingleUser.class);
    public static final String PROP = "app.local-single-user";
    public static final String EMAIL_PROP = "app.local-user-email";

    private final Environment env;
    private final HubService hub;
    private final boolean enabled;
    private volatile HubService.User me;

    public LocalSingleUser(Environment env, HubService hub, DevAdmin devAdmin) {
        this.env = env; this.hub = hub;
        this.enabled = "true".equalsIgnoreCase(env.getProperty(PROP, "false").trim());
        if (enabled && devAdmin.enabled())
            throw new IllegalStateException("로컬 1인 모드(app.local-single-user)는 관리자 모드(app.dev-admin)와 같이 켤 수 없어요.");
    }

    public boolean enabled() { return enabled; }

    @Override
    public void onApplicationEvent(WebServerInitializedEvent event) {
        if (!enabled) return;
        List<String> bad = new ArrayList<>();
        try {
            Object ws = event.getWebServer();
            Object tomcat = ws.getClass().getMethod("getTomcat").invoke(ws);
            Object service = tomcat.getClass().getMethod("getService").invoke(tomcat);
            Object[] connectors = (Object[]) service.getClass().getMethod("findConnectors").invoke(service);
            for (Object c : connectors) {
                Object ph = c.getClass().getMethod("getProtocolHandler").invoke(c);
                Object a = ph.getClass().getMethod("getAddress").invoke(ph);
                if (!(a instanceof InetAddress ia)) bad.add("실제 바인딩 주소가 없어요(모든 인터페이스에 열림)");
                else if (!ia.isLoopbackAddress()) bad.add("실제 바인딩 주소가 루프백이 아니에요: " + ia.getHostAddress());
            }
            if (connectors.length == 0) bad.add("커넥터가 없어요");
        } catch (ReflectiveOperationException | RuntimeException e) {
            bad.add("실제 바인딩 주소를 확인할 수 없어요(" + e.getClass().getSimpleName() + ")");
        }
        if (!bad.isEmpty()) throw new IllegalStateException("로컬 1인 모드(app.local-single-user=true)를 켤 수 없어요: " + String.join("; ", bad));
        me = hub.localUser(env.getProperty(EMAIL_PROP, "").trim());
        var skipped = hub.moveAfkProjects(me.id());
        for (String k : skipped) log.warn("로컬 1인 모드: afk 계정의 프로젝트 {} 는 키가 겹쳐 옮기지 않았어요.", k);
        log.warn("로컬 1인 모드: 사용자 id {} — 로그인 없이 이 PC의 누구나 API를 부를 수 있어요. 공유·시연 전에는 끄세요.", me.id());
    }

    /** 세션이 없는 요청을 "나"로 처리할 수 있으면 그 사용자(같은 PC 루프백 요청만). 꺼져 있으면 empty. */
    public Optional<HubService.User> admit(HttpServletRequest req) {
        HubService.User u = me;
        if (!enabled || u == null) return Optional.empty();
        try { if (!InetAddress.getByName(req.getRemoteAddr()).isLoopbackAddress()) return Optional.empty(); }
        catch (java.io.IOException | RuntimeException e) { return Optional.empty(); }
        return Optional.of(u);
    }
}
