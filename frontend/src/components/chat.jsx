import React, { useEffect, useRef, useState } from 'react';
import { STATUSES, TYPES } from '../data/project.js';
import { useNow } from '../pages/index.jsx';
import { useAuthStore } from '../store.js';
import { CHAT_EMERGENCY, CHAT_ISSUE_CAP, CHAT_MAX, CHAT_NOTICE, hm, trunc, useChatStore, useMessages } from '../stores/chat.js';
import { NO_ISSUES, useIssueStore } from '../stores/issues.js';
import { useProjectStore } from '../stores/project.js';

/* ───────── 기획 도우미 제안 카드 ───────── */
const OP_BADGE = { add_issue: ['이슈 추가', 'bg-green-50 text-green-800 border-green-300'], update_issue: ['이슈 수정', 'bg-indigo-50 text-indigo-800 border-indigo-300'], move_issue: ['이슈 이동', 'bg-amber-50 text-amber-800 border-amber-300'], remove_issue: ['이슈 삭제', 'bg-red-50 text-red-800 border-red-300'] };
const FIELD_LABEL = { title: '제목', type: '유형', priority: '우선순위', desc: '설명', status: '상태' };
// 값 → 화면 글자. 모두 React 텍스트로만 그린다.
const fieldText = (k, v) => (v === undefined || v === null || v === '' ? '(없음)' : k === 'type' ? (TYPES[v]?.[0] ?? String(v)) : k === 'status' ? (STATUSES.find((s) => s.id === v)?.label ?? String(v)) : trunc(String(v), 60));
const cardLabel = (c) => `${OP_BADGE[c.op][0]} 제안: ${c.op === 'add_issue' ? c.title : `${c.iid} ${c.target.title}`}`;

