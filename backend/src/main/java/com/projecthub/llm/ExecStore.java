package com.projecthub.llm;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import com.projecthub.ApiException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 실행기 결과 폴더와 파일 쓰기 — executor-design §4·§7·§8. 서버는 파일을 실행하지 않고, 모델 프로세스와 결과 폴더는 분리돼 있다.
 * 폴더: {root}/{userId}/{projectId}-{runId}/ (매 실행 새 빈 폴더), 목록(manifest)은 폴더 옆 {projectId}-{runId}.manifest.json — 폴더에 몰래 넣은 파일은 목록 밖이라 읽기·zip 에 안 나온다.
 */
public class ExecStore {
    static final int MAX_FILES = 30, MAX_FILE_BYTES = 100 * 1024, MAX_TOTAL_BYTES = 1024 * 1024, MAX_CALL_BYTES = 20 * 1024;
    static final String NOTICE = "배포는 직접 해요.";
    static final String NOTICE_SUB = "AI는 파일을 만드는 데까지만 해요. 열어 보고 마음에 들면 내려받아 직접 올려요.";
    static final Pattern RUN_ID = Pattern.compile("[0-9a-f]{32}");

    private final Path root;
    private final ObjectMapper json;

    public ExecStore(Path root, ObjectMapper json) { this.root = root; this.json = json; }

    /* ───────── 기동 검사 ───────── */

    /** exec-root 요건(K-10, E4·E25): 존재하는 폴더, 드라이브 루트·UNC·repo·홈·webui 안·서버 data/logs 형제 아님. 어기면 IllegalStateException. */
    public static Path validateRoot(String configured, Path repo, Path home) { return validateRoot(configured, repo, home, List.of()); }

    /** avoid: DB 파일·로그 폴더처럼 서버가 쓰는 경로. root 가 그 안이거나 그것을 품으면 거부한다(EX-1). */
    public static Path validateRoot(String configured, Path repo, Path home, List<Path> avoid) {
        if (configured == null || configured.isBlank()) throw new IllegalStateException("app.llm.exec.root 가 필요해요.");
        if (configured.startsWith("\\\\") || configured.startsWith("//")) throw new IllegalStateException("exec-root: 네트워크 경로는 쓸 수 없어요.");
        Path p;
        try { p = Path.of(configured).toRealPath(); } catch (IOException | RuntimeException e) { throw new IllegalStateException("exec-root: 존재하는 폴더여야 해요(만들지 않아요)."); }
        if (!Files.isDirectory(p)) throw new IllegalStateException("exec-root: 폴더여야 해요.");
        if (p.getParent() == null) throw new IllegalStateException("exec-root: 드라이브 루트는 쓸 수 없어요.");
        for (Path n : p) if (n.toString().equalsIgnoreCase("webui")) throw new IllegalStateException("exec-root: webui 폴더 안은 쓸 수 없어요.");
        for (Path base : new Path[] {repo, home}) {
            if (base == null) continue;
            Path b;
            try { b = base.toRealPath(); } catch (IOException e) { continue; }
            if (p.startsWith(b) || b.startsWith(p)) throw new IllegalStateException("exec-root: repo·사용자 홈 안(또는 그것을 품는 폴더)은 쓸 수 없어요.");
        }
        for (Path a : avoid) {
            if (a == null) continue;
            Path b = a.toAbsolutePath().normalize();
            try { if (Files.exists(b)) b = b.toRealPath(); } catch (IOException e) { /* 정규화한 값으로 비교 */ }
            if (p.startsWith(b) || b.startsWith(p)) throw new IllegalStateException("exec-root: DB·로그 경로와 겹치면 안 돼요.");
        }
        for (String sib : new String[] {"data", "logs"}) if (Files.exists(p.resolveSibling(sib))) throw new IllegalStateException("exec-root: 서버 data·logs 와 같은 위치에 둘 수 없어요.");
        return p;
    }

    /* ───────── 실행 폴더 ───────── */

