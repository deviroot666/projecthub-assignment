package com.projecthub.llm;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import com.projecthub.ApiException;
import com.projecthub.HubService;

import jakarta.annotation.PostConstruct;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import tools.jackson.databind.ObjectMapper;

/**
 * 개발 에이전트(실행기) 1단계(T-27): 승인된 설계에서 만들 파일 목록(서버가 정함)과 결과 폴더·검사·읽기. 모델 호출 반복(묶음별 claude 호출)과 SSE 시작 API 는 아직 없다.
 * 스위치 app.llm.exec.enabled 는 기본 꺼짐이고 app.llm.enabled 와 둘 다 켜져야 한다. 서버는 만든 파일을 실행하지 않는다.
 */
@Component
public class ExecService {
    private static final Logger log = LoggerFactory.getLogger(ExecService.class);

    private final LlmProps props;
    private final ObjectMapper json;
    private final DesignService designs;
    private ExecStore store;
    @org.springframework.beans.factory.annotation.Value("${app.dev-admin:false}") boolean devAdmin;

    @org.springframework.beans.factory.annotation.Value("${spring.datasource.url:}") String dbUrlProp;
    @org.springframework.beans.factory.annotation.Value("${logging.file.name:}") String logFileProp;
    @org.springframework.beans.factory.annotation.Value("${logging.file.path:}") String logPathProp;

    static boolean underTemp(String root) {
        try {
            Path r = Path.of(root).toRealPath(), t = Path.of(System.getProperty("java.io.tmpdir")).toRealPath();
            return r.startsWith(t) && !r.equals(t);
        } catch (java.io.IOException | RuntimeException e) { return false; }
    }

    public ExecService(LlmProps props, ObjectMapper json, DesignService designs) { this.props = props; this.json = json; this.designs = designs; }

    @PostConstruct
    void init() {
        if (!props.execEnabled) return;
        if (devAdmin) return;   // 관리자 모드+실행기는 DevAdmin 기동 점검이 먼저 거부한다(그 메시지가 보이게)
        // EX-1: allow-test-root 는 root 가 시스템 임시 폴더 안일 때만 repo·홈 검사를 건너뛴다. 그 밖의 경로면 플래그가 켜져 있어도 전부 검사한다.
        boolean skip = props.execAllowTestRoot && underTemp(props.execRoot);
        if (props.execAllowTestRoot && !skip) log.warn("app.llm.exec.allow-test-root 는 임시 폴더 안에서만 인정돼요. 모든 검사를 적용해요.");
        Path repo = skip ? null : Path.of("").toAbsolutePath();
        Path home = skip ? null : Path.of(System.getProperty("user.home"));
        List<Path> avoid = new java.util.ArrayList<>();
        String dbUrl = dbUrlProp == null ? "" : dbUrlProp;
        int k = dbUrl.indexOf("jdbc:h2:file:");
        if (k >= 0) { String f = dbUrl.substring(k + 13); int sc = f.indexOf(';'); if (sc >= 0) f = f.substring(0, sc); try { Path pf = Path.of(f).toAbsolutePath().normalize(); avoid.add(pf.getParent() == null ? pf : pf.getParent()); } catch (RuntimeException ignored) { } }
        for (String lp : new String[] {logFileProp, logPathProp}) if (lp != null && !lp.isBlank()) { try { Path pf = Path.of(lp).toAbsolutePath().normalize(); avoid.add(lp.equals(logFileProp) && pf.getParent() != null ? pf.getParent() : pf); } catch (RuntimeException ignored) { } }
        store = new ExecStore(ExecStore.validateRoot(props.execRoot, repo, home, avoid), json);   // 요건을 어기면 기동 실패
        log.info("exec store ready (switch on)");
    }

    ExecStore store() {
        if (store == null) throw new ApiException(503, "llm_unavailable", Messages.of("llm_unavailable"));
        return store;
    }

    boolean previewOn() { return store != null && props.execPreview; }

    boolean hasStore() { return store != null; }

    /** 시험·후속 연결용: 이미 검증한 root 로 저장소를 직접 쓴다. */
    void useStore(ExecStore s) { this.store = s; }

    /**
     * 승인된 설계(재정제된 executorInput)에서 만들 파일 목록을 서버가 정한다: modules[].files + docs[].path + index.html. README.md 는 서버 템플릿이라 목록에 없다.
     * 목록에 경로 규칙을 어기는 것이 하나라도 있으면(설계가 바뀐 흔적) 시작을 거부한다(R-7, 모델 호출 전). 최대 30개, 대소문자만 다른 중복은 하나로.
     */
    public List<String> targets(HubService.User u, long pid) {
        Map<String, Object> in = designs.executorInput(u, pid);
        Set<String> out = new LinkedHashSet<>(), lower = new LinkedHashSet<>();
        List<String> all = new ArrayList<>();
        all.add("index.html");
        for (Object m : (List<?>) in.get("modules")) for (Object f : (List<?>) ((Map<?, ?>) m).get("files")) all.add(String.valueOf(f));
        for (Object d : (List<?>) in.get("docs")) all.add(String.valueOf(((Map<?, ?>) d).get("path")));
        for (String p : all) {
            if (p.equalsIgnoreCase("README.md")) continue;
            if (!PathRules.valid(p)) throw new ApiException(409, "design_changed", "승인된 설계의 파일 경로가 규칙에 맞지 않아 시작할 수 없어요.");
            if (lower.add(p.toLowerCase(Locale.ROOT))) out.add(p);
        }
        if (out.size() > ExecStore.MAX_FILES) throw new ApiException(409, "design_too_large", "만들 파일이 너무 많아요(최대 " + ExecStore.MAX_FILES + "개).");
        return new ArrayList<>(out);
    }
}
