import React, { useEffect, useRef, useState } from 'react';
import { ForgotPage, LoginPage, SignupPage } from './components/auth.jsx';
import { ChatPanel } from './components/chat.jsx';
import { AdminBanner, Header, Sidebar } from './components/layout.jsx';
import { Page } from './pages/index.jsx';
import { IssueDetail } from './pages/issues.jsx';
import { useAuthStore, useToastStore } from './store.js';

// 반응형은 만들지 않고, 창이 너무 좁으면 앱 본체 위에 최소 폭 안내만 덮는다 (본체는 그대로 두어 상태 유지)
const MIN_WIDTH = 1100;
const useNarrow = () => {
  const [narrow, setNarrow] = useState(window.innerWidth < MIN_WIDTH);
  useEffect(() => {
    const h = () => setNarrow(window.innerWidth < MIN_WIDTH);
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  return narrow;
};

export default function App() {
  const user = useAuthStore((s) => s.user);
  const view = useAuthStore((s) => s.view);
  const ready = useAuthStore((s) => s.ready);
  const logoutFailed = useAuthStore((s) => s.logoutFailed);
  const devAdmin = useAuthStore((s) => s.devAdmin);
  const toastMsg = useToastStore((s) => s.msg);
  useEffect(() => { useAuthStore.getState().init(); }, []);
  const narrow = useNarrow();
  const bodyRef = useRef(null);
  // 안내가 떠 있는 동안 가려진 본체로 포커스·스크린리더가 가지 않게 한다 (React 18은 inert 속성을 직접 지원하지 않아 ref로 설정)
  useEffect(() => { if (bodyRef.current) bodyRef.current.inert = narrow; }, [narrow, user]);
  if (!ready) return <div role="status" className="h-screen flex flex-col items-center justify-center text-center"><div className="text-base font-bold text-gray-800">연결을 확인하고 있어요…</div><div className="text-sm text-gray-600 mt-1">잠시만 기다려주세요.</div></div>;
  if (!user) return view === 'signup' ? <SignupPage /> : view === 'forgot' ? <ForgotPage /> : <LoginPage />;
  return (
    <>
    <div ref={bodyRef} className="h-screen flex flex-col">
      {devAdmin && <AdminBanner />}
      {logoutFailed && (
        <div role="alert" className="bg-red-50 border-b border-red-300 text-red-800 text-sm px-6 py-2 flex items-center gap-3 shrink-0">
          <span>서버에서 로그아웃하지 못했어요. 공용 컴퓨터라면 다시 로그아웃해주세요.</span>
          <button onClick={() => useAuthStore.getState().logout()} className="h-8 px-3 rounded-lg bg-red-700 text-white text-xs font-bold hover:bg-red-800">다시 로그아웃</button>
          <button onClick={() => useAuthStore.setState({ logoutFailed: false })} className="h-8 px-3 rounded-lg border border-red-700 text-red-800 text-xs font-bold bg-white">닫기</button>
        </div>
      )}
      <Header />
      <div className="flex flex-1 min-h-0">
        <Sidebar />
        <Page />
        <ChatPanel />
      </div>
      <IssueDetail />
    </div>
    {toastMsg && (
      <div role="alert" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-lg flex items-start gap-3 rounded-lg bg-gray-900 text-white text-sm px-4 py-3 shadow-xl">
        <span>{toastMsg}</span>
        <button onClick={() => useToastStore.getState().hide()} aria-label="알림 닫기" className="-my-1 -mr-2 w-8 h-8 shrink-0 rounded-md text-gray-300 hover:text-white hover:bg-gray-700 leading-none">✕</button>
      </div>
    )}
    {narrow && (
      <div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-gray-100 p-6">
        <div className="w-full max-w-sm bg-white border border-gray-200 rounded-2xl shadow-sm p-8 text-center">
          <div className="w-10 h-10 rounded-xl bg-indigo-500 mx-auto" />
          <h2 className="text-xl font-bold mt-3">화면 폭이 좁아요.</h2>
          <p className="text-sm text-gray-500 mt-1">{MIN_WIDTH}px 이상으로 넓혀 주세요.</p>
          <p className="text-xs text-gray-500 mt-4">작업 중이던 내용은 그대로 유지돼요.</p>
        </div>
      </div>
    )}
    </>
  );
}
