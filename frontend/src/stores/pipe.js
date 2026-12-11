import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { api, apiErr } from '../api.js';
import { isDemo } from '../store.js';
import { useDevStore } from './dev.js';
import { useIssueStore } from './issues.js';

/* ───────── 설계 단계 (데모 데이터: 서버 API가 아직 없어 호출하지 않는다. design-notes/pipeline-stage-states.md d01~d08) ───────── */
const PIPE_WAIT_MS = 2400; // 데모: 서버를 부르지 않고 이 시간 뒤에 결과를 보인다
export const PIPE_RESULTS = {
  camp: {
    name: '겨울철 캠핑장 한파 대비 점검 도구', key: 'CWI',
    summary: '한파·폭설 예보가 있는 날 캠핑 전에 확인할 항목을 한 화면에 모아 보여주는 작은 웹 도구예요.',
    stack: ['정적 웹 (HTML·CSS·JS)', '설치·빌드·서버 없이 브라우저에서 열어요. 체크 결과는 이 브라우저에만 저장돼요.'],
    modules: [['점검 목록', 'index.html · src/list.js'], ['결과 카드', 'src/result.js · src/style.css']],
    docPath: 'docs/overview.md — 목표 · 체크 기준 · 한계',
    depends: { 1: [0], 2: [1], 6: [2, 4] },
    risks: ['기상 기준이 바뀌면 판정이 틀릴 수 있어요. 기준 날짜를 화면에 적어요.', '배포는 사용자가 직접 해요.'],
    questions: ['모바일 화면을 먼저 맞출까요?'],
    structure: ['화면 3개: 점검 목록 · 결과 · 근거 보기', '데이터: 체크 항목 12개(이 브라우저에만 저장)', '범위 밖: 로그인, 서버 연동'],
    toc: ['목표와 사용자', '체크 항목과 기준', '화면 흐름', '면책 문구', '검증 방법'],
    issues: [['task', '체크 항목 12개 정리', '높음'], ['story', '점검 목록 화면 만들기', '높음'], ['story', '결과 카드 만들기', '높음'], ['task', '면책 문구 위치 점검', '중간'], ['story', '근거 보기 화면 만들기', '중간'], ['bug', '체크 해제 시 결과가 안 바뀜 확인', '중간'], ['task', '시나리오 3개 직접 해보기', '높음'], ['story', '인쇄용 보기', '낮음']],
  },
  other: {
    name: '독서 모임 날짜 투표 앱', key: 'BKV',
    summary: '독서 모임 날짜를 정하려고 후보 날짜에 투표하고 결과를 한눈에 보는 작은 웹 앱이에요.',
    stack: ['정적 웹 (HTML·CSS·JS)', '설치·빌드·서버 없이 브라우저에서 열어요. 투표는 이 브라우저에만 저장돼요.'],
    modules: [['모임·후보 날짜', 'index.html · src/meeting.js'], ['투표·결과', 'src/vote.js · src/style.css']],
    docPath: 'docs/overview.md — 목표 · 투표 규칙 · 한계',
    depends: { 1: [0], 2: [1] },
    risks: ['투표가 이 브라우저에만 저장돼서 다른 사람과 합쳐 보지 못해요.', '배포는 사용자가 직접 해요.'],
    questions: ['동점이면 어떻게 정할까요?'],
    structure: ['화면 3개: 모임 만들기 · 날짜 투표 · 결과', '데이터: 모임·후보 날짜·투표(이 브라우저에만 저장)', '범위 밖: 알림, 로그인'],
    toc: ['목표와 사용자', '투표 규칙', '화면 흐름', '데이터 구조', '검증 방법'],
    issues: [['story', '모임 만들기 화면', '높음'], ['story', '후보 날짜 추가', '높음'], ['story', '투표하기', '높음'], ['task', '결과 집계 규칙 정하기', '중간'], ['bug', '같은 사람이 두 번 투표하는 경우 확인', '중간'], ['task', '시나리오 3개 직접 해보기', '낮음']],
  },
};
export const PIPE_SCENARIOS = [['camp', '결과 보기(캠핑 점검 예시)'], ['other', '결과 보기(다른 주제 예시)'], ['notices', '결과 + 알림(제외 항목·기존 이슈)'], ['cached', '저장된 설계안 다시 보기'], ['format', '형식 오류로 실패'], ['timeout', '시간 초과로 실패'], ['limit', 'AI 사용 한도 도달'], ['daylimit', '하루 3회 소진'], ['busy', '이미 만드는 중(409)'], ['approvefail', '승인 실패']];
let pipeTimer = 0, pipeSeq = 0, pipeCtl = null;
// 서버 설계 응답(design.design)을 화면 모양으로. 서버는 구조(structure)를 주지 않으므로 그 칸은 비운다.
export function liveView(d) {
  const x = d.live?.design ?? {};
  const all = Array.isArray(x.issues) ? x.issues : [];
  const shown = all.filter((i) => !i.existing_id);
  const num = new Map(shown.map((i, k) => [i.ref, k]));
  const depends = {};
  shown.forEach((i, k) => { const deps = (Array.isArray(i.depends_on) ? i.depends_on : []).map((r) => num.get(r)).filter((n) => Number.isInteger(n)); if (deps.length) depends[k] = deps; });
  return {
    name: d.name, key: d.key, summary: x.summary ?? '', stack: ['정적 웹 (HTML·CSS·JS)', x.tech_notes ?? '설치·빌드·서버 없이 브라우저에서 열어요.'],
    modules: (x.modules ?? []).map((m) => [`${m.name}${m.purpose ? ` — ${m.purpose}` : ''}`, (m.files ?? []).join(' · ')]),
    docs: (x.docs ?? []).map((m) => ({ path: m.path, title: m.title, sections: m.sections ?? [] })),
    structure: [], issues: shown.map((i) => [i.type, i.title, i.priority]), descs: shown.map((i) => i.desc ?? ''), depends,
    existing: all.filter((i) => i.existing_id).map((i) => ({ ref: i.ref, id: String(i.existing_id), desc: i.desc ?? '', title: i.title })),
    risks: x.risks ?? [], questions: x.open_questions ?? [],
  };
}
// 서버 오류 → 설계 화면 상태. 서버 message는 쓰지 않고 code·details만 본다.
function designErr(e) {
  const sec = parseInt(e.retryAfter, 10), rs = Number.isFinite(sec) && sec > 0 ? sec : Number.isFinite(e.details?.retryAfterSec) ? e.details.retryAfterSec : 0;
  if (e.code === 'llm_unavailable') return { phase: 'off' };
  if (e.code === 'design_busy') return { phase: 'busy' };
  if (e.code === 'rate_limited') {
    const k = e.details?.kind;
    if (k === 'design_day') return { phase: 'limit', fail: 'day', until: Date.now() + (rs || 3600) * 1000 };
    return { phase: 'busy' };
  }
  if (e.code === 'llm_quota_exhausted') return { phase: 'limit', fail: '', until: Date.now() + (rs || 1800) * 1000 };
  if (e.code === 'llm_bad_output') return { phase: 'failed', fail: 'format' };
  if (e.code === 'llm_timeout' || e.code === 'timeout') return { phase: 'failed', fail: 'timeout' };
  if (e.status === 0 || e.code === 'network') return { phase: 'failed', fail: 'net' };
  return { phase: 'failed', fail: 'service' };
}
export const PIPE_DAILY = 3; // 설계 하루 한도(명세 §6, 제안 5회와 별도)
// 작업 명세 내보내기(D-89·D-90) 카드 상태: md 가 있으면 미리보기, err 는 안내 종류(root·off·changed·long·net·service)
const HO0 = { busy: false, md: '', target: '', excluded: null, err: '', extra: '', copied: '', hist: null, hid: 0, res: null, resBusy: false, resErr: '' };
// F-6 결과 자동 반영: 서버가 대상 폴더의 결과 파일(paap-result.json)을 읽어 알려 주는 상태를 사람이 읽는 말로. 모델이 쓴 문장은 note 뿐이고 textContent 로만 보인다.
export const HO_REASONS = { status_not_complete: "Claude Code가 '완료'가 아닌 상태로 끝났다고 보고했어요", exit_nonzero: '종료 코드가 0이 아닌 명령이 있어요', files_missing: '보고한 파일이 폴더에 없어요', out_of_scope: '허용 목록 밖 파일·링크가 있거나 파일이 너무 많아요', root_shared: '내보내기 폴더(루트)를 다른 사용자도 쓸 수 있어요(서버 README의 권한 안내 참고)', owner: '폴더나 결과 파일의 소유자가 서버를 실행한 사용자가 아니에요', remote: '네트워크 드라이브에 있어요', hardlink: '결과 파일이 하드링크예요', stale_file: '결과 파일이 내보내기보다 먼저 만들어졌어요', not_latest: '더 최근에 내보낸 명세가 있어요', undo_before: '이 내보내기는 한 번 되돌린 적이 있어요', link_missing: '이슈와 연결되지 않은 작업이 있어요', link_unsure: '승인 때 새로 만들지 않은(기존·제목 일치) 이슈와 연결된 작업이 있어요' };
export const HO_INVALID = { result_mismatch: '결과 파일이 이 명세의 것이 아니에요(번호·토큰이 달라요). 이 명세로 다시 실행해 주세요.', result_incomplete: '결과 파일에 작업이 빠졌거나 겹쳤어요. 다시 실행해 파일을 새로 쓰게 하세요.', result_legacy: '이 내보내기는 결과 자동 반영 전에 만든 거예요. 새로 내보내 주세요.', result_limit: '같은 내보내기에서 반영할 수 있는 횟수를 넘었어요. 새로 내보내 주세요.' };
const HO_DEMO = '작업 명세 (데모 예시 — 실제 명세는 서버에 연결했을 때 승인된 설계로 만들어져요)\n- 작업 내용 / 수정해도 되는 파일·폴더 / 완료 기준 / 위험 등급: R1 / 승인: 대기\n(데모에서는 서버를 부르지 않아요.)';
const PIPE_INIT = { design: null, used: 0 }; // { projId, name, key, phase: start|running|result|failed|limit|approved, scenario, step, at, until, fail, confirming, nonce }
export const usePipeStore = create((set, get) => ({
  ...PIPE_INIT,
  reset: () => { clearInterval(pipeTimer); pipeSeq++; pipeCtl?.abort(); useDevStore.getState().reset(); set({ ...PIPE_INIT }); },
  open: ({ projId, name, key, total }) => set({ design: { projId: projId ?? null, total: Number.isInteger(total) ? total : null, name, key, phase: 'start', scenario: 'camp', note: '', at: 0, until: 0, fail: '', confirming: false, approving: false, appKey: '', cached: false, warnings: 0, excluded: 0, truncated: false, ex: null, skipped: 0, added: 0, live: null, appBusy: false, appErr: '', existing: [], exDone: {}, ho: HO0, nonce: 1 } }),
  close: () => { clearInterval(pipeTimer); pipeSeq++; pipeCtl?.abort(); useDevStore.getState().reset(); set({ design: null }); },
  _d: (patch) => set((s) => (s.design ? { design: { ...s.design, ...patch, nonce: s.design.nonce + (patch.phase && patch.phase !== s.design.phase ? 1 : 0) } } : {})),
  setScenario: (scenario) => get()._d({ scenario }),
  setNote: (note) => get()._d({ note: String(note).slice(0, 300) }),
  // 서버를 부르지 않고 시간표로만 진행을 흉내 낸다(단계별 진행은 서버도 알 수 없어 보여주지 않는다)
  run: () => {
    const d = get().design; if (!d) return;
    if (!isDemo()) return get()._runLive();
    const sc = d.scenario;
    clearInterval(pipeTimer);
    if (sc === 'busy') return get()._d({ phase: 'busy' });
    if (sc === 'cached') return get()._d({ phase: 'result', at: Date.now(), cached: true, warnings: 0, truncated: false, ex: null, confirming: false, approving: false });
    if (sc === 'limit') return get()._d({ phase: 'limit', fail: '', until: Date.now() + 90 * 60000 });
    if (sc === 'daylimit' || get().used >= PIPE_DAILY) return get()._d({ phase: 'limit', fail: 'day', until: Date.now() + 5 * 3600000 });
    set((st) => ({ used: st.used + 1 }));
    get()._d({ phase: 'running', confirming: false, approving: false, cached: false, fail: '' });
    pipeTimer = setTimeout(() => {
      const x = get().design;
      if (!x || x.phase !== 'running') return;
      if (sc === 'format' || sc === 'timeout') get()._d({ phase: 'failed', fail: sc });
      else get()._d({ phase: 'result', at: Date.now(), cached: false, warnings: sc === 'notices' ? 3 : 0, truncated: sc === 'notices', ex: sc === 'notices' ? 'ask' : null });
    }, PIPE_WAIT_MS);
  },
  // 서버 모드: 실제 호출(POST /projects/{id}/designs). 모델이 서버 상태를 바꾸지 못하고 결과는 draft로만 저장된다.
  _runLive: async () => {
    const d = get().design; if (!d) return;
    if (!d.projId) return get()._d({ phase: 'failed', fail: 'service' });
    clearInterval(pipeTimer); pipeCtl?.abort();
    const seq = ++pipeSeq, ctl = new AbortController(); pipeCtl = ctl;
    get()._d({ phase: 'running', confirming: false, approving: false, cached: false, fail: '', live: null, appErr: '', ho: HO0 });
    const safety = setTimeout(() => ctl.abort(), 95000);
    const note = d.note.trim();
    try {
      const res = await api('POST', `/projects/${d.projId}/designs`, note ? { note } : {}, { signal: ctl.signal });
      if (seq !== pipeSeq || !get().design) return;
      const dd = res.design, x = dd?.design, w = res.warnings && typeof res.warnings === 'object' ? res.warnings : {};
      if (!dd || !x || !Array.isArray(x.issues) || !Array.isArray(x.modules)) return get()._d({ phase: 'failed', fail: 'format' });
      const n = (k) => (Number.isInteger(w[k]) && w[k] > 0 ? w[k] : 0);
      const at = Date.parse(dd.createdAt);
      get()._d({ phase: 'result', at: Number.isFinite(at) ? at : Date.now(), cached: dd.cached === true, warnings: n('modules') + n('docs') + n('issues') + n('suspected'), excluded: n('excludedIssues'), truncated: res.truncatedInput === true, live: { id: dd.id, hash: String(dd.contentHash ?? ''), design: x }, ex: null });
    } catch (e) {
      if (seq !== pipeSeq || !get().design) return;
      get()._d(designErr(e));
    } finally { clearTimeout(safety); }
  },
  setEx: (ex) => get()._d({ ex }),
  cancel: () => { clearInterval(pipeTimer); pipeSeq++; pipeCtl?.abort(); get()._d({ phase: 'start' }); }, // 설계는 파일이 없어 확인 없이 취소
  askDiscard: () => get()._d({ confirming: true }),
  keep: () => get()._d({ confirming: false }),
  discard: async () => {
    clearInterval(pipeTimer);
    const d = get().design;
    if (d?.live?.id && d.projId) { try { await api('POST', `/projects/${d.projId}/designs/${d.live.id}/discard`); } catch { /* 이미 정리됐거나 연결 실패: 화면은 처음으로 돌린다 */ } }
    get()._d({ phase: 'start', confirming: false, live: null, ho: HO0 });
  },
  // 승인은 프로젝트 key를 입력해야 열린다(개발 시작 확인과 같은 방식, 명세 G2)
  askApprove: () => get()._d({ approving: true, appKey: '', confirming: false }),
  // 기존 이슈에 설명을 덧붙인다(승인 뒤, 사용자가 누를 때만). 모델은 기존 이슈를 직접 바꾸지 못한다.
  appendExisting: async (e) => {
    const d = get().design; if (!d) return;
    const cur = (useIssueStore.getState().byProject[String(d.projId)] ?? []).find((i) => String(i.id) === e.id);
    const merged = [cur?.desc, e.desc].filter(Boolean).join('\n\n').slice(0, 2000);
    try { await api('PATCH', `/projects/${d.projId}/issues/${e.id}`, { desc: merged }); useIssueStore.getState().reload(String(d.projId)); get()._d({ exDone: { ...get().design.exDone, [e.id]: 'added' } }); }
    catch { get()._d({ exDone: { ...get().design.exDone, [e.id]: 'fail' } }); }
  },
  ignoreExisting: (e) => get()._d({ exDone: { ...get().design.exDone, [e.id]: 'ignored' } }),
  // 작업 명세 내보내기: 서버가 승인된 설계로 텍스트만 만든다(파일·AI 호출 없음). 화면은 평문으로 보여 주고 복사·.md 내려받기만 한다.
  _ho: (patch) => set((s) => (s.design ? { design: { ...s.design, ho: { ...s.design.ho, ...patch } } } : {})),
  setHoExtra: (extra) => get()._ho({ extra: String(extra).slice(0, 600) }),
  // 내보낸 기록(읽기만). 실패하면 기록 줄만 숨기고 내보내기는 막지 않는다.
  loadHoHist: async () => {
    const d = get().design; if (!d || isDemo() || !d.live?.id || !d.projId) return;
    try {
      const r = await api('GET', `/projects/${d.projId}/designs/${d.live.id}/handoffs`);
      if (!get().design) return;
      const items = Array.isArray(r.items) ? r.items : [];
      if (!Number.isInteger(r.count)) throw apiErr('bad', 200, 'bad_response');
      get()._ho({ hist: { count: r.count, last: items[0] ? { at: String(items[0].createdAt ?? ''), current: items[0].current !== false } : null } });
    } catch { if (get().design) get()._ho({ hist: null }); }
  },
  // F-6: 결과 파일 확인(서버가 읽기만 한다. 모델·한도·파일 쓰기 없음). 반영되면 보드를 다시 불러온다.
  syncHo: async (manual = false) => {
    const d = get().design; if (!d || isDemo() || !d.live?.id || !d.projId || !d.ho.hid || d.ho.resBusy) return;
    get()._ho({ resBusy: true, resErr: '' });
    try {
      const r = await api('POST', `/projects/${d.projId}/designs/${d.live.id}/handoffs/${d.ho.hid}/sync`);
      if (!get().design) return;
      get()._ho({ res: r, resBusy: false });
      if (r.state === 'applied') { useIssueStore.getState().reload(String(d.projId)); get().loadHoHist(); }
    } catch (e) { if (get().design) get()._ho({ resBusy: false, resErr: manual || e.status !== 429 ? '결과를 확인하지 못했어요. 잠시 뒤에 다시 시도해 주세요.' : '' }); }
  },
  confirmHo: async () => {
    const d = get().design, res = d?.ho.res; if (!d || !res?.resultId || d.ho.resBusy) return;
    get()._ho({ resBusy: true, resErr: '' });
    try {
      const r = await api('POST', `/projects/${d.projId}/designs/${d.live.id}/handoffs/${d.ho.hid}/results/${res.resultId}/confirm`);
      if (!get().design) return;
      get()._ho({ res: r, resBusy: false }); useIssueStore.getState().reload(String(d.projId)); get().loadHoHist();
    } catch (e) { if (get().design) get()._ho({ resBusy: false, resErr: e.code === 'result_changed' ? '결과 파일이 그 사이 바뀌었어요. 다시 확인해 주세요.' : '반영하지 못했어요. 다시 확인해 주세요.' }); }
  },
  undoHo: async () => {
    const d = get().design, res = d?.ho.res; if (!d || !res?.resultId || d.ho.resBusy) return;
    get()._ho({ resBusy: true, resErr: '' });
    try {
      const r = await api('POST', `/projects/${d.projId}/designs/${d.live.id}/handoffs/${d.ho.hid}/results/${res.resultId}/undo`);
      if (!get().design) return;
      get()._ho({ res: { state: 'already', resultState: 'undone', resultId: res.resultId, tasks: res.tasks ?? [], restored: r.restored, skipped: r.skipped }, resBusy: false });
      useIssueStore.getState().reload(String(d.projId)); get().loadHoHist();
    } catch { if (get().design) get()._ho({ resBusy: false, resErr: '되돌리지 못했어요. 잠시 뒤에 다시 시도해 주세요.' }); }
  },
  loadHandoff: async () => {
    const d = get().design; if (!d || d.ho.busy) return;
    if (isDemo()) return get()._ho({ md: HO_DEMO, target: 'D:\\hub-dev\\DEMO-d1', excluded: null, err: '', copied: '' });
    if (!d.live?.id || !d.projId) return;
    get()._ho({ busy: true, err: '', copied: '' });
    const ex = d.ho.extra.trim();
    try {
      const r = await api('GET', `/projects/${d.projId}/designs/${d.live.id}/handoff${ex ? `?extra=${encodeURIComponent(ex)}` : ''}`);
      if (!get().design) return;
      if (typeof r.markdown !== 'string' || !r.markdown) throw apiErr('서버 응답을 읽지 못했어요.', 200, 'bad_response');
      get()._ho({ busy: false, md: r.markdown, target: String(r.targetDir ?? ''), excluded: r.excluded && typeof r.excluded === 'object' ? r.excluded : null, err: '', hid: Number.isInteger(r.handoffId) ? r.handoffId : 0, res: null, resErr: '' });
      get().loadHoHist();
      get().syncHo();
    } catch (e) {
      if (!get().design) return;
      get()._ho({ busy: false, md: '', err: e.code === 'handoff_root' ? 'root' : e.code === 'llm_unavailable' ? 'off' : e.code === 'design_changed' || e.code === 'design_required' ? 'changed' : e.status === 400 ? 'long' : e.status === 0 ? 'net' : 'service' });
    }
  },
  copyHandoff: async () => {
    const md = get().design?.ho.md; if (!md) return;
    let ok = false;
    try { await navigator.clipboard.writeText(md); ok = true; } catch { /* 권한이 없으면 아래 대체 방법 */ }
    if (!ok) { try { const t = document.createElement('textarea'); t.value = md; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove(); } catch { ok = false; } }
    get()._ho({ copied: ok ? 'ok' : 'fail' });
  },
  downloadHandoff: () => {
    const d = get().design; const md = d?.ho.md; if (!md) return;
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `task-spec-${String(d.key).replace(/[^A-Za-z0-9_-]/g, '')}-d${d.live?.id ?? 0}.md`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  cancelApprove: () => get()._d({ approving: false, appKey: '' }),
  setAppKey: (appKey) => get()._d({ appKey: String(appKey).slice(0, 12) }),
  approve: async () => {
    const d = get().design; if (!d || d.appKey !== d.key || !d.key || d.appBusy) return;
    if (!isDemo()) {
      if (!d.live?.id) return;
      get()._d({ appBusy: true });
      try {
        const r = await api('POST', `/projects/${d.projId}/designs/${d.live.id}/approve`, { confirmKey: d.appKey, contentHash: d.live.hash });
        if (!get().design) return;
        useIssueStore.getState().reload(String(d.projId));
        const ex = (Array.isArray(r.existing) ? r.existing : []).filter((e) => e && e.existingId != null).slice(0, 15).map((e) => ({ ref: String(e.ref ?? ''), id: String(e.existingId), desc: String(e.desc ?? '').slice(0, 300) }));
        get()._d({ phase: 'approved', approving: false, appBusy: false, skipped: Number.isInteger(r.skipped) ? r.skipped : 0, added: Number.isInteger(r.added) ? r.added : 0, existing: ex, exDone: {} });
        get().loadHoHist();
      } catch (e) {
        if (!get().design) return;
        get()._d({ phase: 'approveFailed', approving: false, appBusy: false, appErr: e.code === 'design_changed' || e.code === 'design_state' ? 'changed' : e.status === 0 ? 'net' : 'service' });
      }
      return;
    }
    if (d.scenario === 'approvefail') return get()._d({ phase: 'approveFailed', approving: false, scenario: 'camp' }); // 다시 시도하면 성공하도록 데모 시나리오를 되돌린다
    get()._d({ phase: 'approved', approving: false, skipped: d.scenario === 'notices' ? 2 : 0 }); // 데모: 문서·이슈를 실제로 저장하지 않는다
  },
}));
