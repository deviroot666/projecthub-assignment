import React, { useEffect, useRef, useState } from 'react';
import { Badge, Card } from '../components/ui.jsx';
import { useAuthStore } from '../store.js';
import { useChatStore } from '../stores/chat.js';
import { useProject, useProjectStore } from '../stores/project.js';

/* ───────── 점검 시안 (프로토타입) ───────── */
const CHECKS = [
  { id: 'river', group: '장소', label: '텐트 위치가 하천·계곡 50m 이내', w: 3, tip: '하천·계곡에서 떨어진 높은 곳으로 텐트를 옮기세요.' },
  { id: 'low', group: '장소', label: '저지대·배수가 안 되는 평지', w: 2, tip: '배수가 잘되는 높은 곳으로 자리를 옮기세요.' },
  { id: 'access', group: '장소', label: '진입로가 잠수교·하천을 건넘', w: 2, tip: '진입로가 끊길 수 있어요. 우회로와 철수 시점을 미리 정하세요.' },
  { id: 'tree', group: '장소', label: '텐트가 큰 나무·고목 아래', w: 2, tip: '큰 나무에서 떨어진 열린 곳에 치세요.' },
  { id: 'car', group: '장소', label: '차량 통행로와 텐트·놀이 구역이 분리되지 않음', w: 2, tip: '차량 통행로와 아이 놀이 구역을 분리하고, 서행 안내를 확인하세요.' },
  { id: 'rain', group: '날씨', label: '호우주의보 수준 예상 (3시간 60㎜ 또는 12시간 110㎜ 이상)', w: 3, tip: '출발을 미루거나 일정을 조정하세요.' },
  { id: 'night', group: '날씨', label: '새벽·야간(취침 시간대)에 호우 예상', w: 2, tip: '취침 전에 대피 경로와 알림을 확인하세요.' },
  { id: 'rainSevere', group: '날씨', label: '호우경보 수준 예상 (3시간 90㎜ 또는 12시간 180㎜ 이상)', w: 3, tip: '야영을 취소하세요. 이미 도착했다면 안전한 곳으로 대피하세요.' },
  { id: 'wind', group: '날씨', label: '강풍주의보 수준 예상 (풍속 14m/s 또는 순간 20m/s 이상, 산지 17/25)', w: 2, tip: '타프·텐트 고정을 강화하고 큰 구조물은 쓰지 마세요.' },
  { id: 'windSevere', group: '날씨', label: '강풍경보 수준 예상 (풍속 21m/s 또는 순간 26m/s 이상, 산지 24/30)', w: 2, tip: '텐트·타프를 철수하고 차량이나 건물 안으로 이동하세요.' },
  { id: 'kids', group: '동행·준비', label: '어린이·노약자 동반', w: 1, tip: '아이와 노약자의 대피 경로와 연락 방법을 미리 정하세요.' },
  { id: 'exit', group: '동행·준비', label: '대피 경로·비상 연락처를 모름', w: 1, tip: '관리사무소 번호와 가장 가까운 대피 장소를 확인하세요.' },
];
// 등급 카드는 점검 전/양호/주의/위험 4가지로 보인다(경보는 별도 등급이 아니라 O4가 걸린 위험 카드의 제목 변형). 문구는 design-notes/check-final-copy.md 확정본.
const GRADES = [
  { name: '양호', min: 0 },
  { name: '주의', min: 3 },
  { name: '위험', min: 6 },
];
// 점수와 무관하게 등급을 끌어올리는 규칙 (floor: 최소 등급 인덱스)
// text: 규칙 카드(개발자용 설명), reason: 사용자에게 보이는 이유 문장(사고명·규칙 코드 없음), causes: 먼저 할 일에서 앞으로 올릴 항목
const OVERRIDES = [
  // unverified: 저지대(low)만으로 걸린 경우(하천 인접 아님)는 사고 사례로 검증되지 않아 "검증 필요"로 표시한다
  { id: 'O1', when: (c) => (c.rain || c.rainSevere) && (c.river || c.low), floor: 2, unverified: (c) => !c.river, text: '호우(주의보 이상) + 하천 인접/저지대 → 점수와 무관하게 위험', reason: '하천 인접 또는 저지대에서 호우주의보 수준 이상이 예상돼 위험으로 올렸어요.', causes: ['rainSevere', 'rain', 'river', 'low'] },
  { id: 'O2', when: (c) => c.wind || c.windSevere, floor: 1, text: '강풍주의보 수준 이상 → 최소 주의', reason: '강풍주의보 수준 이상이라 최소 "주의"로 봤어요.', causes: ['wind', 'windSevere'] },
  { id: 'O3', when: (c) => c.kids && c.car, floor: 2, text: '어린이·노약자 + 차량 동선 미분리 → 위험', reason: '어린이·노약자와 함께인데 차량 통행로와 놀이 구역이 분리되지 않아 위험으로 올렸어요.', causes: ['car', 'kids'] },
  { id: 'O4', when: (c) => c.rainSevere || c.windSevere, floor: 2, text: '호우경보·강풍경보 수준 → 위험', reason: '호우경보·강풍경보 수준이 예상돼 위험으로 올렸어요.', causes: ['rainSevere', 'windSevere'] },
];
const OV_ORDER = ['O4', 'O1', 'O3', 'O2']; // 먼저 할 일 정렬용: 심각도 순
function evaluate(c) {
  const score = CHECKS.filter((x) => c[x.id]).reduce((a, x) => a + x.w, 0);
  let idx = 0;
  GRADES.forEach((g, i) => { if (score >= g.min) idx = i; });
  const hit = OVERRIDES.filter((o) => o.when(c));
  const final = Math.max(idx, ...hit.map((o) => o.floor));
  return { score, byScore: idx, grade: final, overrides: hit, raised: final > idx, unverified: hit.some((o) => o.unverified?.(c)) };
}

