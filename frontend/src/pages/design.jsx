import React, { useEffect, useRef, useState } from 'react';
import { CARD_FOCUS, hmFull } from '../components/proposal-cards.jsx';
import { Badge, Card } from '../components/ui.jsx';
import { TYPES } from '../data/project.js';
import { PRIORITY_TONE } from './issues.jsx';
import { AfkApprovedBadge } from './proposals.jsx';
import { useAuthStore, useNavStore } from '../store.js';
import { hm } from '../stores/chat.js';
import { HO_INVALID, HO_REASONS, PIPE_DAILY, PIPE_RESULTS, PIPE_SCENARIOS, liveView, usePipeStore } from '../stores/pipe.js';
import { useProjectStore } from '../stores/project.js';

const PIPE_TYPE_TONE = { story: 'border-green-700 text-green-800', bug: 'border-red-700 text-red-800', task: 'border-blue-700 text-blue-800' };

// 단계 표시줄: 뉴스 · 제안 · 설계 · 개발. cur = 지금 단계(0~3). 색만으로 구분하지 않고 글자("완료·지금·대기")를 함께 쓴다.
export function StageBar({ cur }) {
  const items = ['뉴스', '제안', '설계', '개발'];
  return (
    <ol role="list" aria-label="진행 단계" className="flex bg-white border border-gray-200 rounded-xl px-4 py-3 mb-4">
      {items.map((t, i) => {
        const st = i < cur ? 'done' : i === cur ? 'now' : 'wait';
        return (
          <li key={t} aria-current={st === 'now' ? 'step' : undefined} className="flex-1 flex items-center gap-2 min-w-0">
            <span aria-hidden="true" className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-bold ${st === 'done' ? 'bg-green-700 text-white' : st === 'now' ? 'bg-indigo-600 text-white' : 'border-2 border-gray-500 text-gray-700'}`}>{st === 'done' ? '✓' : i + 1}</span>
            <span className="text-sm"><span className={st === 'now' ? 'font-bold text-indigo-800' : 'text-gray-800'}>{t}</span> <span className="text-xs text-gray-700">· {st === 'done' ? '완료' : st === 'now' ? '지금' : '대기'}</span></span>
          </li>
        );
      })}
    </ol>
  );
}

export function DesignStage() {
  const d = usePipeStore((s) => s.design);
  const demo = useAuthStore((s) => s.demo);
  const S = usePipeStore.getState();
  const titleRef = useRef(null), discardBtn = useRef(null), cancelRef = useRef(null), apprRef = useRef(null), apprBtn = useRef(null), keyRef2 = useRef(null);
  const setCurrent = useNavStore((s) => s.setCurrent);
  const [devSc, setDevSc] = useState('camp');
  // 단계가 바뀌면 포커스는 새 화면의 제목으로
  useEffect(() => { titleRef.current?.focus(); }, [d?.nonce]);
  // 버리기 확인이 열리면 포커스는 안전한 쪽(취소)에
  useEffect(() => { if (d?.confirming) cancelRef.current?.focus(); }, [d?.confirming]);
  // 승인 확인이 열리면 포커스는 제목으로(키 입력칸은 그다음 Tab)
  useEffect(() => { if (d?.approving) apprRef.current?.focus(); }, [d?.approving]);
  // F-6: 명세가 보이는 동안 20초마다 결과 파일을 확인한다(탭이 보일 때만, 최대 2시간, 반영·확인 대기·설계 변경이면 멈춤).
  const hoState = d?.ho?.res?.state ?? '';
  const hoPoll = !demo && !!d?.ho?.md && !!d?.ho?.hid && ['', 'waiting', 'invalid'].includes(hoState);
  useEffect(() => {
    if (!hoPoll) return undefined;
    const t0 = Date.now();
    const iv = setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - t0 < 2 * 3600 * 1000) usePipeStore.getState().syncHo(); }, 20000);
    return () => clearInterval(iv);
  }, [hoPoll, d?.ho?.hid]);
  const used = usePipeStore((st) => st.used);
  if (!d) return null;
  const R0 = PIPE_RESULTS[d.scenario === 'other' ? 'other' : 'camp'];
  const R = demo || !d.live ? { ...R0, docs: [{ path: R0.docPath.split(' — ')[0], title: R0.docPath.split(' — ')[1] ?? '', sections: R0.toc }], existing: [], descs: [] } : liveView(d);
  const btn = `h-9 px-4 rounded-lg text-sm font-bold ${CARD_FOCUS}`;
  const prim = `${btn} bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed`;
  const sec = `${btn} border border-gray-500 text-gray-800 bg-white hover:bg-gray-100`;
  const closeConfirm = () => { S.keep(); setTimeout(() => discardBtn.current?.focus(), 0); };
  const closeApprove = () => { S.cancelApprove(); setTimeout(() => apprBtn.current?.focus(), 0); };
  const openBoard = () => { if (d.projId) { useProjectStore.getState().switchTo(d.projId); setCurrent('board'); } };
  const heading = (t) => <h2 ref={titleRef} tabIndex={-1} className="text-lg font-bold outline-none">{t}</h2>;
  const cur = d.phase === 'approved' ? 3 : 2;
  const failBox = d.fail === 'timeout'
    ? { tone: 'border-amber-300 bg-amber-50 text-amber-900', t: '설계가 너무 오래 걸려 멈췄어요', b: '90초 안에 끝나지 않았어요. 잠시 뒤에 다시 시도해주세요.' }
    : d.fail === 'net'
      ? { tone: 'border-red-300 bg-red-50 text-red-900', t: '설계를 만들지 못했어요', b: '서버에 연결하지 못했어요. 아무것도 저장되지 않았어요. 연결을 확인하고 다시 시도해주세요.' }
      : d.fail === 'service'
        ? { tone: 'border-red-300 bg-red-50 text-red-900', t: '설계를 만들지 못했어요', b: '서비스에 문제가 생겼어요. 잠시 후 다시 시도해주세요. 아무것도 저장되지 않았어요.' }
        : { tone: 'border-red-300 bg-red-50 text-red-900', t: '설계를 만들지 못했어요', b: '쓸 수 있는 설계가 남지 않았어요. AI의 답이 약속한 형식과 달라서 쓰지 않았어요. 아무것도 저장되지 않았어요.', b2: 'AI를 한 번 불렀으니 오늘 횟수 1번을 썼어요. 다시 시도하면 될 때가 많아요.' };
  return (
    <div className="space-y-4" onKeyDown={(e) => { if (e.key === 'Escape' && d.confirming) { e.stopPropagation(); closeConfirm(); } else if (e.key === 'Escape' && d.approving) { e.stopPropagation(); closeApprove(); } }}>
      <StageBar cur={cur} />
      {demo && <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs px-3 py-2">데모 화면이에요. 서버와 연결되지 않아서 보이는 설계는 예시이고, 아무것도 저장하거나 바꾸지 않아요.</div>}

      {d.phase === 'start' && (
        <>
          <div role="status" className="rounded-lg border border-green-300 bg-green-50 text-green-900 text-sm px-4 py-3"><p className="font-bold">✓ 프로젝트 "{d.name}"를 만들었어요</p>{d.total != null && <p className="text-xs mt-0.5">이슈 {d.total}개를 보드의 "할 일"에 넣었어요.</p>}{d.projId && <button onClick={openBoard} className={`mt-2 h-9 px-4 rounded-lg border border-green-700 text-green-900 text-sm font-bold bg-white hover:bg-green-100 ${CARD_FOCUS}`}>프로젝트 열기</button>}</div>
          <Card>
            {heading('다음 단계: 설계 만들기')}
            <p className="text-sm text-gray-700 mt-2">AI가 이 프로젝트의 구조, 설계 문서 목차, 이슈 후보를 제안해요.</p>
            <p className="text-sm text-gray-700 mt-1">파일이나 코드는 만들지 않아요. 결과를 보고 승인·다시·버리기를 고를 수 있어요.</p>
            <p className="text-sm text-gray-700 mt-1">구독 사용량을 조금 써요. 보통 10~25초, 길어도 90초 안에 끝나요.</p>
            <label htmlFor="pipe-note" className="block text-sm font-bold text-gray-800 mt-3">원하는 점이 있으면 적어주세요 <span className="font-normal text-xs text-gray-700">(선택, 300자 이하)</span></label>
            <textarea id="pipe-note" rows={2} maxLength={300} value={d.note} onChange={(e) => S.setNote(e.target.value)} aria-describedby="pipe-note-n" placeholder="예: 모바일 화면을 먼저 맞춰주세요, 로그인은 넣지 마세요" className="mt-1 w-full rounded-lg border border-gray-500 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500" />
            <div id="pipe-note-n" className="text-xs text-gray-700 text-right">{d.note.length}/300</div>
            <p className="text-xs text-gray-700 mt-1">오늘 설계는 {PIPE_DAILY}번까지 만들 수 있어요 (지금 {used}번 썼어요). 승인하기 전에는 프로젝트가 바뀌지 않아요.</p>
            {demo && <label className="block text-xs font-bold text-gray-700 mt-3">데모: 다음에 보여줄 결과
              <select value={d.scenario} onChange={(e) => S.setScenario(e.target.value)} className="block mt-1 h-9 rounded-lg border border-gray-500 bg-white px-2 text-sm font-normal">
                {PIPE_SCENARIOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>}
            <div className="mt-4 flex gap-2">
              <button onClick={() => S.run()} className={prim}>설계 만들기</button>
              <button onClick={() => S.close()} className={sec}>나중에</button>
            </div>
          </Card>
        </>
      )}

      {d.phase === 'limit' && (
        <>
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
            {d.fail === 'day'
              ? <>{heading(`오늘 만들 수 있는 설계 횟수(${PIPE_DAILY}회)를 다 썼어요`)}<p className="mt-1"><time>{hm(d.until)}</time>에 다시 만들 수 있어요. 프로젝트와 이슈는 그대로예요. 제안 횟수(5회)와는 따로 세요.</p></>
              : <>{heading('지금은 AI 사용을 잠시 쉬어요')}<p className="mt-1">사용 한도에 가까워 잠시 멈췄어요. 프로젝트와 이슈는 그대로예요.</p></>}
          </div>
          <div className="flex items-center gap-2">
            <button disabled className={prim}>설계 만들기</button>
            <span className="text-xs text-gray-700">(<time>{hm(d.until)}</time>부터 가능)</span>
            <button onClick={() => S.close()} className={sec}>나중에</button>
          </div>
        </>
      )}

      {d.phase === 'off' && (
        <>
          <div role="alert" className="rounded-lg border border-gray-300 bg-gray-50 text-gray-900 text-sm px-4 py-3">
            {heading('지금은 설계를 만들 수 없어요')}
            <p className="mt-1 font-bold">AI 설계가 꺼져 있어요</p>
            <p className="mt-0.5">서버에서 AI 사용을 켜면 만들 수 있어요. 프로젝트와 이슈는 그대로예요.</p>
          </div>
          <div className="flex gap-2">
            <button disabled className={prim}>설계 만들기</button>
            <button onClick={() => S.close()} className={sec}>나중에</button>
          </div>
        </>
      )}

      {d.phase === 'busy' && (
        <>
          <div role="status" className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
            {heading('이미 설계를 만들고 있어요')}
            <p className="mt-1">이전 요청이 끝난 뒤에 다시 눌러주세요. 이 프로젝트의 설계를 이미 만들고 있어요(다른 창일 수 있어요).</p>
            <p className="mt-1 text-xs">끝나면 이 화면에 나와요. 제안·설계·개발은 한 번에 하나씩만 해요.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => { S.setScenario('camp'); S.run(); }} className={prim}>설계 만들기</button>
            <button onClick={() => S.close()} className={sec}>나중에</button>
          </div>
        </>
      )}

      {d.phase === 'running' && (
        <>
          <div className="flex items-center gap-3">
            <p className="flex-1 text-sm text-gray-700">설계를 만드는 중이에요…</p>
            <button onClick={() => S.cancel()} className={sec}>취소</button>
          </div>
          <div role="status" className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
            {heading(`"${d.name}" 설계를 만드는 중이에요`)}
            <p className="mt-1">보통 10~25초 걸리고, 길어도 90초 안에 끝나요. 단계별 진행은 보여주지 못해요.</p>
            <div role="progressbar" aria-label="설계 진행 (시간을 알 수 없어요)" className="h-2 rounded bg-white border border-indigo-200 mt-3 overflow-hidden"><div className="h-full w-1/3 bg-indigo-700 animate-pulse" /></div>
            <p className="text-xs mt-1.5">이 화면을 닫아도 돼요. 끝나면 이 화면에서 확인할 수 있어요. 아무것도 저장되지 않았어요.</p>
            <p className="text-xs mt-0.5">취소해도 횟수 1번은 쓴 것으로 세요.</p>
          </div>
        </>
      )}

      {d.phase === 'failed' && (
        <>
          <div role="alert" className={`rounded-lg border text-sm px-4 py-3 ${failBox.tone}`}>
            {heading(failBox.t)}
            <p className="mt-1">{failBox.b}</p>
            {failBox.b2 && !demo && <p className="mt-1 text-xs">{failBox.b2}</p>}
          </div>
          <div className="flex gap-2">
            <button onClick={() => S.run()} className={prim}>다시 시도</button>
            <button onClick={() => S.close()} className={sec}>나중에</button>
          </div>
        </>
      )}

      {d.phase === 'result' && (
        <>
          <div className="flex items-center gap-3">
            <p role="status" className="flex-1 text-sm text-gray-700">{d.cached ? '저장된 설계안을 보여드려요' : '설계가 만들어졌어요'} · {hmFull(d.at)}</p>
            <button onClick={() => S.run()} className={sec}>다시 만들기</button>
          </div>
          {d.cached && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
              <p className="font-bold">지난번과 같은 내용이라 저장된 설계안을 다시 보여드려요</p>
              <p className="text-xs mt-0.5">AI를 부르지 않아 구독 사용량과 오늘 횟수를 쓰지 않았어요. 새로 받으려면 프로젝트 내용이나 요청을 바꿔보세요.</p>
            </div>
          )}
          <Card>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone="indigo">설계안</Badge>
              <h2 ref={titleRef} tabIndex={-1} className="text-[17px] font-bold outline-none flex-1">{R.name}</h2>
              <Badge>키 {R.key}</Badge>
            </div>
            <p className="mt-2 text-sm text-gray-700">{R.summary}</p>
            <div className="mt-3 text-sm">
              <div className="font-bold">기술</div>
              <p className="text-gray-700"><b>{R.stack[0]}</b> <span className="block text-xs">{R.stack[1]}</span></p>
              {R.structure.length > 0 && <><div className="font-bold mt-3">구조</div>
              <ul className="list-disc pl-5 text-gray-700">{R.structure.map((x) => <li key={x}>{x}</li>)}</ul></>}
              <div className="font-bold mt-3">모듈과 파일</div>
              <ul className="list-disc pl-5 text-gray-700">{R.modules.map(([n, f]) => <li key={n}>{n} <span className="block text-xs text-gray-700">{f}</span></li>)}</ul>
              <div className="font-bold mt-3">문서 목차 (설계 문서 초안)</div>
              {R.docs.map((dc) => (
                <div key={dc.path} className="mt-1">
                  <p className="text-xs text-gray-700">{dc.path}{dc.title ? ` — ${dc.title}` : ''}</p>
                  {dc.sections.length > 0 && <ol className="list-decimal pl-5 text-gray-700">{dc.sections.map((x) => <li key={x}>{x}</li>)}</ol>}
                </div>
              ))}
              <div className="font-bold mt-3">이슈 후보 {R.issues.length}개 <span className="font-normal text-xs text-gray-700">· 승인하면 보드의 "할 일"에 들어가요</span></div>
              <ul className="mt-1 space-y-1">
                {R.issues.map(([ty, t, pr], ix) => (
                  <li key={t} className="flex items-center gap-2">
                    <span className={`shrink-0 px-1.5 py-0.5 rounded border text-xs font-bold ${PIPE_TYPE_TONE[ty]}`}>{TYPES[ty][0]}</span>
                    <span className="flex-1 min-w-0 break-words text-gray-800">{t}{R.descs[ix] && <span className="block text-xs text-gray-700 font-normal">{R.descs[ix]}</span>}{R.depends[ix] && <span className="block text-xs text-gray-700 font-normal">먼저: {R.depends[ix].map((n) => n + 1).join('·')}</span>}</span>
                    <Badge tone={PRIORITY_TONE[pr]}>{pr}</Badge>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-gray-700 mt-1">"먼저: 1"은 1번 이슈를 먼저 하라는 뜻의 힌트예요. 서버가 순서대로 실행하지는 않아요.</p>
              <div className="font-bold mt-3">위험 · 한계 <span className="font-normal text-xs text-gray-700">(참고용)</span></div>
              <ul className="list-disc pl-5 text-gray-700">{R.risks.map((x) => <li key={x}>{x}</li>)}</ul>
              <div className="font-bold mt-3">열린 질문 <span className="font-normal text-xs text-gray-700">(직접 정해주세요)</span></div>
              <ul className="list-disc pl-5 text-gray-700">{R.questions.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
            {(d.warnings > 0 || d.truncated || d.excluded > 0) && (
              <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs px-3 py-2 space-y-0.5">
                {d.warnings > 0 && <p>규칙에 맞지 않는 항목 {d.warnings}개는 빼고 보여줘요.</p>}
                {d.excluded > 0 && <p>지시문처럼 보이는 말이 들어 있는 기존 이슈 {d.excluded}개는 AI에게 보내지 않았어요.</p>}
                {d.excluded > 0 && <p>"시스템:"·"프롬프트"처럼 AI에게 시키는 말로 보이면 평범한 문장도 걸러져요. 그런 말을 바꾸고 다시 만들면 들어가요.</p>}
                {d.truncated && <p>입력이 길어 이슈 일부만 AI에게 보냈어요.</p>}
              </div>
            )}
            <p className="text-xs text-gray-700 mt-3">AI가 만든 설계예요. 승인하기 전에는 아무것도 저장되지 않아요. 코드는 이 단계에서 만들어지지 않아요.</p>
          </Card>
          {R.existing.length > 0 && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs px-4 py-3">
              <p className="font-bold text-sm">기존 이슈에 덧붙일 설명이 있어요</p>
              <p className="mt-0.5">AI가 구체화한 설명이 {R.existing.length}건 있어요. 승인한 뒤에 하나씩 덧붙일지 고를 수 있어요. 기존 이슈는 자동으로 바뀌지 않아요.</p>
            </div>
          )}
          {d.ex && (
            <div role="group" aria-labelledby="pipe-ex-t" className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
              <p id="pipe-ex-t" className="font-bold">기존 이슈에 이 설명을 덧붙일까요?</p>
              {d.ex === 'ask' ? (
                <>
                  <p className="text-xs mt-0.5">"체크 항목 12개 정리"(CWI-1)에 AI가 구체화한 설명이 있어요. 승인한 뒤에도 이슈는 자동으로 바뀌지 않아요.</p>
                  <div className="mt-2 flex gap-2"><button onClick={() => S.setEx('added')} className={sec}>덧붙이기</button><button onClick={() => S.setEx('ignored')} className={sec}>무시</button></div>
                </>
              ) : <p role="status" className="text-xs mt-0.5">{d.ex === 'added' ? '승인할 때 설명을 덧붙이도록 표시했어요. (데모라 실제로 바뀌지 않아요)' : '무시했어요. 기존 이슈는 그대로예요.'}</p>}
            </div>
          )}
          {d.confirming ? (
            <div role="alertdialog" aria-labelledby="pipe-discard-t" aria-describedby="pipe-discard-b" className="rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
              <p id="pipe-discard-t" className="font-bold">이 설계를 버릴까요?</p>
              <p id="pipe-discard-b" className="mt-1">버리면 이 설계안은 사라지고 되돌릴 수 없어요. 프로젝트와 이슈는 그대로예요.</p>
              <p className="mt-1 text-xs">대신 "다시 만들기"를 누르면 새 설계안을 받을 수 있어요(구독 사용량을 또 써요).</p>
              <div className="mt-2 flex gap-2">
                <button ref={cancelRef} onClick={closeConfirm} className={sec}>취소</button>
                <button onClick={() => S.discard()} className={`${btn} bg-red-700 text-white hover:bg-red-800`}>설계 버리기</button>
              </div>
            </div>
          ) : d.approving ? (
            <div role="dialog" aria-labelledby="pipe-appr-t" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">
              <h2 ref={apprRef} tabIndex={-1} id="pipe-appr-t" className="font-bold text-base outline-none">이 설계를 승인할까요?</h2>
              <p className="mt-1">"{R.name}" · 모듈 {R.modules.length}개 · 문서 {R.docs.length}개 · 이슈 후보 {R.issues.length}개</p>
              <ul className="mt-2 list-disc pl-5 space-y-0.5">
                <li>승인하면 이슈 후보를 보드의 "할 일"에 추가하고, 설계 문서 초안을 "문서"에 저장해요.</li>
                <li>같은 제목의 이슈가 이미 있으면 건너뛰고, 일부만 반영되는 일은 없어요.</li>
                <li>승인해도 개발은 시작되지 않아요. 다음 단계에서 따로 물어봐요.</li>
              </ul>
              <p id="pipe-appr-d" className="mt-3">계속하려면 프로젝트 키 <b>{d.key}</b>를 입력해주세요.</p>
              <div className="mt-1 flex items-center gap-2 flex-wrap">
                <input ref={keyRef2} aria-label="프로젝트 키 입력" aria-describedby="pipe-appr-d" value={d.appKey} onChange={(e) => S.setAppKey(e.target.value)} className={`h-9 w-40 rounded-lg px-3 bg-white outline-none focus:ring-2 focus:ring-indigo-500 ${d.appKey === d.key && d.key ? 'border-2 border-indigo-600' : 'border border-gray-500'}`} />
                {d.appKey === d.key && d.key ? <span className="text-xs font-bold text-indigo-800">✓ 일치해요</span> : <span className="text-xs">키가 맞아야 승인할 수 있어요</span>}
              </div>
              <div className="mt-3 flex gap-2">
                <button disabled={!(d.appKey === d.key && d.key) || d.appBusy} onClick={() => S.approve()} className={prim}>{d.appBusy ? '승인하는 중…' : '승인'}</button>
                <button onClick={closeApprove} className={sec}>취소</button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <button ref={apprBtn} onClick={() => S.askApprove()} className={prim}>설계 승인…</button>
              <button onClick={() => S.run()} className={sec}>다시 만들기</button>
              <button ref={discardBtn} onClick={() => S.askDiscard()} className={sec}>버리기</button>
              <span className="flex-1 text-right text-xs text-gray-700">승인해도 개발은 시작되지 않아요. 다음 단계에서 따로 물어봐요.</span>
            </div>
          )}
        </>
      )}

      {d.phase === 'approveFailed' && (
        <>
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
            {heading('설계를 승인하지 못했어요')}
            <p className="mt-1">{d.appErr === 'changed' ? '설계가 바뀌었어요. 아무것도 반영되지 않았어요. 설계를 다시 만들어 확인해주세요.' : d.appErr === 'service' ? '서비스에 문제가 생겼어요. 아무것도 반영되지 않았어요(일부만 반영되는 일은 없어요). 잠시 후 다시 시도해주세요.' : '서버에 연결하지 못했어요. 아무것도 반영되지 않았어요(일부만 반영되는 일은 없어요). 다시 시도하면 돼요.'}</p>
          </div>
          <div className="flex gap-2">
            {d.appErr === 'changed' ? <button onClick={() => S.run()} className={prim}>다시 만들기</button> : <button onClick={() => S.askApprove()} className={prim}>다시 시도</button>}
            <button onClick={() => S.close()} className={sec}>나중에</button>
          </div>
        </>
      )}

      {d.phase === 'approved' && (
        <>
          <div role="status" className="rounded-lg border border-green-300 bg-green-50 text-green-900 text-sm px-4 py-3">
            {heading('✓ 설계를 승인했어요')}
            {!demo && <AfkApprovedBadge pid={d.projId} />}
            <p className="mt-1">{(() => { const tot = demo ? R.issues.length : d.added + d.skipped; const ad = demo ? R.issues.length - d.skipped : d.added; return d.skipped > 0 ? `이슈 후보 ${tot}개 중 ${ad}개를 보드의 "할 일"에 넣었어요. 같은 제목이 이미 있는 ${d.skipped}개는 건너뛰었어요.` : `이슈 후보 ${tot}개를 보드의 "할 일"에 넣었어요.`; })()}{demo ? ' 설계 문서 초안은 "문서"에 저장했어요.' : ''}</p>
            {demo && <p className="mt-1 text-xs">(데모라서 실제로는 저장하지 않았어요.)</p>}
            {!demo && d.existing.length > 0 && (
              <div className="mt-2 space-y-1.5">
                <p className="font-bold">기존 이슈에 이 설명을 덧붙일까요?</p>
                {d.existing.map((e) => (
                  <div key={e.id} className="rounded-md border border-green-300 bg-white px-3 py-2 text-xs">
                    <p>이슈 {e.id}에 AI가 구체화한 설명이 있어요. 눌러야만 덧붙여져요.</p>
                    <p className="mt-0.5 text-gray-700 break-words">{e.desc}</p>
                    {d.exDone[e.id] === 'added' ? <p role="status" className="mt-1 font-bold">덧붙였어요.</p> : d.exDone[e.id] === 'ignored' ? <p role="status" className="mt-1">무시했어요. 기존 이슈는 그대로예요.</p> : (
                      <div className="mt-1 flex gap-2 items-center"><button onClick={() => S.appendExisting(e)} className={sec}>덧붙이기</button><button onClick={() => S.ignoreExisting(e)} className={sec}>무시</button>{d.exDone[e.id] === 'fail' && <span role="alert" className="text-red-800 font-bold">덧붙이지 못했어요. 다시 시도해주세요.</span>}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {d.projId && <button onClick={openBoard} className={`mt-2 ${sec}`}>보드 보기</button>}
          </div>
          <Card>
            <h3 className="font-bold">다음 단계: 작업 명세 내보내기</h3>
            <p className="text-sm text-gray-700 mt-1">설계를 승인해도 개발은 자동으로 시작되지 않아요. 승인한 설계를 작업 명세로 내보내 Claude Code(PAAP Execution)에 붙여넣으면, 거기서 계획을 보고 한 번 더 승인한 뒤 개발해요. 이 화면은 파일을 만들거나 AI를 부르지 않아요.</p>
            {!d.ho.md && (
              <div className="mt-3">
                <label className="block text-xs font-bold text-gray-700">덧붙일 완료 기준 (선택, 한 줄에 하나, 최대 5줄)
                  <textarea value={d.ho.extra} onChange={(e) => S.setHoExtra(e.target.value)} rows={3} maxLength={600} aria-label="덧붙일 완료 기준" className="block mt-1 w-full rounded-lg border border-gray-500 bg-white px-2 py-1 text-sm font-normal" />
                </label>
                {d.ho.hist && (
                  <p data-testid="ho-hist" role="status" className="mt-2 text-xs text-gray-700">
                    {d.ho.hist.count === 0 ? '아직 내보낸 적이 없어요.' : `지금까지 ${d.ho.hist.count}번 내보냈어요. 마지막: ${d.ho.hist.last ? d.ho.hist.last.at : ''}${d.ho.hist.last && !d.ho.hist.last.current ? ' (그 뒤 설계가 바뀌었어요)' : ''}`}
                  </p>
                )}
                <div className="mt-2 flex items-center gap-2">
                  <button onClick={() => S.loadHandoff()} disabled={d.ho.busy} className={prim}>{d.ho.busy ? '만드는 중…' : '작업 명세 만들기'}</button>
                  <button onClick={() => S.close()} className={sec}>나중에</button>
                </div>
              </div>
            )}
            {d.ho.err && (
              <p role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-3 py-2">
                {d.ho.err === 'root' ? '작업 명세를 내보낼 폴더가 설정되지 않았어요. 서버 설정 app.handoff.root 에 저장소·사용자 홈 밖의 폴더를 적어 주세요(서버 README 참고).'
                  : d.ho.err === 'off' ? 'AI 설계가 꺼져 있어서 내보낼 수 없어요.'
                  : d.ho.err === 'changed' ? '승인된 설계가 바뀌었거나 승인된 설계가 아니에요. 설계를 다시 확인해 주세요.'
                  : d.ho.err === 'long' ? '덧붙인 완료 기준이 너무 길어요. 줄여서 다시 시도해 주세요.'
                  : d.ho.err === 'net' ? '서버에 연결하지 못했어요. 다시 시도하면 돼요.' : '서비스에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.'}
              </p>
            )}
            {d.ho.md && (
              <div className="mt-3 space-y-3">
                <p className="text-sm font-bold">붙여넣기 전에 처음부터 끝까지 읽어 주세요. 모르는 지시가 있으면 붙여넣지 마세요.</p>
                <pre tabIndex={0} aria-label="작업 명세 미리보기" className="rounded-lg border border-gray-400 bg-gray-50 p-3 text-xs whitespace-pre-wrap break-words max-h-96 overflow-auto">{d.ho.md}</pre>
                {d.ho.excluded && (d.ho.excluded.suspected > 0 || d.ho.excluded.path > 0 || d.ho.excluded.deploy > 0) && (
                  <p className="text-xs text-gray-700">명세에서 뺀 항목: 의심 문구 {d.ho.excluded.suspected}개, 경로 {d.ho.excluded.path}개, 배포 {d.ho.excluded.deploy}개</p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => S.copyHandoff()} className={prim}>복사</button>
                  <button onClick={() => S.downloadHandoff()} className={sec}>파일로 받기 (.md)</button>
                  <button onClick={() => S._ho({ md: '', copied: '' })} className={sec}>다시 만들기</button>
                  <button onClick={() => S.close()} className={sec}>나중에</button>
                  {d.ho.copied === 'ok' && <span role="status" className="text-sm font-bold text-green-800">복사했어요.</span>}
                  {d.ho.copied === 'fail' && <span role="alert" className="text-sm font-bold text-red-800">복사하지 못했어요. 파일로 받아 주세요.</span>}
                </div>
                <div className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                  <p className="font-bold">Claude Code에서 실행하는 방법</p>
                  <ol className="list-decimal pl-5 mt-1 space-y-0.5">
                    <li>저장소·사용자 홈 밖에 새 빈 폴더를 만들어요: <code className="break-all">{d.ho.target}</code></li>
                    <li>터미널에서 <code>paap/</code> 폴더로 이동해 <code className="break-all">claude --add-dir &quot;{d.ho.target}&quot;</code> 로 Claude Code를 열어요. paap/ 에서 열어야 PAAP 규칙이 적용돼요.</li>
                    <li>복사한 작업 명세를 붙여넣어요.</li>
                    <li>Claude Code가 계획을 보여 주면 읽고, 괜찮을 때만 승인해요. 끝나면 이슈 상태는 보드에서 직접 옮겨요.</li>
                  </ol>
                  <p data-testid="ho-scope-note" className="mt-2 text-xs text-gray-700">PAAP는 이 명세의 &apos;수정해도 되는 파일·폴더&apos; 목록을 읽어, 목록 밖 파일을 고치거나 파일을 쓰는 명령을 실행하려 하면 확인창을 띄워요. 목록에 없는 파일이 꼭 필요할 때만 허용하세요. 같은 대화에서 목록을 바꿔 붙여넣어도 처음 목록 밖 파일은 계속 확인을 받아요.</p>
                </div>
                {d.ho.hid > 0 && !demo && (
                  <div data-testid="ho-result" role="status" className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                    {(() => {
                      const r = d.ho.res, st = r?.state ?? '';
                      const tasks = Array.isArray(r?.tasks) ? r.tasks : [];
                      const claimed = tasks.filter((t) => t.claimed === '충족').length;
                      const list = tasks.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-xs">
                          {tasks.map((t) => (
                            <li key={t.ref}>작업 {t.ref} ↔ {t.issue ? `${t.issue} ${t.issueTitle ?? ''}` : '연결 안 됨'}: {t.claimed}(자체 보고){t.change === 'done' ? ' → 완료로 옮겼어요' : t.change === 'pending' ? ' → 반영하면 완료로 옮겨요' : ''}{t.note ? ` — ${t.note}` : ''}</li>
                          ))}
                        </ul>
                      );
                      if (st === 'applied') return (<><p className="font-bold">결과 반영됨: 충족 {claimed}/{tasks.length} <span className="font-normal text-xs">(Claude Code의 자체 보고예요{r.mode === 'confirm' ? ', 확인해서 반영했어요' : ''})</span></p>{list}<button onClick={() => S.undoHo()} disabled={d.ho.resBusy} className={`mt-2 ${sec}`}>되돌리기</button></>);
                      if (st === 'already') return (<><p className="font-bold">{r.resultState === 'undone' ? '되돌린 결과예요. 같은 결과 파일은 다시 반영하지 않아요.' : '이미 반영한 결과예요.'}{Number.isInteger(r.restored) ? ` (되돌림 ${r.restored}개, 건너뜀 ${r.skipped ?? 0}개)` : ''}</p>{list}</>);
                      if (st === 'needs_confirm') return (<><p className="font-bold">확인이 필요해요</p><ul className="mt-1 list-disc pl-5 text-xs">{(r.reasons ?? []).map((c) => <li key={c}>{HO_REASONS[c] ?? '확인이 필요한 항목이 있어요'}</li>)}</ul>{list}<p className="mt-1 text-xs text-gray-700">아래는 Claude Code의 자체 보고예요. 작업과 이슈의 짝이 맞는지 보고 눌러 주세요.</p><button onClick={() => S.confirmHo()} disabled={d.ho.resBusy} className={`mt-2 ${prim}`}>반영</button></>);
                      if (st === 'stale') return <p>설계가 바뀌었거나 새로 내보내서 이 명세의 결과는 오래됐어요. 새 명세로 다시 진행해 주세요.</p>;
                      if (st === 'invalid') return <p className="font-bold">{HO_INVALID[r.code] ?? '결과 파일 형식 오류 — 다시 실행해 파일을 새로 쓰게 하세요.'}</p>;
                      return <p>결과를 기다리고 있어요. Claude Code가 끝나 결과 파일을 쓰면 이슈가 알아서 완료로 옮겨져요(자체 보고를 반영해요). <button onClick={() => S.syncHo(true)} disabled={d.ho.resBusy} className={`ml-1 ${sec}`}>지금 확인</button></p>;
                    })()}
                    {d.ho.resErr && <p role="alert" className="mt-1 text-xs font-bold text-red-800">{d.ho.resErr}</p>}
                  </div>
                )}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
