package com.projecthub.llm;

import java.text.Normalizer;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 실행기(개발 에이전트) 산출 파일 한 개의 내용 검사 — executor-design §0-1·§6·§11, security/review-executor-prompt-v2 R-1~R-5.
 * 모델이 낸 파일은 서버가 실행하지 않고, 이 검사를 통과한 것만 격리 폴더에 쓴다.
 * 폐기(drop): 제어·방향 문자, 비밀 모양, 외부 주소·위험 스킴, 네트워크 쓰기 API(html·js·css). 경고(warn): 위험 호출, 배포 문구. 변경: 문서의 명령 줄 제거, 이메일·경로 마스킹.
 * 정규식은 정직한 실수를 잡는 용도이고 난독화는 못 잡는다(R-9) — 마지막 방어는 서버가 실행하지 않는다는 것과 사용자 검토다.
 */
public final class ExecGuard {
    private ExecGuard() {}

    /** content 가 null 이면 폐기(dropKind 가 이유). warnings 는 종류별 개수. */
    public record Result(String content, String dropKind, Map<String, Integer> warnings) {}

    private static final Pattern CONTROL = Pattern.compile("[\\p{Cc}&&[^\\t\\n\\r]]|[\\p{Cf}\\u2028\\u2029]");
    private static final Pattern XMLNS = Pattern.compile("xmlns(?::xlink)?\\s*=\\s*[\"']http://www\\.w3\\.org/(?:2000/svg|1999/xlink|1998/Math/MathML)[\"']");   // 정확 일치 3종만 예외(R-1)
    private static final Pattern SECRET = Pattern.compile("sk-[A-Za-z0-9_-]{16,}|AKIA[0-9A-Z]{12,}|ghp_[A-Za-z0-9]{20,}|xox[abp]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{20,}|(?<!\\d)\\d{6}-?[1-4]\\d{6}(?!\\d)|-----BEGIN [A-Z ]*(?:PRIVATE KEY|CERTIFICATE)|"
            + "(?<![A-Za-z0-9_-])(?=[A-Za-z0-9_-]*\\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{40,}(?![A-Za-z0-9_-])");
    /** 열릴 때 원격 자원을 가져오거나 외부와 통신하는 모양. 위치(주석·문자열)와 무관하게 본다(R-1). */
    private static final Pattern EXTERNAL = Pattern.compile("(?i)(?:\\b(?:https?|ftp|wss?|file|blob|javascript|vbscript):|\\bdata:[a-z]+/[a-z0-9.+-]+\\s*[;,]|"
            + "(?:src|href|action|formaction|poster|srcset|data|content)\\s*=\\s*[\"']?\\s*(?://|\\\\\\\\)|url\\(\\s*[\"']?\\s*(?://|\\\\\\\\)|@import\\b|\\bimport\\s*\\(|\\bimport\\b[^;\\n]*\\bfrom\\s*[\"'](?:/|\\.\\./)?//|"
            + "<\\s*(?:iframe|object|embed|base|frame|frameset)\\b|http-equiv\\s*=\\s*[\"']?\\s*refresh)");
    private static final Pattern NETWORK = Pattern.compile("(?i)\\bfetch\\s*\\(|\\bXMLHttpRequest\\b|\\bsendBeacon\\b|\\bWebSocket\\b|\\bEventSource\\b|\\bRTCPeerConnection\\b|<\\s*form\\b[^>]*\\baction\\s*=");
    private static final Pattern DANGER = Pattern.compile("\\beval\\s*\\(|\\bFunction\\s*\\(|document\\s*\\.\\s*write|window\\s*\\.\\s*open\\b|clipboard\\s*\\.\\s*read|"
            + "(?:document|window)\\s*\\.\\s*addEventListener\\s*\\(\\s*[\"']key(?:down|press|up)[\"']|set(?:Timeout|Interval)\\s*\\(\\s*[\"'`]|location\\s*\\.\\s*(?:assign|replace)\\s*\\(|\\bpostMessage\\s*\\(|"
            + "(?:window\\s*\\.\\s*)?location\\s*=[^=]|\\bdownload\\s*=");
    private static final Pattern DEPLOY_TEXT = Pattern.compile("(?i)git\\s+push|npm\\s+publish|docker\\s+push|\\bvercel\\b|\\bnetlify\\b|gh-pages|\\bscp\\s|\\bssh\\s");
    static final Pattern COMMAND_LINE = Pattern.compile("(?i)^\\s*(?:[$>]|PS>)?\\s*(?:sudo\\s+)?(?:npm|npx|yarn|pnpm|git|curl|wget|pip3?|docker|vercel|netlify|ssh|scp|node|python3?|powershell|cmd)\\b.*$");

    static boolean isCode(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        return p.endsWith(".html") || p.endsWith(".js") || p.endsWith(".css");
    }

    public static Result scan(String path, String raw) {
        Map<String, Integer> w = new LinkedHashMap<>();
        String norm = raw.replace("\r\n", "\n").replace('\r', '\n');
        String s = OutputGuard.mask(norm);   // EX-3: 마스킹을 먼저 하고 그 결과로 판정·크기 계산
        boolean maskedFirst = !s.equals(norm);
        if (CONTROL.matcher(s).find()) return drop("control");   // 제거가 아니라 폐기: 코드의 의미가 바뀔 수 있다(R-3)
        String probe = Normalizer.normalize(s, Normalizer.Form.NFKC);
        if (SECRET.matcher(probe).find()) return drop("secret");
        boolean code = isCode(path);
        if (code) {
            String x = XMLNS.matcher(probe).replaceAll("");
            if (EXTERNAL.matcher(x).find()) return drop("external");
            if (NETWORK.matcher(x).find()) return drop("network");
            count(w, "danger", DANGER.matcher(x));
        }
        count(w, "deploy_text", DEPLOY_TEXT.matcher(probe));
        if (!code) {   // 문서: 명령 줄은 지운다(경고 수준, 평문 미리보기만 한다)
            StringBuilder b = new StringBuilder();
            int removed = 0;
            boolean inFence = false;
            for (String line : s.split("\n", -1)) {
                if (line.strip().startsWith("```")) { inFence = !inFence; b.append(line).append('\n'); continue; }
                if (COMMAND_LINE.matcher(line).matches() && (inFence || line.stripLeading().startsWith("$") || line.stripLeading().startsWith(">") || line.stripLeading().startsWith("PS>")
                        || DEPLOY_TEXT.matcher(line).find() || line.matches("(?i)^\\s*(?:npm|npx|yarn|pnpm|git|curl|wget|pip3?|docker|sudo)\\s+\\S.*"))) { removed++; continue; }
                b.append(line).append('\n');
            }
            if (removed > 0) { s = b.substring(0, b.length() - 1); w.put("command_lines_removed", removed); }
        }
        if (maskedFirst) w.merge("masked", 1, Integer::sum);
        return new Result(s, null, w);
    }

    private static Result drop(String kind) { return new Result(null, kind, Map.of()); }

    private static void count(Map<String, Integer> w, String key, Matcher m) {
        int n = 0;
        while (m.find()) n++;
        if (n > 0) w.merge(key, n, Integer::sum);
    }
}
