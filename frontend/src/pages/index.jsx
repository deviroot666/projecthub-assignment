import React, { useEffect, useRef, useState } from 'react';
import { NAV_PROJECT, NAV_WORKSPACE } from '../data/nav.js';
import { DocsPage } from './docs.jsx';
import { BacklogPage, BoardPage } from './issues.jsx';
import { NewsPage } from './news.jsx';
import { ArchitecturePage, OverviewPage, RequirementsPage, SchedulePage, ScreensPage } from './project.jsx';
import { ProposalsPage } from './proposals.jsx';
import { FeaturesPage, PrototypePage } from './prototype.jsx';
import { useNavStore } from '../store.js';
import { useProject } from '../stores/project.js';

const PAGES = {
  news: NewsPage, proposals: ProposalsPage,
  overview: OverviewPage, backlog: BacklogPage, board: BoardPage, requirements: RequirementsPage,
  architecture: ArchitecturePage, screens: ScreensPage, schedule: SchedulePage, docs: DocsPage,
  prototype: PrototypePage, features: FeaturesPage,
};

// 서버에서 온 profile 등이 이상해서 화면을 그리다 오류가 나면 앱 전체가 사라지지 않고 이 화면만 안내한다
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="rounded-xl border border-red-300 bg-red-50 text-red-700 p-5 text-sm">이 화면을 표시하지 못했어요. 다른 메뉴를 눌러 보거나 새로고침해주세요.</div>;
  }
}

export function Page() {
  const current = useNavStore((s) => s.current);
  const proj = useProject();
  const all = [...NAV_WORKSPACE, ...NAV_PROJECT, ...proj.modules];
  const item = all.find((m) => m.id === current) ?? NAV_PROJECT[0];
  const isWorkspace = NAV_WORKSPACE.some((m) => m.id === item.id);
  const Body = PAGES[item.id];
  return (
    <main tabIndex={-1} className="flex-1 overflow-y-auto p-8 min-w-0 outline-none">
      <h1 className="text-2xl font-bold">{item.label}</h1>
      <div className="text-sm text-gray-600 mt-1 mb-5">{isWorkspace ? '워크스페이스' : proj.short} / {item.label}</div>
      <ErrorBoundary key={isWorkspace ? item.id : `${proj.id}:${item.id}`}><Body /></ErrorBoundary>
    </main>
  );
}

// 1초마다 갱신되는 현재 시각(대기 안내·재시도 잠금 표시용). active=false면 멈춘다
export function useNow(active) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!active) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [active]);
  return now;
}
