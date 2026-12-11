import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { CARD_FOCUS, hmFull } from '../components/proposal-cards.jsx';
import { Card } from '../components/ui.jsx';
import { StageBar } from './design.jsx';
import { useNavStore } from '../store.js';
import { hm } from '../stores/chat.js';
import { DEV_FILES, DEV_LIVE_MAX, DEV_MAX_FILES, DEV_STEPS, DEV_STOP, devMade, mmss, useDevStore } from '../stores/dev.js';
import { usePipeStore } from '../stores/pipe.js';

function FileViewer({ files }) {
  const [sel, setSel] = useState(0);
  const i = Math.min(sel, files.length - 1);
  const onKey = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(0, Math.min(files.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))); }
  };
  const [path, lines] = files[i];
  return (
    <div className="grid grid-cols-[220px_1fr] gap-3 mt-3 text-sm">
      <ul role="listbox" aria-label="만든 파일" tabIndex={0} aria-activedescendant={`dvf-${i}`} onKeyDown={onKey} className={`border border-gray-300 rounded-lg overflow-hidden ${CARD_FOCUS}`}>
        {files.map(([pa, ls], k) => (
          <li id={`dvf-${k}`} key={pa} role="option" aria-selected={k === i} onClick={() => setSel(k)} className={`flex items-center gap-2 px-2 py-1.5 cursor-pointer ${k === i ? 'bg-indigo-50 font-bold' : 'hover:bg-gray-50'}`}>
            <span className="flex-1 min-w-0 truncate">{pa}</span><span className="text-xs font-bold text-green-900 bg-green-50 rounded px-1">+{ls.length}</span>
          </li>
        ))}
      </ul>
      <div className="border border-gray-300 rounded-lg min-w-0">
        <div id="dvf-title" className="px-3 py-1.5 border-b border-gray-200 text-xs font-bold text-gray-800">{path} (미리보기 · 평문)</div>
        <pre aria-labelledby="dvf-title" aria-live="off" className="m-0 p-3 text-xs font-mono overflow-x-auto whitespace-pre text-gray-800">{lines.map((l, k) => <span key={k} className="block bg-green-50"><span className="text-green-900 font-bold">+ </span>{l}</span>)}</pre>
      </div>
    </div>
  );
}

/* 개발 결과 미리보기(T-31, security/review-dev-preview.md P-1~P-9). iframe은 sandbox="allow-scripts allow-forms"만(allow-same-origin 금지),
   [열기]를 누른 뒤에만 src를 설정하고, 프레임의 message 이벤트는 받지 않는다. */
