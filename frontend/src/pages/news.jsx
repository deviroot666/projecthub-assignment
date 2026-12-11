import React, { useEffect, useRef, useState } from 'react';
import { Badge, Card } from '../components/ui.jsx';
import { CAT_TONE, KEYWORDS, NEWS, NEWS_DATE, NEWS_HUB } from '../data/news.js';
import { safeUrl } from './docs.jsx';
import { useAuthStore } from '../store.js';
import { fmtTime, srcReason, useNewsStore } from '../stores/news.js';

export function NewsPage() {
  const demo = useAuthStore((s) => s.demo);
  const N = useNewsStore();
  const [cat, setCat] = useState('전체');
  const [kw, setKw] = useState(null);
  const [demoMsg, setDemoMsg] = useState('');
  useEffect(() => { if (!useAuthStore.getState().demo) useNewsStore.getState().load(useNewsStore.getState().items.length > 0); }, []);

  // 데모 모드(또는 "오프라인 샘플 보기")는 위 NEWS 스냅샷을 쓴다
  const snapshot = demo || N.sample;
  const items = snapshot ? NEWS.map((n) => ({ ...n, publishedAt: '', keywords: [], alsoIn: [] })) : N.items;
  const keywords = snapshot ? KEYWORDS.map(([k, n]) => ({ k, n })) : N.keywords;
  const sources = snapshot ? [] : N.sources;
  const okCount = sources.filter((x) => x.ok).length;
  const failed = sources.filter((x) => !x.ok);
  const allFailed = sources.length > 0 && failed.length === sources.length;
  const partial = failed.length > 0 && !allFailed;
  const refreshing = !snapshot && N.refreshing;
  const locked = !snapshot && N.lockUntil > 0;
  const firstLoading = !snapshot && (N.phase === 'idle' || N.phase === 'loading');
  const neverCollected = !snapshot && N.phase === 'ready' && N.updatedAt === null && items.length === 0;
  const stale = !snapshot && (N.phase === 'stale' || (allFailed && items.length > 0));
  const noData = !snapshot && !firstLoading && !neverCollected && items.length === 0 && (N.phase === 'failed' || allFailed);
  const emptyToday = !snapshot && N.phase === 'ready' && !allFailed && N.updatedAt !== null && items.length === 0;

  const catCount = (c) => items.filter((n) => (kw === null || n.keywords.includes(kw)) && (c === '전체' || n.cat === c)).length;
  const list = items.filter((n) => (cat === '전체' || n.cat === cat) && (kw === null || n.keywords.includes(kw)));
  const cats = ['전체', ...Object.keys(CAT_TONE)];
  const filterEmpty = items.length > 0 && list.length === 0;
  const resetFilter = () => { setCat('전체'); setKw(null); };

  let status;
  if (snapshot) status = `데모 스냅샷 · ${NEWS_DATE.slice(0, 10)} 수집 · 자동 갱신 꺼짐`;
  else if (firstLoading) status = '뉴스를 가져오는 중이에요…';
  else if (refreshing) status = `뉴스를 가져오는 중이에요… 출처 ${N.progress?.done ?? 0}/${N.progress?.total ?? sources.length}`;
  else if (noData || neverCollected) status = '아직 가져온 뉴스가 없어요';
  else status = null;
  const onRefresh = () => {
    if (snapshot) return setDemoMsg('데모에서는 새로 가져오지 않아요.');
    if (!refreshing && !firstLoading && !locked) useNewsStore.getState().refresh();
  };
  const busy = refreshing || firstLoading;

  return (
    <>
      <div className="flex items-center gap-3 flex-wrap text-sm text-gray-600 mb-4">
        <div role="status" aria-live="polite" aria-busy={busy} className="flex items-center gap-2 flex-1 min-w-0">
          {busy && <span aria-hidden="true" className="text-indigo-600 font-bold motion-safe:animate-pulse">⟳</span>}
          {status ?? (
            <span>마지막 갱신 <time dateTime={N.updatedAt ?? undefined}>{fmtTime(N.updatedAt)}</time> · 출처 {sources.length}곳 중 {okCount}곳 성공{N.newIds.length > 0 && ` · 새 기사 ${N.newIds.length}건`}</span>
          )}
          {stale && <Badge tone="amber">오래된 정보일 수 있어요</Badge>}
          {(demoMsg || N.wait) && <span className="text-amber-800">{snapshot ? demoMsg : N.wait}</span>}
        </div>
        <button onClick={onRefresh} aria-disabled={busy || snapshot || locked} aria-label="뉴스 새로고침" className={`${btnSecondary} ${busy || snapshot || locked ? 'opacity-60 cursor-not-allowed' : ''}`}>{busy ? '가져오는 중…' : '새로고침'}</button>
      </div>

      {firstLoading && <NewsSkeleton />}

      {neverCollected && (
        <NewsCenter big="…" title="서버가 첫 수집을 준비하고 있어요" lines={['서버를 켠 뒤 10초쯤 지나면 첫 수집이 시작돼요.']}>
          <button onClick={onRefresh} className={btnPrimary}>다시 시도</button>
        </NewsCenter>
      )}

      {noData && (
        <NewsCenter
          big={N.failKind === 'timeout' ? '…' : '!'}
          title={N.failKind === 'timeout' ? '응답이 오래 걸려요' : '뉴스를 가져오지 못했어요'}
          lines={N.failKind === 'timeout' ? ['잠시 후 다시 시도해주세요. (15초 안에 응답이 없었어요)', '작업 중인 내용은 그대로예요.'] : ['서버나 네트워크에 문제가 있을 수 있어요.', '작업 중인 내용은 그대로예요.']}
        >
          <button onClick={() => useNewsStore.getState().load()} className={btnPrimary}>다시 시도</button>
          <button onClick={() => useNewsStore.getState().showSample()} className={btnSecondary}>오프라인 샘플 보기</button>
        </NewsCenter>
      )}

      {stale && (
        <div role="alert" className={`rounded-lg border px-4 py-3 text-sm mb-4 ${BANNER.error}`}>
          <p className="font-bold">{N.phase === 'stale' ? (N.failKind === 'timeout' ? '응답이 오래 걸려요.' : '뉴스를 가져오지 못했어요.') : '언론사 출처 모두 새 기사를 가져오지 못하고 있어요.'} {fmtTime(N.updatedAt)}에 가져온 기사를 보여드려요.</p>
          <p className="mt-0.5">{N.phase === 'stale' ? '서버나 네트워크에 문제가 있을 수 있어요.' : '잠시 뒤 다시 시도해주세요. 계속되면 출처 쪽 문제일 수 있어요.'}</p>
          <button onClick={() => useNewsStore.getState().load()} className={`${btnPrimary} mt-2`}>다시 시도</button>
        </div>
      )}

      {partial && !stale && (
        <div role="status" className={`rounded-lg border px-4 py-3 text-sm mb-4 ${BANNER.warn}`}>
          <p className="font-bold"><span className="sr-only">경고: </span>출처 {sources.length}곳 중 {failed.length}곳을 가져오지 못했어요.</p>
          <p className="mt-0.5">{failed.map((x) => x.name).join(', ')} · 가져온 기사 {items.length}건은 아래에 그대로 있어요.</p>
          <div className="mt-2 flex gap-2 items-start flex-wrap">
            <button onClick={onRefresh} aria-disabled={busy} className={btnPrimary}>실패한 출처만 다시 시도</button>
            <details className="text-xs">
              <summary className="cursor-pointer h-8 inline-flex items-center px-3 rounded-lg border border-amber-700 bg-white">자세히</summary>
              <ul className="mt-2 space-y-0.5">{failed.map((x) => <li key={x.id}>{x.name}: {srcReason(x.lastError)}</li>)}</ul>
            </details>
          </div>
        </div>
      )}

      {!firstLoading && !neverCollected && !noData && (
        <>
          {emptyToday ? null : (keywords.some((x) => x.n > 0) ? (
            <Card className="mb-5">
              <div className="flex items-center gap-2 mb-3">
                <h2 className="font-bold">오늘의 핵심 키워드</h2>
                <span className="text-xs text-gray-600">{snapshot ? `${NEWS_DATE} 수집 스냅샷` : N.date}</span>
              </div>
              <div role="group" aria-label="키워드 필터" className="flex flex-wrap gap-2">
                {keywords.map(({ k, n }) => (
                  <button key={k} aria-pressed={kw === k} onClick={() => setKw(kw === k ? null : k)} disabled={snapshot}
                    className={`px-3 py-1 rounded-full text-sm ${kw === k ? 'bg-indigo-700 text-white' : 'bg-indigo-50 text-indigo-800'} ${snapshot ? 'cursor-default' : 'hover:bg-indigo-100'}`}>{k} <b className="ml-1">{n}</b></button>
                ))}
              </div>
              {snapshot && <p className="text-sm text-gray-600 mt-3">전국 겨울 폭우로 정전·결항·캠핑 사고가 겹쳤고, 산업 현장에서는 시공 품질과 안전사고 이슈가 이어졌어요. 야외활동 안전과 재난 정보 통합이 오늘의 공통 주제예요.</p>}
            </Card>
          ) : <p className="text-sm text-gray-600 mb-4">핵심 키워드를 만들 만큼 기사가 모이지 않았어요.</p>)}

          {emptyToday ? (
            <div role="status" className="bg-white border border-gray-200 rounded-xl text-center py-12">
              <div aria-hidden="true" className="text-3xl text-gray-600">∅</div>
              <p className="font-bold mt-2">오늘 새로 올라온 기사가 없어요.</p>
              <p className="text-sm text-gray-600 mt-1">마지막 확인 {fmtTime(N.updatedAt)}</p>
              <button onClick={onRefresh} className={`${btnSecondary} mt-4`}>새로고침</button>
            </div>
          ) : (
            <>
              <div role="group" aria-label="분류 필터" className="flex gap-2 mb-4 flex-wrap">
                {cats.map((c) => (
                  <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)}
                    className={`px-3 h-8 rounded-full text-sm ${cat === c ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-500 text-gray-700 hover:bg-gray-50'}`}>{c}{c !== '전체' && items.length > 0 ? ` ${catCount(c)}` : ''}</button>
                ))}
              </div>
              <p role="status" className="sr-only">{cat === '전체' ? '전체' : cat} 기사 {list.length}건</p>
              {filterEmpty ? (
                <div role="status" className="bg-white border border-gray-200 rounded-xl text-center py-12">
                  <p className="font-bold">'{cat !== '전체' ? cat : kw}' 기사가 아직 없어요.</p>
                  <p className="text-sm text-gray-600 mt-1">다른 분류를 고르거나 전체 기사를 확인해보세요.</p>
                  <button onClick={resetFilter} className={`${btnPrimary} mt-4`}>전체 보기</button>
                </div>
              ) : (
                <div aria-busy={refreshing} className={`space-y-3 ${refreshing ? 'opacity-60' : ''}`}>
                  {list.map((n) => <NewsCard key={n.id} n={n} fresh={N.newIds.includes(n.id)} />)}
                </div>
              )}
            </>
          )}
          <p className="text-xs text-gray-600 mt-4">목록 페이지의 제목·요약을 정리한 것이라 세부 내용은 원문에서 확인해주세요.</p>
          <p className="text-xs text-gray-600 mt-1">뉴스 원문의 저작권은 각 언론사에 있어요.</p>
        </>
      )}
    </>
  );
}