    public record Run(long userId, long projectId, String runId, Path dir) {}

    public Run create(long userId, long projectId) {
        String runId = UUID.randomUUID().toString().replace("-", "");
        Path dir = root.resolve(Long.toString(userId)).resolve(projectId + "-" + runId);
        try {
            Files.createDirectories(dir.getParent());
            Files.createDirectory(dir);   // 이미 있으면 실패
        } catch (IOException e) { throw new UncheckedIOException(e); }
        return new Run(userId, projectId, runId, dir);
    }

    /** 소유자·프로젝트·runId 로 폴더를 찾는다. 없으면 null. runId 모양이 아니면 null(경로 조작 차단). */
    public Run find(long userId, long projectId, String runId) {
        if (runId == null || !RUN_ID.matcher(runId).matches()) return null;
        Path dir = root.resolve(Long.toString(userId)).resolve(projectId + "-" + runId);
        return Files.isDirectory(dir, LinkOption.NOFOLLOW_LINKS) ? new Run(userId, projectId, runId, dir) : null;
    }

    private Path manifestPath(Run r) { return r.dir().resolveSibling(r.projectId() + "-" + r.runId() + ".manifest.json"); }

    /** 실행 폴더 안의 경로를 안전하게 얻는다: 정규화한 뒤 폴더의 하위, 중간·최종이 링크(심볼릭·정션)가 아님. 어기면 null. */
    Path safeChild(Run r, String rel) {
        Path base = r.dir().toAbsolutePath().normalize();
        Path p = base.resolve(rel).normalize();
        if (!p.startsWith(base) || p.equals(base)) return null;
        Path cur = base;
        if (isLink(cur)) return null;
        for (Path part : base.relativize(p)) {
            cur = cur.resolve(part);
            if (Files.exists(cur, LinkOption.NOFOLLOW_LINKS) && isLink(cur)) return null;
        }
        return p;
    }

    static boolean isLink(Path p) {
        try {
            if (Files.isSymbolicLink(p)) return true;
            BasicFileAttributes a = Files.readAttributes(p, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
            return a.isOther();   // Windows 정션·재분석 지점은 isOther 로 보인다
        } catch (IOException e) { return true; }
    }

    /* ───────── 모델 출력 적용 ───────── */

    /** 한 번의 적용 결과. */
    public static final class Applied {
        public final List<String> written = new ArrayList<>();
        public final Map<String, Integer> warnings = new LinkedHashMap<>();
        public final Map<String, Integer> dropped = new LinkedHashMap<>();
        public String stoppedReason;   // limit 등
        public long bytes;             // 이번 호출에서 쓴 바이트
        void drop(String kind) { dropped.merge(kind, 1, Integer::sum); }
        void warn(Map<String, Integer> w) { for (var e : w.entrySet()) warnings.merge(e.getKey(), e.getValue(), Integer::sum); }
    }

    /**
     * 모델 한 호출의 출력(JSON 한 덩어리)을 검증해 쓴다. 형식이 틀리면(키 초과·배열 아님·코드펜스·20KB 초과) llm_bad_output.
     * path 는 targets 원소와 바이트 단위로 정확히 같아야 하고(정규화해 받아 주지 않는다), 중복·목록 밖 항목은 그 항목만 폐기한다.
     */
    public Applied apply(Run run, Set<String> targets, Set<String> alreadyWritten, String modelText) { return apply(run, targets, alreadyWritten, modelText, totalBytes(run)); }

    /** priorBytes: 이전 호출들에서 이미 쓴 바이트 합(목록 파일은 finish 때만 생기므로 호출자가 누적해 넘긴다, EX-4). */
    public Applied apply(Run run, Set<String> targets, Set<String> alreadyWritten, String modelText, long priorBytes) {
        String t = modelText == null ? "" : modelText.strip();
        if (!t.startsWith("{") || t.getBytes(StandardCharsets.UTF_8).length > MAX_CALL_BYTES) throw bad();
        JsonNode root;
        try { root = json.readTree(t); } catch (RuntimeException e) { throw bad(); }
        if (root == null || !root.isObject() || root.size() != 1 || !root.has("files") || !root.get("files").isArray()) throw bad();
        Applied out = new Applied();
        Set<String> seen = new LinkedHashSet<>(), lower = new LinkedHashSet<>();
        for (String a : alreadyWritten) lower.add(a.toLowerCase(Locale.ROOT));
        for (JsonNode f : root.get("files")) {   // EX-2: 쓰기 전에 전체 형식을 먼저 확인한다(중간에 틀리면 앞 파일이 폴더에만 남는 일 방지)
            if (!f.isObject() || f.size() != 2 || !f.path("path").isString() || !f.path("content").isString()) throw bad();   // 모르는 키·타입 오류는 호출 거부
        }
        long total = priorBytes;
        int count = alreadyWritten.size();
        for (JsonNode f : root.get("files")) {
            String path = f.get("path").asString(), content = f.get("content").asString();
            if (!targets.contains(path) || !PathRules.valid(path)) { out.drop("path"); continue; }   // 정확 일치 + 경로 규칙
            if (!seen.add(path) || !lower.add(path.toLowerCase(Locale.ROOT))) { out.drop("duplicate"); continue; }   // 같은 호출 안 중복·이전 호출에서 쓴 경로·대소문자만 다른 경로
            byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > MAX_FILE_BYTES) { out.drop("size"); out.stoppedReason = "limit"; continue; }
            if (count >= MAX_FILES || total + bytes.length > MAX_TOTAL_BYTES) { out.drop("limit"); out.stoppedReason = "limit"; break; }
            ExecGuard.Result g = ExecGuard.scan(path, content);
            if (g.content() == null) { out.drop(g.dropKind()); continue; }
            byte[] data = g.content().getBytes(StandardCharsets.UTF_8);
            if (!writeNew(run, path, data)) { out.drop("write"); continue; }
            out.written.add(path); out.warn(g.warnings());
            total += data.length; count++; out.bytes += data.length;
        }
        return out;
    }

