package com.projecthub.tools;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

/**
 * F-9 일회용 데이터 이전 도구: 기존 H2 파일 DB(읽기 전용)를 MariaDB 로 옮긴다.
 * 실행: gradlew.bat migrateH2 -Ph2file=./data/apphub  (환경 변수 DB_HOST·DB_PORT·DB_NAME·DB_USER·DB_PASSWORD)
 * 대상 DB 에 이미 행이 있으면 거부한다(덮어쓰지 않음). 표마다 원본·대상 행 수를 비교해 출력하고, 다르면 종료 코드 1.
 * H2 파일은 열려 있으면(서버 실행 중) 잠겨 있으니 서버를 먼저 끈다. 원본은 읽기만 한다.
 */
public final class H2ToMariaDb {
    /** 외래키 순서(부모 먼저). */
    public static final String[] TABLES = {"users", "sessions", "projects", "issues", "news_items", "news_keywords", "news_source_status",
            "proposal_seen", "project_designs", "proposal_inputs", "exec_runs", "design_handoffs", "design_issue_links",
            "design_handoff_results", "design_handoff_result_items"};

    private H2ToMariaDb() { }

    public static void main(String[] args) throws Exception {
        if (args.length < 1 || args[0].isBlank()) { System.err.println("사용법: H2ToMariaDb <H2 파일 경로(.mv.db 뺀 것, 예 ./data/apphub)>"); System.exit(2); }
        String h2 = args[0].endsWith(".mv.db") ? args[0].substring(0, args[0].length() - 6) : args[0];
        String host = env("DB_HOST", "127.0.0.1"), port = env("DB_PORT", "3306"), name = env("DB_NAME", "projecthub"), user = env("DB_USER", "projecthub");
        String pw = System.getenv("DB_PASSWORD");
        if (pw == null) pw = "";   // 서버와 같게: 없으면 빈 비밀번호(로컬 전용 계정)
        String src = "jdbc:h2:file:" + h2 + ";IFEXISTS=TRUE;ACCESS_MODE_DATA=r";
        String dst = "jdbc:mariadb://" + host + ":" + port + "/" + name;
        try (Connection in = DriverManager.getConnection(src, "sa", ""); Connection out = DriverManager.getConnection(dst, user, pw)) {
            System.exit(run(in, out) ? 0 : 1);
        }
    }

    /** 이전 본체(시험에서도 부른다). 성공이면 true. */
    public static boolean run(Connection in, Connection out) throws Exception {
        applySchema(out);
        for (String t : TABLES) {
            long n = count(out, t);
            if (n > 0) { System.err.println("대상 DB가 비어 있지 않아요(" + t + " " + n + "행). 덮어쓰지 않고 멈춰요."); return false; }
        }
        boolean ok = true;
        out.setAutoCommit(false);
        try (Statement st = out.createStatement()) { st.execute("SET FOREIGN_KEY_CHECKS=0"); } catch (Exception ignored) { /* H2 시험 환경 */ }
        for (String t : TABLES) {
            long copied = copy(in, out, t);
            long a = count(in, t), b = count(out, t);
            System.out.println(String.format("%-30s 원본 %6d  대상 %6d  %s", t, a, b, a == b && copied == a ? "OK" : "불일치"));
            if (a != b || copied != a) ok = false;
        }
        if (ok) out.commit(); else out.rollback();
        out.setAutoCommit(true);
        try (Statement st = out.createStatement()) { st.execute("SET FOREIGN_KEY_CHECKS=1"); } catch (Exception ignored) { /* 같음 */ }
        System.out.println(ok ? "이전 완료" : "이전 실패: 롤백했어요");
        return ok;
    }

    static long copy(Connection in, Connection out, String t) throws Exception {
        long n = 0;
        try (Statement st = in.createStatement(); ResultSet rs = st.executeQuery("SELECT * FROM " + t)) {
            ResultSetMetaData md = rs.getMetaData();
            int c = md.getColumnCount();
            StringBuilder cols = new StringBuilder(), qs = new StringBuilder();
            for (int i = 1; i <= c; i++) { cols.append(i > 1 ? "," : "").append(md.getColumnLabel(i).toLowerCase()); qs.append(i > 1 ? ",?" : "?"); }
            if (!rs.next()) return 0;   // 빈 표는 건너뛴다
            try (PreparedStatement ps = out.prepareStatement("INSERT INTO " + t + " (" + cols + ") VALUES (" + qs + ")")) {
                do {
                    for (int i = 1; i <= c; i++) ps.setObject(i, md.getColumnType(i) == java.sql.Types.CLOB ? rs.getString(i) : rs.getObject(i));
                    ps.executeUpdate();
                    n++;
                } while (rs.next());
            }
        }
        return n;
    }

    public static long count(Connection c, String t) throws Exception {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM " + t)) { rs.next(); return rs.getLong(1); }
    }

    static void applySchema(Connection out) throws Exception {
        String sql;
        try (InputStream is = H2ToMariaDb.class.getResourceAsStream("/schema.sql")) {
            if (is == null) throw new IllegalStateException("schema.sql 없음");
            sql = new String(is.readAllBytes(), StandardCharsets.UTF_8);
        }
        List<String> stmts = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        for (String line : sql.split("\n")) {
            int k = line.indexOf("--");
            if (k >= 0) line = line.substring(0, k);
            cur.append(line).append('\n');
            if (line.trim().endsWith(";")) { stmts.add(cur.toString().trim()); cur.setLength(0); }
        }
        try (Statement st = out.createStatement()) { for (String s : stmts) if (!s.isBlank()) st.execute(s.substring(0, s.length() - 1)); }
    }

    private static String env(String k, String d) { String v = System.getenv(k); return v == null || v.isBlank() ? d : v; }
}