const DISCLAIMER = '참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.';
// 등급 카드 스타일: 점검 전 / 양호 / 주의 / 위험 (색 + 아이콘 글자 + 테두리 두께로 구분)
const CARD = {
  before: { box: 'border border-gray-300 bg-gray-50 text-gray-700', icon: 'bg-gray-700', mark: '—', rule: 'border-gray-300' },
  '양호': { box: 'border border-green-600 bg-green-50 text-green-800', icon: 'bg-green-800', mark: '✓', rule: 'border-green-600' },
  '주의': { box: 'border-2 border-amber-600 bg-amber-50 text-amber-800', icon: 'bg-amber-800', mark: '!', rule: 'border-amber-600' },
  '위험': { box: 'border-2 border-red-600 bg-red-50 text-red-800', icon: 'bg-red-800', mark: '▲', rule: 'border-red-600' },
};
// 상향 규칙을 일으킨 항목을 먼저, 나머지 체크 항목은 CHECKS 순서로
function todoOrder(checked, overs) {
  const ids = [];
  OV_ORDER.forEach((oid) => { if (overs.some((o) => o.id === oid)) OVERRIDES.find((o) => o.id === oid).causes.forEach((c) => { if (checked[c] && !ids.includes(c)) ids.push(c); }); });
  CHECKS.forEach((c) => { if (checked[c.id] && !ids.includes(c.id)) ids.push(c.id); });
  return ids.map((id) => CHECKS.find((c) => c.id === id));
}

