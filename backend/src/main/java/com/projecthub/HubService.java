package com.projecthub;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 사용자·세션·프로젝트·이슈 저장과 소유권 확인. 모든 SQL 은 파라미터 바인딩. */
@Service
public class HubService {
    public static final long SESSION_SECONDS = 7 * 24 * 3600L;

    public record User(long id, String email, String name) {}
    record ProjectRow(long id, String key, String name, String shortName, String profile, String createdAt) {}
    record IssueRow(long id, int num, String title, String type, String status, String priority, String assignee,
                    String sprint, String description, String createdAt, String updatedAt) {}

    private static final Pattern ISSUE_ID = Pattern.compile("^([A-Z][A-Z0-9]*)-(\\d{1,9})$");
    private static final RowMapper<ProjectRow> PROJECT = (rs, i) -> new ProjectRow(rs.getLong("id"), rs.getString("proj_key"),
            rs.getString("name"), rs.getString("short_name"), rs.getString("profile"), rs.getString("created_at"));
    private static final RowMapper<IssueRow> ISSUE = (rs, i) -> new IssueRow(rs.getLong("id"), rs.getInt("num"), rs.getString("title"),
            rs.getString("type"), rs.getString("status"), rs.getString("priority"), rs.getString("assignee"), rs.getString("sprint"),
            rs.getString("description"), rs.getString("created_at"), rs.getString("updated_at"));
    private static final Map<String, String> ISSUE_COLS = Map.of("title", "title", "type", "type", "status", "status",
            "priority", "priority", "assignee", "assignee", "sprint", "sprint", "desc", "description");

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(10);
    private final SecureRandom random = new SecureRandom();
    private final String dummyHash = encoder.encode("dummy-password");
    private final JsonNode seed;

    public HubService(JdbcTemplate jdbc, ObjectMapper json) throws IOException {
        this.jdbc = jdbc;
        this.json = json;
        try (InputStream in = new ClassPathResource("seed-data.json").getInputStream()) { this.seed = json.readTree(in); }
    }