function PreviewPane({ d }) {
  const S = useDevStore.getState();
  const frameRef = useRef(null), openRef = useRef(null), closeRef = useRef(null), safeRef = useRef(null);
  const unknown = !Number.isFinite(d.nWarn), warn = unknown ? 0 : d.nWarn, danger = Number.isFinite(d.nDanger) ? d.nDanger : 0;
  const risky = unknown || danger > 0; // 서버 warnings.danger(위험 호출 경고)가 있거나 개수를 모르면 두 번째 확인(fail-closed)
  const src = `/api/projects/${encodeURIComponent(d.pid)}/exec/${encodeURIComponent(d.runId)}/preview`;
  const wipe = () => { try { if (frameRef.current) frameRef.current.src = 'about:blank'; } catch { /* 이미 제거됨 */ } };
  useEffect(() => () => wipe(), []);
  useEffect(() => {
    if (d.pv === 'confirm2') safeRef.current?.focus();
    else if (d.pv === 'open') closeRef.current?.focus();
  }, [d.pv]);
  const close = () => { wipe(); S.closePv(); setTimeout(() => openRef.current?.focus(), 0); };
  const btn = `h-9 px-4 rounded-lg text-sm font-bold ${CARD_FOCUS}`;
  const prim = `${btn} bg-indigo-600 text-white hover:bg-indigo-700`;
  const sec = `${btn} border border-gray-500 text-gray-800 bg-white hover:bg-gray-100`;
  return (
    <div className="mt-3 space-y-3" onKeyDown={(e) => { if (e.key === 'Escape' && d.pv === 'confirm2') { e.stopPropagation(); S.closePv(); } }}>
      {d.pv === 'closed' && (
        <>
          <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">
            <p className="font-bold">AI가 만든 코드예요. 이 상자 안에서만 열리고 앱의 정보에는 접근하지 못해요. 개인정보·비밀번호를 입력하지 마세요.</p>
            <p className="mt-1 text-xs">{unknown ? '경고 개수를 알 수 없어요. 열기 전에 한 번 더 확인해요.' : `서버가 걸러낸 내용 ${d.nDropped || 0}건 · 확인이 필요한 경고 ${warn}건${danger > 0 ? ` (위험 호출 ${danger}건)` : ''}`}</p>
            <p className="mt-1 text-xs">멈추면 탭을 새로고침하세요. 저장하지 않은 입력은 사라질 수 있어요. 저장 기능(localStorage 등)은 이 상자 안에서 막혀 있어서 동작하지 않을 수 있어요.</p>
          </div>
          <div className="flex gap-2"><button ref={openRef} onClick={() => S.askOpenPv(risky)} className={prim}>미리보기 열기</button></div>
        </>
      )}
      {d.pv === 'confirm2' && (
        <div role="alertdialog" aria-labelledby="pv-c-t" aria-describedby="pv-c-b" className="rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
          <p id="pv-c-t" className="font-bold">위험 경고가 있는 코드예요. 그래도 열까요?</p>
          <p id="pv-c-b" className="mt-1">{unknown ? '경고 개수를 알 수 없어요.' : `서버가 위험한 호출 경고 ${danger}건(전체 경고 ${warn}건)을 찾았어요.`} 평문으로 먼저 읽어 본 뒤에 여는 걸 권해요. 열어도 앱의 정보에는 접근하지 못하지만, 이 상자에 입력한 내용은 보호되지 않아요.</p>
          <div className="mt-2 flex gap-2"><button ref={safeRef} onClick={() => S.closePv()} className={sec}>취소</button><button onClick={() => S.openPv()} className={`${btn} bg-red-700 text-white hover:bg-red-800`}>경고를 확인했어요, 열기</button></div>
        </div>
      )}
      {d.pv === 'open' && (
        <>
          <div className="flex items-center gap-3">
            <p role="status" className="flex-1 text-xs text-gray-700">미리보기가 열려 있어요. 입력란에 개인정보·비밀번호를 넣지 마세요.</p>
            <button ref={closeRef} onClick={close} className={sec}>미리보기 닫기</button>
          </div>
          <iframe ref={frameRef} title="개발 결과 미리보기 (AI가 만든 코드, 격리된 상자)" src={src} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" allow="" className="w-full rounded-lg border-2 border-amber-400 bg-white" style={{ height: '70vh', maxHeight: '70vh' }} />
        </>
      )}
    </div>
  );
}