const BANNER = {
  warn: 'border-amber-300 bg-amber-50 text-amber-800',
  error: 'border-red-300 bg-red-50 text-red-800',
};
const btnPrimary = 'h-8 px-3 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-600';
const btnSecondary = 'h-8 px-3 rounded-lg border border-gray-500 bg-white text-gray-700 text-sm hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-indigo-600';

function NewsCard({ n, fresh }) {
  // 개별 기사 주소가 없거나(허브 링크) http(s)가 아니면 링크 대신 "출처 확인 필요"
  const href = n.url === NEWS_HUB ? undefined : safeUrl(n.url);
  const when = fmtTime(n.publishedAt);
  return (
    <Card>
      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
        <Badge tone={CAT_TONE[n.cat] ?? 'gray'}>{n.cat}</Badge>
        <span className="text-xs text-gray-600">{n.src}{when ? ` · ${when}` : ''}</span>
        {fresh && <Badge tone="indigo">신규</Badge>}
        <span className="ml-auto">
          {href ? <span aria-hidden="true" className="text-xs font-semibold text-indigo-700">원문 보기 ↗</span> : <Badge tone="amber">출처 확인 필요</Badge>}
        </span>
      </div>
      {href
        ? <a href={href} target="_blank" rel="noreferrer" aria-label={`${n.title} (새 창에서 열림)`} className="font-bold text-gray-900 hover:text-indigo-700 hover:underline underline-offset-2">{n.title}</a>
        : <div className="font-bold">{n.title}</div>}
      {n.sum && <p className="text-sm text-gray-700 mt-1">{n.sum}</p>}
      {n.keywords.length > 0 && <div className="flex gap-1.5 flex-wrap mt-2">{n.keywords.map((k) => <span key={k} className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-xs">{k}</span>)}</div>}
      {n.alsoIn.length > 0 && <p className="text-xs text-gray-600 mt-1.5">같은 소식: {n.alsoIn.join(', ')}</p>}
      <p className="text-xs text-gray-600 mt-2">요약은 자동으로 만들어져 틀릴 수 있어요. 원문을 확인해주세요.</p>
    </Card>
  );
}

function NewsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
          <div className="flex gap-2"><div className="h-5 w-16 rounded-full bg-gray-200 motion-safe:animate-pulse" /><div className="h-3 w-36 mt-1 rounded bg-gray-200 motion-safe:animate-pulse" /></div>
          <div className="h-4 w-3/4 rounded bg-gray-200 motion-safe:animate-pulse" />
          <div className="h-3 w-full rounded bg-gray-200 motion-safe:animate-pulse" />
          <div className="h-3 w-2/3 rounded bg-gray-200 motion-safe:animate-pulse" />
        </div>
      ))}
    </div>
  );
}

// 가운데 오류 화면(데이터 없음): 렌더되면 제목으로 포커스를 옮겨 스크린리더가 바로 알게 한다
function NewsCenter({ big, title, lines, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="bg-white border border-gray-200 rounded-xl text-center py-14 px-6">
      <div aria-hidden="true" className="mx-auto w-14 h-14 rounded-full bg-gray-100 text-gray-600 text-3xl font-bold flex items-center justify-center">{big}</div>
      <h3 ref={ref} tabIndex={-1} role="alert" className="text-xl font-bold mt-4 outline-none">{title}</h3>
      {lines.map((l) => <p key={l} className="text-sm text-gray-600 mt-1.5">{l}</p>)}
      <div className="mt-5 flex gap-2 justify-center">{children}</div>
    </div>
  );
}