    private static String now() { return Instant.now().toString(); }
    private static String sha256(String s) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }

    /* ───────── 인증 ───────── */

    @Transactional
    /** 새 사용자를 만든다. 이미 있는 이메일이면 조용히 null 을 돌려준다(호출한 쪽은 응답으로 구별하지 않는다). */
    public User signup(String email, String password, String name) {
        String hash = encoder.encode(password);
        long id;
        try {
            var kh = new GeneratedKeyHolder();
            jdbc.update(con -> {
                PreparedStatement ps = con.prepareStatement("INSERT INTO users (email, name, pw_hash, created_at) VALUES (?,?,?,?)", Statement.RETURN_GENERATED_KEYS);
                ps.setString(1, email); ps.setString(2, name); ps.setString(3, hash); ps.setString(4, now());
                return ps;
            }, kh);
            id = kh.getKey().longValue();
        } catch (DuplicateKeyException e) {
            return null;
        }
        seedUser(id);
        return new User(id, email, name);
    }

    /**
     * 개발 단계 관리자 모드용 고정 시스템 계정(ADM-004). 없으면 만들고(버려진 무작위 비밀번호의 정상 BCrypt 해시, is_system=true),
     * 같은 이메일의 시스템 표시 없는 행이 있으면 선점으로 보고 IllegalStateException(기동 거부). 시드는 가입과 같은 함수를 쓴다.
     */
    @Transactional
    public User systemUser(String email, String name, boolean seedProjects) {
        var rows = jdbc.query("SELECT id, name, is_system FROM users WHERE email = ?",
                (rs, i) -> new Object[] { rs.getLong("id"), rs.getString("name"), rs.getBoolean("is_system") }, email);
        if (!rows.isEmpty()) {
            if (!(Boolean) rows.get(0)[2]) throw new IllegalStateException("관리자 이메일을 일반 계정이 이미 쓰고 있어요(선점). 관리자 모드를 켤 수 없어요.");
            return new User((Long) rows.get(0)[0], email, (String) rows.get(0)[1]);
        }
        byte[] raw = new byte[32];
        random.nextBytes(raw);
        String hash = encoder.encode(Base64.getUrlEncoder().withoutPadding().encodeToString(raw));   // 아무도 모르는 무작위 비밀번호
        var kh = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement("INSERT INTO users (email, name, pw_hash, created_at, is_system) VALUES (?,?,?,?,TRUE)", Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, email); ps.setString(2, name); ps.setString(3, hash); ps.setString(4, now());
            return ps;
        }, kh);
        long id = kh.getKey().longValue();
        if (seedProjects) seedUser(id);
        return new User(id, email, name);
    }

    /**
     * 로컬 1인 모드의 "나" 사용자(F-8). email 이 있으면 그 계정(없으면 만든다), 없으면 가장 먼저 만들어진 일반 계정
     * (예약 도메인·afk 계정 제외), 하나도 없으면 local@projecthub.local 을 만든다.
     */
    @Transactional
    public User localUser(String email) {
        if (email != null && !email.isBlank()) {
            var rows = jdbc.query("SELECT id, name FROM users WHERE email = ?", (rs, i) -> new User(rs.getLong("id"), email, rs.getString("name")), email);
            if (!rows.isEmpty()) return rows.get(0);
            return systemUser(email, "나", false);
        }
        var all = jdbc.query("SELECT id, email, name FROM users ORDER BY id", (rs, i) -> new User(rs.getLong("id"), rs.getString("email"), rs.getString("name")));
        for (User u : all) if (!DevAdmin.reservedEmail(u.email()) && !AFK_EMAIL.equalsIgnoreCase(u.email())) return u;
        return systemUser("local@projecthub.local", "나", false);
    }

    public static final String AFK_EMAIL = "afk@projecthub.local";

    /** afk 계정의 프로젝트를 me 로 옮긴다. 키가 겹치면 건너뛴다. 멱등. 옮기지 못한 프로젝트 키 목록을 돌려준다. */
    @Transactional
    public java.util.List<String> moveAfkProjects(long meId) {
        var skipped = new java.util.ArrayList<String>();
        var afk = jdbc.queryForList("SELECT id FROM users WHERE email = ?", Long.class, AFK_EMAIL);
        if (afk.isEmpty() || afk.get(0) == meId) return skipped;
        var projs = jdbc.query("SELECT id, proj_key FROM projects WHERE user_id = ? ORDER BY id", (rs, i) -> new Object[] { rs.getLong("id"), rs.getString("proj_key") }, afk.get(0));
        for (Object[] p : projs) {
            Integer dup = jdbc.queryForObject("SELECT COUNT(*) FROM projects WHERE user_id = ? AND proj_key = ?", Integer.class, meId, p[1]);
            if (dup != null && dup > 0) { skipped.add((String) p[1]); continue; }
            jdbc.update("UPDATE projects SET user_id = ? WHERE id = ?", meId, p[0]);
        }
        return skipped;
    }

    /** 가입한 사용자에게 CAMP 프로젝트와 이슈를 넣는다 (index.html 의 CAMP / CAMP_ISSUES). */
    private void seedUser(long userId) {
        JsonNode p = seed.get("project");
        var kh = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement("INSERT INTO projects (user_id, proj_key, name, short_name, profile, created_at) VALUES (?,?,?,?,?,?)", Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, userId); ps.setString(2, p.get("key").asText()); ps.setString(3, p.get("name").asText());
            ps.setString(4, p.get("short").asText()); ps.setString(5, p.get("profile").toString()); ps.setString(6, now());
            return ps;
        }, kh);
        long pid = kh.getKey().longValue();
        int pos = 0;
        for (JsonNode i : seed.get("issues")) {
            String t = now();
            jdbc.update("INSERT INTO issues (project_id, num, title, type, status, priority, assignee, sprint, description, sort_pos, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                    pid, i.get("num").asInt(), i.get("title").asText(), i.get("type").asText(), i.get("status").asText(), i.get("priority").asText(),
                    i.get("assignee").asText(), i.get("sprint").isNull() ? null : i.get("sprint").asText(), i.get("desc").asText(), pos++, t, t);
        }
    }

    /** 로그인 검증. 없는 계정도 같은 시간이 걸리게 더미 해시와 비교한다. 실패하면 empty. */
    public Optional<User> authenticate(String email, String password) {
        var rows = jdbc.query("SELECT id, email, name, pw_hash, is_system FROM users WHERE email = ?",
                (rs, i) -> new Object[] { new User(rs.getLong("id"), rs.getString("email"), rs.getString("name")), rs.getString("pw_hash"), rs.getBoolean("is_system") }, email);
        if (rows.isEmpty()) { encoder.matches(password, dummyHash); return Optional.empty(); }
        boolean match = encoder.matches(password, (String) rows.get(0)[1]);   // 시스템 계정도 같은 BCrypt 비용을 치른다(시간차로 존재 여부가 새지 않게)
        if ((Boolean) rows.get(0)[2]) return Optional.empty();                 // 시스템(관리자) 계정은 로그인·세션 발급 무조건 거부(ADM-004)
        return match ? Optional.of((User) rows.get(0)[0]) : Optional.empty();
    }

    /** 무작위 32바이트 토큰을 만들고 DB 에는 SHA-256 만 저장한다. */
    public String createSession(long userId) {
        byte[] raw = new byte[32];
        random.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        jdbc.update("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)", sha256(token), userId,
                System.currentTimeMillis() + SESSION_SECONDS * 1000);
        return token;
    }

    public void deleteSession(String token) { jdbc.update("DELETE FROM sessions WHERE token_hash = ?", sha256(token)); }

    public Optional<User> userForSession(String token) {
        jdbc.update("DELETE FROM sessions WHERE expires_at <= ?", System.currentTimeMillis());
        return jdbc.query("SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
                (rs, i) -> new User(rs.getLong("id"), rs.getString("email"), rs.getString("name")), sha256(token), System.currentTimeMillis())
                .stream().findFirst();
    }

    /* ───────── 프로젝트 ───────── */

    private Map<String, Object> out(ProjectRow p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.id()); m.put("key", p.key()); m.put("name", p.name()); m.put("short", p.shortName());
        try { m.put("profile", json.readValue(p.profile(), Object.class)); } catch (JacksonException e) { m.put("profile", Map.of()); }
        m.put("createdAt", p.createdAt());
        return m;
    }

    /** 본인 프로젝트만. 남의 것·없는 것은 똑같이 404. */
    private ProjectRow project(User u, long pid) {
        return jdbc.query("SELECT * FROM projects WHERE id = ? AND user_id = ?", PROJECT, pid, u.id()).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("프로젝트를 찾을 수 없어요."));
    }

    private String profileJson(Object profile) {
        try {
            String s = json.writeValueAsString(profile);
            if (s.length() > 20_000) throw ApiException.bad("profile: 너무 커요(20KB 이하).", "profile");
            return s;
        } catch (JacksonException e) { throw ApiException.bad("profile: 올바른 JSON 이어야 해요.", "profile"); }
    }

    public List<Map<String, Object>> projects(User u) {
        return jdbc.query("SELECT * FROM projects WHERE user_id = ? ORDER BY id", PROJECT, u.id()).stream().map(this::out).toList();
    }

    public Map<String, Object> getProject(User u, long pid) { return out(project(u, pid)); }

    @Transactional
    public Map<String, Object> createProject(User u, Map<String, Object> f) {
        var kh = new GeneratedKeyHolder();
        String profile = profileJson(f.getOrDefault("profile", Map.of()));
        try {
            jdbc.update(con -> {
                PreparedStatement ps = con.prepareStatement("INSERT INTO projects (user_id, proj_key, name, short_name, profile, created_at) VALUES (?,?,?,?,?,?)", Statement.RETURN_GENERATED_KEYS);
                ps.setLong(1, u.id()); ps.setString(2, (String) f.get("key")); ps.setString(3, (String) f.get("name"));
                ps.setString(4, (String) f.getOrDefault("short", "")); ps.setString(5, profile); ps.setString(6, now());
                return ps;
            }, kh);
        } catch (DuplicateKeyException e) {
            throw new ApiException(409, "key_taken", "이미 쓰는 프로젝트 키예요.");
        }
        return getProject(u, kh.getKey().longValue());
    }

    @Transactional
    public Map<String, Object> updateProject(User u, long pid, Map<String, Object> f) {
        ProjectRow p = project(u, pid);
        jdbc.update("UPDATE projects SET name = ?, short_name = ?, profile = ? WHERE id = ?",
                f.getOrDefault("name", p.name()), f.getOrDefault("short", p.shortName()),
                f.containsKey("profile") ? profileJson(f.get("profile")) : p.profile(), pid);
        return getProject(u, pid);
    }

    /** 프로젝트를 지우기 직전에 알린다(실행기 폴더 정리 등, XC-112). 리스너가 실패해도 삭제는 계속한다. */
    public record ProjectDeleting(long userId, long projectId) {}

    private org.springframework.context.ApplicationEventPublisher events;
    @org.springframework.beans.factory.annotation.Autowired(required = false) void setEvents(org.springframework.context.ApplicationEventPublisher e) { this.events = e; }

    @Transactional
    public void deleteProject(User u, long pid) {
        project(u, pid);
        if (events != null) { try { events.publishEvent(new ProjectDeleting(u.id(), pid)); } catch (RuntimeException e) { /* 정리 실패가 삭제를 막지 않는다 */ } }
        jdbc.update("DELETE FROM projects WHERE id = ?", pid);
    }

    /* ───────── 이슈 ───────── */

    private static Map<String, Object> out(String key, IssueRow i) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", key + "-" + i.num()); m.put("title", i.title()); m.put("type", i.type()); m.put("status", i.status());
        m.put("priority", i.priority()); m.put("assignee", i.assignee()); m.put("sprint", i.sprint()); m.put("desc", i.description());
        m.put("createdAt", i.createdAt()); m.put("updatedAt", i.updatedAt());
        return m;
    }

    private IssueRow issue(ProjectRow p, String iid) {
        Matcher m = ISSUE_ID.matcher(iid);
        if (!m.matches() || !m.group(1).equals(p.key())) throw ApiException.notFound("이슈를 찾을 수 없어요.");
        return jdbc.query("SELECT * FROM issues WHERE project_id = ? AND num = ?", ISSUE, p.id(), Integer.parseInt(m.group(2))).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("이슈를 찾을 수 없어요."));
    }

    public List<Map<String, Object>> issues(User u, long pid, String status) {
        ProjectRow p = project(u, pid);
        if (status != null && !V.STATUSES.contains(status)) return List.of();
        List<IssueRow> rows = status == null
                ? jdbc.query("SELECT * FROM issues WHERE project_id = ? ORDER BY sort_pos", ISSUE, p.id())
                : jdbc.query("SELECT * FROM issues WHERE project_id = ? AND status = ? ORDER BY sort_pos", ISSUE, p.id(), status);
        List<Map<String, Object>> res = new ArrayList<>();
        for (IssueRow r : rows) res.add(out(p.key(), r));
        return res;
    }

    public Map<String, Object> getIssue(User u, long pid, String iid) { ProjectRow p = project(u, pid); return out(p.key(), issue(p, iid)); }

    @Transactional
    public Map<String, Object> createIssue(User u, long pid, Map<String, Object> f) {
        ProjectRow p = project(u, pid);
        int num = jdbc.queryForObject("SELECT COALESCE(MAX(num),0)+1 FROM issues WHERE project_id = ?", Integer.class, p.id());
        int pos = jdbc.queryForObject("SELECT COALESCE(MAX(sort_pos),-1)+1 FROM issues WHERE project_id = ?", Integer.class, p.id());
        String t = now();
        jdbc.update("INSERT INTO issues (project_id, num, title, type, status, priority, assignee, sprint, description, sort_pos, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                p.id(), num, f.get("title"), f.getOrDefault("type", "task"), f.getOrDefault("status", "todo"), f.getOrDefault("priority", "중간"),
                f.getOrDefault("assignee", "미지정"), f.get("sprint"), f.getOrDefault("desc", ""), pos, t, t);
        return out(p.key(), issue(p, p.key() + "-" + num));
    }

    @Transactional
    public Map<String, Object> updateIssue(User u, long pid, String iid, Map<String, Object> f) {
        ProjectRow p = project(u, pid);
        IssueRow i = issue(p, iid);
        List<Object> args = new ArrayList<>();
        StringBuilder sql = new StringBuilder("UPDATE issues SET ");
        for (var e : f.entrySet()) { sql.append(ISSUE_COLS.get(e.getKey())).append(" = ?, "); args.add(e.getValue()); } // 컬럼명은 화이트리스트
        sql.append("updated_at = ? WHERE id = ?");
        args.add(now()); args.add(i.id());
        jdbc.update(sql.toString(), args.toArray());
        return out(p.key(), issue(p, iid));
    }

    @Transactional
    public void deleteIssue(User u, long pid, String iid) {
        ProjectRow p = project(u, pid);
        jdbc.update("DELETE FROM issues WHERE id = ?", issue(p, iid).id());
    }
}
