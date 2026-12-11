package com.projecthub.llm;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.AclEntry;
import java.nio.file.attribute.AclEntryPermission;
import java.nio.file.attribute.AclEntryType;
import java.nio.file.attribute.AclFileAttributeView;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.PosixFilePermission;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;

import com.projecthub.ApiException;
import com.projecthub.HubService;
import com.projecthub.news.NewsText;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * F-6(D-92) PAAP Execution 결과 자동 반영: 서버는 {@code app.handoff.root/<대상 폴더>/paap-result.json} 한 곳만 읽고(쓰지 않고, CLI 를 부르지 않고),
 * 검증을 통과하고 조건이 깨끗하면 충족 이슈를 done 으로 바꾼다(자동). 하나라도 의심되면 확인 대기(pending)로 두고 사용자가 [반영]을 누를 때 적용한다.
 * 설계 docs/design-paap-result-sync.md, §12(보안 검토)가 앞 절보다 우선한다. 결과 파일·폴더 내용은 적대적 입력으로 본다.
 * 응답·로그에는 코드와 개수만 넣는다(절대경로·예외 메시지·파일 내용 금지).
 */
@Component
public class HandoffResultService {
    private static final Logger log = LoggerFactory.getLogger(HandoffResultService.class);
    static final int MAX_BYTES = 16 * 1024, MAX_NOTE = 120, MAX_CMD = 200, MAX_COMMANDS = 20, MAX_FILES = 60, MAX_TASKS = 40, MAX_ENTRIES = 200, MAX_DEPTH = 4, MAX_RESULTS_PER_HANDOFF = 5;
    private static final Pattern REF_OK = Pattern.compile("i[0-9]{1,2}");
    private static final Pattern TEST_FILE = Pattern.compile("tests/test_[a-z0-9_]{1,30}\\.py");
    private static final Set<String> RESULTS = Set.of("충족", "미충족", "미검증"), STATUSES = Set.of("complete", "partial", "failed");
    private static final Set<String> TOP_KEYS = Set.of("schema", "handoffId", "token", "contentHash12", "status", "tasks", "commands", "files");

    private final JdbcTemplate jdbc;
    private final HubService hub;
    private final DesignService designs;
    private final HandoffService handoff;
    private final TransactionTemplate tx;

    /** 사용자당·내보내기당 분당 한도(§12 L6). 시험이 줄일 수 있다. */
    int syncUserPerMin = 20, syncHandoffPerMin = 6;
    /** 시험이 바꿀 수 있는 판정 도구(기본은 실제 파일 시스템). */
    Function<Path, List<AclRow>> aclProbe = HandoffResultService::probeAcl;
    Function<Path, String> ownerProbe = HandoffResultService::probeOwner;
    Function<Path, Boolean> remoteProbe = HandoffResultService::probeRemote;

    public HandoffResultService(JdbcTemplate jdbc, HubService hub, DesignService designs, HandoffService handoff, TransactionTemplate tx) {
        this.jdbc = jdbc; this.hub = hub; this.designs = designs; this.handoff = handoff; this.tx = tx;
    }

    /* ───────── 속도 제한 ───────── */

    private final Map<String, ArrayDeque<Long>> hits = new HashMap<>();

    private synchronized void rate(String key, int max) {
        long now = System.currentTimeMillis();
        ArrayDeque<Long> q = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        while (!q.isEmpty() && q.peekFirst() <= now - 60_000) q.pollFirst();
        if (q.size() >= max) {
            ApiException e = new ApiException(429, "rate_limited", "결과 확인이 너무 잦아요. 잠시 뒤에 다시 해 주세요.");
            e.retryAfter = Math.max(1, (q.peekFirst() + 60_000 - now + 999) / 1000);
            throw e;
        }
        q.addLast(now);
        if (hits.size() > 5000) hits.values().removeIf(ArrayDeque::isEmpty);
    }

    synchronized void clearRateForTest() { hits.clear(); }

    /* ───────── 소유 사슬(L2) ───────── */

    record H(long id, long designId, String hash, String createdAt, String token, String allow, String target, String refs) {}

