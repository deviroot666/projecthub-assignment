import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { api, HUB_HDR } from '../api.js';
import { isDemo, useAuthStore } from '../store.js';
import { usePipeStore } from './pipe.js';

/* ───────── 개발 단계 (데모 데이터: 서버 API 없음. design-notes/pipeline-stage-states.md v01~v12) ───────── */
export const DEV_MAX_FILES = 30;
export const DEV_STEPS = ['준비', '파일 만들기', '정리'];
export const DEV_FILES = {
  camp: [
    ['README.md', ['# 겨울철 캠핑장 한파 대비 점검 도구', '', '## 실행 방법', '1. 이 폴더의 index.html을 브라우저로 엽니다.', '2. 체크 항목을 눌러 점검을 시작합니다.', '', '## 주의', '- 참고용이며 안전을 보증하지 않습니다.']],
    ['index.html', ['<!doctype html>', '<html lang="ko">', '<head><meta charset="utf-8"><title>한파 대비 점검<\/title><\/head>', '<body><main id="app"><\/main><script src="src/app.js"><\/script><\/body>', '<\/html>']],
    ['src/rules.js', ['// 점검 결과 등급 규칙(예시)', 'export const GRADES = ["양호", "주의", "위험"];', 'export function grade(score) {', '  return score >= 8 ? 2 : score >= 4 ? 1 : 0;', '}']],
    ['src/checklist.js', ['export const ITEMS = [', '  { id: "stove", label: "난로 일산화탄소 경보기를 챙겼다" },', '  { id: "tent", label: "텐트 결로·환기구를 확인했다" },', '  { id: "ice", label: "진입로 결빙을 확인했다" },', '];']],
    ['src/app.js', ['import { ITEMS } from "./checklist.js";', 'import { grade } from "./rules.js";', 'const app = document.getElementById("app");', 'app.textContent = `점검 항목 ${ITEMS.length}개`;']],
    ['style.css', ['body { font-family: sans-serif; margin: 2rem; }', 'main { max-width: 640px; }']],
    ['data/items.json', ['{ "version": 1, "items": 12 }']],
  ],
  other: [
    ['README.md', ['# 독서 모임 날짜 투표 앱', '', '## 실행 방법', '1. 이 폴더의 index.html을 브라우저로 엽니다.', '2. 모임을 만들고 후보 날짜에 투표합니다.']],
    ['index.html', ['<!doctype html>', '<html lang="ko">', '<head><meta charset="utf-8"><title>날짜 투표<\/title><\/head>', '<body><main id="app"><\/main><script src="src/app.js"><\/script><\/body>', '<\/html>']],
    ['src/vote.js', ['export function tally(votes) {', '  const out = {};', '  for (const v of votes) out[v.date] = (out[v.date] ?? 0) + 1;', '  return out;', '}']],
    ['src/app.js', ['import { tally } from "./vote.js";', 'document.getElementById("app").textContent = "투표를 시작해요";']],
    ['style.css', ['body { font-family: sans-serif; margin: 2rem; }']],
  ],
};
const DEV_SCENARIOS = [['camp', '결과 보기(캠핑 점검 예시)'], ['other', '결과 보기(다른 주제 예시)'], ['timeout', '시간 초과로 실패'], ['outside', '폴더 밖 쓰기를 막고 멈춤'], ['net', '서버 연결 끊김'], ['filelimit', '파일 한도(40개)에 도달'], ['quota', '시작 불가: 구독 한도'], ['daily', '시작 불가: 하루 횟수'], ['busy', '시작 불가: 다른 개발 진행 중']];
export const devMade = (d) => Math.min(d.files, DEV_FILES[d.scenario === 'other' ? 'other' : 'camp'].length);
export const mmss = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
let devTimer = 0, devSeq = 0, devCtl = null, devTick = 0;
export const DEV_LIVE_MAX = 30; // 서버 ExecStore.MAX_FILES
// 시작 요청이 JSON 오류로 거절될 때(스트림 시작 전) 화면 상태로 바꾼다
function devErr(status, code, details, retryAfter) {
  const sec = parseInt(retryAfter, 10), rs = Number.isFinite(sec) && sec > 0 ? sec : Number.isFinite(details?.retryAfterSec) ? details.retryAfterSec : 0;
  if (code === 'llm_unavailable') return { phase: 'off' };
  if (['design_not_approved', 'exec_exists', 'design_changed', 'design_too_large', 'exec_limit'].includes(code)) return { phase: 'blocked', why: code };
  if (code === 'exec_busy' || code === 'llm_busy') return { phase: 'limit', why: 'busy' };
  if (code === 'rate_limited') return details?.kind === 'exec_day' ? { phase: 'limit', why: 'daily', until: Date.now() + (rs || 3600) * 1000 } : { phase: 'limit', why: 'busy' };
  if (code === 'llm_quota_exhausted') return { phase: 'limit', why: 'quota', until: Date.now() + (rs || 1800) * 1000 };
  if (status === 400 && details?.field === 'confirmKey') return { phase: 'confirm', keyBad: true };
  return { phase: 'failed', why: 'service' };
}
export const DEV_STOP = { limit: ['파일 한도(30개 또는 합계 1MB)에 도달해 중간에 멈췄어요', '정해 둔 한도까지만 만들어서 완성되지 않았을 수 있어요.'], time: ['시간(15분)이 다 돼서 중간에 멈췄어요', '만든 파일까지만 남아 있어요.'], calls: ['AI 호출 횟수(8회)를 다 써서 중간에 멈췄어요', '만든 파일까지만 남아 있어요.'], quota: ['구독 사용량 한도에 가까워 중간에 멈췄어요', '나중에 새로 시작할 수 있어요.'], bad_output: ['AI가 쓸 수 있는 파일을 만들지 못해 중간에 멈췄어요', '만든 파일까지만 남아 있어요.'] };
const DEV_INIT = { files: 0, elapsed: 0, phase: 'confirm', key: '', cancelAsk: false, discardAsk: false, why: '', issueCards: [{ id: 'a', t: 'PRJ-1', st: 'wait' }], nonce: 1 };
export const useDevStore = create((set, get) => ({
  dev: null,
  reset: () => { clearInterval(devTimer); clearInterval(devTick); devSeq++; devCtl?.abort(); set({ dev: null }); },
  _d: (patch) => set((s) => (s.dev ? { dev: { ...s.dev, ...patch, nonce: s.dev.nonce + (patch.phase && patch.phase !== s.dev.phase ? 1 : 0) } } : {})),
  // 설계 승인 화면에서 [개발 시작…]: 시작 불가 3종은 바로 한도 화면, 그 밖엔 시작 확인
  open: (scenario) => {
    const pd = usePipeStore.getState().design;
    if (!isDemo() && pd?.live?.id && pd.projId) { set({ dev: { ...DEV_INIT, live: true, pid: pd.projId, designId: pd.live.id, scenario: 'live', phase: 'confirm', view: 'plain', pv: 'closed', fileList: [], contents: null, runId: null, step: 0, of: 0, keyBad: false, until: Date.now() } }); return; }
    const lim = ['quota', 'daily', 'busy'].includes(scenario);
    set({ dev: { ...DEV_INIT, scenario, phase: lim ? 'limit' : 'confirm', why: lim ? scenario : '', until: Date.now() + 90 * 60000 } });
  },
  close: () => { clearInterval(devTimer); clearInterval(devTick); devSeq++; devCtl?.abort(); set({ dev: null }); },
  setKey: (key) => get()._d({ key }),
  run: () => {
    if (get().dev?.live) return get()._runLive();
    const sc = get().dev?.scenario; clearInterval(devTimer);
    const total = DEV_FILES[sc === 'other' ? 'other' : 'camp'].length;
    get()._d({ phase: 'running', files: 0, elapsed: 0, cancelAsk: false, discardAsk: false, key: '' });
    devTimer = setInterval(() => {
      const d = get().dev;
      if (!d || d.phase !== 'running') return clearInterval(devTimer);
      if (d.cancelAsk) return; // 취소 확인 중엔 진행을 멈춰 둔다(데모)
      const files = sc === 'filelimit' ? Math.min(DEV_MAX_FILES, d.files + 8) : d.files + 1, elapsed = d.elapsed + 40;
      const stop = (phase, why) => { clearInterval(devTimer); get()._d({ phase, why, files, elapsed }); };
      if (sc === 'timeout' && files >= 5) return stop('failed', 'timeout');
      if (sc === 'outside' && files >= 3) return stop('failed', 'outside');
      if (sc === 'net' && files >= 4) return stop('failed', 'net');
      if (sc === 'filelimit' && files >= DEV_MAX_FILES) return stop('stopped', 'files');
      if (sc !== 'filelimit' && files > total) { clearInterval(devTimer); return get()._d({ phase: 'result', files: total, elapsed, at: Date.now() }); }
      get()._d({ files, elapsed });
    }, 1100);
  },
  askCancel: () => get()._d({ cancelAsk: true }),
  keepGoing: () => get()._d({ cancelAsk: false }),
  cancel: () => { clearInterval(devTimer); if (get().dev?.live) { clearInterval(devTick); devSeq++; devCtl?.abort(); } get()._d({ phase: 'cancelled', cancelAsk: false }); },
  review: () => {
    const d = get().dev;
    if (!d?.live) return get()._d({ phase: 'result', at: Date.now() });
    get()._d({ phase: 'result', at: Date.now(), partial: d.phase !== 'result' && d.phase !== 'discardConfirm' ? true : d.partial });
    if (d.runId && !d.contents) get()._loadFiles();
    if (d.runId && d.detailLoaded !== true) get()._loadDetail();
  },
  askDiscard: () => get()._d({ phase: 'discardConfirm' }),
  adopt: async () => {
    const d = get().dev;
    if (!d?.live) return get()._d({ phase: 'adopted' });
    get()._d({ busy: true, actErr: '' });
    try { await api('POST', `/projects/${d.pid}/exec/${d.runId}/adopt`, {}); get()._d({ phase: 'adopted', busy: false }); }
    catch (e) { get()._d({ busy: false, actErr: e.status === 404 ? '결과를 찾을 수 없어요. 이미 지워졌을 수 있어요.' : e.code === 'exec_not_reviewable' ? '끝난 결과만 채택할 수 있어요.' : '채택하지 못했어요. 잠시 뒤 다시 시도해주세요.' }); }
  },
  discard: async () => {
    const d = get().dev;
    if (!d?.live || !d.runId) return get().close();
    get()._d({ busy: true, actErr: '' });
    try { await api('DELETE', `/projects/${d.pid}/exec/${d.runId}`); get().close(); }
    catch (e) { if (e.status === 404) get().close(); else get()._d({ busy: false, actErr: '버리지 못했어요. 잠시 뒤 다시 시도해주세요.' }); }
  },
  // 결과 파일 목록(없으면 서버에서 읽음)과 각 파일 본문을 평문으로 가져온다
  // 미리보기: 평문이 기본, [열기]를 누른 뒤에만 iframe을 만든다(경고가 있으면 두 번째 확인)
  setView: (view) => get()._d({ view, pv: 'closed' }),
  askOpenPv: (risky) => get()._d({ pv: risky ? 'confirm2' : 'open' }),
  openPv: () => get()._d({ pv: 'open' }),
  closePv: () => get()._d({ pv: 'closed' }),
  // 서버가 알려 주는 미리보기 사용 가능 여부(previewEnabled: 스위치, reviewable: done·partial·adopted)
  _loadDetail: async () => {
    const d0 = get().dev; if (!d0?.live || !d0.runId) return;
    const seq = devSeq, runId = d0.runId;
    try {
      const r = await api('GET', `/projects/${d0.pid}/exec/${runId}`);
      if (seq === devSeq && get().dev?.runId === runId) get()._d({ previewEnabled: r.previewEnabled === true, reviewable: r.reviewable === true, detailLoaded: true });
    } catch { if (seq === devSeq && get().dev?.runId === runId) get()._d({ previewEnabled: false, reviewable: false, detailLoaded: true }); }
  },
  _loadFiles: async () => {
    const d0 = get().dev; if (!d0?.live || !d0.runId) return;
    const seq = devSeq, runId = d0.runId;
    const ok = () => seq === devSeq && get().dev?.runId === runId;
    try {
      let list = d0.fileList;
      if (!list?.length) { const r = await api('GET', `/projects/${d0.pid}/exec/${runId}/files`); if (!ok()) return; list = Array.isArray(r.files) ? r.files : []; get()._d({ fileList: list, notice: typeof r.notice === 'string' ? r.notice : d0.notice, noticeSub: typeof r.noticeSub === 'string' ? r.noticeSub : d0.noticeSub }); }
      const contents = {};
      for (const f of list.slice(0, 40)) {
        const p = typeof f?.path === 'string' ? f.path : '';
        if (!p) continue;
        try {
          const res = await fetch(`/api/projects/${d0.pid}/exec/${runId}/files/content?path=${encodeURIComponent(p)}`, { credentials: 'same-origin' });
          if (!ok()) return;
          if (res.status === 401) { useAuthStore.getState().sessionEnded(); return; }
          contents[p] = res.ok ? (await res.text()).slice(0, 120000).split(/\r?\n/).slice(0, 2000) : ['(이 파일을 불러오지 못했어요)'];
        } catch { contents[p] = ['(이 파일을 불러오지 못했어요)']; }
      }
      if (ok()) get()._d({ contents });
    } catch { if (ok()) get()._d({ contents: {}, loadErr: true }); }
  },
  _runLive: async () => {
    const d0 = get().dev; if (!d0?.live) return;
    const key = d0.key, pid = d0.pid, seq = ++devSeq;
    devCtl?.abort(); const ctl = devCtl = new AbortController();
    clearInterval(devTick);
    const t0 = Date.now();
    get()._d({ phase: 'running', files: 0, step: 0, of: 0, elapsed: 0, runId: null, cancelAsk: false, discardAsk: false, key: '', keyBad: false, fileList: [], contents: null, loadErr: false, partial: false, actErr: '', busy: false, view: 'plain', pv: 'closed', previewEnabled: false, reviewable: false, detailLoaded: false });
    devTick = setInterval(() => { if (seq !== devSeq) return clearInterval(devTick); if (get().dev?.phase === 'running') get()._d({ elapsed: Math.floor((Date.now() - t0) / 1000) }); }, 1000);
    const live = () => seq === devSeq && !!get().dev;
    const end = (patch) => { clearInterval(devTick); if (live()) get()._d(patch); };
    let finished = false;
    const timer = setTimeout(() => ctl.abort(), 16 * 60000);
    try {
      let res;
      try { res = await fetch(`/api/projects/${encodeURIComponent(pid)}/exec`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...HUB_HDR }, body: JSON.stringify({ designId: d0.designId, confirmKey: key }), signal: ctl.signal }); }
      catch (e) { if (e?.name === 'AbortError') throw e; return end({ phase: 'failed', why: 'net' }); }
      if (!live()) return;
      if (res.status !== 200) {
        let data = null; try { data = await res.json(); } catch { /* JSON 아님 */ }
        if (res.status === 401) { clearInterval(devTick); useAuthStore.getState().sessionEnded(); return; }
        return end(devErr(res.status, data?.error?.code || '', data?.error?.details, res.headers.get('Retry-After')));
      }
      const reader = res.body.getReader(), dec = new TextDecoder('utf-8');
      let buf = '';
      const onEvent = (raw) => {
        let ev = 'message'; const data = [];
        for (const line of raw.split(/\r?\n/)) {
          if (!line || line.startsWith(':')) continue;
          if (line.startsWith('event:')) ev = line.slice(6).trim();
          else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
        }
        let d; try { d = JSON.parse(data.join('\n')); } catch { return; }
        if (!d || typeof d !== 'object' || !live()) return;
        if (ev === 'meta') { if (typeof d.runId === 'string') get()._d({ runId: d.runId }); }
        else if (ev === 'progress') { get()._d({ step: Number.isInteger(d.step) ? d.step : 0, of: Number.isInteger(d.of) ? d.of : 0, files: Number.isInteger(d.files) ? Math.min(d.files, DEV_LIVE_MAX) : 0 }); }
        else if (ev === 'done') {
          finished = true;
          const files = Array.isArray(d.files) ? d.files.filter((f) => f && typeof f.path === 'string').slice(0, 40) : [];
          const sum = (o) => (o && typeof o === 'object' ? Object.values(o).reduce((a, v) => a + (Number.isFinite(v) ? v : 0), 0) : 0);
          const base = { fileList: files, files: files.length, notice: typeof d.notice === 'string' ? d.notice : '', noticeSub: typeof d.noticeSub === 'string' ? d.noticeSub : '', nDropped: sum(d.dropped), nWarn: sum(d.warnings), nDanger: Number.isFinite(d.warnings?.danger) ? d.warnings.danger : 0, at: Date.now() };
          const why = typeof d.stoppedReason === 'string' ? d.stoppedReason : '';
          clearInterval(devTick);
          if (d.status === 'done') { get()._d({ ...base, phase: 'result' }); get()._loadFiles(); get()._loadDetail(); }
          else if (d.status === 'partial') get()._d({ ...base, phase: 'stopped', why: DEV_STOP[why] ? why : 'other' });
          else if (d.status === 'cancelled') get()._d({ ...base, phase: 'cancelled' });
          else get()._d({ ...base, phase: 'failed', why: why === 'time' ? 'timeout' : why === 'quota' ? 'quota' : why === 'bad_output' ? 'format' : 'service' });
        } else if (ev === 'error') {
          finished = true; const er = d.error && typeof d.error === 'object' ? d.error : d;
          end(er.code === 'llm_unavailable' ? { phase: 'off' } : { phase: 'failed', why: er.code === 'llm_timeout' ? 'timeout' : 'service' });
        }
      };
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!live()) { reader.cancel(); return; }
        buf += dec.decode(value, { stream: true });
        if (buf.length > 1048576) { reader.cancel(); return end({ phase: 'failed', why: 'service' }); }
        let m;
        while ((m = /\r?\n\r?\n/.exec(buf))) { const raw = buf.slice(0, m.index); buf = buf.slice(m.index + m[0].length); onEvent(raw); }
      }
      if (!finished && live()) end({ phase: 'failed', why: 'net' });
    } catch (e) {
      if (!live()) return;
      end({ phase: 'failed', why: e?.name === 'AbortError' ? 'timeout' : 'net' });
    } finally { clearTimeout(timer); }
  },
  issueCard: (id, st) => set((s) => (s.dev ? { dev: { ...s.dev, issueCards: s.dev.issueCards.map((c) => (c.id === id ? { ...c, st } : c)) } } : {})),
}));
