import React, { useEffect, useRef, useState } from 'react';
import { Badge, Card } from '../components/ui.jsx';
import { NEWS, NEWS_DATE } from '../data/news.js';
import { LEVEL_TONE, PROPOSALS } from '../data/proposals.js';
import { useNavStore } from '../store.js';
import { usePipeStore } from '../stores/pipe.js';
import { useProjectStore } from '../stores/project.js';

export function ProposalsDemo() {
  const { projects, start, switchTo, starting } = useProjectStore();
  const setCurrent = useNavStore((s) => s.setCurrent);
  return (
    <>
      <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3 mb-4">
        <p className="font-bold">데모 모드에서는 AI 제안을 받을 수 없어요.</p>
        <p className="text-xs mt-0.5">서버 없이 열어서 AI와 연결되지 않았어요. 아래는 미리 만들어 둔 예시 제안이에요.</p>
      </div>
      <p className="text-sm text-gray-600 mb-4">
        {NEWS_DATE} 뉴스를 검토해서 만들어볼 만한 프로젝트를 제안해요. "프로젝트로 시작"을 누르면 요구사항·백로그·문서·메뉴가 그 프로젝트 전용으로 새로 만들어져요.
      </p>
      <div className="space-y-4">
        {PROPOSALS.map((p) => {
          // 같은 key의 프로젝트가 있으면 이미 시작한 제안이다 (서버에서는 id가 숫자라 key로 찾는다)
          const found = Object.values(projects).find((x) => x.key === p.key);
          const exists = !!found;
          return (
            <Card key={p.id}>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-lg">{p.title}</h3>
                <Badge tone={LEVEL_TONE[p.level]}>난이도 {p.level}</Badge>
                <Badge>예상 {p.weeks}</Badge>{exists && <Badge tone="green">프로젝트 진행 중</Badge>}
              </div>
              <p className="text-sm text-gray-700 mt-2"><b>왜?</b> {p.why}</p>
              <div className="grid grid-cols-2 gap-4 mt-3 text-sm">
                <div>
                  <div className="font-bold mb-1">핵심 기능</div>
                  <ul className="list-disc pl-5 text-gray-700 space-y-0.5">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
                </div>
                <div className="space-y-2">
                  <div><span className="font-bold">구성 </span><span className="text-gray-700">{p.stack}</span></div>
                  <div><span className="font-bold">리스크 </span><span className="text-gray-700">{p.risk}</span></div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs text-gray-500 flex-wrap">
                근거 뉴스
                {p.refs.map((r) => (
                  <button key={r} onClick={() => setCurrent('news')} className="px-2 py-1.5 rounded bg-gray-100 hover:bg-gray-200 max-w-[220px] truncate">
                    {NEWS.find((n) => n.id === r).title}
                  </button>
                ))}
              </div>
              <div className="mt-4">
                <button
                  onClick={() => (exists ? switchTo(found.id) : start(p))}
                  disabled={!!starting}
                  className={`h-9 px-4 rounded-lg text-sm font-bold disabled:opacity-70 ${exists ? 'border border-gray-500 text-gray-700' : 'bg-indigo-600 text-white hover:bg-indigo-700'}`}
                >{exists ? '프로젝트 열기' : starting === p.key ? '만드는 중…' : '이 제안으로 프로젝트 시작'}</button>
                {exists && <button onClick={() => usePipeStore.getState().open({ projId: found.id, name: found.name, key: found.key })} className="ml-2 h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700">다음 단계: 설계 만들기</button>}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
