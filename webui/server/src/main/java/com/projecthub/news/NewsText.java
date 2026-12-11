package com.projecthub.news;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;

import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;

/** RSS 파싱과 텍스트 정리 도구. 상태 없음. */
public final class NewsText {
    private NewsText() {}

    public static final ZoneOffset KST = ZoneOffset.ofHours(9);
    public static final DateTimeFormatter ISO_KST = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssxxx");
    public static final int SUMMARY_MAX = 140;
    public static final int MAX_ITEMS_PER_FEED = 100;

    /** 피드에서 읽은 항목. content:encoded 는 읽지 않으므로 여기에 없다. */
    public record Item(String title, String link, String summary, OffsetDateTime published) {}

    /* ───────── XML (XXE 차단) ───────── */

    static DocumentBuilder secureBuilder() throws Exception {
        DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
        f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true); // DTD·엔티티 선언 자체를 거부
        f.setFeature("http://xml.org/sax/features/external-general-entities", false);
        f.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        f.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
        f.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        f.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        f.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        f.setXIncludeAware(false);
        f.setExpandEntityReferences(false);
        f.setNamespaceAware(true);
        return f.newDocumentBuilder();
    }

    /** RSS 2.0 의 item 들. 형식이 잘못됐거나 DOCTYPE 이 있으면 예외(호출한 쪽이 parse_error 로 기록). */
    public static List<Item> parseRss(byte[] xml, OffsetDateTime fetchedAt) throws Exception {
        Document doc = secureBuilder().parse(new ByteArrayInputStream(xml));
        List<Item> out = new ArrayList<>();
        var items = doc.getElementsByTagName("item");
        for (int i = 0; i < items.getLength() && out.size() < MAX_ITEMS_PER_FEED; i++) {
            Element it = (Element) items.item(i);
            String title = toText(childText(it, "title"));
            String link = childText(it, "link").trim();
            if (title.isEmpty() || !safeLink(link)) continue;
            String summary = summarize(childText(it, "description"));
            OffsetDateTime pub = parseDate(childText(it, "pubDate"));
            if (pub == null) pub = parseDate(childText(it, "date")); // dc:date
            if (pub == null || pub.isAfter(fetchedAt.plusHours(24))) pub = fetchedAt;
            out.add(new Item(clip(title, 300), clip(link, 600), summary, pub.withOffsetSameInstant(KST)));
        }
        return out;
    }

    /** 직계 자식 중 localName 이 같은 첫 요소의 텍스트 (content:encoded 는 이름이 달라 읽지 않는다). */
    private static String childText(Element parent, String local) {
        for (Node n = parent.getFirstChild(); n != null; n = n.getNextSibling())
            if (n instanceof Element e && local.equals(e.getLocalName() != null ? e.getLocalName() : e.getTagName())
                    && !"encoded".equals(e.getLocalName())) return e.getTextContent() == null ? "" : e.getTextContent();
        return "";
    }

    /** http/https 링크만 허용 (javascript: 등 차단). */
    static boolean safeLink(String link) {
        try {
            URI u = URI.create(link);
            return u.getHost() != null && u.getUserInfo() == null && ("http".equalsIgnoreCase(u.getScheme()) || "https".equalsIgnoreCase(u.getScheme()));
        } catch (IllegalArgumentException e) { return false; }
    }

    /* ───────── 텍스트 ───────── */

    private static final Pattern TAG = Pattern.compile("<[^>]*>");
    private static final Pattern NUM_ENT = Pattern.compile("&#(x?)([0-9a-fA-F]{1,6});");

    static String unescape(String s) {
        Matcher m = NUM_ENT.matcher(s);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            int cp;
            try { cp = Integer.parseInt(m.group(2), m.group(1).isEmpty() ? 10 : 16); } catch (NumberFormatException e) { cp = 32; }
            String rep = Character.isValidCodePoint(cp) && cp > 31 ? new String(Character.toChars(cp)) : " ";
            m.appendReplacement(sb, Matcher.quoteReplacement(rep));
        }
        m.appendTail(sb);
        return sb.toString().replace("&nbsp;", " ").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"")
                .replace("&apos;", "'").replace("&amp;", "&");
    }

    /** HTML 태그·엔티티를 없애고 공백을 정리한다 (이스케이프가 두 번 된 경우까지). */
    public static String toText(String html) {
        String s = html == null ? "" : html;
        for (int i = 0; i < 3; i++) {
            String next = unescape(TAG.matcher(s).replaceAll(" "));
            if (next.equals(s)) break;
            s = next;
        }
        return s.replaceAll("\\p{Cf}", "").replaceAll("[\\s\\u00A0]+", " ").trim();   // 서식·방향 제어 문자(제로폭·RLO 등)는 제거
    }

    /** 앞 140자에서 문장 경계로 자르고 …를 붙인다. 140자를 넘는 값은 만들지 않는다. */
    public static String summarize(String html) {
        String t = toText(html);
        if (t.length() <= SUMMARY_MAX) return t;
        String head = t.substring(0, SUMMARY_MAX - 1);
        int cut = Math.max(head.lastIndexOf("다."), head.lastIndexOf(". "));
        if (cut >= 40) head = head.substring(0, head.charAt(cut) == '다' ? cut + 2 : cut + 1);
        return head.trim() + "…";
    }

    private static String clip(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }

    /* ───────── 날짜 ───────── */

    private static final Pattern DOW = Pattern.compile("^[A-Za-z]{3},\\s*");
    private static final Pattern COLON_OFFSET = Pattern.compile("([+-]\\d\\d):(\\d\\d)$");
    private static final DateTimeFormatter RFC = DateTimeFormatter.ofPattern("d MMM yyyy HH:mm[:ss] Z", Locale.ENGLISH);

    /** RFC-822(앞자리 0 없음, +0900 / +09:00 / GMT), ISO-8601(+09:00, Z, 오프셋 없음=KST). 못 읽으면 null. */
    public static OffsetDateTime parseDate(String raw) {
        if (raw == null) return null;
        String s = raw.trim();
        if (s.isEmpty()) return null;
        try { return OffsetDateTime.parse(s, DateTimeFormatter.ISO_OFFSET_DATE_TIME); } catch (DateTimeParseException ignore) { }
        try { return java.time.LocalDateTime.parse(s, DateTimeFormatter.ISO_LOCAL_DATE_TIME).atOffset(KST); } catch (DateTimeParseException ignore) { }
        String r = DOW.matcher(s).replaceFirst("");
        r = r.replaceAll("\\s+(GMT|UTC|UT|Z)$", " +0000");
        r = COLON_OFFSET.matcher(r).replaceFirst("$1$2");
        try { return OffsetDateTime.parse(r, RFC); } catch (DateTimeParseException ignore) { }
        return null;
    }

    /* ───────── 링크·제목 정규화, 유사도 ───────── */

    private static final Set<String> DROP_PARAMS = Set.of("cp", "from", "ref");

    /** 호스트 소문자, https 통일, www. 제거, 프래그먼트·utm_*·cp·from·ref 제거, 끝 / 제거. */
    public static String normalizeUrl(String link) {
        try {
            URI u = URI.create(link.trim());
            String host = u.getHost().toLowerCase(Locale.ROOT);
            if (host.startsWith("www.")) host = host.substring(4);
            String path = u.getRawPath() == null ? "" : u.getRawPath();
            while (path.length() > 1 && path.endsWith("/")) path = path.substring(0, path.length() - 1);
            if (path.equals("/")) path = "";
            List<String> keep = new ArrayList<>();
            if (u.getRawQuery() != null) for (String p : u.getRawQuery().split("&")) {
                if (p.isEmpty()) continue;
                String k = URLDecoder.decode(p.split("=", 2)[0], StandardCharsets.UTF_8).toLowerCase(Locale.ROOT);
                if (k.startsWith("utm_") || DROP_PARAMS.contains(k)) continue;
                keep.add(p);
            }
            String q = keep.isEmpty() ? "" : "?" + String.join("&", keep);
            String key = "https://" + host + (u.getPort() > 0 && u.getPort() != 443 && u.getPort() != 80 ? ":" + u.getPort() : "") + path + q;
            return key.length() <= 600 ? key : key.substring(0, 600);
        } catch (RuntimeException e) { return null; }
    }

    private static final Pattern PREFIX_TAGS = Pattern.compile("\\[(속보|단독|영상|포토)]");

    /** [속보]·[단독]·[영상]·[포토], 따옴표·말줄임표·공백·기호를 지우고 소문자로. */
    public static String titleKey(String title) {
        String t = PREFIX_TAGS.matcher(title).replaceAll("");
        StringBuilder sb = new StringBuilder();
        t.codePoints().forEach(cp -> { if (Character.isLetterOrDigit(cp)) sb.appendCodePoint(Character.toLowerCase(cp)); });
        return sb.length() > 200 ? sb.substring(0, 200) : sb.toString();
    }

    /** 문자 2-gram Jaccard. 너무 짧으면 0. */
    public static double similarity(String a, String b) {
        if (a.length() < 2 || b.length() < 2) return 0;
        Set<String> x = grams(a), y = grams(b);
        int inter = 0;
        for (String g : x) if (y.contains(g)) inter++;
        int union = x.size() + y.size() - inter;
        return union == 0 ? 0 : (double) inter / union;
    }

    /** 화면에 내보내는 링크에서 추적 파라미터(utm_*·cp·from·ref)만 지운다(나머지 모양은 그대로). */
    public static String stripTracking(String link) {
        if (link == null) return null;
        int q = link.indexOf('?');
        if (q < 0) return link;
        int h = link.indexOf('#', q);
        String frag = h < 0 ? "" : link.substring(h), query = link.substring(q + 1, h < 0 ? link.length() : h);
        List<String> keep = new ArrayList<>();
        for (String p : query.split("&")) {
            if (p.isEmpty()) continue;
            String k = p.split("=", 2)[0].toLowerCase(Locale.ROOT);
            if (k.startsWith("utm_") || DROP_PARAMS.contains(k)) continue;
            keep.add(p);
        }
        return link.substring(0, q) + (keep.isEmpty() ? "" : "?" + String.join("&", keep)) + frag;
    }

    private static final Pattern TEMPLATE_BRACKET = Pattern.compile("^\\s*\\[[^\\]]*(중간순위|전적|헤드라인|운세)[^\\]]*\\]");
    /** T-41(research/news-quality-t33.md §3-1): 목록형 대괄호 제목(오늘의 주요일정·전국 주요 신문 톱뉴스·게시판·동정·인사·부고·알림). */
    private static final Pattern TEMPLATE_LIST = Pattern.compile(
            "^\\s*\\[(오늘의 )?(주요일정|국회일정)[^\\]]*\\]|^\\s*\\[전국 주요 신문[^\\]]*\\]|^\\s*\\[(게시판|동정|인사|부고|알림)[^\\]]*\\]");
    /** T-41(§3-2): 지역 날씨 예보 제목(`가나시 흐리고 가끔 비…예상 강수량 5~10㎜`). 지역만 다른 같은 틀이라 묶으면 안 된다. */
    private static final Pattern TEMPLATE_FORECAST = Pattern.compile("^[가-힣·,\\s]{2,14}\\s(흐리고|맑고|구름)[^…]*…?.*(㎜|낮 최고|기온)");
    private static final Pattern TEMPLATE_DATE =Pattern.compile("^\\s*\\d+월\\s?\\d+일");
    private static final Pattern PHOTO = Pattern.compile("^\\s*\\[(사진|포토)]");
    static final int MIN_KEY_LEN = 12;
    /** T-38(research/cluster-threshold-t31.md §2): 지역별 기상 특보 발효·해제 알림은 지역만 다른 다른 사건인데 제목이 거의 같다. 제목 전체가 특보 문구로 끝나고 40자 이하일 때만 가드(뉴스 문장 제목은 안 걸림). */
    private static final Pattern WEATHER_ALERT = Pattern.compile("(풍랑|강풍|대설|한파|폭염|건조|황사|안개|너울|폭풍해일|호우|태풍)\\s?(주의보|경보|특보)(\\s?(발효|해제|유지|확대|격상|발령))?\\s*$");
    static final int ALERT_MAX_LEN = 40;

    /** 정형(템플릿) 제목: 서로 다른 날·내용이 같은 틀을 써서 유사도만으로는 오묶음이 생긴다(research/news-eval-t5.md §6). 이런 제목은 자동으로 묶지 않는다. */
    public static boolean templateTitle(String title, String titleKey) {
        return TEMPLATE_BRACKET.matcher(title).find() || TEMPLATE_DATE.matcher(title).find() || titleKey.length() < MIN_KEY_LEN
                || TEMPLATE_LIST.matcher(title).find() || TEMPLATE_FORECAST.matcher(title).find() || weatherAlert(title);
    }

    /** 지역별 특보 발효·해제 알림 제목인지(정규식 + 길이 40 이하). */
    public static boolean weatherAlert(String title) {
        String t = title.strip();
        return t.length() <= ALERT_MAX_LEN && WEATHER_ALERT.matcher(t).find();
    }

    /** 같은 출처 안의 [사진]·[포토] 연작은 묶지 않는다. */
    public static boolean photoSeries(String titleA, String srcA, String titleB, String srcB) {
        return srcA != null && srcA.equals(srcB) && PHOTO.matcher(titleA).find() && PHOTO.matcher(titleB).find();
    }

    private static Set<String> grams(String s) {
        Set<String> g = new HashSet<>();
        for (int i = 0; i + 2 <= s.length(); i++) g.add(s.substring(i, i + 2));
        return g;
    }
}
