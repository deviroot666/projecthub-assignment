import React, { useEffect, useRef, useState } from 'react';
import { api, canUseApi } from '../api.js';
import { Badge, Card, DataTable, PHASES, StatCard } from '../components/ui.jsx';
import { isDemo } from '../store.js';
import { useIssueStore, useIssues } from '../stores/issues.js';
import { useProject, useProjectStore } from '../stores/project.js';

// F-6: 개요에 들어올 때 최근 내보내기(최신 승인 설계, 결과 미반영)의 결과 파일을 한 번씩 확인한다. 반영되면 진행률이 바로 오른다. 실패는 조용히 넘긴다.
async function syncOverviewResults(pid) {
  try {
    const l = await api('GET', `/projects/${pid}/designs`);
    const did = l?.approved?.id; if (!Number.isInteger(did)) return;
    const h = await api('GET', `/projects/${pid}/designs/${did}/handoffs`);
    let changed = false;
    for (const it of (Array.isArray(h.items) ? h.items : []).slice(0, 3).filter((x) => Number.isInteger(x.id) && !x.result)) {
      const r = await api('POST', `/projects/${pid}/designs/${did}/handoffs/${it.id}/sync`);
      if (r.state === 'applied') changed = true;
    }
    if (changed) useIssueStore.getState().reload(String(pid));
  } catch { /* 연결 실패·설계 꺼짐·한도: 개요는 그대로 */ }
}

export function OverviewPage() {
  const proj = useProject();
  const syncPid = useProjectStore((s) => s.currentId);
  useEffect(() => { if (syncPid && canUseApi && !isDemo()) syncOverviewResults(syncPid); }, [syncPid]);
  const issues = useIssues();
  const total = issues.length;
  const done = issues.filter((i) => i.status === 'done').length;
  const open = total - done;
  const now = proj.phaseIdx;
  return (
    <>
      <div className="text-sm text-gray-600 mb-4 font-bold">{proj.name}</div>
      <div className="grid grid-cols-3 gap-4">
        <StatCard label="전체 진행률" value={`${total ? Math.round((done / total) * 100) : 0}%`} sub={`${PHASES[now]} 단계 진행 중`} />
        <StatCard label="열린 이슈" value={open} sub={`전체 ${total}건 중 ${done}건 완료`} />
        <StatCard label="다음 마일스톤" value={proj.milestone[0]} sub={proj.milestone[1]} />
      </div>
      <Card title="프로젝트 단계" className="mt-5">
        <div className="flex items-center">
          {PHASES.map((p, i) => (
            <React.Fragment key={p}>
              <div className="flex flex-col items-center gap-1.5" aria-current={i === now ? 'step' : undefined}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                  i < now ? 'bg-indigo-600 text-white' : i === now ? 'bg-white border-2 border-indigo-600 text-indigo-700' : 'bg-gray-200 text-gray-700'
                }`}>{i < now ? '✓' : i + 1}</div>
                <span className={`text-xs ${i === now ? 'font-bold text-indigo-700' : 'text-gray-500'}`}>{p}</span>
              </div>
              {i < PHASES.length - 1 && <div className={`flex-1 h-0.5 mb-5 mx-2 ${i < now ? 'bg-indigo-500' : 'bg-gray-200'}`} />}
            </React.Fragment>
          ))}
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-4 mt-5">
        <Card title="프로젝트 목표">
          <ul className="text-sm text-gray-700 space-y-2 list-disc pl-5">
            {proj.goals.map((g) => <li key={g}>{g}</li>)}
          </ul>
          <div className="text-xs text-gray-500 mt-3">배경: {proj.background}</div>
        </Card>
        <Card title="최근 활동">
          <ul className="text-sm text-gray-700 space-y-2">
            {proj.activity.map(([d, t], i) => <li key={i}><span className="text-gray-500 mr-2">{d}</span>{t}</li>)}
          </ul>
        </Card>
      </div>
    </>
  );
}

export function RequirementsPage() {
  const proj = useProject();
  const P = { 높음: 'red', 중간: 'amber', 낮음: 'gray' };
  const S = { 확정: 'green', 검토: 'indigo', 초안: 'gray' };
  const rows = proj.requirements.map(([id, t, p, s]) => [<span className="text-gray-500">{id}</span>, t, <Badge tone={P[p]}>{p}</Badge>, <Badge tone={S[s]}>{s}</Badge>]);
  return <Card title="요구사항 목록"><DataTable head={['ID', '요구사항', '우선순위', '상태']} rows={rows} /></Card>;
}

function ArchBox({ t, sub, tone = 'bg-white' }) {
  return (
    <div className={`${tone} border border-gray-300 rounded-lg px-4 py-3 text-center`}>
      <div className="font-bold text-sm">{t}</div>
      <div className="text-xs text-gray-500 mt-0.5">{sub}</div>
    </div>
  );
}
const ArchArrow = () => <div aria-hidden="true" className="text-center text-gray-400 leading-none py-1">↓</div>;

export function ArchitecturePage() {
  const proj = useProject();
  const a = proj.arch;
  return (
    <Card title={`시스템 구성 — ${proj.short}`}>
      <div className="max-w-xl mx-auto">
        <ArchBox t={a.top[0]} sub={a.top[1]} tone="bg-indigo-50" />
        <ArchArrow />
        <ArchBox t={a.mid[0]} sub={a.mid[1]} />
        <ArchArrow />
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${a.bottom.length}, minmax(0, 1fr))` }}>
          {a.bottom.map(([t, sub]) => <ArchBox key={t} t={t} sub={sub} />)}
        </div>
        <div className="text-xs text-gray-500 mt-3 text-center">{a.note}</div>
      </div>
    </Card>
  );
}

export function ScreensPage() {
  const proj = useProject();
  const tone = { '시안 완료': 'green', '작업 중': 'indigo' };
  return (
    <Card title="화면 목록">
      <div className="grid grid-cols-3 gap-4">
        {proj.screens.map(([n, st]) => (
          <div key={n} className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="h-28 bg-gray-100 flex items-center justify-center text-gray-600 text-xs">와이어프레임</div>
            <div className="p-3 text-sm flex justify-between gap-2"><span>{n}</span><Badge tone={tone[st] ?? 'gray'}>{st}</Badge></div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function SchedulePage() {
  const now = useProject().phaseIdx;
  const pos = [[0, 20], [20, 25], [45, 30], [75, 15], [90, 10]];
  return (
    <Card title="간트 차트 (주 단위)">
      <div className="space-y-3">
        {PHASES.map((n, i) => (
          <div key={n} className="flex items-center gap-3 text-sm">
            <span className="w-14 text-gray-600">{n}</span>
            <div className="flex-1 h-6 bg-gray-50 rounded relative">
              <div className={`absolute h-6 rounded ${i < now ? 'bg-indigo-300' : i === now ? 'bg-indigo-500' : 'bg-gray-300'}`} style={{ left: `${pos[i][0]}%`, width: `${pos[i][1]}%` }} />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