    private boolean writeNew(Run run, String rel, byte[] data) {
        Path p = safeChild(run, rel);
        if (p == null) return false;
        try {
            Path parent = p.getParent();
            Path base = run.dir().toAbsolutePath().normalize();
            Path cur = base;
            for (Path part : base.relativize(parent)) {   // 상위 폴더를 하나씩 만들며 링크가 아닌지 확인
                cur = cur.resolve(part);
                if (!Files.exists(cur, LinkOption.NOFOLLOW_LINKS)) Files.createDirectory(cur);
                else if (isLink(cur)) return false;
            }
            Files.write(p, data, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);   // 덮어쓰기 금지
            return true;
        } catch (IOException e) { return false; }
    }

    private long totalBytes(Run run) {
        long n = 0;
        for (Map<String, Object> f : readManifest(run)) n += ((Number) f.get("size")).longValue();
        return n;
    }

    /** README 를 서버 템플릿으로 쓰고 목록을 저장한다(T-27 결정 ③, X-9). 모델은 README 를 만들지 않는다. */
    public Map<String, Object> finish(Run run, List<String> files, String projectName) {
        List<Map<String, Object>> list = new ArrayList<>();
        for (String f : files) list.add(entry(run, f));
        StringBuilder sb = new StringBuilder("# ").append(OutputGuard.scrubField(projectName)).append("\n\n")
                .append("AI가 만든 정적 웹 파일이에요. **검토 전**입니다. 열기 전에 파일을 훑어보세요.\n\n").append("## 만든 파일\n");
        for (var e : list) sb.append("- ").append(e.get("path")).append("\n");
        sb.append("\n").append(NOTICE).append("\n").append(NOTICE_SUB).append("\n");
        byte[] readme = sb.toString().getBytes(StandardCharsets.UTF_8);
        if (writeNew(run, "README.md", readme)) { Map<String, Object> e = new LinkedHashMap<>(); e.put("path", "README.md"); e.put("size", readme.length); list.add(0, e); }
        try { Files.write(manifestPath(run), json.writeValueAsBytes(list), StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING); }
        catch (IOException e) { throw new UncheckedIOException(e); }
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("runId", run.runId()); res.put("files", list); res.put("notice", NOTICE); res.put("noticeSub", NOTICE_SUB);
        return res;
    }

