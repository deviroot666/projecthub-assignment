import React, { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../store.js';

/* ───────── Components ───────── */
export function UserMenu() {
  const { user, logout } = useAuthStore();
  const devAdmin = useAuthStore((s) => s.devAdmin);
  const localSingle = useAuthStore((s) => s.localSingle);
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector('[role=menuitem]')?.focus();
    // 바깥을 누르면 닫는다 (포커스는 누른 곳이 가져간다)
    const onDown = (e) => {
      if (!menuRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  const onKeyDown = (e) => {
    if (open && e.key === 'Escape') {
      e.stopPropagation(); // 이슈 패널의 Esc 닫기와 겹치지 않게
      setOpen(false);
      btnRef.current?.focus();
    }
  };
  return (
    <div className="relative" onKeyDown={onKeyDown}>
      <button ref={btnRef} onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}
        className={`w-9 h-9 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center uppercase ${devAdmin ? 'ring-2 ring-violet-300 border-2 border-violet-700' : ''}`} aria-label={devAdmin ? '사용자 메뉴 (관리자 모드)' : '사용자 메뉴'}>
        {devAdmin ? '관' : (user.name || user.email)[0]}
      </button>
      {open && (
        <div ref={menuRef} role="menu" aria-label="사용자 메뉴" className="absolute right-0 top-11 w-60 bg-white text-gray-800 rounded-xl border border-gray-200 shadow-xl z-30 p-2">
          {devAdmin
            ? <div className="px-3 py-2 text-xs text-gray-700"><div className="font-bold">관리자(로컬)</div><div>로그인 없이 쓰는 중</div></div>
            : <div className="px-3 py-2 text-xs text-gray-500 truncate">{user.name ? `${user.name} · ` : ''}{user.email}</div>}
          {localSingle
            ? <p className="px-3 pb-2 text-xs text-gray-600">로컬 1인 모드: 로그인 없이 쓰는 중이에요.</p>
            : <button role="menuitem" onClick={() => { setOpen(false); logout(); }} className="w-full text-left px-3 h-10 rounded-lg text-sm hover:bg-gray-50">로그아웃</button>}
          {devAdmin && <p className="px-3 pb-2 text-xs text-gray-600">관리자 모드에서는 로그아웃해도 관리자로 남아요. 로그인 화면을 보려면 서버 설정을 끄고 다시 시작하세요.</p>}
        </div>
      )}
    </div>
  );
}

export function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const error = useAuthStore((s) => s.error);
  const notice = useAuthStore((s) => s.notice);
  const demo = useAuthStore((s) => s.demo);
  const busy = useAuthStore((s) => s.busy);
  const setView = useAuthStore((s) => s.setView);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const input = 'w-full h-11 rounded-lg border border-gray-500 px-3 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500';
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 py-8 px-4">
      <form
        noValidate
        onSubmit={(e) => { e.preventDefault(); login(email, pw); }}
        className="w-full max-w-[400px] bg-white border border-gray-200 rounded-2xl shadow-sm p-8"
      >
        <div className="w-10 h-10 rounded-xl bg-indigo-500 mx-auto" />
        <h1 className="text-center text-xl font-bold mt-3">Project Hub</h1>
        <p className="text-center text-sm text-gray-500 mt-1">프로젝트 기획·설계 워크스페이스에 로그인하세요</p>
        <label className="block text-sm font-bold mt-6 mb-1.5" htmlFor="email">이메일</label>
        <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className={input} />
        <label className="block text-sm font-bold mt-4 mb-1.5" htmlFor="pw">비밀번호</label>
        <input id="pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" className={input} />
        <div className="text-right mt-2"><button type="button" onClick={() => setView('forgot')} className="text-xs text-indigo-600">비밀번호를 잊으셨나요?</button></div>
        {notice && <div role="status" className="mt-3 text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">{notice}</div>}
        {error && <div role="alert" className="mt-3 text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
        <button type="submit" disabled={busy} className="w-full h-11 mt-4 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 disabled:opacity-70">{busy ? '로그인 중…' : '로그인'}</button>
        <div className="text-center text-sm text-gray-500 mt-4">
          계정이 없으신가요? <button type="button" onClick={() => setView('signup')} className="text-indigo-600 font-bold">회원가입</button>
        </div>
        {demo ? (
          <>
            <p className="text-center text-xs text-gray-500 mt-4">서버 없이 데모로 실행 중이에요. 입력한 값은 서버로 전송되거나 저장되지 않아요.</p>
            <p className="text-center text-xs text-gray-500 mt-1">형식만 맞으면 누구나 로그인돼요. 실제 인증이 아니에요.</p>
          </>
        ) : (
          <>
            <p className="text-center text-xs text-gray-500 mt-4">로컬 데모 서버에 저장돼요. 실제로 쓰는 비밀번호는 입력하지 마세요.</p>
          </>
        )}
      </form>
    </div>
  );
}

function FormLabel({ id, children, first }) { return <label className={`block text-sm font-bold mb-1.5 ${first ? 'mt-6' : 'mt-4'}`} htmlFor={id}>{children}</label>; }

export function SignupPage() {
  const signup = useAuthStore((s) => s.signup);
  const error = useAuthStore((s) => s.error);
  const demo = useAuthStore((s) => s.demo);
  const busy = useAuthStore((s) => s.busy);
  const setView = useAuthStore((s) => s.setView);
  const [f, setF] = useState({ name: '', email: '', pw: '', pw2: '', agree: false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const input = 'w-full h-11 rounded-lg border border-gray-500 px-3 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500';
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 py-8 px-4">
      <form
        noValidate
        onSubmit={(e) => { e.preventDefault(); signup(f); }}
        className="w-full max-w-[400px] bg-white border border-gray-200 rounded-2xl shadow-sm p-8"
      >
        <div className="w-10 h-10 rounded-xl bg-indigo-500 mx-auto" />
        <h1 className="text-center text-xl font-bold mt-3">회원가입</h1>
        <p className="text-center text-sm text-gray-500 mt-1">Project Hub 계정을 만들어보세요</p>
        <FormLabel id="name" first>이름</FormLabel>
        <input id="name" autoComplete="name" value={f.name} onChange={set('name')} placeholder="홍길동" className={input} />
        <FormLabel id="su-email">이메일</FormLabel>
        <input id="su-email" type="email" autoComplete="username" value={f.email} onChange={set('email')} placeholder="name@example.com" className={input} />
        <FormLabel id="su-pw">비밀번호 <span className="font-normal text-gray-500">(8자 이상)</span></FormLabel>
        <input id="su-pw" type="password" autoComplete="new-password" value={f.pw} onChange={set('pw')} placeholder="••••••••" className={input} />
        <FormLabel id="su-pw2">비밀번호 확인</FormLabel>
        <input id="su-pw2" type="password" autoComplete="new-password" value={f.pw2} onChange={set('pw2')} placeholder="••••••••" className={input} />
        <label className="flex items-center gap-2 mt-4 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" checked={f.agree} onChange={set('agree')} className="w-4 h-4 accent-indigo-500" />
          <span>이용약관 및 개인정보 처리방침 동의 <span className="text-gray-500 whitespace-nowrap">(필수)</span></span>
        </label>
        {error && <div role="alert" className="mt-3 text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
        <button type="submit" disabled={busy} className="w-full h-11 mt-4 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 disabled:opacity-70">{busy ? '가입 중…' : '가입하기'}</button>
        <div className="text-center text-sm text-gray-500 mt-4">
          이미 계정이 있으신가요? <button type="button" onClick={() => setView('login')} className="text-indigo-600 font-bold">로그인</button>
        </div>
        <p className="text-center text-xs text-gray-500 mt-4">{demo ? '서버 없이 데모로 실행 중이에요. 입력한 값은 서버로 전송되거나 저장되지 않아요.' : '로컬 데모 서버에 저장돼요. 실제로 쓰는 비밀번호는 입력하지 마세요.'}</p>
      </form>
    </div>
  );
}

export function ForgotPage() {
  const requestReset = useAuthStore((s) => s.requestReset);
  const error = useAuthStore((s) => s.error);
  const resetSent = useAuthStore((s) => s.resetSent);
  const busy = useAuthStore((s) => s.busy);
  const setView = useAuthStore((s) => s.setView);
  const [email, setEmail] = useState('');
  const input = 'w-full h-11 rounded-lg border border-gray-500 px-3 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500';
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 py-8 px-4">
      <form
        noValidate
        onSubmit={(e) => { e.preventDefault(); requestReset(email); }}
        className="w-full max-w-[400px] bg-white border border-gray-200 rounded-2xl shadow-sm p-8"
      >
        <div className="w-10 h-10 rounded-xl bg-indigo-500 mx-auto" />
        <h1 className="text-center text-xl font-bold mt-3">비밀번호 찾기</h1>
        <p className="text-center text-sm text-gray-500 mt-1">가입한 이메일을 입력하면 재설정 안내를 보내드려요</p>
        <label className="block text-sm font-bold mt-6 mb-1.5" htmlFor="fg-email">이메일</label>
        <input id="fg-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className={input} />
        {error && <div role="alert" className="mt-3 text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
        {resetSent && <div role="status" className="mt-3 text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">가입된 이메일이라면 재설정 안내를 보냈어요.</div>}
        <button type="submit" disabled={busy} className="w-full h-11 mt-4 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 disabled:opacity-70">{busy ? '보내는 중…' : '재설정 링크 보내기'}</button>
        <div className="text-center text-sm mt-4">
          <button type="button" onClick={() => setView('login')} className="text-indigo-600 font-bold">로그인으로 돌아가기</button>
        </div>
        <p className="text-center text-xs text-gray-500 mt-4">데모 화면이에요. 실제로 메일이 발송되지 않아요.</p>
      </form>
    </div>
  );
}
