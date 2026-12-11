import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { Badge } from './ui.jsx';
import { TYPES } from '../data/project.js';
import { safeUrl } from '../pages/docs.jsx';
import { PRIORITY_TONE } from '../pages/issues.jsx';
import { useNavStore } from '../store.js';
import { hm, useChatStore } from '../stores/chat.js';
import { useNewsStore } from '../stores/news.js';
import { usePipeStore } from '../stores/pipe.js';
import { useProposalStore } from '../stores/proposal.js';

/* 서버 모드: AI가 뉴스를 보고 만든 제안 (agent/frontend-proposal-spec.md §1). 제안 목록은 서버에 저장되지 않아 새로고침하면 사라진다. */
export const CARD_FOCUS = 'focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 outline-none';
export const hmFull = (ms) => { const d = new Date(ms); return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${hm(ms)}`; };

function ProposalEdit({ p, onClose }) {
  const [name, setName] = useState(p.name), [key, setKey] = useState(p.key);
  const [err, setErr] = useState(p.edit?.err ?? null);
  const nameRef = useRef(null), keyRef = useRef(null);
  const nonce = p.edit?.nonce ?? 0;
  useEffect(() => {
    const e = p.edit?.err ?? null;
    setErr(e);
    if (e?.field === 'key') keyRef.current?.focus(); // 키 충돌이면 포커스는 키 입력으로
    else if (e?.field === 'name') nameRef.current?.focus();
    else { nameRef.current?.focus(); nameRef.current?.select(); }
  }, [nonce]);
  const save = () => {
    const bad = useProposalStore.getState().saveEdit(p.uid, name, key);
    if (bad) { setErr(bad); (bad.field === 'key' ? keyRef : nameRef).current?.focus(); } else onClose();
  };
  const field = (f) => (err?.field === f ? { 'aria-invalid': 'true', 'aria-describedby': `${p.uid}-err` } : {});
  const box = (f) => `h-10 rounded-lg px-3 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500 ${err?.field === f ? 'border-2 border-red-700' : 'border border-gray-500'}`;
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }} className="rounded-lg border border-gray-300 bg-gray-50 p-3 space-y-2">
      <div className="font-bold text-sm">이름과 키 바꾸기</div>
      <div className="flex gap-3 flex-wrap items-end">
        <label className="text-xs font-bold text-gray-700">프로젝트 이름
          <input ref={nameRef} value={name} onChange={(e) => setName(e.target.value)} {...field('name')} className={`${box('name')} block mt-1 w-[360px] font-normal`} />
        </label>
        <label className="text-xs font-bold text-gray-700">키
          <input ref={keyRef} value={key} onChange={(e) => setKey(e.target.value)} {...field('key')} className={`${box('key')} block mt-1 w-[140px] font-normal`} />
        </label>
      </div>
      {err && <p id={`${p.uid}-err`} role="alert" className="text-xs font-bold text-red-800">! {err.msg}</p>}
      <p className="text-xs text-gray-600">이름은 40자까지, 키는 영문 대문자 2~5자예요. 키는 이슈 번호 앞에 붙어요(예: CWI-1).</p>
      <div className="flex gap-2">
        <button type="submit" className={`h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 ${CARD_FOCUS}`}>저장</button>
        <button type="button" onClick={onClose} className={`h-9 px-4 rounded-lg border border-gray-500 text-gray-800 text-sm font-bold bg-white hover:bg-gray-100 ${CARD_FOCUS}`}>취소</button>
      </div>
    </form>
  );
}

// 근거를 사건(cid)별로 묶는다. 서버가 cid를 안 주면 한 묶음(기존 표시 그대로).
function evGroups(ev) {
  const m = new Map();
  ev.forEach((e) => { const k = e.cid || '_'; if (!m.has(k)) m.set(k, { key: k, items: [] }); m.get(k).items.push(e); });
  return [...m.values()];
}
function ProposalCardView({ p, i }) {
  const S = useProposalStore.getState();
  const creating = useProposalStore((s) => s.creating);
  const editBtn = useRef(null);
  const closeEdit = () => { S.closeEdit(p.uid); setTimeout(() => editBtn.current?.focus(), 0); };
  const canCreate = !creating && p.st === 'idle' && !p.edit;
  const typeTone = { story: 'border-green-700 text-green-800', bug: 'border-red-700 text-red-800', task: 'border-blue-700 text-blue-800' };
  return (
    <details open className="bg-white border border-gray-200 rounded-xl">
      <summary className={`cursor-pointer p-5 rounded-xl ${CARD_FOCUS}`}>
        <span className="inline-flex items-center gap-2 flex-wrap align-middle">
          <Badge tone="indigo">제안 {i + 1}</Badge>
          <span className="text-[17px] font-bold">{p.name}</span>
          <Badge>키 {p.key}</Badge>
          {p.keyFixed && <Badge tone="amber">고쳐진 키</Badge>}
          {p.st === 'done' && <Badge tone="green">✓ 만들었어요</Badge>}
        </span>
        <span className="block text-xs text-gray-600 mt-1">근거 뉴스 {p.evidence.length}건 · 출처 {new Set(p.evidence.map((e) => e.src).filter((x) => x)).size}곳{evGroups(p.evidence).length > 1 ? ` · 사건 ${evGroups(p.evidence).length}개` : ''} · 이슈 초안 {p.issues.length}개</span>
      </summary>
      <div className="px-5 pb-5 space-y-3 text-sm">
        {p.keyFixed && <p className="text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded px-2 py-1">키 {p.key}: 서버가 고친 키예요. 필요하면 바꿔주세요.</p>}
        <p className="text-xs text-gray-700">AI가 만든 글이에요. 아래 목표·이유·이슈 내용이 그대로 프로젝트에 저장되고 이후 기획 도우미가 읽어요. 만들기 전에 전부 읽어 주세요.</p>
        <p><b>목표</b> <span className="text-gray-700 break-words">{p.goal}</span></p>
        <p><b>왜 필요한가요?</b> <span className="text-gray-700">{p.why}</span></p>
        <div>
          <div className="font-bold mb-1">근거 뉴스</div>
          {p.evidence.length === 1 && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded px-2 py-1 mb-1">근거 뉴스가 1건뿐이에요. 참고용으로만 봐주세요.</p>}
          {evGroups(p.evidence).length > 1 && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded px-2 py-1 mb-1">서로 다른 사건 {evGroups(p.evidence).length}개의 뉴스가 섞여 있어요. 사건별로 나눠 보여 드려요.</p>}
          {evGroups(p.evidence).map((g, gi, all) => (
            <div key={g.key} className={all.length > 1 ? 'mb-1.5' : ''}>
              {all.length > 1 && <div className="text-xs font-bold text-gray-700">사건 {gi + 1} · 뉴스 {g.items.length}건 · 출처 {new Set(g.items.map((e) => e.src).filter((x) => x)).size}곳</div>}
              <ul className="space-y-0.5">
                {g.items.map((e) => (
                  <li key={e.nid || e.title} className="text-gray-700">
                    {safeUrl(e.url)
                      ? <a href={safeUrl(e.url)} target="_blank" rel="noreferrer" aria-label={`${e.title} (새 창에서 열림)`} className="text-indigo-700 underline">{e.title}</a>
                      : <span>{e.title}</span>}
                    {e.src && <span className="text-xs text-gray-600"> · {e.src}</span>}{safeUrl(e.url) && <span className="text-xs text-gray-600"> · 원문 보기 ↗</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div>
          <div className="font-bold mb-1">이슈 초안 {p.issues.length}개 <span className="font-normal text-xs text-gray-600">· 만들어진 뒤에 보드에서 바꿀 수 있어요</span></div>
          <ul className="space-y-1">
            {p.issues.map((x, k) => (
              <li key={k} className="flex items-center gap-2">
                <span className={`shrink-0 px-1.5 py-0.5 rounded border text-xs font-bold ${typeTone[x.type]}`}>{TYPES[x.type][0]}</span>
                <span className="flex-1 min-w-0 break-words text-gray-800">{x.title}{x.desc && <span className="block text-xs text-gray-700 font-normal">{x.desc}</span>}</span>
                <Badge tone={PRIORITY_TONE[x.priority]}>{x.priority}</Badge>
              </li>
            ))}
          </ul>
        </div>

        {p.st === 'idle' && (p.edit
          ? <ProposalEdit p={p} onClose={closeEdit} />
          : <button ref={editBtn} onClick={() => S.openEdit(p.uid)} className={`text-xs font-bold text-indigo-700 underline ${CARD_FOCUS} rounded`}>이름·키 바꾸기</button>)}
        {p.edit && p.st === 'idle' && <p className="text-xs text-gray-700">고치는 동안에는 프로젝트를 만들 수 없어요. 저장하거나 취소하면 다시 만들 수 있어요.</p>}
        {p.createErr && <p role="alert" className="text-xs font-bold text-red-800 bg-red-50 border border-red-300 rounded px-2 py-1.5">{p.createErr}</p>}

        {p.st === 'creating' && (
          <div role="status" className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 px-3 py-2">
            <p className="font-bold">{p.pid ? `프로젝트 "${p.name}"의 이슈를 만드는 중이에요` : `프로젝트 "${p.name}"를 만드는 중이에요`}</p>
            <p className="text-xs mt-0.5">이슈 {p.total}개 중 {p.done}개를 만들었어요</p>
            <div role="progressbar" aria-label="이슈 만들기 진행" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done} className="h-2 rounded bg-indigo-200 mt-1.5 overflow-hidden"><div className="h-2 bg-indigo-700" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} /></div>
            <p className="text-xs mt-1.5">이 화면을 닫지 마세요. 중간에 멈추면 만들어진 데까지만 남아요.</p>
          </div>
        )}
        {p.st === 'partial' && (
          <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-3 py-2">
            <p className="font-bold">프로젝트 "{p.name}"는 만들어졌어요</p>
            <p className="text-xs mt-0.5">이슈 {p.total}개 중 {p.done}개만 만들었어요. {p.failed.length}개는 서버에 연결하지 못해 만들지 못했어요.</p>
            <ul className="text-xs mt-1 list-disc pl-4">{p.failed.map((x, k) => <li key={k} className="break-words">{x.title}</li>)}</ul>
            <div className="mt-2 flex gap-2">
              <button disabled={creating} onClick={() => S.retryFailed(p.uid)} className={`h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-40 ${CARD_FOCUS}`}>실패한 {p.failed.length}개 다시 만들기</button>
              <button onClick={() => S.open(p.uid)} className={`h-9 px-4 rounded-lg border border-gray-500 text-gray-800 text-sm font-bold bg-white hover:bg-gray-100 ${CARD_FOCUS}`}>프로젝트 열기</button>
            </div>
          </div>
        )}
        {p.st === 'done' && (
          <div role="status" className="rounded-lg border border-green-300 bg-green-50 text-green-900 px-3 py-2">
            <p className="font-bold">✓ 프로젝트 "{p.name}"를 만들었어요</p>
            <p className="text-xs mt-0.5">이슈 {p.total}개를 보드의 "할 일"에 넣었어요. 다음은 설계 만들기예요.</p>
            <p className="text-xs">설계를 승인하기 전에는 코드를 만들지 않아요.</p>
            <div className="mt-2 flex gap-2"><button onClick={() => usePipeStore.getState().open({ projId: p.pid, name: p.name, key: p.key, total: p.total })} className={`h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 ${CARD_FOCUS}`}>다음 단계: 설계 만들기</button><button onClick={() => S.open(p.uid)} className={`h-9 px-4 rounded-lg border border-green-700 text-green-900 text-sm font-bold bg-white hover:bg-green-100 ${CARD_FOCUS}`}>프로젝트 열기</button></div>
          </div>
        )}

        {p.st === 'idle' && (
          <div className="flex items-center gap-2 pt-1">
            <button disabled={!canCreate} onClick={() => S.create(p.uid)} className={`h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed ${CARD_FOCUS}`}>이 제안으로 프로젝트 만들기</button>
            <button disabled={creating} onClick={() => S.ignore(p.uid)} className={`h-9 px-4 rounded-lg border border-gray-500 text-gray-800 text-sm font-bold bg-white hover:bg-gray-100 disabled:opacity-40 ${CARD_FOCUS}`}>이 제안 무시</button>
          </div>
        )}
      </div>
    </details>
  );
}

export function ProposalsLive() {
  const { phase, err, items, at, slow, creating, note } = useProposalStore();
  const avail = useChatStore((s) => s.avail);
  const newsCount = useNewsStore((s) => s.items.length);
  const setCurrent = useNavStore((s) => s.setCurrent);
  useEffect(() => () => useProposalStore.getState().abortCreate(), []); // 화면을 떠나면 만들던 요청은 끊는다(이미 만든 건 남는다)
  const off = avail.state === 'off';
  const loading = phase === 'loading';
  const nonews = err?.kind === 'nonews' && newsCount === 0;
  const limited = err?.kind === 'limit' && err.until > Date.now();
  const disabled = loading || creating || off || nonews || limited;
  const label = loading ? '만드는 중…' : phase === 'idle' ? '프로젝트 제안 받기' : '다시 제안받기';
  const errTone = { failed: 'border-red-300 bg-red-50 text-red-900', limit: 'border-amber-300 bg-amber-50 text-amber-900', busy: 'border-indigo-200 bg-indigo-50 text-indigo-900', nonews: 'border-indigo-200 bg-indigo-50 text-indigo-900', off: 'border-gray-300 bg-gray-50 text-gray-800' };
  let line = '아직 제안을 받지 않았어요. 버튼을 누르면 AI가 최근 뉴스를 보고 프로젝트를 제안해요.';
  if (loading) line = `프로젝트 제안을 만드는 중이에요… 잠시만 기다려주세요.${slow ? ' 조금 더 걸리고 있어요.' : ''}`;
  else if (phase === 'ready' && items.length) line = `최근 뉴스를 바탕으로 만든 제안 ${items.length}개 · ${hmFull(at)}`;
  else if (phase === 'ready') line = '모든 제안을 닫았어요. 다시 제안받기로 새로 받을 수 있어요.';
  else if (phase === 'empty') line = '';
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
        <p className="font-bold">AI가 만든 제안이에요. 결정은 내가 해요.</p>
        <p className="text-xs mt-0.5">"이 제안으로 프로젝트 만들기"를 눌러야 프로젝트와 이슈가 만들어져요.</p>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <div role="status" className="text-sm text-gray-700 flex-1 min-w-0">{loading && <span aria-hidden="true" className="inline-block motion-safe:animate-spin mr-1">⟳</span>}{line}</div>
        <button disabled={disabled} onClick={() => useProposalStore.getState().generate()} className={`h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed ${CARD_FOCUS}`}>{label}</button>
        {nonews && <span className="text-xs text-gray-700">먼저 뉴스를 가져와주세요. <button onClick={() => setCurrent('news')} className={`font-bold text-indigo-700 underline ${CARD_FOCUS} rounded`}>오늘의 뉴스로 가기</button></span>}
        {limited && <span className="text-xs text-gray-700">(<time>{hm(err.until)}</time>부터 가능)</span>}
        {off && <span className="text-xs text-gray-700">AI 꺼짐</span>}
      </div>
      <p role="status" className={note ? 'text-xs text-gray-700' : 'sr-only'}>{note}</p>
      {off && !err && <div className="rounded-lg border border-gray-300 bg-gray-50 text-gray-800 text-sm px-4 py-3">AI 사용이 꺼져 있어서 제안을 받을 수 없어요. 서버에서 AI 사용을 켜면 쓸 수 있어요.</div>}
      {err && (
        <div role={err.kind === 'failed' ? 'alert' : 'status'} className={`rounded-lg border text-sm px-4 py-3 ${errTone[err.kind]}`}>
          <p className="font-bold">{err.title}</p>
          <p className="mt-0.5">{err.body}</p>
          {err.kind === 'failed' && <button disabled={disabled} onClick={() => useProposalStore.getState().generate()} className={`mt-2 h-8 px-3 rounded-lg bg-red-700 text-white text-xs font-bold hover:bg-red-800 disabled:opacity-40 ${CARD_FOCUS}`}>다시 시도</button>}
        </div>
      )}
      {phase === 'empty' && (
        <div className="rounded-lg border border-gray-300 bg-white text-sm px-4 py-4">
          <p className="font-bold">지금 뉴스로는 제안할 프로젝트를 찾지 못했어요</p>
          <p className="text-gray-700 mt-0.5">뉴스가 더 쌓인 뒤에 다시 받아보거나, 기획 도우미와 직접 이야기해보세요.</p>
          <button onClick={() => document.querySelector('aside textarea')?.focus()} className={`mt-2 h-8 px-3 rounded-lg border border-gray-500 text-gray-800 text-xs font-bold bg-white hover:bg-gray-100 ${CARD_FOCUS}`}>기획 도우미에게 물어보기</button>
        </div>
      )}
      {loading ? (
        <div aria-hidden="true" className="space-y-3">
          {[0, 1].map((k) => <div key={k} className="bg-white border border-gray-200 rounded-xl p-5"><div className="h-5 w-1/2 rounded bg-gray-200 motion-safe:animate-pulse" /><div className="h-3 w-3/4 rounded bg-gray-100 mt-3" /><div className="h-3 w-2/3 rounded bg-gray-100 mt-2" /></div>)}
          <p className="text-xs text-gray-600">화면을 닫아도 뉴스는 그대로예요. 제안은 승인 전에는 저장되지 않아요.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {(() => {
            const cnt = {}; items.forEach((p) => { if (p.key && !p.pid) cnt[p.key] = (cnt[p.key] || 0) + 1; });
            return Object.keys(cnt).filter((k) => cnt[k] > 1).map((k) => (
              <div key={k} role="note" className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                <p className="text-sm font-bold text-amber-900">두 제안의 키가 같아요({k})</p>
                <p className="text-xs text-amber-900 mt-1">하나를 먼저 만들면 다른 하나는 키가 겹쳐요. 만들기 전에 "이름·키 바꾸기"로 한쪽 키를 바꿔주세요.</p>
              </div>
            ));
          })()}
          {items.map((p, i) => <ProposalCardView key={p.uid} p={p} i={i} />)}
        </div>
      )}
      {!loading && items.length > 0 && <p className="text-xs text-gray-600">제안 목록은 서버에 저장되지 않아요. 새로고침하면 사라져요.</p>}
    </div>
  );
}
