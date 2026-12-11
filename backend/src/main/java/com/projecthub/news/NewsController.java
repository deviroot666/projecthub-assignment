package com.projecthub.news;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.projecthub.ApiException;

/** /api/news/** 는 PUBLIC_PATHS 에 없으므로 기본 거부 정책에 따라 로그인이 필요하다. */
@RestController
public class NewsController {
    private static final Pattern DATE = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");
    private final NewsService news;
    private final NewsClassifier classifier;
    private final NewsCollector collector;

    public NewsController(NewsService news, NewsClassifier classifier, NewsCollector collector) {
        this.news = news;
        this.classifier = classifier;
        this.collector = collector;
    }

    /** GET /api/news?date=2026-12-06&days=1&cat=&keyword=&limit=30 */
    @GetMapping("/api/news")
    Map<String, Object> list(@RequestParam(required = false) String date, @RequestParam(required = false) String days,
                             @RequestParam(required = false) String cat, @RequestParam(required = false) String keyword,
                             @RequestParam(required = false) String limit) {
        OffsetDateTime now = OffsetDateTime.now(NewsText.KST);
        LocalDate d = now.toLocalDate();
        if (date != null) {
            if (!DATE.matcher(date).matches()) throw ApiException.bad("date: YYYY-MM-DD 형식이어야 해요.", "date");
            try { d = LocalDate.parse(date); } catch (DateTimeException e) { throw ApiException.bad("date: 없는 날짜예요.", "date"); }
        }
        int nDays = intParam(days, "days", 1, 3, 1);
        int nLimit = intParam(limit, "limit", 1, 100, 30);
        if (cat != null && !NewsService.CATS.contains(cat)) throw ApiException.bad("cat: " + String.join(", ", NewsService.CATS) + " 중 하나여야 해요.", "cat");
        if (keyword != null && !classifier.keywordNames().contains(keyword)) throw ApiException.bad("keyword: 알 수 없는 키워드예요.", "keyword");
        return news.query(d, nDays, cat, keyword, nLimit, now);
    }

    private static int intParam(String v, String field, int min, int max, int dflt) {
        if (v == null) return dflt;
        try {
            int n = Integer.parseInt(v);
            if (n < min || n > max) throw new NumberFormatException();
            return n;
        } catch (NumberFormatException e) { throw ApiException.bad(field + ": " + min + "~" + max + " 사이 정수여야 해요.", field); }
    }

    /** 로그인한 누구나 부를 수 있지만 서버 전체에서 5분에 한 번만 시작된다. 수집은 백그라운드에서 돈다. */
    @PostMapping("/api/news/refresh")
    ResponseEntity<Map<String, Object>> refresh() {
        collector.requestManualRefresh(OffsetDateTime.now(NewsText.KST));
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(Map.of("ok", true, "message", "새로고침을 시작했어요. 잠시 후 GET /api/news 의 sources 를 확인해 주세요."));
    }
}
