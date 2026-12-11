import React, { useEffect, useRef, useState } from 'react';
import { api, errText } from '../api.js';
import { ProposalsLive } from '../components/proposal-cards.jsx';
import { normProject } from '../data/project.js';
import { DesignStage, StageBar } from './design.jsx';
import { DevStage } from './dev.jsx';
import { ProposalsDemo } from './proposals-demo.jsx';
import { useAuthStore } from '../store.js';
import { useDevStore } from '../stores/dev.js';
import { useIssueStore } from '../stores/issues.js';
import { usePipeStore } from '../stores/pipe.js';
import { useProjectStore } from '../stores/project.js';
import { PROJ_KEY_RE } from '../stores/proposal.js';

// D-93: 뉴스와 상관없이 직접 프로젝트를 만드는 폼(이름·키·목표·요구사항 한 줄에 하나). 기존 API(프로젝트 → 이슈 순차)만 쓴다.
function NewProjectForm() {
  const [open, setOpen] = React.useState(false);
  const [f, setF] = React.useState({ name: '', key: '', goal: '', reqs: '' });
  const [st, setSt] = React.useState({ busy: false, msg: '' });
  const set1 = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async () => {
    const name = f.name.trim(), key = f.key.trim().toUpperCase();
    if (name.length < 1 || name.length > 40) return setSt({ busy: false, msg: '이름은 1~40자로 적어주세요.' });
    if (!PROJ_KEY_RE.test(key)) return setSt({ busy: false, msg: '키는 영문 대문자로 시작하는 2~5자(숫자 가능)로 적어주세요.' });
    if (Object.values(useProjectStore.getState().projects).some((p) => p.key === key)) return setSt({ busy: false, msg: '이미 쓰는 키예요.' });
    const reqs = f.reqs.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 15);
    setSt({ busy: true, msg: '' });
    try {
      const { project } = await api('POST', '/projects', { key, name, short: name, origin: 'manual', profile: { goals: [f.goal.trim().slice(0, 300) || name] } });
      const pid = String(project.id);
      useProjectStore.setState((s) => ({ projects: { ...s.projects, [pid]: normProject(project) } }));
      useIssueStore.getState().seed(pid, []);
      let ok = 0;
      for (const r of reqs) { try { const { issue } = await api('POST', `/projects/${pid}/issues`, { title: r.slice(0, 200), type: 'task', status: 'todo', priority: '중간' }); useIssueStore.getState()._edit((l) => [...l, issue], pid); ok++; } catch { break; } }
      setSt({ busy: false, msg: `프로젝트 ${key}를 만들었어요. 이슈 ${ok}/${reqs.length}개를 넣었어요. 프로젝트 목록에서 열 수 있어요.` });
      setF({ name: '', key: '', goal: '', reqs: '' });
    } catch (e) { setSt({ busy: false, msg: `프로젝트를 만들지 못했어요. ${errText(e)}` }); }
  };
  const inp = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
  return (
    <div className="mb-4">
      <button onClick={() => setOpen((o) => !o)} className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white" aria-expanded={open}>＋ 새 프로젝트 (뉴스 무관)</button>
      {open && (
        <div className="mt-2 bg-white border border-gray-200 rounded-xl p-4 space-y-2">
          <label className="block text-sm">이름<input className={inp} value={f.name} onChange={set1('name')} maxLength={40} /></label>
          <label className="block text-sm">키(영문 대문자 2~5자)<input className={inp} value={f.key} onChange={set1('key')} maxLength={5} /></label>
          <label className="block text-sm">목표<textarea className={inp} rows={2} value={f.goal} onChange={set1('goal')} maxLength={300} /></label>
          <label className="block text-sm">요구사항(한 줄에 하나, 이슈가 돼요)<textarea className={inp} rows={4} value={f.reqs} onChange={set1('reqs')} /></label>
          <button disabled={st.busy} onClick={submit} className="text-sm bg-gray-900 text-white rounded-lg px-3 py-1.5">{st.busy ? '만드는 중…' : '프로젝트 만들기'}</button>
          {st.msg && <p role="status" className="text-sm text-gray-700">{st.msg}</p>}
        </div>
      )}
    </div>
  );
}

// D-93: 최신 승인 설계가 AI 자동 승인(approvedBy=afk)이면 배지와 되돌리기 버튼. 모델 문장은 쓰지 않는다.
export function AfkApprovedBadge({ pid }) {
  const [a, setA] = React.useState(null);
  const [msg, setMsg] = React.useState('');
  React.useEffect(() => { let live = true; if (!pid) return undefined; api('GET', `/projects/${pid}/designs`).then((l) => { if (live && l?.approved?.approvedBy === 'afk') setA({ id: l.approved.id }); }).catch(() => {}); return () => { live = false; }; }, [pid]);
  if (!a) return null;
  const revoke = async () => {
    if (!window.confirm('AI가 자동 승인한 설계를 되돌릴까요? 만들어진 이슈는 지워지지 않아요.')) return;
    try { const r = await api('POST', `/projects/${pid}/designs/${a.id}/revoke`, {}); setA(null); setMsg(`되돌렸어요. 지울지 검토할 이슈: ${(r.deleteCandidates || []).slice(0, 15).join(', ') || '없음'}`); } catch (e) { setMsg(`되돌리지 못했어요. ${errText(e)}`); }
  };
  return <p className="mt-2 text-sm"><span className="inline-block border border-amber-600 text-amber-800 rounded px-1.5 text-xs">AI 자동 승인</span> <button onClick={revoke} className="underline ml-2">자동 승인 되돌리기</button>{msg && <span className="ml-2">{msg}</span>}</p>;
}

export function ProposalsPage() {
  const demo = useAuthStore((s) => s.demo);
  const design = usePipeStore((s) => s.design);
  const dev = useDevStore((s) => s.dev);
  if (design && dev) return <DevStage />;
  if (design) return <DesignStage />;
  return <><StageBar cur={1} />{!demo && <NewProjectForm />}{demo ? <ProposalsDemo /> : <ProposalsLive />}</>;
}
