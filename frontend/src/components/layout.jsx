import React, { useEffect, useRef, useState } from 'react';
import { UserMenu } from './auth.jsx';
import { NAV_PROJECT, NAV_WORKSPACE } from '../data/nav.js';
import { useAuthStore, useNavStore } from '../store.js';
import { useProjectStore } from '../stores/project.js';

// 관리자 모드(로컬) 상시 배너: 닫기 없음, 다른 배너보다 항상 위(ADM-012). 정적 텍스트라 aria-live 없음.
export function AdminBanner() {
  const [help, setHelp] = useState(false);
  return (
    <div role="region" aria-label="관리자 모드" className="shrink-0 bg-violet-700 text-white">
      <div className="h-11 px-6 flex items-center gap-3 text-sm">
        <span aria-hidden="true" className="w-5 h-5 rounded-full bg-white text-violet-700 text-xs font-bold flex items-center justify-center shrink-0">!</span>
        <b>관리자 모드(로컬)</b>
        <span className="truncate">로그인 없이 관리자 계정으로 쓰고 있어요. 수업 시연 전에는 꼭 끄세요.</span>
        <button onClick={() => setHelp(!help)} aria-expanded={help} aria-controls="admin-off-help" className="ml-auto underline font-bold whitespace-nowrap rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2">끄는 방법</button>
      </div>
      {help && (
        <div id="admin-off-help" className="px-6 pb-3 text-xs bg-violet-800">
          <p className="pt-2">서버를 켤 때 준 <code>--app.dev-admin=true</code> 인자를 빼고 다시 시작하세요. 그 뒤 로그인 화면이 보이고 이 띠가 없으면 꺼진 거예요.</p>
          <p className="mt-1">영구 환경변수(<code>APP_DEV_ADMIN</code>)로 켜 두지 않았는지도 확인하세요. 자세한 절차는 <code>server/README.md</code>의 "관리자 모드"에 있어요.</p>
        </div>
      )}
    </div>
  );
}

export function Header() {
  const demo = useAuthStore((s) => s.demo);
  return (
    <header className="h-16 bg-gray-800 flex items-center px-6 gap-6 shrink-0">
      <div className="flex items-center gap-3 w-52">
        <div className="w-8 h-8 rounded-lg bg-indigo-500" />
        <span className="text-white font-bold text-lg whitespace-nowrap">Project Hub</span>
      </div>
      <div className="flex-1 flex justify-center">
        <input
          className="w-full max-w-md h-9 rounded-full bg-gray-700 text-gray-200 placeholder-gray-300 px-5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed"
          placeholder="검색 (준비 중)"
          aria-label="검색 (준비 중)"
          disabled
          title="준비 중이에요"
        />
      </div>
      {demo && <span className="text-xs text-amber-200 border border-amber-300/60 rounded-full px-3 py-1 whitespace-nowrap">서버 없이 데모로 실행 중</span>}
      <UserMenu />
    </header>
  );
}

function SideTitle({ children }) { return <div className="text-xs font-bold text-gray-500 px-3 pt-4 pb-2">{children}</div>; }
function SideItem({ m }) {
  const active = useNavStore((s) => s.current === m.id);
  const setCurrent = useNavStore((s) => s.setCurrent);
  return (
    <button
      onClick={() => setCurrent(m.id)}
      aria-current={active ? 'page' : undefined}
      className={`w-full flex items-center gap-3 px-3 h-10 rounded-lg text-left text-[15px] ${
        active ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-gray-700 hover:bg-gray-50'
      }`}
    >
      <span className={`w-4 h-4 rounded ${active ? 'bg-indigo-500' : 'bg-gray-300'}`} />
      {m.label}
    </button>
  );
}

export function Sidebar() {
  const { projects, currentId, switchTo } = useProjectStore();
  const proj = projects[currentId];
  return (
    <nav aria-label="메인 메뉴" className="w-60 bg-white border-r border-gray-200 p-3 shrink-0 overflow-y-auto">
      <SideTitle>워크스페이스</SideTitle>
      {NAV_WORKSPACE.map((m) => <SideItem key={m.id} m={m} />)}

      <div className="mt-3 pt-1 border-t border-gray-100" />
      <SideTitle>프로젝트</SideTitle>
      <select
        value={currentId}
        aria-label="프로젝트 선택"
        onChange={(e) => switchTo(e.target.value)}
        className="w-full h-10 mb-2 rounded-lg border border-gray-500 bg-white px-2 text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {Object.values(projects).map((p) => <option key={p.id} value={p.id}>{p.short}</option>)}
      </select>
      {NAV_PROJECT.map((m) => <SideItem key={m.id} m={m} />)}

      {proj.modules.length > 0 && (
        <>
          <SideTitle>{proj.short} 전용</SideTitle>
          {proj.modules.map((m) => <SideItem key={m.id} m={m} />)}
        </>
      )}
    </nav>
  );
}