function ActionCard({ c, pid, mid, busyOther }) {
  const st = useChatStore.getState();
  const cancelRef = useRef(null);
  useEffect(() => { if (c.st === 'confirm') cancelRef.current?.focus(); }, [c.st]); // 삭제 확인이 열리면 포커스는 [취소]에 먼저
  const del = c.op === 'remove_issue';
  const [badge, tone] = OP_BADGE[c.op];
  const dis = busyOther || c.st === 'busy';
  const btn = 'h-8 px-3 rounded-lg text-xs font-bold focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 outline-none disabled:opacity-40 disabled:cursor-not-allowed';
  const sec = `${btn} border border-gray-500 text-gray-800 hover:bg-gray-100 bg-white`;
  const fixed = c.st === 'ignored' || c.st === 'expired' || c.st === 'ok';
  return (
    <article aria-label={cardLabel(c)} aria-busy={c.st === 'busy' || undefined} data-card={c.id}
      onKeyDown={(e) => { if (e.key === 'Escape' && c.st === 'confirm') { e.stopPropagation(); st.cardCancelDelete(pid, mid, c); } }}
      className={`rounded-xl border px-3 py-3 text-sm ${del && !fixed ? 'bg-red-50 border-red-300 text-red-900' : 'bg-white border-gray-300 text-gray-800'}`}>
      <div className="flex items-center gap-2">
        <span className={`px-2 py-0.5 rounded-full border text-xs font-bold ${tone}`}>{badge}</span>
        {c.st === 'ignored' && <span className="text-xs text-gray-600">무시했어요</span>}
        {c.st === 'expired' && <span className="text-xs text-gray-600">닫힌 제안이에요</span>}
      </div>
      <div className={`mt-2 break-words ${c.st === 'ignored' ? 'line-through text-gray-600' : ''}`}>
        {c.op === 'add_issue' ? (
          <div className="flex items-start gap-2"><span className="font-bold flex-1">{c.title}</span><span className="text-xs text-gray-600 shrink-0">{TYPES[c.type][0]} · {c.priority}</span></div>
        ) : (
          <>
            <div className="font-bold">{c.iid} {c.target.title}</div>
            {c.op === 'update_issue' && Object.entries(c.fields).map(([k, v]) => (
              <div key={k} className="text-xs mt-0.5"><span className="text-gray-600">{FIELD_LABEL[k]} </span>{fieldText(k, c.target[k])} → <b>{fieldText(k, v)}</b></div>
            ))}
            {c.op === 'move_issue' && <div className="text-xs mt-0.5"><span className="text-gray-600">상태 </span>{fieldText('status', c.target.status)} → <b>{fieldText('status', c.status)}</b></div>}
            {del && <div className="text-xs mt-0.5">이 이슈를 삭제</div>}
          </>
        )}
      </div>
      {!fixed && (c.reason
        ? <p className="mt-2 text-xs text-gray-600 break-words">AI 의견: {c.reason}</p>
        : <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded px-2 py-1">이유를 적지 않은 제안이에요. 내용을 꼭 확인하세요.</p>)}
      {c.st === 'wait' && (
        <div className="mt-2 flex gap-2">
          {del
            ? <button data-card-del={c.id} disabled={dis} onClick={() => st.cardAskDelete(pid, mid, c)} className={`${sec} border-red-700 text-red-800`}>삭제 적용</button>
            : <button data-card-apply={c.id} disabled={dis} onClick={() => st.cardApply(pid, mid, c)} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}>적용</button>}
          <button disabled={dis} onClick={() => st.cardIgnore(pid, mid, c)} className={sec}>무시</button>
        </div>
      )}
      {c.st === 'confirm' && (
        <div role="alert" className="mt-2 rounded-lg border border-red-300 bg-white px-3 py-2">
          <p className="text-xs font-bold text-red-900">{c.iid} "{c.target.title}"를 정말 삭제할까요? 되돌릴 수 없어요.</p>
          <div className="mt-2 flex gap-2">
            <button ref={cancelRef} onClick={() => st.cardCancelDelete(pid, mid, c)} className={sec}>취소</button>
            <button disabled={dis} onClick={() => st.cardConfirmDelete(pid, mid, c)} className={`${btn} bg-red-700 text-white hover:bg-red-800`}>삭제</button>
          </div>
        </div>
      )}
      {c.st === 'busy' && <p className="mt-2 text-xs text-gray-700"><span aria-hidden="true" className="motion-safe:animate-spin inline-block">⟳</span> 적용하는 중…</p>}
      <div aria-live="polite">
        {c.st === 'ok' && <p className="mt-2 text-xs font-bold text-green-800 bg-green-50 border border-green-300 rounded px-2 py-1">✓ 적용했어요{c.msg ? ` · ${c.msg}` : ''}</p>}
      </div>
      {c.st === 'fail' && (
        <div role="alert" className="mt-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-900">
          <p className="text-xs font-bold">적용하지 못했어요. {c.msg}</p>
          <div className="mt-2 flex gap-2">
            <button data-card-retry={c.id} disabled={dis} onClick={() => (del ? st.cardConfirmDelete(pid, mid, c) : st.cardApply(pid, mid, c))} className={`${btn} bg-red-700 text-white hover:bg-red-800`}>다시 시도</button>
            <button onClick={() => st.cardIgnore(pid, mid, c)} className={sec}>무시</button>
          </div>
        </div>
      )}
      {c.st === 'stale' && (
        <div role="status" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
          <p className="text-xs font-bold">그 사이 이슈가 바뀌어서 적용하지 않았어요.</p>
          {c.now && <p className="text-xs mt-0.5">지금 {FIELD_LABEL[c.now.field]}는 "{fieldText(c.now.field, c.now.value)}"이에요.</p>}
          <div className="mt-2 flex gap-2">
            <button onClick={() => st.cardAsk(c)} className={sec}>다시 물어보기</button>
            <button onClick={() => st.cardIgnore(pid, mid, c)} className={sec}>닫기</button>
          </div>
        </div>
      )}
      {c.st === 'wrong' && (
        <div role="status" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
          <p className="text-xs font-bold">다른 프로젝트에서 만든 제안이에요. 이 프로젝트에는 적용하지 않았어요.</p>
          <div className="mt-2"><button onClick={() => st.cardIgnore(pid, mid, c)} className={sec}>닫기</button></div>
        </div>
      )}
    </article>
  );
}

function ActionCards({ m, pid }) {
  const busyOther = useChatStore((s) => s.applyBusy);
  const note = useChatStore((s) => s.cardNote);
  const cards = m.cards;
  const open = cards.filter((c) => c.st === 'wait');
  const bulk = open.filter((c) => c.op !== 'remove_issue').length;
  return (
    <div role="group" aria-label={`제안 ${cards.length}개가 있어요`} data-cards={m.id} className="space-y-2">
      {cards.map((c) => <ActionCard key={c.id} c={c} pid={pid} mid={m.id} busyOther={busyOther} />)}
      {bulk >= 2 && (
        <div>
          <button disabled={busyOther} onClick={() => useChatStore.getState().cardApplyAll(pid, m.id)} className="h-8 px-3 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 outline-none">추가·수정·이동 {bulk}개 모두 적용</button>
          {open.some((c) => c.op === 'remove_issue') && <p className="text-xs text-gray-600 mt-1">삭제는 모두 적용에 포함되지 않아요.</p>}
        </div>
      )}
      {cards.length >= 5 && <p className="text-xs text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">더 있어요. 이 5개를 처리한 뒤 "이어서"라고 말해주세요.</p>}
      <p role="status" className={note ? 'text-xs text-gray-700' : 'sr-only'}>{note}</p>
    </div>
  );
}

function ChatMsg({ m, pid }) {
  const demo = useAuthStore((s) => s.demo);
  const waitingLike = m.role === 'agent' && (m.phase === 'waiting' || m.phase === 'queued') && !m.text;
  const now = useNow(waitingLike || (m.err?.lockUntil > Date.now()));
  if (m.role === 'user') {
    return <div className="flex justify-end"><div className="max-w-[80%] bg-indigo-600 text-white text-sm rounded-xl px-4 py-3 whitespace-pre-wrap break-words">{m.text}</div></div>;
  }
  const streaming = m.phase === 'streaming';
  const showText = m.text && !m.emergency;
  const lockLeft = m.err?.lockUntil ? Math.max(0, Math.ceil((m.err.lockUntil - now) / 1000)) : 0;
  return (
    <div className="flex gap-2">
      <div className="w-6 h-6 rounded-full bg-indigo-200 shrink-0 mt-1" aria-hidden="true" />
      <div className="max-w-[80%] min-w-0 space-y-2">
        {m.check && <div className="text-xs font-bold text-gray-700">점검 기준 {m.check.grade} · {m.check.score}점</div>}
        {!m.refusal && (waitingLike || m.greeting || m.kind === 'demo' || m.kind === 'stopped' || showText) && (
          <div aria-busy={streaming || undefined} className="bg-gray-100 text-gray-700 text-sm rounded-xl px-4 py-3 whitespace-pre-wrap break-words">
            {waitingLike ? (
              <span className="text-xs text-gray-600 block">
                <span aria-hidden="true" className="inline-flex gap-1 mr-1.5 align-middle">{[0, 1, 2].map((i) => <span key={i} className="w-1.5 h-1.5 rounded-full bg-gray-400" />)}</span>
                {m.phase === 'queued' ? `순서를 기다리고 있어요 (${m.position}번째)` : (now - m.t0 > 8000 ? '조금 오래 걸리고 있어요…' : '작성 중…')}
              </span>
            ) : showText ? m.text : null}
            {streaming && <span aria-hidden="true">▍</span>}
            {m.truncated && <span className="block text-xs text-gray-600 mt-1">… 길이 제한으로 여기까지만 보여드려요</span>}
            {m.kind === 'stopped' && !m.quiet && <span className="block text-xs text-gray-600 mt-1">응답을 멈췄어요</span>}
          </div>
        )}
        {m.refusal && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
            <p className="font-bold">이 요청은 도와드리기 어려워요.</p>
            {m.text && <p className="mt-1 whitespace-pre-wrap break-words">{m.text}</p>}
            <p className="mt-1 text-xs">다른 방식으로 물어보시거나, {m.check ? '캠핑 안전 점검과 관련된 질문을 해주세요.' : '이 프로젝트의 기획과 관련된 질문을 해주세요.'}</p>
          </div>
        )}
        {m.emergency && <div className="rounded-lg bg-red-700 text-white font-bold px-3 py-2.5 text-sm">{CHAT_EMERGENCY}</div>}
        {m.cards?.length > 0 && <ActionCards m={m} pid={pid} />}
        {m.footer && <div className="text-xs text-gray-700 border-t border-gray-300 pt-2 whitespace-pre-line">{m.footer}</div>}
        {m.check && m.phase === 'done' && !m.footer && !m.emergency && <div className="text-xs text-gray-700 border-t border-gray-300 pt-2">참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.</div>}
        {m.kind === 'demo' && <span className="inline-block text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded-full px-2 py-0.5">데모</span>}
        {m.err && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
            <p className="font-bold">{m.err.title}</p>
            <p className="mt-0.5">{m.err.body}</p>
            {m.err.run >= 3 && <p className="mt-1 text-xs">계속 실패하면 서비스 상태를 확인해주세요.</p>}
            <div className="mt-2 flex gap-2 flex-wrap">
              {m.err.btns.includes('retry') && !m.err.noRetry && (
                <button onClick={() => lockLeft === 0 && useChatStore.getState().retry(pid, m.id)} aria-disabled={lockLeft > 0} className={`h-8 px-3 rounded-lg bg-red-700 text-white text-xs font-bold ${lockLeft > 0 ? 'opacity-60 cursor-not-allowed' : 'hover:bg-red-800'}`}>{lockLeft > 0 ? `다시 시도 (${lockLeft}초)` : '다시 시도'}</button>
              )}
              {m.err.btns.includes('edit') && <button onClick={() => useChatStore.getState().editFailed(pid, m.id)} className="h-8 px-3 rounded-lg border border-red-700 text-red-800 text-xs font-bold hover:bg-red-100">메시지 수정</button>}
              {m.err.btns.includes('ok') && <button onClick={() => useChatStore.getState().dismiss(pid, m.id)} className="h-8 px-3 rounded-lg border border-red-700 text-red-800 text-xs font-bold hover:bg-red-100">확인</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatPanel() {
  const messages = useMessages();
  const pid = useProjectStore((s) => s.currentId);
  const demo = useAuthStore((s) => s.demo);
  const status = useChatStore((s) => s.status[pid]);
  const busy = !!status;
  const avail = useChatStore((s) => s.avail);
  const queued = useChatStore((s) => s.queuedSend[pid]);
  const noticeOk = useChatStore((s) => s.noticeOk);
  const announce = useChatStore((s) => s.announce);
  const send = useChatStore((s) => s.send);
  const [text, setText] = useState('');
  const inputRef = useRef(null);
  const draft = useChatStore((st) => st.draft);
  const pa = useChatStore((st) => st.pendingAssessment);
  const issueN = useIssueStore((st) => (st.byProject[pid] ?? NO_ISSUES).length);
  const focusN = useChatStore((st) => st.focusN);
  useEffect(() => { if (focusN) inputRef.current?.focus(); }, [focusN]);
  useEffect(() => { if (draft.n) { setText(draft.text); inputRef.current?.focus(); } }, [draft.n]);
  const endRef = useRef(null), logRef = useRef(null), atBottom = useRef(true);
  // 사용자가 맨 아래에 있을 때만 자동 스크롤
  useEffect(() => { if (atBottom.current) endRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [messages, status]);
  // 상태 점: 앱 시작·로그인 직후 1회, 패널 포커스 시 1회(10초 안에는 건너뜀), 꺼짐·끊김이면 60초 간격으로만 재확인
  const lastCheck = useRef(0);
  const check = () => { if (Date.now() - lastCheck.current > 10000) { lastCheck.current = Date.now(); useChatStore.getState().checkStatus(); } };
  useEffect(() => { if (!demo) check(); }, [demo]);
  useEffect(() => {
    if (demo || (avail.state !== 'off' && avail.state !== 'neterr')) return;
    const t = setInterval(() => useChatStore.getState().checkStatus(), 60000);
    return () => clearInterval(t);
  }, [demo, avail.state]);

  const off = !demo && avail.state === 'off';
  const over = text.length > CHAT_MAX;
  const n = text.length;
  const submit = () => { if (!over && !off && send(text)) { setText(''); useChatStore.getState().clearAssessment(); } };

  let note = '';
  if (announce) note = announce;
  else if (!demo && off) note = avail.resetAt ? `지금은 AI 사용을 잠시 쉬어요. ${hm(avail.resetAt)}에 다시 쓸 수 있어요.` : '기획 도우미가 꺼져 있어요. 서버에서 AI 사용을 켜면 쓸 수 있어요.';
  else if (!demo && avail.state === 'neterr') note = '서버에 연결할 수 없어요. 잠시 뒤에 다시 확인할게요.';
  else if (queued) note = '이전 응답이 끝나면 보낼게요';
  else if (demo && busy) note = '작성 중…';
  const dot = demo ? null : avail.state === 'on' ? ['bg-green-500', '온라인'] : avail.state === 'checking' ? ['bg-gray-400', '연결 확인 중'] : avail.state === 'off' ? ['bg-gray-400', 'AI 꺼짐'] : ['bg-gray-400', '서버에 연결할 수 없음'];

  return (
    <aside aria-label="기획 도우미 채팅" className="w-[400px] bg-white border-l border-gray-200 flex flex-col shrink-0">
      <div className="h-14 border-b border-gray-200 px-4 flex items-center gap-3">
        <div className="w-7 h-7 rounded-full bg-indigo-500" />
        <span className="font-bold flex-1">기획 도우미</span>
        {demo
          ? <span className="text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded-full px-2 py-0.5">데모</span>
          : <><span className={`w-2.5 h-2.5 rounded-full ${dot[0]}`} aria-hidden="true" /><span className="sr-only">{dot[1]}</span><span className="text-xs text-gray-600" aria-hidden="true">{avail.state === 'off' ? 'AI 꺼짐' : ''}</span></>}
      </div>
      {demo && <div className="px-4 py-2 text-xs text-amber-900 bg-amber-50 border-b border-amber-200">데모 응답이에요. 입력한 내용은 서버로 보내지 않고 실제 AI와도 연결되지 않아요.</div>}
      {!demo && !noticeOk && (
        <div className="px-4 py-2 text-xs text-indigo-900 bg-indigo-50 border-b border-indigo-200 flex items-center gap-2">
          <span className="flex-1">{CHAT_NOTICE}</span>
          <button onClick={() => useChatStore.getState().closeNotice()} className="h-7 px-2 rounded-md border border-indigo-400 text-indigo-800 font-bold hover:bg-indigo-100 shrink-0">알겠어요</button>
        </div>
      )}
      {!demo && issueN > CHAT_ISSUE_CAP && (
        <div role="note" className="px-4 py-2 text-xs text-amber-900 bg-amber-50 border-b border-amber-200">이슈가 {CHAT_ISSUE_CAP}개를 넘었어요. 기획 도우미는 {CHAT_ISSUE_CAP}개까지만 보고 답해서, 그 밖의 이슈는 수정·삭제 제안을 받을 수 없어요. 보드에서 직접 바꿔주세요.</div>
      )}
      <div ref={logRef} onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }} role="log" aria-live="polite" aria-relevant="additions" aria-label="대화 내용" className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((m) => <ChatMsg key={m.id} m={m} pid={pid} />)}
        <div ref={endRef} />
      </div>
      <div className="border-t border-gray-200 p-4">
        <div role="status" className={`text-xs mb-2 ${note ? 'text-gray-700' : 'sr-only'}`}>{note}</div>
        {!demo && (avail.state === 'off' || avail.state === 'neterr') && <p role="note" className="text-xs font-bold text-red-800 mb-2">{CHAT_EMERGENCY}</p>}
        {pa && (
          <div className={`flex items-center gap-2 text-xs mb-2 rounded-lg px-3 py-1.5 border ${pa.stale ? 'bg-gray-50 border-gray-300 text-gray-700' : 'bg-indigo-50 border-indigo-200 text-indigo-900'}`}>
            <span className="flex-1 font-bold break-words">{pa.stale ? '이전 점검 기준' : '점검 결과 기준'}: {pa.grade} · {pa.score}점{pa.stale && <span className="font-normal"> (체크가 바뀌었어요)</span>}</span>
            <button onClick={() => { useChatStore.getState().clearAssessment(); inputRef.current?.focus(); }} aria-label="점검 기준 해제" className="underline font-bold shrink-0">해제</button>
          </div>
        )}
        <div className="flex gap-2 items-end">
          <textarea
            ref={inputRef}
            rows={2}
            value={text}
            disabled={off}
            onFocus={() => { if (!demo) check(); }}
            onChange={(e) => { setText(e.target.value); if (!e.target.value.trim()) useChatStore.getState().clearAssessment(); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
              if (e.key === 'Escape' && busy && !demo) { e.stopPropagation(); useChatStore.getState().stop(pid); }
            }}
            placeholder="메시지를 입력하세요…"
            aria-label="메시지"
            aria-describedby="chat-count chat-help"
            className="flex-1 resize-none rounded-xl border border-gray-500 bg-gray-50 px-3 py-2 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
          />
          {busy && !demo ? (
            <button onClick={() => useChatStore.getState().stop(pid)} className="h-9 px-4 rounded-lg border border-gray-700 text-gray-800 text-sm font-bold hover:bg-gray-100">중지</button>
          ) : (
            <button onClick={submit} disabled={busy || off || over || !text.trim()} className="h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-40">전송</button>
          )}
        </div>
        <div className="flex justify-between text-xs mt-1.5">
          <span id="chat-help" className="text-gray-600">Enter 전송 · Shift+Enter 줄바꿈</span>
          <span id="chat-count" className={over ? 'text-red-700 font-bold' : n >= CHAT_MAX * 0.9 ? 'text-amber-800 font-bold' : 'text-gray-600'}>{n}/{CHAT_MAX}{over ? ' · 너무 길어요' : ''}</span>
        </div>
      </div>
    </aside>
  );
}