export function DevStage() {
  const d = useDevStore((s) => s.dev);
  const design = usePipeStore((s) => s.design);
  const S = useDevStore.getState();
  const titleRef = useRef(null), safeRef = useRef(null), askRef = useRef(null), keyRef = useRef(null);
  const setCurrent = useNavStore((s) => s.setCurrent);
  useEffect(() => { titleRef.current?.focus(); }, [d?.nonce]);
  useEffect(() => { if (d?.cancelAsk || d?.phase === 'discardConfirm') safeRef.current?.focus(); }, [d?.cancelAsk, d?.phase]);
  if (!d) return null;
  const key = design?.key ?? '';
  const live = !!d.live;
  const set0 = d.scenario === 'other' ? 'other' : 'camp';
  const all = live ? [] : DEV_FILES[set0];
  const files = live ? (d.fileList || []).filter((f) => d.contents && d.contents[f.path]).map((f) => [f.path, d.contents[f.path]]) : all.slice(0, Math.max(1, devMade(d)));
  const maxF = live ? DEV_LIVE_MAX : DEV_MAX_FILES;
  const nLines = files.reduce((a, [, l]) => a + l.length, 0);
  const btn = `h-9 px-4 rounded-lg text-sm font-bold ${CARD_FOCUS}`;
  const prim = `${btn} bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed`;
  const sec = `${btn} border border-gray-500 text-gray-800 bg-white hover:bg-gray-100`;
  const danger = `${btn} bg-red-700 text-white hover:bg-red-800`;
  const H = (t, cls = 'text-lg font-bold') => <h2 ref={titleRef} tabIndex={-1} className={`${cls} outline-none`}>{t}</h2>;
  const folder = `exec/사용자/${key}-1`;
  const made = live ? d.files : devMade(d);
  const toApproved = () => { S.close(); };
  const back = <button onClick={toApproved} className={sec}>돌아가기</button>;
  const keyOk = d.key === key && key !== '';
  const esc = (e) => { if (e.key === 'Escape') { if (d.cancelAsk) { e.stopPropagation(); S.keepGoing(); } else if (d.phase === 'discardConfirm') { e.stopPropagation(); S.review(); } else if (d.phase === 'confirm') { e.stopPropagation(); toApproved(); } } };
  const FAILS = {
    timeout: { tone: 'border-red-300 bg-red-50 text-red-900', t: '개발이 시간 안에 끝나지 않았어요', b: `15분을 넘겨 멈췄어요. 만든 파일 ${made}개는 폴더에 남아 있어요.`, files: true },
    outside: { tone: 'border-red-300 bg-red-50 text-red-900', t: '개발을 안전하게 멈췄어요', b: 'AI가 정해진 폴더 밖에 파일을 만들려 해서 멈췄어요. 폴더 밖에는 아무것도 만들어지지 않았어요.', files: true },
    net: { tone: 'border-red-300 bg-red-50 text-red-900', t: '개발을 이어갈 수 없어요', b: live ? '서버와 연결이 끊겨 개발이 멈췄어요. 연결이 끊기면 서버는 개발을 취소해요. 만든 파일은 폴더에 남아 있을 수 있어요.' : '서버에 연결하지 못했어요. 폴더에 남은 파일은 그대로예요.', files: live },
    service: { tone: 'border-red-300 bg-red-50 text-red-900', t: '개발을 이어갈 수 없어요', b: '서비스에 문제가 생겨 멈췄어요. 만든 파일은 폴더에 남아 있을 수 있어요.', files: true },
    format: { tone: 'border-red-300 bg-red-50 text-red-900', t: 'AI가 쓸 수 있는 파일을 만들지 못했어요', b: 'AI의 답이 규칙에 맞지 않아 멈췄어요. 새로 시작하려면 설계를 다시 승인해야 해요.', files: true },
    quota: { tone: 'border-red-300 bg-red-50 text-red-900', t: '지금은 AI 사용을 잠시 쉬어요', b: '구독 사용량이 정해진 한도에 가까워 멈췄어요. 만든 파일은 폴더에 남아 있을 수 있어요.', files: true },
  };
  return (
    <div className="space-y-4" onKeyDown={esc}>
      <StageBar cur={d.phase === 'adopted' ? 4 : 3} />
      {!live && <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs px-3 py-2">데모 화면이에요. 서버와 연결되지 않아서 개발은 실제로 일어나지 않고, 파일·폴더·이슈 어느 것도 만들거나 바꾸지 않아요.</div>}

      {d.phase === 'confirm' && (
        <div role="dialog" aria-labelledby="dv-t" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">
          <h2 ref={titleRef} tabIndex={-1} id="dv-t" className="font-bold text-base outline-none">개발을 시작할까요?</h2>
          <p className="mt-1">시작하기 전에 아래 네 가지를 확인해주세요.</p>
          <ol className="mt-2 space-y-1.5 list-decimal pl-5">
            <li><b>AI가 이 PC의 정해진 폴더에 파일을 만들어요.</b> <span className="block text-xs">{live ? '서버가 정한 새 빈 폴더(프로젝트 밖)에 만들어요. 경로는 보여주지 않아요.' : `폴더: ${folder} (새 빈 폴더, 프로젝트 밖)`}</span></li>
            <li><b>구독 사용량을 써요.</b> <span className="block text-xs">{live ? '오늘 개발 횟수 1회를 써요 · 약 15분 이하' : '오늘 남은 횟수 2회 중 1회를 써요 · 약 15분 이하'}</span></li>
            <li><b>만든 코드를 서버가 실행하지 않아요.</b> <span className="block text-xs">결과를 보고 직접 실행할지 정해요. 마음에 안 들면 버릴 수 있어요.</span></li>
            <li><b>배포·게시·push는 하지 않아요.</b> <span className="block text-xs">서버에 올리거나 인터넷에 공개하는 일은 개발 뒤에 직접 해요.</span></li>
          </ol>
          <p id="dv-key-d" className="mt-3">계속하려면 프로젝트 키 <b>{key}</b>를 입력해주세요.</p>
          <div className="mt-1 flex items-center gap-2 flex-wrap">
            <input ref={keyRef} aria-label="프로젝트 키 입력" aria-describedby="dv-key-d" value={d.key} onChange={(e) => S.setKey(e.target.value)} className={`h-9 w-40 rounded-lg px-3 bg-white outline-none focus:ring-2 focus:ring-indigo-500 ${keyOk ? 'border-2 border-indigo-600' : 'border border-gray-500'}`} />
            {keyOk && <span className="text-xs font-bold text-indigo-800">✓ 일치해요</span>}
            {d.keyBad && <span role="alert" className="text-xs font-bold text-red-800">서버가 프로젝트 키를 확인하지 못했어요. 다시 입력해주세요.</span>}
          </div>
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <button disabled={!keyOk} onClick={() => S.run()} className={prim}>개발 시작</button>
            <button onClick={toApproved} className={sec}>취소</button>
            {!keyOk && <span className="text-xs">키가 맞아야 시작할 수 있어요</span>}
          </div>
        </div>
      )}

      {d.phase === 'off' && (
        <>
          <div role="status" className="rounded-lg border border-gray-300 bg-gray-50 text-gray-900 text-sm px-4 py-3">{H('지금은 개발을 시작할 수 없어요', 'font-bold text-base')}<p className="mt-1">AI 개발이 꺼져 있어요. 서버에서 켜면 시작할 수 있어요. 프로젝트와 설계는 그대로예요.</p><p className="mt-1 text-xs">배포는 직접 해요. 개발 에이전트는 파일을 만드는 데까지만 도와요.</p></div>
          <div className="flex gap-2"><button disabled className={prim}>개발 시작…</button>{back}</div>
        </>
      )}

      {d.phase === 'blocked' && (() => {
        const B = { design_not_approved: ['승인된 설계가 필요해요', '설계를 승인한 뒤에만 개발할 수 있어요. 설계 화면으로 돌아가 승인해주세요.'], exec_exists: ['이 설계로는 이미 개발했어요', '같은 설계로 다시 시작할 수 없어요. 다시 하려면 설계를 새로 만들고 승인해주세요.'], design_changed: ['설계가 바뀌어서 시작할 수 없어요', '승인된 설계의 파일 경로가 규칙에 맞지 않아요. 설계를 다시 만들어 승인해주세요.'], design_too_large: ['만들 파일이 너무 많아요', '한 번에 30개까지만 만들 수 있어요. 설계를 줄여서 다시 만들어주세요.'], exec_limit: ['보관 중인 결과가 많아요', '이전 결과 하나를 버린 뒤 다시 시작해주세요.'] }[d.why] || ['시작할 수 없어요', '잠시 뒤 다시 시도해주세요.'];
        return (<>
          <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">{H(B[0], 'font-bold text-base')}<p className="mt-1">{B[1]}</p></div>
          <div className="flex gap-2">{back}</div>
        </>);
      })()}

      {d.phase === 'limit' && (() => {
        const L = { quota: ['border-red-300 bg-red-50 text-red-900', '지금은 AI 사용을 잠시 쉬어요', `구독 사용량이 정해진 한도에 가까워요. ${hm(d.until)}에 다시 시도해주세요. 프로젝트와 설계는 그대로예요.`, 'alert'],
          daily: ['border-amber-300 bg-amber-50 text-amber-900', live ? '오늘 개발 횟수를 모두 썼어요' : '오늘 개발은 2번을 모두 썼어요', `${live ? `${hm(d.until)} 이후에` : '내일 00:00 이후에'} 다시 시작할 수 있어요. 지금은 설계 문서를 다듬거나 기획 도우미와 이야기해보세요.`, 'status'],
          busy: ['border-indigo-200 bg-indigo-50 text-indigo-900', '다른 개발이 진행 중이에요', '한 번에 하나만 만들 수 있어요. 끝나면 이 화면에서 시작할 수 있어요.', 'status'] }[d.why];
        return (<>
          <div role={L[3]} className={`rounded-lg border text-sm px-4 py-3 ${L[0]}`}>{H(L[1], 'font-bold text-base')}<p className="mt-1">{L[2]}</p></div>
          <div className="flex gap-2"><button disabled className={prim}>개발 시작…</button>{back}</div>
        </>);
      })()}

      {d.phase === 'running' && (
        <>
          <div className="flex items-center gap-3"><p className="flex-1 text-sm text-gray-700">개발하는 중이에요…</p><button onClick={() => S.askCancel()} className={sec}>취소</button></div>
          {d.cancelAsk && (
            <div role="alertdialog" aria-labelledby="dv-c-t" aria-describedby="dv-c-b" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">
              <p id="dv-c-t" className="font-bold">개발을 중단할까요?</p>
              <p id="dv-c-b" className="mt-1">지금까지 만든 파일 {made}개는 폴더에 남아요. 자동으로 지우지 않아요.</p>
              <p className="mt-1 text-xs">중단한 개발은 이어서 할 수 없고, 새로 시작해야 해요(구독 사용량을 또 써요).</p>
              <div className="mt-2 flex gap-2"><button ref={safeRef} onClick={() => S.keepGoing()} className={prim}>계속하기</button><button onClick={() => S.cancel()} className={sec}>중단하기</button></div>
            </div>
          )}
          <div role="status" className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
            {H(`"${design?.name ?? ''}" 개발하는 중이에요`, 'font-bold text-base')}
            <ul aria-live="off" className="mt-2 space-y-0.5">
              {(() => { const cur = live ? (d.of > 0 && d.step >= d.of ? 2 : d.elapsed < 3 ? 0 : 1) : d.files < 1 ? 0 : d.files < all.length ? 1 : 2; return DEV_STEPS.map((s, i) => <li key={s}><span className="font-bold inline-block w-28">{i < cur ? '✓ 끝' : i === cur ? '⟳ 하는 중' : '○ 기다리는 중'}</span>{s}</li>); })()}
            </ul>
            <span className="sr-only">{DEV_STEPS[live ? (d.of > 0 && d.step >= d.of ? 2 : d.elapsed < 3 ? 0 : 1) : d.files < 1 ? 0 : d.files < all.length ? 1 : 2]} 단계를 하고 있어요</span>
            <p className="mt-3 text-xs font-bold">만든 파일 {d.files}개 / 최대 {maxF}개</p>
            <div role="progressbar" aria-label="만든 파일 수" aria-valuemin={0} aria-valuemax={maxF} aria-valuenow={d.files} className="h-2 rounded bg-white border border-indigo-200 overflow-hidden"><div className="h-full bg-indigo-700" style={{ width: `${(d.files / maxF) * 100}%` }} /></div>
            <p className="mt-2 text-xs font-bold">경과 {mmss(d.elapsed)} / 최대 15:00</p>
            <div role="progressbar" aria-label="경과 시간" aria-valuemin={0} aria-valuemax={900} aria-valuenow={Math.min(900, d.elapsed)} className="h-2 rounded bg-white border border-indigo-200 overflow-hidden"><div className="h-full bg-indigo-700" style={{ width: `${Math.min(100, (d.elapsed / 900) * 100)}%` }} /></div>
            {live ? <p className="mt-2 text-xs">파일 이름은 끝난 뒤에 보여줘요.</p> : <p className="mt-2 text-xs font-bold">최근에 만든 파일 (이름만 보여줘요)</p>}
            {!live && <ul aria-live="off" className="font-mono text-xs">{all.slice(0, Math.min(d.files, all.length)).slice(-5).map(([p]) => <li key={p}>+ {p}</li>)}</ul>}
            <p className="text-xs mt-2">{live ? '새로고침하거나 탭을 닫아 연결이 끊기면 서버가 개발을 취소해요. · AI의 중간 글은 보여주지 않아요. · 취소하면 만들어진 파일은 폴더에 남아요.' : '이 화면을 닫아도 계속돼요. · AI의 중간 글은 보여주지 않고 파일 이름만 보여줘요. · 취소하면 만들어진 파일은 폴더에 남아요.'}</p>
          </div>
        </>
      )}

      {d.phase === 'cancelled' && (
        <>
          <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">
            {H('개발을 중단했어요', 'font-bold text-base')}
            <p className="mt-1">만든 파일 {made}개가 폴더에 남아 있어요(7일 뒤 자동으로 지워져요).{live && ' 같은 설계로 다시 하려면 설계를 새로 승인해야 해요.'}</p>
            <p className="text-xs mt-0.5">결과를 확인하거나 버릴 수 있어요.</p>
          </div>
          <div className="flex gap-2 flex-wrap"><button onClick={() => S.review()} className={prim}>만든 파일 확인</button><button onClick={() => S.askDiscard()} className={sec}>폴더 버리기</button>{!live && <button onClick={() => useDevStore.setState((s) => ({ dev: { ...s.dev, phase: 'confirm', key: '', nonce: s.dev.nonce + 1 } }))} className={sec}>새로 시작</button>}{live && !d.runId && back}</div>
        </>
      )}

      {d.phase === 'failed' && (
        <>
          <div role="alert" className={`rounded-lg border text-sm px-4 py-3 ${FAILS[d.why].tone}`}>{H(FAILS[d.why].t, 'font-bold text-base')}<p className="mt-1">{FAILS[d.why].b}</p></div>
          <div className="flex gap-2 flex-wrap">
            {FAILS[d.why].files && (live ? !!d.runId : made > 0) && <button onClick={() => S.review()} className={prim}>만든 파일 확인</button>}
            {live ? (!d.runId && <button onClick={() => useDevStore.setState((s) => ({ dev: { ...s.dev, phase: 'confirm', key: '', nonce: s.dev.nonce + 1 } }))} className={sec}>처음 화면으로</button>) : d.why === 'net' ? <button onClick={() => S.run()} className={prim}>다시 확인</button> : <button onClick={() => useDevStore.setState((s) => ({ dev: { ...s.dev, phase: 'confirm', key: '', nonce: s.dev.nonce + 1 } }))} className={sec}>새로 시작</button>}
            {(live ? !!d.runId : d.why !== 'net') && <button onClick={() => S.askDiscard()} className={sec}>폴더 버리기</button>}{live && <p className="basis-full text-xs text-gray-700">같은 설계로 다시 하려면 설계를 새로 승인해야 해요.</p>}
          </div>
        </>
      )}

      {d.phase === 'stopped' && (
        <>
          <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">{H(live ? (DEV_STOP[d.why]?.[0] ?? '일부만 만들어지고 멈췄어요') : `파일 한도(${DEV_MAX_FILES}개)에 도달해 중간에 멈췄어요`, 'font-bold text-base')}<p className="mt-1">{live ? `${DEV_STOP[d.why]?.[1] ?? ''} 만든 파일 ${d.files}개가 남아 있고 완성되지 않았을 수 있어요. 직접 실행하기 전에 꼭 확인해주세요.` : `만든 파일 ${DEV_MAX_FILES}개까지만 남아 있어서 완성되지 않았을 수 있어요. 직접 실행하기 전에 꼭 확인해주세요.`}</p></div>
          {!live && <div className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs px-4 py-2">다른 멈춘 이유: 시간 15분 · 도구 호출 60회 · 파일 1개 100KB · 합계 1MB</div>}
          <div className="flex gap-2"><button onClick={() => S.review()} className={prim}>만든 파일 확인</button><button onClick={() => S.askDiscard()} className={sec}>버림</button></div>
        </>
      )}

      {d.phase === 'result' && (
        <>
          <div className="flex items-center gap-3">
            <p role="status" className="flex-1 text-sm text-gray-700">{d.partial ? '끝까지 만들지 못한 결과예요' : '개발이 끝났어요'} · {hmFull(d.at ?? Date.now())} · 검토 전</p>
            {live ? (d.runId && <a href={`/api/projects/${encodeURIComponent(d.pid)}/exec/${encodeURIComponent(d.runId)}/archive`} download="project-files.zip" className={`${sec} inline-flex items-center`}>zip으로 내려받기</a>) : <button disabled className={sec} title="데모라 폴더를 열 수 없어요">결과 폴더 열기</button>}
          </div>
          <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-2">서버는 이 코드를 실행하지 않았어요. 실행하기 전에 내용을 직접 확인해주세요.</div>
          {live && (d.nDropped > 0 || d.nWarn > 0) && <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs px-4 py-2">서버가 규칙에 맞지 않아 걸러낸 내용이 {d.nDropped}건, 확인이 필요한 경고가 {d.nWarn}건 있어요. 내용을 꼭 훑어보세요.</div>}
          <Card>
            {H(live ? `${design?.name ?? ''} · 파일 ${(d.fileList || []).length}개${files.length ? ` · +${nLines}줄` : ''}` : `${set0 === 'other' ? '독서 모임 날짜 투표 앱' : design?.name ?? ''} · 파일 ${files.length}개 · 새 파일 ${files.length}개 · +${nLines}줄`, 'font-bold text-[17px]')}
            {live && d.runId && d.previewEnabled && d.reviewable && <div role="group" aria-label="보기 방식" className="mt-3 flex gap-2"><button aria-pressed={d.view !== 'preview'} onClick={() => S.setView('plain')} className={`h-8 px-3 rounded-lg text-xs font-bold border ${CARD_FOCUS} ${d.view !== 'preview' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-800 border-gray-500 hover:bg-gray-100'}`}>평문으로 보기</button><button aria-pressed={d.view === 'preview'} onClick={() => S.setView('preview')} className={`h-8 px-3 rounded-lg text-xs font-bold border ${CARD_FOCUS} ${d.view === 'preview' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-800 border-gray-500 hover:bg-gray-100'}`}>미리보기</button></div>}
            {live && d.runId && d.detailLoaded && d.reviewable && !d.previewEnabled && <p className="mt-2 text-xs text-gray-700">이 서버에서는 렌더링 미리보기가 꺼져 있어요. 아래 평문으로 읽어 볼 수 있어요.</p>}
            {live && d.previewEnabled && d.reviewable && d.view === 'preview' ? <PreviewPane d={d} /> : files.length ? <FileViewer files={files} /> : <p role="status" className="mt-3 text-sm text-gray-700">{live && d.loadErr ? '파일을 불러오지 못했어요.' : live && d.contents && !(d.fileList || []).length ? '아직 보여줄 파일이 없어요. 잠시 뒤 다시 눌러주세요.' : '파일을 불러오는 중이에요…'}</p>}
            {live ? <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs px-3 py-2"><p className="font-bold">{d.notice || '배포는 직접 해요.'}</p><p className="mt-1">{d.noticeSub || 'AI는 파일을 만드는 데까지만 해요. 열어 보고 마음에 들면 내려받아 직접 올려요.'}</p></div> : <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs px-3 py-2">
              <p className="font-bold">직접 실행하는 방법 (README에서 가져온 글이에요. 서버가 대신 실행하지 않아요)</p>
              <ol className="list-decimal pl-5 mt-1">{all[0][1].filter((l) => /^\d+\. /.test(l)).map((l) => <li key={l}>{l.replace(/^\d+\. /, '')}</li>)}<li>배포는 직접 해요. 개발 에이전트는 배포 전까지만 도와요.</li></ol>
            </div>}
          </Card>
          <div className="flex items-center gap-2 flex-wrap">
            {!(live && d.partial) && <button disabled={!!d.busy} onClick={() => S.adopt()} className={prim}>채택</button>}
            <button onClick={() => S.askDiscard()} className={sec}>버림</button>
            <span className="text-xs text-gray-700">채택하면 폴더를 보관해요 · 버리면 폴더가 지워져요</span>{d.actErr && <span role="alert" className="basis-full text-xs font-bold text-red-800">{d.actErr}</span>}
          </div>
        </>
      )}

      {d.phase === 'discardConfirm' && (
        <div role="alertdialog" aria-labelledby="dv-d-t" aria-describedby="dv-d-b" className="rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
          <p id="dv-d-t" className="font-bold">이 결과를 버릴까요?</p>
          <p id="dv-d-b" className="mt-1">결과 폴더(파일 {made || files.length}개)가 지워지고 되돌릴 수 없어요. 프로젝트와 설계는 그대로예요.</p>
          <p className="mt-1 text-xs">다시 개발하려면 새로 시작해야 하고 구독 사용량을 또 써요.</p>
          <div className="mt-2 flex gap-2"><button ref={safeRef} onClick={() => S.review()} className={sec}>취소</button><button disabled={!!d.busy} onClick={() => S.discard()} className={danger}>결과 버리기</button></div>{d.actErr && <p role="alert" className="mt-2 text-xs font-bold">{d.actErr}</p>}
        </div>
      )}

      {d.phase === 'adopted' && (
        <>
          <div role="status" className="rounded-lg border border-green-300 bg-green-50 text-green-900 text-sm px-4 py-3">
            {H('✓ 결과를 채택했어요', 'font-bold text-base')}
            <p className="mt-1">{live ? `파일 ${(d.fileList || []).length}개를 서버에 보관했어요. 내려받아서 직접 확인해주세요.` : `파일 ${files.length}개를 폴더에 보관했어요: ${folder}`}</p>
            <p className="mt-1">서버는 코드를 실행하지 않았어요. 직접 실행해서 확인해주세요.</p>
            <p className="mt-1 font-bold">배포는 직접 해요. 개발 에이전트는 배포 전까지만 도와요.</p>
          </div>
          {!live && <Card>
            <h3 className="font-bold">이슈 상태를 바꿀까요? <span className="font-normal text-xs text-gray-700">(AI의 제안이에요. 결정은 내가 해요)</span></h3>
            <div className="mt-2 space-y-2">
              {d.issueCards.map((c) => (
                <div key={c.id} className="rounded-xl border border-gray-300 px-3 py-2 text-sm">
                  <span className="px-2 py-0.5 rounded-full border text-xs font-bold bg-amber-50 text-amber-800 border-amber-300">이슈 이동</span>
                  <div className="mt-1 font-bold">{c.t} {design?.name ?? ''}</div>
                  <div className="text-xs">상태 할 일 → <b>완료</b></div>
                  {c.st === 'wait' && <div className="mt-2 flex gap-2"><button onClick={() => S.issueCard(c.id, 'ok')} className={`h-8 px-3 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 ${CARD_FOCUS}`}>적용</button><button onClick={() => S.issueCard(c.id, 'no')} className={`h-8 px-3 rounded-lg text-xs font-bold border border-gray-500 bg-white ${CARD_FOCUS}`}>무시</button></div>}
                  <div aria-live="polite">{c.st === 'ok' && <p className="mt-2 text-xs font-bold text-green-800">✓ 적용했어요 (데모라 실제 이슈는 바뀌지 않았어요)</p>}{c.st === 'no' && <p className="mt-2 text-xs text-gray-700">무시했어요</p>}</div>
                </div>
              ))}
            </div>
          </Card>}
          <div className="flex gap-2 flex-wrap">{live && d.runId && <a href={`/api/projects/${encodeURIComponent(d.pid)}/exec/${encodeURIComponent(d.runId)}/archive`} download="project-files.zip" className={`${prim} inline-flex items-center`}>zip으로 내려받기</a>}<button onClick={() => S.close()} className={sec}>나중에</button></div>
        </>
      )}
    </div>
  );
}
