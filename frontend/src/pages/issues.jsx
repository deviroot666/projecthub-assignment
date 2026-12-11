import React, { useEffect, useRef, useState } from 'react';
import { Badge, Card } from '../components/ui.jsx';
import { ASSIGNEES, PRIORITIES, STATUSES, TYPES } from '../data/project.js';
import { useIssueStore, useIssues } from '../stores/issues.js';
import { useProject } from '../stores/project.js';

function TypeIcon({ type }) {
  // 색만으로 구분하지 않도록 글자(S/B/T)를 함께 넣고, 스크린리더용 이름을 단다
  return <span role="img" aria-label={TYPES[type][0]} title={TYPES[type][0]} className={`inline-flex items-center justify-center w-4 h-4 rounded-sm shrink-0 text-[10px] leading-none font-bold text-white ${TYPES[type][1]}`}><span aria-hidden="true">{TYPES[type][2]}</span></span>;
}
function Avatar({ name }) {
  const none = name === '미지정';
  return (
    <span title={name} className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${none ? 'bg-gray-200 text-gray-600' : 'bg-indigo-200 text-indigo-800'}`}>
      {none ? '?' : name[0]}
    </span>
  );
}
export const PRIORITY_TONE = { 높음: 'red', 중간: 'amber', 낮음: 'gray' };

function IssueCard({ issue }) {
  const select = useIssueStore((s) => s.select);
  return (
    <div
      draggable
      onDragStart={(e) => e.dataTransfer.setData('text/plain', issue.id)}
      onClick={() => select(issue.id)}
      role="button" tabIndex={0} data-issue-id={issue.id}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(issue.id); } }}
      className="bg-white rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 border border-gray-200 p-3 text-sm shadow-sm cursor-grab active:cursor-grabbing hover:border-indigo-300"
    >
      <div className="mb-2">{issue.title}</div>
      <div className="flex items-center gap-2">
        <TypeIcon type={issue.type} />
        <span className="text-xs text-gray-500">{issue.id}</span>
        <span className="ml-auto flex items-center gap-2">
          <Badge tone={PRIORITY_TONE[issue.priority]}>{issue.priority}</Badge>
          <Avatar name={issue.assignee} />
        </span>
      </div>
    </div>
  );
}

export function BoardPage() {
  const issues = useIssues();
  const proj = useProject();
  const move = useIssueStore((s) => s.move);
  const [over, setOver] = useState(null);
  const sprint = issues.filter((i) => i.sprint === 'S1');
  return (
    <>
      <div className="flex items-center gap-3 mb-4 text-sm">
        <Badge tone="indigo">Sprint 1</Badge>
        <span className="text-gray-600">{proj.sprint} · 이슈 {sprint.length}건</span>
      </div>
      <p className="text-sm text-gray-600 mb-4">카드를 열어 상태를 바꿀 수 있어요. 마우스로 끌어서 옮길 수도 있어요.</p>
      <div className="grid grid-cols-3 gap-4 items-start">
        {STATUSES.map((st) => {
          const cards = sprint.filter((i) => i.status === st.id);
          return (
            <div
              key={st.id}
              onDragOver={(e) => { e.preventDefault(); setOver(st.id); }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); move(e.dataTransfer.getData('text/plain'), st.id); setOver(null); }}
              className={`rounded-xl p-3 min-h-[320px] transition-colors ${over === st.id ? 'bg-indigo-100' : 'bg-gray-200/60'}`}
            >
              <div className="text-xs font-bold text-gray-600 mb-3 px-1 tracking-wide">
                {st.label} <span className="text-gray-600 font-normal">{cards.length}</span>
              </div>
              <div className="space-y-2">{cards.map((c) => <IssueCard key={c.id} issue={c} />)}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function BacklogPage() {
  const issues = useIssues();
  const { select, add } = useIssueStore();
  const adding = useIssueStore((s) => s.adding);
  const [title, setTitle] = useState('');
  const [titleErr, setTitleErr] = useState(false);
  const groups = [
    { key: 'S1', name: 'Sprint 1', list: issues.filter((i) => i.sprint === 'S1') },
    { key: null, name: '백로그', list: issues.filter((i) => !i.sprint) },
  ];
  const st = Object.fromEntries(STATUSES.map((x) => [x.id, x.label]));
  const stTone = { todo: 'gray', doing: 'indigo', done: 'green' };
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <Card key={g.name}>
          <div className="flex items-center gap-2 mb-3">
            <h2 className="font-bold">{g.name}</h2>
            <span className="text-sm text-gray-500">이슈 {g.list.length}건</span>
          </div>
          <div className="divide-y divide-gray-100 border border-gray-100 rounded-lg">
            {g.list.map((i) => (
              <div key={i.id} onClick={() => select(i.id)} role="button" tabIndex={0} data-issue-id={i.id} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(i.id); } }} className="flex items-center gap-3 px-3 h-11 text-sm hover:bg-gray-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500">
                <TypeIcon type={i.type} />
                <span className="text-gray-500 w-14 shrink-0">{i.id}</span>
                <span className={`flex-1 truncate ${i.status === 'done' ? 'line-through text-gray-500' : ''}`}>{i.title}</span>
                <Badge tone={stTone[i.status]}>{st[i.status]}</Badge>
                <Badge tone={PRIORITY_TONE[i.priority]}>{i.priority}</Badge>
                <Avatar name={i.assignee} />
              </div>
            ))}
            {!g.list.length && <div className="px-3 h-11 flex items-center text-sm text-gray-500">이슈가 없습니다</div>}
          </div>
          {g.key === null && (
            <form
              className="mt-3 flex gap-2"
              aria-busy={adding > 0}
              onSubmit={(e) => {
                e.preventDefault();
                if (adding > 0) return; // 응답을 기다리는 동안 중복 제출 방지
                // 실패하면 입력값을 되돌려 놓는다(그 사이 새로 입력한 게 없을 때만)
                if (add(title, null, {}, (t) => setTitle((cur) => cur || t))) { setTitle(''); setTitleErr(false); } else setTitleErr(true);
              }}
            >
              <input
                value={title}
                onChange={(e) => { setTitle(e.target.value); setTitleErr(false); }}
                placeholder="+ 이슈 만들기 (제목 입력 후 Enter)"
                aria-label="새 이슈 제목"
                readOnly={adding > 0}
                maxLength={200}
                aria-invalid={titleErr}
                className="flex-1 h-9 rounded-lg border border-gray-500 px-3 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500"
              />
            </form>
          )}
          {g.key === null && adding > 0 && <div role="status" className="mt-1.5 text-xs text-gray-600">이슈 {adding}건 추가 중…</div>}
          {g.key === null && titleErr && <div role="alert" className="mt-1.5 text-xs text-red-700">이슈 제목을 입력해주세요.</div>}
        </Card>
      ))}
    </div>
  );
}

function IssueField({ label, id, children }) {
  return (
    <div className="flex items-center text-sm py-2">
      <label htmlFor={id} className="w-20 text-gray-500">{label}</label>{children}
    </div>
  );
}

export function IssueDetail() {
  const issues = useIssues();
  const { selectedId, select, update, remove } = useIssueStore();
  const issue = issues.find((i) => i.id === selectedId);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { setConfirmDel(false); setDeleting(false); }, [selectedId]);
  useEffect(() => {
    const h = (e) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      // 패널 밖의 입력창(채팅 등)에서 입력 중이면 패널을 닫지 않는다
      const t = e.target;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.closest('[data-issue-panel]')) return;
      select(null);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  // 포커스: 열릴 때 제목 입력으로 옮기고, 닫을 때 연 카드·행으로 되돌린다 (카드가 다른 열로 옮겨져 다시 그려졌으면 이슈 id로 찾는다)
  const titleRef = useRef(null);
  const openId = issue?.id;
  useEffect(() => {
    if (!openId) return;
    const opener = document.activeElement;
    const openerId = opener?.getAttribute?.('data-issue-id');
    titleRef.current?.focus();
    return () => {
      // 포커스가 이미 다른 곳(사이드바 등)에 가 있으면 건드리지 않는다. 패널 안에 있거나 사라졌을 때만 되돌린다
      const cur = document.activeElement;
      if (cur && cur !== document.body && !cur.closest('[data-issue-panel]')) return;
      const el = opener?.isConnected ? opener : (openerId && document.querySelector(`[data-issue-id="${openerId}"]`));
      if (el && el !== document.body) el.focus();
    };
  }, [openId]);
  // 제목은 비울 수 없다: 비우는 동안은 이전 제목을 유지하고 안내만 보여준다
  const [draft, setDraft] = useState(null);
  useEffect(() => { setDraft(null); }, [openId]);
  if (!issue) return null;
  const titleEmpty = draft !== null && !draft.trim();
  const sel = 'h-8 rounded-md border border-gray-500 bg-white px-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500';
  return (
    // 비모달 패널(뒤 화면도 계속 쓸 수 있음)이라 dialog/aria-modal 대신 complementary 로 둔다. Esc·닫기 버튼으로 닫는다.
    <div role="complementary" data-issue-panel aria-label={`이슈 상세 ${issue.id}`} className="fixed top-16 bottom-0 right-[400px] w-[420px] bg-white border-l border-gray-200 shadow-xl z-20 flex flex-col">
      <div className="h-12 px-5 flex items-center gap-2 border-b border-gray-200 text-sm">
        <TypeIcon type={issue.type} />
        <span className="text-gray-500">{issue.id}</span>
        <button onClick={() => select(null)} className="ml-auto w-9 h-9 -mr-2 rounded-md text-gray-500 hover:text-gray-800 hover:bg-gray-100 text-lg leading-none" aria-label="닫기">✕</button>
      </div>
      <div className="flex-1 overflow-y-auto p-5">
        <input
          ref={titleRef}
          value={draft ?? issue.title}
          aria-label="이슈 제목"
          maxLength={200}
          aria-invalid={titleEmpty}
          aria-describedby={titleEmpty ? 'iss-title-err' : undefined}
          onChange={(e) => { setDraft(e.target.value); if (e.target.value.trim()) update(issue.id, { title: e.target.value }); }}
          onBlur={() => setDraft(null)}
          className="w-full text-xl font-bold rounded-md px-2 py-1 -mx-2 hover:bg-gray-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
        />
        {titleEmpty && <div id="iss-title-err" role="alert" className="mt-1 text-xs text-red-700">제목은 비울 수 없어요. 이전 제목을 유지해요.</div>}
        <div className="mt-4 text-sm font-bold">설명</div>
        <textarea
          rows={5}
          value={issue.desc}
          aria-label="이슈 설명"
          maxLength={5000}
          onChange={(e) => update(issue.id, { desc: e.target.value })}
          placeholder="설명을 추가하세요…"
          className="mt-1 w-full resize-none rounded-lg border border-gray-200 p-3 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500"
        />
        <div className="mt-4 border-t border-gray-100 pt-2">
          <IssueField label="상태" id="iss-status">
            <select id="iss-status" className={sel} value={issue.status} onChange={(e) => update(issue.id, { status: e.target.value })}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </IssueField>
          <IssueField label="유형" id="iss-type">
            <select id="iss-type" className={sel} value={issue.type} onChange={(e) => update(issue.id, { type: e.target.value })}>
              {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
            </select>
          </IssueField>
          <IssueField label="우선순위" id="iss-priority">
            <select id="iss-priority" className={sel} value={issue.priority} onChange={(e) => update(issue.id, { priority: e.target.value })}>
              {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </IssueField>
          <IssueField label="담당자" id="iss-assignee">
            <select id="iss-assignee" className={sel} value={issue.assignee} onChange={(e) => update(issue.id, { assignee: e.target.value })}>
              {ASSIGNEES.map((a) => <option key={a}>{a}</option>)}
            </select>
          </IssueField>
          <IssueField label="스프린트" id="iss-sprint">
            <select id="iss-sprint" className={sel} value={issue.sprint ?? ''} onChange={(e) => update(issue.id, { sprint: e.target.value || null })}>
              <option value="">백로그</option>
              <option value="S1">Sprint 1</option>
            </select>
          </IssueField>
        </div>
        <div className="mt-4 border-t border-gray-100 pt-4">
          {!confirmDel ? (
            <button onClick={() => setConfirmDel(true)} className="h-9 px-4 rounded-lg border border-red-300 text-sm font-bold text-red-700 hover:bg-red-50">이슈 삭제</button>
          ) : (
            <div role="alert" className="rounded-lg bg-red-50 p-3">
              <p className="text-sm text-red-700">{issue.id}을(를) 삭제할까요? 되돌릴 수 없어요.</p>
              <div className="mt-2 flex gap-2">
                <button
                  disabled={deleting}
                  onClick={async () => { setDeleting(true); const ok = await remove(issue.id); setDeleting(false); if (ok) document.querySelector('main')?.focus(); }}
                  className="h-9 px-4 rounded-lg bg-red-700 text-white text-sm font-bold hover:bg-red-800 disabled:opacity-70"
                >{deleting ? '삭제 중…' : '삭제'}</button>
                <button onClick={() => setConfirmDel(false)} disabled={deleting} className="h-9 px-4 rounded-lg border border-gray-500 text-sm text-gray-700 bg-white disabled:opacity-70">취소</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