    private Map<String, Object> entry(Run run, String f) {
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("path", f);
        try { e.put("size", Files.size(safeChild(run, f))); } catch (IOException | RuntimeException x) { e.put("size", 0); }
        return e;
    }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> readManifest(Run run) {
        Path m = manifestPath(run);
        if (!Files.isRegularFile(m, LinkOption.NOFOLLOW_LINKS)) return List.of();
        try { return json.readValue(Files.readAllBytes(m), List.class); } catch (IOException | RuntimeException e) { return List.of(); }
    }

    /* ───────── 읽기 ───────── */

    /** 쿼리(디코딩 후)가 목록의 원소와 정확히 같을 때만 내용을 돌려준다. 아니면 null(→404). K-6 */
    public String read(Run run, String path) {
        if (path == null) return null;
        for (Map<String, Object> f : readManifest(run)) {
            if (!path.equals(f.get("path"))) continue;
            Path p = safeChild(run, path);
            if (p == null || !Files.isRegularFile(p, LinkOption.NOFOLLOW_LINKS)) return null;
            try { return Files.readString(p, StandardCharsets.UTF_8); } catch (IOException e) { return null; }
        }
        return null;
    }

    /** 목록의 파일만 압축한다. 엔트리 이름은 경로 규칙으로 다시 검증하고 1MB 를 넘으면 거부한다. K-5 */
    public byte[] zip(Run run) {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        long total = 0;
        try (ZipOutputStream z = new ZipOutputStream(bo, StandardCharsets.UTF_8)) {
            for (Map<String, Object> f : readManifest(run)) {
                String path = (String) f.get("path");
                if (!"README.md".equals(path) && !PathRules.valid(path)) continue;
                Path p = safeChild(run, path);
                if (p == null || !Files.isRegularFile(p, LinkOption.NOFOLLOW_LINKS)) continue;
                byte[] b = Files.readAllBytes(p);
                total += b.length;
                if (total > MAX_TOTAL_BYTES + 4096) throw new ApiException(413, "too_large", "파일이 너무 커서 내려받을 수 없어요.");
                z.putNextEntry(new ZipEntry(path));
                z.write(b);
                z.closeEntry();
            }
        } catch (IOException e) { throw new UncheckedIOException(e); }
        return bo.toByteArray();
    }

    /* ───────── 삭제 ───────── */

    /** 폴더와 목록을 지운다. 링크는 따라가지 않고 링크 자체만 지운다(K-7, X-6). */
    public void delete(Run run) {
        try {
            Files.walkFileTree(run.dir(), new SimpleFileVisitor<>() {
                @Override public FileVisitResult preVisitDirectory(Path d, BasicFileAttributes a) throws IOException {
                    if (!d.equals(run.dir()) && isLink(d)) { Files.delete(d); return FileVisitResult.SKIP_SUBTREE; }   // 링크는 따라가지 않고 링크 자체만 지운다(정션 포함)
                    return FileVisitResult.CONTINUE;
                }
                @Override public FileVisitResult visitFile(Path f, BasicFileAttributes a) throws IOException { Files.delete(f); return FileVisitResult.CONTINUE; }
                @Override public FileVisitResult postVisitDirectory(Path d, IOException e) throws IOException { Files.delete(d); return FileVisitResult.CONTINUE; }
            });   // walkFileTree 는 기본적으로 링크를 따라가지 않는다(FOLLOW_LINKS 를 주지 않음)
            Files.deleteIfExists(manifestPath(run));
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    private static ApiException bad() { return new ApiException(502, "llm_bad_output", Messages.of("llm_bad_output")); }
}