export function PrototypePage() {
  const [checked, setChecked] = useState({});
  const r = evaluate(checked);
  const groups = ['장소', '날씨', '동행·준비'];
  const hitIds = CHECKS.filter((c) => checked[c.id]);
  const none = hitIds.length === 0;
  const alert = r.overrides.some((o) => o.id === 'O4');
  const gname = GRADES[r.grade].name;
  const kind = none ? 'before' : gname;
  const st = CARD[kind];
  const todo = todoOrder(checked, r.overrides);
  const title = none ? '점검 전' : alert ? '위험 · 경보 수준' : gname;
  const headline = none ? '해당되는 항목을 체크하면 위험 등급을 보여드려요.'
    : gname === '양호' ? '입력하신 항목만 보면 큰 위험 신호가 없어요. 목록에 없는 위험이나 현장 상황은 반영되지 않았어요.'
    : gname === '주의' ? '아래 "먼저 할 일"을 해결한 뒤 출발하세요.'
    : alert ? (checked.rainSevere ? '호우경보 수준이 예상돼요. 야영을 취소하세요.' : '강풍경보 수준이 예상돼요. 텐트·타프를 철수하세요.')
    : '오늘은 캠핑을 미루거나 장소를 바꾸는 것을 권해요.';
  const urgent = none || gname !== '위험' ? null
    : alert ? '이미 도착했다면 지금 안전한 곳으로 대피하고, 위급하면 119에 연락하세요.'
    : '위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.';
  // 낭독용: 카드 전체가 아니라 한 줄만 live 로 읽는다. 연속 체크 때 폭주하지 않게 0.3초 늦춰 갱신한다.
  const liveText = none ? '점검 전. 해당되는 항목을 체크하면 위험 등급을 알려드려요.'
    : `위험 등급 ${gname}. 점수 ${r.score}점.${alert ? ' 경보 수준.' : ''}${r.unverified ? ' 검증 필요.' : ''}${gname === '위험' ? ' 위급하면 119에 연락하세요.' : ''}`;
  const [live, setLive] = useState(liveText);
  useEffect(() => { const t = setTimeout(() => setLive(liveText), 300); return () => clearTimeout(t); }, [liveText]);
  const chatAvail = useChatStore((st) => st.avail.state);
  const demoMode = useAuthStore((st) => st.demo);
  const hasProject = useProjectStore((st) => !!st.currentId);
  const askReason = demoMode || !hasProject ? '프로젝트를 열면 물어볼 수 있어요.' : (chatAvail === 'off' || chatAvail === 'neterr') ? 'AI 설명은 지금 쓸 수 없어요.' : '';
  const hitKey = hitIds.map((c) => c.id).join();
  useEffect(() => { useChatStore.getState().markStale(hitIds.map((c) => c.id)); }, [hitKey]);
  const askChat = () => askReason ? null : useChatStore.getState().askCheck(`지금 점검 결과(${gname}, 점수 ${r.score}점, 체크: ${hitIds.map((c) => c.label).join(', ')})가 왜 그렇게 나왔는지 쉽게 설명해줘.`, { checked: hitIds.map((c) => c.id), grade: gname, score: r.score });
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-5 gap-5 items-start">
        <Card title="출발 전 점검 (해당되는 항목을 체크)" className="col-span-3">
          <div className="flex justify-end -mt-8 mb-3">
            <button
              onClick={() => setChecked({})}
              aria-disabled={none}
              className={`text-xs font-semibold text-indigo-700 underline ${none ? 'opacity-60 cursor-default' : ''}`}
            >전체 해제</button>
          </div>
          {groups.map((g) => (
            <fieldset key={g} className="mb-2">
              <legend className="text-xs font-bold text-gray-600 px-2 pt-2">{g}</legend>
              {CHECKS.filter((c) => c.group === g).map((c) => (
                <label key={c.id} className="flex items-center gap-3 px-2 py-2.5 rounded-lg hover:bg-gray-50 cursor-pointer text-sm">
                  <input type="checkbox" className="w-4 h-4 accent-indigo-500" checked={!!checked[c.id]}
                    onChange={(e) => setChecked({ ...checked, [c.id]: e.target.checked })} />
                  <span className="flex-1">{c.label}</span>
                  <span aria-hidden="true" className="text-xs text-gray-500">+{c.w}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </Card>
        <div className="col-span-2 space-y-4">
          <p role="status" className="sr-only">{live}</p>
          <div aria-describedby="check-disclaimer" className={`relative rounded-xl p-5 ${st.box}`}>
            {!none && <div className="text-xs text-right -mt-2 mb-1">점수 {r.score}</div>}
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className={`w-7 h-7 shrink-0 rounded-full text-white text-sm font-bold flex items-center justify-center ${st.icon}`}>{st.mark}</span>
              <h3 className={`font-bold whitespace-nowrap ${title.length < 8 ? 'text-3xl' : 'text-[22px]'}`}>{title}</h3>
              {r.unverified && !none && <Badge tone="amber">검증 필요</Badge>}
              
            </div>
            <p className={`mt-2 ${kind === '위험' ? 'text-base font-bold' : 'text-sm'}`}>{headline}</p>
            {urgent && <div className="rounded-lg bg-red-700 text-white font-bold px-3 py-2.5 mt-3 text-sm">{urgent}</div>}
            <p id="check-disclaimer" className={`text-xs text-gray-700 mt-3 pt-3 border-t ${st.rule}`}>{DISCLAIMER}</p>
          </div>
          {!none && gname !== '양호' && (
            <section aria-labelledby="first-todo" className={`rounded-lg border-l-4 bg-white p-4 ${gname === '위험' ? 'border-red-600' : 'border-amber-600'}`}>
              <h3 id="first-todo" className={`font-bold ${gname === '위험' ? 'text-red-800' : 'text-amber-800'}`}>먼저 할 일</h3>
              <ol className="list-decimal pl-5 text-sm text-gray-800 space-y-1 mt-2">{todo.map((c) => <li key={c.id}>{c.tip}</li>)}</ol>
            </section>
          )}
          <Card title="왜 이 등급인가요?">
            <div className="text-sm text-gray-700 space-y-1.5">
              {none ? (
                <>
                  <div>체크한 항목이 없어요. 체크하지 않은 항목은 "해당 없음"으로 계산돼요.</div>
                  <div>모르는 항목은 체크해두세요.</div>
                </>
              ) : (
                <>
                  <div>점수 기준: {r.score}점 → <b>{GRADES[r.byScore].name}</b></div>
                  {!r.overrides.length && <div className="text-gray-600">적용된 상향 규칙 없음</div>}
                  {r.overrides.map((o) => <div key={o.id} className={o.floor === 2 ? 'text-red-800' : 'text-amber-800'}><span aria-hidden="true">{o.floor === 2 ? '▲ ' : '! '}</span>{o.reason}</div>)}
                  {r.unverified && <div className="text-amber-800">검증 필요: 저지대만으로 올린 판정이라 과대일 수 있어요.</div>}
                  <button onClick={askChat} aria-disabled={askReason ? true : undefined} aria-describedby={askReason ? 'ask-why' : undefined} className={`mt-2 h-8 px-3 rounded-lg border border-gray-500 bg-white text-xs font-bold text-gray-700 ${askReason ? 'opacity-60 cursor-default' : ''}`}>이 판정에 대해 물어보기</button>
                  {askReason && <div id="ask-why" className="text-xs text-gray-600 mt-1">{askReason}</div>}
                </>
              )}
              <details className="pt-1">
                <summary className="cursor-pointer text-xs font-semibold text-indigo-700 underline">근거 보기 <span className="font-normal text-gray-600 no-underline">(설계 기준 · 가중치 검증 전)</span></summary>
                <div className="mt-2 text-xs text-gray-700 space-y-1.5">
                  <p>이 판정은 설계 기준(v0.2)을 따른 거예요. 가중치는 아직 검증 전이에요.</p>
                  <p>호우·강풍 기준은 기상청 특보 발표기준을 반영했어요.</p>
                </div>
              </details>
            </div>
          </Card>
          {(none || gname === '양호') && (
            <Card title="권고 사항">
              {hitIds.length ? (
                <ul className="text-sm text-gray-700 space-y-2 list-disc pl-5">{todo.map((c) => <li key={c.id}>{c.tip}</li>)}</ul>
              ) : <div className="text-sm text-gray-600">체크한 항목이 없어요.</div>}
            </Card>
          )}
        </div>
      </div>
      <Card title="위험 등급 산정 규칙 v0.2">
        <div className="grid grid-cols-3 gap-6 text-sm">
          <div>
            <div className="font-bold mb-1">① 점수 합산</div>
            <p className="text-gray-600">체크한 항목의 가중치를 더해요. 장소·날씨 항목은 높게(2~3), 동행·준비 항목은 낮게(1) 줬어요.</p>
          </div>
          <div>
            <div className="font-bold mb-1">② 등급 기준</div>
            <ul className="text-gray-600 space-y-0.5">
              <li><Badge tone="green">양호</Badge> 0~2점</li>
              <li><Badge tone="amber">주의</Badge> 3~5점</li>
              <li><Badge tone="red">위험</Badge> 6점 이상</li>
            </ul>
          </div>
          <div>
            <div className="font-bold mb-1">③ 상향 규칙 (점수와 무관)</div>
            <ul className="text-gray-600 space-y-1">{OVERRIDES.map((o) => <li key={o.id}><b>{o.id}</b> {o.text}</li>)}</ul>
          </div>
        </div>
      </Card>
      <footer className="text-xs text-gray-700 border-t border-gray-300 pt-3 mt-2 space-y-1">
        <p>이 화면은 참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.</p>
        <p>위험 등급은 규칙(v0.2)으로 계산하며 가중치는 검증 전이에요. AI가 정하지 않아요.</p>
        <p>기상 기준은 기상청 특보 발표기준을 반영했어요.</p>
      </footer>
    </div>
  );
}

// 프로젝트 전용 모듈의 기본형: 시안이 따로 없는 프로젝트용
export function FeaturesPage() {
  const proj = useProject();
  const [mvp, setMvp] = useState({});
  return (
    <Card title="핵심 기능 — MVP 포함 여부 정하기">
      <div className="space-y-2">
        {proj.goals.map((g) => (
          <label key={g} className="flex items-center gap-3 px-3 py-3 rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer text-sm">
            <input type="checkbox" className="w-4 h-4 accent-indigo-500" checked={!!mvp[g]} onChange={(e) => setMvp({ ...mvp, [g]: e.target.checked })} />
            <span className="flex-1">{g}</span>
            <Badge tone={mvp[g] ? 'green' : 'gray'}>{mvp[g] ? 'MVP' : '보류'}</Badge>
          </label>
        ))}
      </div>
      <p className="text-xs text-gray-500 mt-3">이 프로젝트만의 시안(예: 캠핑의 "점검 시안")은 설계가 진행되면 이 자리에 전용 메뉴로 추가돼요.</p>
    </Card>
  );
}
