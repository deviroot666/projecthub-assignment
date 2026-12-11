package com.projecthub.llm;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 실행 파일·작업 폴더 경로 검사와 자식 프로세스 환경변수(허용 목록) 구성. */
public final class CliGuard {
    private CliGuard() {}

    /** 자식에게 넘기는 환경변수 이름(그 밖은 모두 제거). */
    public static final List<String> ENV_ALLOW = List.of("SystemRoot", "USERPROFILE", "HOME", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP", "HOMEDRIVE", "HOMEPATH");

    /** 문제 목록(비어 있으면 통과). */
    public static List<String> checkCli(String cliPath, String expectedName, Path serverDir, Path workDir) {
        java.util.ArrayList<String> p = new java.util.ArrayList<>();
        if (cliPath == null || cliPath.isBlank()) { p.add("cli-path 가 비어 있음"); return p; }
        if (cliPath.contains("..")) p.add("cli-path 에 '..' 포함");
        Path path = Path.of(cliPath);
        if (!path.isAbsolute()) { p.add("cli-path 가 절대 경로가 아님"); return p; }
        if (!path.getFileName().toString().equalsIgnoreCase(expectedName)) p.add("파일 이름이 " + expectedName + " 가 아님");
        if (!Files.isRegularFile(path)) { p.add("일반 파일이 아님/없음"); return p; }
        try {
            Path real = path.toRealPath();
            if (serverDir != null && real.startsWith(serverDir.toRealPath())) p.add("cli 가 서버 폴더 안에 있음");
            if (workDir != null && Files.exists(workDir) && real.startsWith(workDir.toRealPath())) p.add("cli 가 작업 폴더 안에 있음");
        } catch (IOException e) { p.add("경로 확인 실패"); }
        return p;
    }

    /** 작업 폴더: 절대 경로, 서버/저장소 밖, 비어 있어야 함(없으면 만든다). */
    public static List<String> checkWorkDir(Path workDir, Path serverDir) {
        java.util.ArrayList<String> p = new java.util.ArrayList<>();
        if (workDir == null || !workDir.isAbsolute()) { p.add("work-dir 가 절대 경로가 아님"); return p; }
        if (workDir.toString().contains("..")) p.add("work-dir 에 '..' 포함");
        try {
            Files.createDirectories(workDir);
            Path real = workDir.toRealPath();
            Path server = serverDir.toRealPath();
            Path repo = server.getParent() == null ? server : server.getParent();
            if (real.startsWith(server) || server.startsWith(real)) p.add("work-dir 가 서버 폴더와 겹침");
            if (real.startsWith(repo) || repo.startsWith(real)) p.add("work-dir 가 저장소(webui)와 겹침");
            try (var s = Files.list(real)) { if (s.findAny().isPresent()) p.add("work-dir 가 비어 있지 않음"); }
        } catch (IOException e) { p.add("work-dir 확인 실패"); }
        return p;
    }

    /** 허용 목록만 담은 환경. PATH 는 cli 폴더 + System32. ANTHROPIC_*·CLAUDE_* 는 절대 넘기지 않는다. */
    public static Map<String, String> childEnv(Map<String, String> parent, Path cli) {
        Map<String, String> env = new LinkedHashMap<>();
        for (String k : ENV_ALLOW) {
            for (Map.Entry<String, String> e : parent.entrySet()) if (e.getKey().equalsIgnoreCase(k) && e.getValue() != null) env.put(k, e.getValue());
        }
        String root = env.getOrDefault("SystemRoot", "C:\\Windows");
        env.put("PATH", cli.getParent() + ";" + root + "\\System32");
        return env;
    }
}