    /** 프로젝트(로그인 사용자 것) → 설계(그 프로젝트 것) → 내보내기(그 설계 것)를 한 쿼리로. 어긋나면 404. */
    private H chain(HubService.User u, long pid, long id, long hid) {
        hub.getProject(u, pid);
        List<H> r = jdbc.query("SELECT h.id, h.design_id, h.content_hash, h.created_at, h.token, h.allow_list, h.target_name, h.task_refs FROM design_handoffs h JOIN project_designs d ON d.id=h.design_id WHERE h.id=? AND h.design_id=? AND d.project_id=?",
                (rs, i) -> new H(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8)), hid, id, pid);
        if (r.isEmpty()) throw ApiException.notFound("내보낸 기록을 찾을 수 없어요.");
        return r.get(0);
    }

    record RRow(long id, String state, String sha, String status, String mode, String reasons) {}

    private RRow resultRow(long hid, long rid) {
        List<RRow> r = jdbc.query("SELECT id, state, file_sha256, result_status, mode, reasons FROM design_handoff_results WHERE id=? AND handoff_id=?",
                (rs, i) -> new RRow(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6)), rid, hid);
        if (r.isEmpty()) throw ApiException.notFound("반영 기록을 찾을 수 없어요.");
        return r.get(0);
    }

    /* ───────── 파일 읽기(M2) ───────── */

    /** state: ok | waiting | invalid. 파일 내용이 아닌 구조 문제만 invalid. */
    record Loaded(String state, String code, byte[] bytes, java.nio.file.attribute.FileTime mtime, Path dir, boolean hardLink) {
        static Loaded waiting() { return new Loaded("waiting", null, null, null, null, false); }
        static Loaded invalid(String code) { return new Loaded("invalid", code, null, null, null, false); }
    }

    static boolean isLink(Path p) {
        try {
            if (Files.isSymbolicLink(p)) return true;
            return Files.readAttributes(p, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS).isOther();   // Windows 정션·재분석 지점
        } catch (IOException e) { return true; }
    }

    Loaded load(Path base, H h) {
        String t = h.target();
        if (h.token().isEmpty() || t.isEmpty()) return Loaded.invalid("result_legacy");   // F-6 이전의 내보내기: 토큰이 없어 결과를 받을 수 없다
        if (t.contains("/") || t.contains("\\") || t.contains("..") || t.contains(":")) return Loaded.invalid("result_invalid");
        try {
            Path dir = base.resolve(t);
            if (!Files.exists(dir, LinkOption.NOFOLLOW_LINKS)) return Loaded.waiting();
            if (isLink(dir) || !Files.isDirectory(dir, LinkOption.NOFOLLOW_LINKS)) return Loaded.invalid("result_invalid");
            Path realBase = base.toRealPath();
            Path realDir = dir.toRealPath();
            if (realDir.getParent() == null || !realDir.getParent().equals(realBase)) return Loaded.invalid("result_invalid");
            Path file = dir.resolve(HandoffService.RESULT_FILE);
            if (!Files.exists(file, LinkOption.NOFOLLOW_LINKS)) return Loaded.waiting();
            BasicFileAttributes a = Files.readAttributes(file, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
            if (a.isSymbolicLink() || a.isOther() || !a.isRegularFile() || a.size() > MAX_BYTES) return Loaded.invalid("result_invalid");
            byte[] bytes;
            try (InputStream in = Files.newInputStream(file, LinkOption.NOFOLLOW_LINKS)) { bytes = in.readNBytes(MAX_BYTES + 1); }
            if (bytes.length > MAX_BYTES) return Loaded.invalid("result_invalid");
            BasicFileAttributes b = Files.readAttributes(file, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
            if (b.isSymbolicLink() || b.isOther() || !b.isRegularFile() || b.size() != a.size() || !b.lastModifiedTime().equals(a.lastModifiedTime())) return Loaded.invalid("result_invalid");
            boolean hard = false;
            try {   // 하드링크 수. 판별할 수 없는 OS(Windows)에서는 알 수 없어 막지 않는다(설계와 다른 점, SPEC §7)
                Object n = Files.getAttribute(file, "unix:nlink", LinkOption.NOFOLLOW_LINKS);
                hard = n instanceof Number num && num.intValue() > 1;
            } catch (UnsupportedOperationException | IllegalArgumentException | IOException e) { /* 판별 불가 */ }
            return new Loaded("ok", null, bytes, b.lastModifiedTime(), dir, hard);
        } catch (IOException | RuntimeException e) {
            log.warn("handoff result read failed type={}", e.getClass().getSimpleName());
            return Loaded.invalid("result_invalid");
        }
    }

    static String sha256(byte[] b) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(b)); } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    /** UTF-8 엄격 디코딩. 앞의 BOM 1개만 허용. 잘못된 바이트는 예외. */
    static String decode(byte[] bytes) throws CharacterCodingException {
        int off = bytes.length >= 3 && (bytes[0] & 0xFF) == 0xEF && (bytes[1] & 0xFF) == 0xBB && (bytes[2] & 0xFF) == 0xBF ? 3 : 0;
        return StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(bytes, off, bytes.length - off)).toString();
    }

    /* ───────── 파싱·검증(§3-2, L3, L5) ───────── */

    static final class Reject extends RuntimeException {
        final String code;
        Reject(String code) { super(code, null, false, false); this.code = code; }
    }

    record Parsed(String status, Map<String, String> tasks, Map<String, String> notes, int commands, int nonzero, List<String> files) {}

    static boolean isInt(Object o) { return o instanceof Long || o instanceof BigInteger; }

    static Parsed parse(byte[] bytes, H h) {
        Object root;
        try { root = StrictJson.parse(decode(bytes), 4); } catch (CharacterCodingException | StrictJson.Bad e) { throw new Reject("result_invalid"); }
        if (!(root instanceof Map<?, ?> m) || !m.keySet().equals(TOP_KEYS)) throw new Reject("result_invalid");
        if (!"paap-result/1".equals(m.get("schema"))) throw new Reject("result_invalid");
        if (!(m.get("handoffId") instanceof Long hid) || !(m.get("token") instanceof String tok) || !(m.get("contentHash12") instanceof String ch12)) throw new Reject("result_invalid");
        String hash12 = h.hash().substring(0, Math.min(12, h.hash().length()));
        if (hid != h.id() || !tok.equals(h.token()) || !ch12.equals(hash12)) throw new Reject("result_mismatch");
        if (!(m.get("status") instanceof String status) || !STATUSES.contains(status)) throw new Reject("result_invalid");
        if (!(m.get("tasks") instanceof List<?> tl) || !(m.get("commands") instanceof List<?> cl) || !(m.get("files") instanceof List<?> fl)) throw new Reject("result_invalid");
        if (tl.size() > MAX_TASKS || cl.size() > MAX_COMMANDS || fl.size() > MAX_FILES) throw new Reject("result_invalid");

        Set<String> want = new LinkedHashSet<>();
        for (String r : h.refs().split(",")) if (!r.isBlank()) want.add(r);
        Map<String, String> tasks = new LinkedHashMap<>(), notes = new HashMap<>();
        boolean incomplete = false;
        for (Object o : tl) {
            if (!(o instanceof Map<?, ?> tm) || !tm.keySet().equals(Set.of("ref", "result", "note"))) throw new Reject("result_invalid");
            if (!(tm.get("ref") instanceof String ref) || !REF_OK.matcher(ref).matches() || !(tm.get("result") instanceof String res) || !RESULTS.contains(res)
                    || !(tm.get("note") instanceof String note) || note.length() > MAX_NOTE) throw new Reject("result_invalid");
            if (!want.contains(ref) || tasks.containsKey(ref)) incomplete = true;
            else { tasks.put(ref, res); String clean = HandoffService.text(note, MAX_NOTE, true); notes.put(ref, clean == null ? "" : clean); }
        }
        if (incomplete || !tasks.keySet().equals(want)) throw new Reject("result_incomplete");

        int nonzero = 0;
        for (Object o : cl) {
            if (!(o instanceof Map<?, ?> cm) || !cm.keySet().equals(Set.of("cmd", "exit"))) throw new Reject("result_invalid");
            if (!(cm.get("cmd") instanceof String cmd) || cmd.length() > MAX_CMD || !isInt(cm.get("exit"))) throw new Reject("result_invalid");
            Object ex = cm.get("exit");
            if (!(ex instanceof Long lx && lx == 0L)) nonzero++;   // 0 이 아니거나 범위 밖이면 실패로 센다
        }
        Set<String> allow = new HashSet<>(List.of(h.allow().split("\n")));
        boolean testsOk = allow.contains(HandoffService.TEST_ALLOW);
        List<String> files = new ArrayList<>();
        int tests = 0;
        for (Object o : fl) {
            if (!(o instanceof String raw)) throw new Reject("result_invalid");
            String f = raw.toLowerCase(Locale.ROOT);   // 허용 목록은 소문자로 저장된다(HandoffService). README.md 같은 대문자 이름도 같은 파일로 본다
            boolean testFile = testsOk && TEST_FILE.matcher(f).matches();
            if (!allow.contains(f) && !testFile) throw new Reject("result_invalid");   // 저장된 허용 목록과 소문자 정확 일치만
            if (testFile && ++tests > 3) throw new Reject("result_invalid");
            files.add(f);
        }
        return new Parsed(status, tasks, notes, cl.size(), nonzero, files);
    }

    /* ───────── 폴더 검사(M3) ───────── */

    record Scan(int violations, boolean truncated, boolean dotFile) {}

    /** 링크를 따라가지 않고 숨김·점 파일까지 모두 센다. 깊이 4 초과 항목·201개째·링크·허용 목록 밖 파일은 위반. */
    static Scan scan(Path dir, Set<String> allow) {
        boolean testsOk = allow.contains(HandoffService.TEST_ALLOW);
        int[] v = {0, 0, 0, 0};   // 위반, 항목 수, 점 파일, 시험 파일 수
        boolean[] trunc = {false};
        try {
            Files.walkFileTree(dir, EnumSet.noneOf(java.nio.file.FileVisitOption.class), 64, new SimpleFileVisitor<Path>() {
                private FileVisitResult count(Path p, BasicFileAttributes a, boolean isDir) {
                    if (p.equals(dir)) return FileVisitResult.CONTINUE;
                    if (++v[1] > MAX_ENTRIES) { trunc[0] = true; return FileVisitResult.TERMINATE; }
                    Path rel = dir.relativize(p);
                    for (Path seg : rel) if (seg.toString().startsWith(".")) v[2] = 1;
                    if (rel.getNameCount() > MAX_DEPTH) { v[0]++; return isDir ? FileVisitResult.SKIP_SUBTREE : FileVisitResult.CONTINUE; }
                    if (a.isSymbolicLink() || a.isOther()) { v[0]++; return isDir ? FileVisitResult.SKIP_SUBTREE : FileVisitResult.CONTINUE; }
                    if (isDir) return FileVisitResult.CONTINUE;
                    String r = rel.toString().replace('\\', '/').toLowerCase(Locale.ROOT);
                    if (allow.contains(r)) return FileVisitResult.CONTINUE;
                    if (testsOk && TEST_FILE.matcher(r).matches() && ++v[3] <= 3) return FileVisitResult.CONTINUE;
                    v[0]++;
                    return FileVisitResult.CONTINUE;
                }
                @Override public FileVisitResult preVisitDirectory(Path d, BasicFileAttributes a) { return count(d, a, true); }
                @Override public FileVisitResult visitFile(Path f, BasicFileAttributes a) { return count(f, a, false); }
                @Override public FileVisitResult visitFileFailed(Path f, IOException e) { v[0]++; return FileVisitResult.CONTINUE; }
            });
        } catch (IOException | RuntimeException e) { v[0]++; }
        return new Scan(v[0], trunc[0], v[2] == 1);
    }

    /* ───────── 루트 권한·소유자·원격(H1) ───────── */

    record AclRow(String principal, boolean allow, boolean write) {}

    /** 현재 사용자·SYSTEM·Administrators 외에 쓰기 허용이 있으면 공유로 본다. 가짜 ACL 목록으로 시험할 수 있게 분리했다. */
    static boolean aclShared(List<AclRow> rows, String currentUser) {
        if (rows == null) return true;   // 알 수 없으면 공유로 본다(확인 모드)
        String me = currentUser == null ? "" : currentUser.toLowerCase(Locale.ROOT);
        for (AclRow r : rows) {
            if (!r.allow() || !r.write()) continue;
            String p = r.principal() == null ? "" : r.principal();
            String name = p.substring(p.lastIndexOf('\\') + 1).toLowerCase(Locale.ROOT);
            if (name.equals(me) || name.equals("system") || name.equals("administrators") || name.equals("trustedinstaller") || name.equals("creator owner")) continue;
            return true;
        }
        return false;
    }

    static List<AclRow> probeAcl(Path p) {
        try {
            AclFileAttributeView v = Files.getFileAttributeView(p, AclFileAttributeView.class);
            if (v != null) {
                List<AclRow> out = new ArrayList<>();
                for (AclEntry e : v.getAcl()) {
                    Set<AclEntryPermission> pm = e.permissions();
                    boolean w = pm.contains(AclEntryPermission.WRITE_DATA) || pm.contains(AclEntryPermission.APPEND_DATA) || pm.contains(AclEntryPermission.DELETE_CHILD)
                            || pm.contains(AclEntryPermission.WRITE_ACL) || pm.contains(AclEntryPermission.WRITE_OWNER);
                    out.add(new AclRow(e.principal().getName(), e.type() == AclEntryType.ALLOW, w));
                }
                return out;
            }
            Set<PosixFilePermission> pp = Files.getPosixFilePermissions(p);
            boolean w = pp.contains(PosixFilePermission.GROUP_WRITE) || pp.contains(PosixFilePermission.OTHERS_WRITE);
            return w ? List.of(new AclRow("others", true, true)) : List.of();
        } catch (IOException | RuntimeException e) { return null; }
    }

    static String probeOwner(Path p) {
        try { return Files.getOwner(p, LinkOption.NOFOLLOW_LINKS).getName(); } catch (IOException | RuntimeException e) { return null; }
    }

    static boolean probeRemote(Path p) {
        String s = p.toString();
        if (s.startsWith("\\\\") && !s.startsWith("\\\\?\\")) return true;   // UNC
        try {
            String t = Files.getFileStore(p).type().toLowerCase(Locale.ROOT);
            return t.contains("nfs") || t.contains("cifs") || t.contains("smb") || t.contains("fuse") || t.contains("afs") || t.contains("webdav") || t.equals("rdr");
        } catch (IOException | RuntimeException e) { return true; }
    }

    static boolean ownerIsMe(String owner) {
        if (owner == null) return false;
        String me = System.getProperty("user.name", "");
        return !me.isEmpty() && owner.substring(owner.lastIndexOf('\\') + 1).equalsIgnoreCase(me);
    }

    /* ───────── sync ───────── */

    private static String now() { return NewsText.ISO_KST.format(OffsetDateTime.now(ZoneOffset.ofHours(9))); }

    private boolean designStillLatest(HubService.User u, long pid, long id, H h) {
        try {
            DesignService.Refined r = designs.refined(u, pid);
            return r.designId() == id && r.contentHash().equals(h.hash());
        } catch (ApiException e) { return false; }
    }

    private static Map<String, Object> simple(String state, String code) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("state", state);
        if (code != null) m.put("code", code);
        return m;
    }

    public Map<String, Object> sync(HubService.User u, long pid, long id, long hid) {
        rate("u" + u.id(), syncUserPerMin);
        H h = chain(u, pid, id, hid);
        rate("h" + hid, syncHandoffPerMin);
        Path base = handoff.resolveRoot();   // 409 handoff_root
        if (!designStillLatest(u, pid, id, h)) return simple("stale", null);
        Loaded ld = load(base, h);
        if ("waiting".equals(ld.state())) return simple("waiting", null);
        if ("invalid".equals(ld.state())) return simple("invalid", ld.code());
        String sha = sha256(ld.bytes());

        List<RRow> prev = jdbc.query("SELECT id, state, file_sha256, result_status, mode, reasons FROM design_handoff_results WHERE handoff_id=? AND file_sha256=?",
                (rs, i) -> new RRow(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6)), hid, sha);
        if (!prev.isEmpty()) return existingView(h, prev.get(0), pid, Map.of());
        Integer nres = jdbc.queryForObject("SELECT COUNT(*) FROM design_handoff_results WHERE handoff_id=?", Integer.class, hid);
        if (nres != null && nres >= MAX_RESULTS_PER_HANDOFF) return simple("invalid", "result_limit");

        Parsed parsed;
        try { parsed = parse(ld.bytes(), h); } catch (Reject r) { return simple("invalid", r.code); }
        final Parsed p = parsed;

        // 서버가 직접 확인하는 것(T9, H1, M3, M4, M6): 하나라도 걸리면 자동 적용 대신 확인 대기.
        Set<String> reasons = new LinkedHashSet<>();
        if (!"complete".equals(p.status())) reasons.add("status_not_complete");
        if (p.nonzero() > 0) reasons.add("exit_nonzero");
        Set<String> allow = new HashSet<>(List.of(h.allow().split("\n")));
        for (String f : p.files()) {
            Path fp = ld.dir().resolve(f).normalize();
            if (!fp.startsWith(ld.dir()) || !Files.isRegularFile(fp, LinkOption.NOFOLLOW_LINKS)) { reasons.add("files_missing"); break; }
        }
        Scan sc = scan(ld.dir(), allow);
        if (sc.violations() > 0 || sc.truncated()) reasons.add("out_of_scope");
        String me = System.getProperty("user.name", "");
        if (aclShared(aclProbe.apply(base), me) || aclShared(aclProbe.apply(ld.dir()), me)) reasons.add("root_shared");
        if (!ownerIsMe(ownerProbe.apply(ld.dir())) || !ownerIsMe(ownerProbe.apply(ld.dir().resolve(HandoffService.RESULT_FILE)))) reasons.add("owner");
        if (remoteProbe.apply(base)) reasons.add("remote");
        if (ld.hardLink()) reasons.add("hardlink");
        try {
            if (ld.mtime().toInstant().isBefore(OffsetDateTime.parse(h.createdAt()).toInstant().minusSeconds(2))) reasons.add("stale_file");
        } catch (RuntimeException e) { reasons.add("stale_file"); }
        Long latest = jdbc.queryForObject("SELECT MAX(id) FROM design_handoffs WHERE design_id=?", Long.class, id);
        if (latest == null || latest != hid) reasons.add("not_latest");
        Integer undone = jdbc.queryForObject("SELECT COUNT(*) FROM design_handoff_results WHERE handoff_id=? AND state='undone'", Integer.class, hid);
        if (undone != null && undone > 0) reasons.add("undo_before");
        Map<String, long[]> links = new HashMap<>();   // ref -> {issueId, kind(1=new, 0=그 밖)}
        jdbc.query("SELECT l.ref, l.issue_id, l.kind FROM design_issue_links l JOIN issues s ON s.id=l.issue_id WHERE l.design_id=? AND s.project_id=?",
                rs -> { links.put(rs.getString(1), new long[] {rs.getLong(2), "new".equals(rs.getString(3)) ? 1 : 0}); }, id, pid);
        Map<String, String> kinds = new HashMap<>();
        jdbc.query("SELECT ref, kind FROM design_issue_links WHERE design_id=?", rs -> { kinds.put(rs.getString(1), rs.getString(2)); }, id);
        for (var e : p.tasks().entrySet()) {
            if (!"충족".equals(e.getValue())) continue;
            long[] l = links.get(e.getKey());
            if (l == null) reasons.add("link_missing"); else if (l[1] != 1) reasons.add("link_unsure");
        }
        boolean auto = reasons.isEmpty();

        long rid;
        try {
            rid = tx.execute(s -> {
                String t = now();
                jdbc.update("INSERT INTO design_handoff_results (handoff_id, file_sha256, result_status, state, mode, reasons, created_at, applied_at) VALUES (?,?,?,?,?,?,?,?)",
                        hid, sha, p.status(), auto ? "applied" : "pending", auto ? "auto" : "confirm", String.join(",", reasons), t, auto ? t : null);
                long newId = jdbc.queryForObject("SELECT id FROM design_handoff_results WHERE handoff_id=? AND file_sha256=?", Long.class, hid, sha);
                for (var e : p.tasks().entrySet()) {
                    long[] l = links.get(e.getKey());
                    jdbc.update("INSERT INTO design_handoff_result_items (result_id, ref, issue_id, link_kind, claimed) VALUES (?,?,?,?,?)",
                            newId, e.getKey(), l == null ? null : l[0], kinds.get(e.getKey()), e.getValue());
                }
                if (auto) applyItems(newId, pid, t);
                return newId;
            });
        } catch (DuplicateKeyException dup) {   // 동시 호출이 같은 파일을 먼저 반영했다
            List<RRow> again = jdbc.query("SELECT id, state, file_sha256, result_status, mode, reasons FROM design_handoff_results WHERE handoff_id=? AND file_sha256=?",
                    (rs, i) -> new RRow(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6)), hid, sha);
            if (again.isEmpty()) throw dup;
            return existingView(h, again.get(0), pid, Map.of());
        }
        log.info("handoff result synced handoffId={} mode={} tasks={} reasons={} nonzero={}", hid, auto ? "auto" : "confirm", p.tasks().size(), reasons.size(), p.nonzero());
        Map<String, Object> out = view(rid, pid, p.notes());
        Map<String, Object> cmds = new LinkedHashMap<>();
        cmds.put("count", p.commands()); cmds.put("nonzero", p.nonzero());
        out.put("commands", cmds);
        if (sc.dotFile()) out.put("warnDotFile", true);
        return out;
    }

    private Map<String, Object> existingView(H h, RRow r, long pid, Map<String, String> notes) {
        Map<String, Object> out = view(r.id(), pid, notes);
        if ("pending".equals(r.state())) return out;   // 아직 확인 대기: 같은 모습으로 다시 보여 준다
        out.put("state", "already");
        out.put("resultState", r.state());
        return out;
    }

    /** 충족으로 보고된 작업의 이슈를 done 으로(§12 M6: 행 잠금 + 조건부 UPDATE, 갱신 행 수로 from_status 기록). done 을 되돌리지 않는다. */
    private void applyItems(long rid, long pid, String t) {
        List<Object[]> items = jdbc.query("SELECT ref, issue_id FROM design_handoff_result_items WHERE result_id=? AND claimed='충족' AND issue_id IS NOT NULL",
                (rs, i) -> new Object[] {rs.getString(1), rs.getLong(2)}, rid);
        for (Object[] it : items) {
            long iid = (Long) it[1];
            List<String> st = jdbc.queryForList("SELECT status FROM issues WHERE id=? AND project_id=? FOR UPDATE", String.class, iid, pid);
            if (st.isEmpty()) continue;
            String cur = st.get(0);
            if ("done".equals(cur)) {
                jdbc.update("UPDATE design_handoff_result_items SET from_status='done', to_status='done' WHERE result_id=? AND ref=?", rid, it[0]);
            } else if ("todo".equals(cur) || "doing".equals(cur)) {
                int n = jdbc.update("UPDATE issues SET status='done', updated_at=? WHERE id=? AND project_id=? AND status IN ('todo','doing')", t, iid, pid);
                if (n == 1) jdbc.update("UPDATE design_handoff_result_items SET from_status=?, to_status='done' WHERE result_id=? AND ref=?", cur, rid, it[0]);
            }
        }
    }

    /** 응답용 보기: 작업별 보고·연결된 이슈 제목·바뀐 내용. 명령·note 본문은 저장하지 않으므로 방금 읽은 note 만 담는다. */
    Map<String, Object> view(long rid, long pid, Map<String, String> notes) {
        RRow r = jdbc.query("SELECT id, state, file_sha256, result_status, mode, reasons FROM design_handoff_results WHERE id=?",
                (rs, i) -> new RRow(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6)), rid).get(0);
        String key = jdbc.queryForObject("SELECT proj_key FROM projects WHERE id=?", String.class, pid);
        List<Map<String, Object>> tasks = jdbc.query("SELECT i.ref, i.claimed, i.link_kind, i.from_status, i.to_status, s.title, s.num FROM design_handoff_result_items i LEFT JOIN issues s ON s.id=i.issue_id WHERE i.result_id=?", (rs, n) -> {
            String ref = rs.getString(1), claimed = rs.getString(2), from = rs.getString(4), to = rs.getString(5);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("ref", ref); m.put("claimed", claimed); m.put("link", rs.getString(3));
            m.put("issueTitle", rs.getString(6)); m.put("issue", rs.getString(7) == null ? null : key + "-" + rs.getString(7));
            String change = to != null && !to.equals(from) ? "done" : to != null ? "unchanged" : ("pending".equals(r.state()) && "충족".equals(claimed) && rs.getString(6) != null ? "pending" : "none");
            m.put("change", change); m.put("note", notes.getOrDefault(ref, ""));
            return m;
        }, rid);
        tasks.sort(Comparator.comparingInt(m -> Integer.parseInt(String.valueOf(m.get("ref")).substring(1))));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("state", "pending".equals(r.state()) ? "needs_confirm" : r.state()); out.put("resultId", rid); out.put("mode", r.mode());
        out.put("resultStatus", r.status());
        out.put("reasons", r.reasons().isEmpty() ? List.of() : List.of(r.reasons().split(",")));
        out.put("tasks", tasks);
        return out;
    }

    /* ───────── confirm / undo ───────── */

    public Map<String, Object> confirm(HubService.User u, long pid, long id, long hid, long rid) {
        rate("u" + u.id(), syncUserPerMin);
        H h = chain(u, pid, id, hid);
        rate("h" + hid, syncHandoffPerMin);
        RRow r = resultRow(hid, rid);
        if (!"pending".equals(r.state())) throw new ApiException(409, "result_state", "확인이 필요한 결과가 아니에요.");
        Path base = handoff.resolveRoot();
        if (!designStillLatest(u, pid, id, h)) throw new ApiException(409, "design_changed", "설계가 바뀌었거나 새로 내보내서 이 결과는 오래됐어요.");
        Loaded ld = load(base, h);
        if (!"ok".equals(ld.state()) || !sha256(ld.bytes()).equals(r.sha())) throw new ApiException(409, "result_changed", "결과 파일이 바뀌었어요. 다시 확인해 주세요.");
        tx.executeWithoutResult(s -> {
            String t = now();
            if (jdbc.update("UPDATE design_handoff_results SET state='applied', mode='confirm', applied_at=? WHERE id=? AND handoff_id=? AND state='pending'", t, rid, hid) != 1)
                throw new ApiException(409, "result_state", "확인이 필요한 결과가 아니에요.");
            applyItems(rid, pid, t);
        });
        log.info("handoff result confirmed handoffId={} resultId={}", hid, rid);
        return view(rid, pid, Map.of());
    }

    public Map<String, Object> undo(HubService.User u, long pid, long id, long hid, long rid) {
        rate("u" + u.id(), syncUserPerMin);
        chain(u, pid, id, hid);
        rate("h" + hid, syncHandoffPerMin);
        RRow r = resultRow(hid, rid);
        if (!"applied".equals(r.state())) throw new ApiException(409, "result_state", "되돌릴 수 있는 결과가 아니에요.");
        int[] cnt = {0, 0};
        tx.executeWithoutResult(s -> {
            String t = now();
            if (jdbc.update("UPDATE design_handoff_results SET state='undone' WHERE id=? AND handoff_id=? AND state='applied'", rid, hid) != 1)
                throw new ApiException(409, "result_state", "되돌릴 수 있는 결과가 아니에요.");
            List<Object[]> items = jdbc.query("SELECT issue_id, from_status, to_status FROM design_handoff_result_items WHERE result_id=? AND to_status IS NOT NULL AND from_status IS NOT NULL AND issue_id IS NOT NULL",
                    (rs, i) -> new Object[] {rs.getLong(1), rs.getString(2), rs.getString(3)}, rid);
            for (Object[] it : items) {
                if (it[1].equals(it[2])) continue;
                // 그 사이 사용자가 옮겼으면(현재 상태가 to_status 가 아니면) 건너뛴다.
                int n = jdbc.update("UPDATE issues SET status=?, updated_at=? WHERE id=? AND project_id=? AND status=?", it[1], t, it[0], pid, it[2]);
                if (n == 1) cnt[0]++; else cnt[1]++;
            }
        });
        log.info("handoff result undone handoffId={} resultId={} restored={} skipped={}", hid, rid, cnt[0], cnt[1]);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("state", "undone"); out.put("resultId", rid); out.put("restored", cnt[0]); out.put("skipped", cnt[1]);
        return out;
    }
}
