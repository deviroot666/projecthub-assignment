package com.projecthub.llm;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import tools.jackson.databind.ObjectMapper;

/** 대화 내용 저장은 기본 꺼짐(app.llm.debug-log=false). 켜면 logs/ 에 4000자로 잘라 쓰고 7일 지난 파일은 지운다. */
@Component
public class DebugLog {
    private static final Logger log = LoggerFactory.getLogger(DebugLog.class);
    private final LlmProps props;
    private final ObjectMapper json;

    public DebugLog(LlmProps props, ObjectMapper json) { this.props = props; this.json = json; }

    private static String cut(String s) { return s.length() > 4000 ? s.substring(0, 4000) : s; }

    public void write(String rid, long userId, String mode, String input, String output) {
        if (!props.debugLog) return;
        try {
            Path dir = Path.of(props.logDir);
            Files.createDirectories(dir);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("at", java.time.Instant.now().toString()); m.put("rid", rid); m.put("user", userId); m.put("mode", mode);
            m.put("input", cut(OutputGuard.mask(input))); m.put("output", cut(OutputGuard.mask(output)));
            Files.writeString(dir.resolve("llm-debug-" + LocalDate.now() + ".jsonl"), json.writeValueAsString(m) + "\n", StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.APPEND);
            long cutoff = System.currentTimeMillis() - 7L * 86400_000L;
            try (var s = Files.list(dir)) {
                s.filter(f -> f.getFileName().toString().startsWith("llm-debug-")).forEach(f -> {
                    try { if (Files.getLastModifiedTime(f).toMillis() < cutoff) Files.delete(f); } catch (IOException ignored) { }
                });
            }
        } catch (IOException | RuntimeException e) { log.warn("debug log write failed type={}", e.getClass().getSimpleName()); }
    }
}
