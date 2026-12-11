package com.projecthub.llm;

import java.math.BigInteger;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 결과 파일(paap-result.json) 전용 엄격 JSON 파서(F-6, 설계 §12 L3). 모델이 쓴 파일은 적대적 입력으로 본다.
 * 거부: 중복 키, 값 뒤에 남은 토큰, 깊이 초과, 잘못된 이스케이프·제어 문자, 선행 0·"+"·NaN 같은 비표준 숫자, 주석·작은따옴표.
 * 결과: Map(LinkedHashMap)·List·String·Long·BigInteger(long 범위 밖 정수)·Double(소수·지수)·Boolean·null.
 */
final class StrictJson {
    static final class Bad extends RuntimeException {
        Bad(String m) { super(m, null, false, false); }
    }

    private final String s;
    private final int maxDepth;
    private int i;

    private StrictJson(String s, int maxDepth) { this.s = s; this.maxDepth = maxDepth; }

    /** 맨 바깥 값이 깊이 1. 어기면 {@link Bad}. */
    static Object parse(String text, int maxDepth) {
        StrictJson p = new StrictJson(text, maxDepth);
        p.ws();
        Object v = p.value(1);
        p.ws();
        if (p.i != text.length()) throw new Bad("trailing");
        return v;
    }

    private void ws() {
        while (i < s.length()) {
            char c = s.charAt(i);
            if (c == ' ' || c == '\t' || c == '\n' || c == '\r') i++; else break;
        }
    }

    private Object value(int depth) {
        if (i >= s.length()) throw new Bad("eof");
        char c = s.charAt(i);
        switch (c) {
            case '{': return object(depth);
            case '[': return array(depth);
            case '"': return string();
            case 't': lit("true"); return Boolean.TRUE;
            case 'f': lit("false"); return Boolean.FALSE;
            case 'n': lit("null"); return null;
            default: return number();
        }
    }

    private void lit(String w) {
        if (!s.startsWith(w, i)) throw new Bad("literal");
        i += w.length();
    }

    private Map<String, Object> object(int depth) {
        if (depth > maxDepth) throw new Bad("depth");
        Map<String, Object> m = new LinkedHashMap<>();
        i++;
        ws();
        if (i < s.length() && s.charAt(i) == '}') { i++; return m; }
        while (true) {
            ws();
            if (i >= s.length() || s.charAt(i) != '"') throw new Bad("key");
            String k = string();
            ws();
            if (i >= s.length() || s.charAt(i) != ':') throw new Bad("colon");
            i++;
            ws();
            Object v = value(depth + 1);
            if (m.containsKey(k)) throw new Bad("duplicate");
            m.put(k, v);
            ws();
            if (i >= s.length()) throw new Bad("eof");
            char c = s.charAt(i++);
            if (c == ',') continue;
            if (c == '}') return m;
            throw new Bad("object");
        }
    }

    private List<Object> array(int depth) {
        if (depth > maxDepth) throw new Bad("depth");
        List<Object> a = new ArrayList<>();
        i++;
        ws();
        if (i < s.length() && s.charAt(i) == ']') { i++; return a; }
        while (true) {
            ws();
            a.add(value(depth + 1));
            ws();
            if (i >= s.length()) throw new Bad("eof");
            char c = s.charAt(i++);
            if (c == ',') continue;
            if (c == ']') return a;
            throw new Bad("array");
        }
    }

    private String string() {
        i++;   // 여는 따옴표
        StringBuilder b = new StringBuilder();
        while (true) {
            if (i >= s.length()) throw new Bad("eof");
            char c = s.charAt(i++);
            if (c == '"') return b.toString();
            if (c < 0x20) throw new Bad("control");
            if (c != '\\') { b.append(c); continue; }
            if (i >= s.length()) throw new Bad("eof");
            char e = s.charAt(i++);
            switch (e) {
                case '"': b.append('"'); break;
                case '\\': b.append('\\'); break;
                case '/': b.append('/'); break;
                case 'b': b.append('\b'); break;
                case 'f': b.append('\f'); break;
                case 'n': b.append('\n'); break;
                case 'r': b.append('\r'); break;
                case 't': b.append('\t'); break;
                case 'u':
                    if (i + 4 > s.length()) throw new Bad("unicode");
                    int cp = 0;
                    for (int k = 0; k < 4; k++) {
                        int d = Character.digit(s.charAt(i + k), 16);
                        if (d < 0) throw new Bad("unicode");
                        cp = cp * 16 + d;
                    }
                    i += 4;
                    b.append((char) cp);
                    break;
                default: throw new Bad("escape");
            }
        }
    }

    private Object number() {
        int st = i;
        if (i < s.length() && s.charAt(i) == '-') i++;
        if (i >= s.length()) throw new Bad("number");
        char c = s.charAt(i);
        if (c == '0') i++;
        else if (c >= '1' && c <= '9') { while (i < s.length() && Character.isDigit(s.charAt(i)) && s.charAt(i) < 128) i++; }
        else throw new Bad("number");
        boolean frac = false;
        if (i < s.length() && s.charAt(i) == '.') {
            frac = true; i++;
            int d0 = i;
            while (i < s.length() && s.charAt(i) >= '0' && s.charAt(i) <= '9') i++;
            if (i == d0) throw new Bad("number");
        }
        if (i < s.length() && (s.charAt(i) == 'e' || s.charAt(i) == 'E')) {
            frac = true; i++;
            if (i < s.length() && (s.charAt(i) == '+' || s.charAt(i) == '-')) i++;
            int d0 = i;
            while (i < s.length() && s.charAt(i) >= '0' && s.charAt(i) <= '9') i++;
            if (i == d0) throw new Bad("number");
        }
        String t = s.substring(st, i);
        if (frac) return Double.valueOf(t);
        BigInteger bi = new BigInteger(t);
        return bi.bitLength() < 64 ? (Object) Long.valueOf(bi.longValue()) : bi;
    }
}
