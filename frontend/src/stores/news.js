import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { api, errText, waitText } from '../api.js';
import { sess } from '../data/project.js';

/* ───────── 뉴스 (서버 모드: /api/news, 데모 모드: 위 NEWS 스냅샷) ───────── */
const NEWS_TIMEOUT_MS = 15000; // 이 안에 응답이 없으면 시간 초과 화면
const str = (v) => (typeof v === 'string' ? v : '');
const strList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
// 서버 응답은 화면에 쓰기 전에 모양을 맞춘다. 모든 글은 React 텍스트로만 그리고, 링크는 safeUrl 을 거친다.
// 서버 응답이 이상해도 화면이 꼬이지 않게: 개수·길이 상한, 빈 id·중복 id는 순번으로 바꾼다(React key 충돌 방지)
const NEWS_MAX_ITEMS = 200;
function uniqIds(list) {
  const seen = new Set();
  return list.map((n, i) => { let id = n.id; if (!id || seen.has(id)) id = `x${i}`; while (seen.has(id)) id += '_'; seen.add(id); return { ...n, id }; });
}
function normNews(d) {
  return {
    date: str(d.date),
    updatedAt: str(d.updatedAt) || null,
    items: uniqIds((Array.isArray(d.items) ? d.items : []).slice(0, NEWS_MAX_ITEMS).filter((n) => n && typeof n === 'object').map((n) => ({
      id: str(n.id).slice(0, 80), cat: str(n.cat).slice(0, 20) || '기타', title: str(n.title).slice(0, 300), sum: str(n.sum).slice(0, 500), url: str(n.url).slice(0, 2000), src: str(n.src).slice(0, 40),
      publishedAt: str(n.publishedAt).slice(0, 40), keywords: strList(n.keywords).slice(0, 10).map((k) => k.slice(0, 40)), alsoIn: strList(n.alsoIn).slice(0, 10).map((k) => k.slice(0, 40)),
    }))),
    keywords: (Array.isArray(d.keywords) ? d.keywords : []).slice(0, 20).filter((x) => x && typeof x === 'object').map((x) => ({ k: str(x.k).slice(0, 40), n: Number.isFinite(x.n) ? x.n : 0 })),
    sources: (Array.isArray(d.sources) ? d.sources : []).slice(0, 30).filter((x) => x && typeof x === 'object').map((x) => ({ id: str(x.id).slice(0, 40), name: str(x.name).slice(0, 40), ok: x.ok === true, stale: x.stale === true, lastOkAt: str(x.lastOkAt).slice(0, 40), lastError: str(x.lastError).slice(0, 60) })),
  };
}
// lastError 코드는 그대로 보이지 않고 사용자 문구로 바꾼다
export const srcReason = (code) => (!code ? '알 수 없는 오류' : /^http_5/.test(code) ? '서버 오류' : /^http_4/.test(code) ? '요청 거부' : ({ timeout: '시간 초과', parse_error: '응답 형식 오류', blocked_host: '연결 차단' })[code] ?? '알 수 없는 오류');
export const fmtTime = (iso) => (iso ? `${iso.slice(5, 10)} ${iso.slice(11, 16)}` : ''); // "…-12-06T14:30…" → "12-06 14:30" (서버가 KST로 줌)
const NEWS_INIT = { phase: 'idle', failKind: '', items: [], keywords: [], sources: [], updatedAt: null, date: '', refreshing: false, progress: null, newIds: [], wait: '', lockUntil: 0, sample: false };
export const useNewsStore = create((set, get) => ({
  ...NEWS_INIT,
  reset: () => set({ ...NEWS_INIT }),
  showSample: () => set({ sample: true }),
  // phase: idle → loading(첫 로딩) → ready | failed(데이터 없음) | stale(이전 데이터 있음). silent면 화면은 그대로 두고 조용히 갱신
  load: async (silent = false) => {
    const ep = sess.n;
    if (!silent && !get().items.length) set({ phase: 'loading' });
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), NEWS_TIMEOUT_MS);
    try {
      const d = await api('GET', '/news?limit=100', undefined, { signal: ctl.signal });
      if (ep === sess.n) set({ ...normNews(d), phase: 'ready', failKind: '' });
    } catch (e) {
      if (ep !== sess.n) return;
      set({ phase: get().items.length ? 'stale' : 'failed', failKind: e.code === 'timeout' ? 'timeout' : 'other' });
    } finally { clearTimeout(timer); }
  },
  // 서버 전체에서 5분에 한 번만 시작된다(429). 시작되면 5초마다 최대 30초 동안 결과를 확인한다.
  refresh: async () => {
    if (get().refreshing || Date.now() < get().lockUntil) return;
    const ep = sess.n, start = Date.now(), before = new Set(get().items.map((i) => i.id));
    set({ refreshing: true, wait: '', progress: { done: 0, total: get().sources.length } });
    try { await api('POST', '/news/refresh'); }
    catch (e) {
      if (ep !== sess.n) return; // 401로 세션이 끝나 화면이 초기화됐으면 옛 안내를 새 세션에 남기지 않는다
      if (e.status !== 409) { // 409(이미 수집 중)는 같은 수집을 기다리면 된다
        if (e.status === 429) { // Retry-After 동안은 버튼을 잠근다(서버가 어차피 또 429를 준다)
          const secs = Math.min(Math.max(parseInt(e.retryAfter, 10) || 60, 1), 600);
          setTimeout(() => { if (ep === sess.n) set({ lockUntil: 0, wait: '' }); }, secs * 1000);
          set({ lockUntil: Date.now() + secs * 1000 });
        }
        set({ refreshing: false, wait: e.status === 429 ? `방금 가져와서 지금은 새로고침할 수 없어요. ${waitText(e)} 뒤에 다시 눌러주세요.` : `새로고침을 시작하지 못했어요. ${errText(e)}` });
        return;
      }
    }
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      if (ep !== sess.n) return;
      await get().load(true);
      const src = get().sources;
      const done = src.filter((x) => x.lastOkAt && Date.parse(x.lastOkAt) >= start - 1000).length;
      set({ progress: { done, total: src.length } });
      if (src.length && done >= src.length) break;
    }
    if (ep !== sess.n) return;
    set({ refreshing: false, progress: null, newIds: get().items.filter((i) => !before.has(i.id)).map((i) => i.id) });
  },
}));
