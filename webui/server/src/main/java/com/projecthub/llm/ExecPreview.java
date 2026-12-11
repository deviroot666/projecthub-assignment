package com.projecthub.llm;

import java.util.HashMap;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.projecthub.ApiException;

/**
 * 개발 결과 미리보기용 한 문서 만들기(security/review-dev-preview.md D-1~D-5). 서버가 목록(manifest)에 있는 파일만 합친다.
 * `<link rel=stylesheet href=X>`·`<script src=X></script>` 에서 X 가 목록 경로와 정확히 일치할 때만 `<style>`·`<script>` 로 바꾸고, 나머지 참조는 그대로 둔다(CSP 가 막는다).
 * 합칠 때 내용 속 `</script`·`</style`·`<!--` 를 이스케이프한다. 모델의 index.html 은 앞에 아무것도 붙이지 않고 그대로 쓴다.
 */
final class ExecPreview {
    private ExecPreview() {}

    static final int MAX_DOC_BYTES = 1_153_434;   // 약 1.1MB
    /** 한 문서에서 인라인으로 바꾸는 참조의 최대 개수(PI-1). 넘으면 합치기를 거부한다. */
    static final int MAX_INLINE_REFS = 30;
    private static final Pattern TYPE_MODULE = Pattern.compile("(?is)\\btype\\s*=\\s*[\"']?\\s*module\\b");
    private static final Pattern LINK = Pattern.compile("(?is)<link\\b([^>]*)>");
    private static final Pattern SCRIPT = Pattern.compile("(?is)<script\\b([^>]*)>\\s*</script\\s*>");
    private static final Pattern REL_CSS = Pattern.compile("(?is)\\brel\\s*=\\s*[\"']?\\s*stylesheet\\b");
    private static final Pattern HREF = Pattern.compile("(?is)\\bhref\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')");
    private static final Pattern SRC = Pattern.compile("(?is)\\bsrc\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')");

    /** reader: 경로 → 목록에 있는 파일의 내용(없으면 null). */
    static String merge(String html, Function<String, String> reader) {
        Budget bud = new Budget(html.length(), reader);
        String out = replace(html, LINK, HREF, bud, true);
        return replace(out, SCRIPT, SRC, bud, false);
    }

    /** 합치는 도중의 참조 수·누적 크기 상한(PI-1). 같은 경로는 한 번만 읽는다. 넘으면 즉시 413. */
    private static final class Budget {
        long size; int refs; final Function<String, String> reader; final Map<String, String> cache = new HashMap<>();
        Budget(long base, Function<String, String> reader) { this.size = base; this.reader = reader; }
        String read(String path) { return cache.computeIfAbsent(path, reader); }
        void add(int bodyLen, int overhead) {
            if (++refs > MAX_INLINE_REFS) throw tooLarge();
            size += bodyLen + overhead;
            if (size > MAX_DOC_BYTES) throw tooLarge();
        }
        static ApiException tooLarge() { return new ApiException(413, "too_large", "파일이 너무 커서 미리볼 수 없어요."); }
    }

    private static String replace(String html, Pattern tag, Pattern attr, Budget bud, boolean css) {
        Matcher m = tag.matcher(html);
        StringBuilder b = new StringBuilder();
        while (m.find()) {
            String attrs = m.group(1);
            String repl = m.group(0);
            if (!css || REL_CSS.matcher(attrs).find()) {
                Matcher a = attr.matcher(attrs);
                if (a.find()) {
                    String ref = a.group(1) != null ? a.group(1) : a.group(2);
                    String ok = css ? (ref.endsWith(".css") ? ref : null) : (ref.endsWith(".js") ? ref : null);
                    String body = ok == null ? null : bud.read(ok);
                    if (body != null) {
                        bud.add(body.length(), 40);   // 이스케이프로 조금 늘 수 있어 여유 포함, 끝난 뒤 바이트 검사는 컨트롤러가 한 번 더 한다
                        String open = !css && TYPE_MODULE.matcher(attrs).find() ? "<script type=\"module\">" : css ? "<style>" : "<script>";
                        repl = css ? open + escape(body, "</style") + "</style>" : open + escape(body, "</script") + "</script>";
                    }
                }
            }
            m.appendReplacement(b, Matcher.quoteReplacement(repl));
        }
        m.appendTail(b);
        return b.toString();
    }

    /** 닫는 태그 시작과 HTML 주석 시작을 이스케이프한다(대소문자 무관). */
    static String escape(String body, String closing) {
        String x = Pattern.compile(Pattern.quote(closing), Pattern.CASE_INSENSITIVE).matcher(body)
                .replaceAll(Matcher.quoteReplacement("<\\/" + closing.substring(2)));
        return x.replace("<!--", "<\\!--");
    }
}
