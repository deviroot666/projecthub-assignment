import React, { useEffect, useRef, useState } from 'react';
import { Card, DataTable } from '../components/ui.jsx';
import { useProject } from '../stores/project.js';

// 외부 링크는 http(s)만 허용 (javascript: 등 차단). 링크가 데이터로 들어오게 되어도 안전하도록 항상 이 헬퍼를 거친다.
export const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : undefined);

function Src({ href, children }) { return <a href={safeUrl(href)} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">{children}</a>; }

function KmaResearchCard() {
  return (
    <Card title="기상청 특보 기준·API 조사 결과 (PRJ-4)">
      <DataTable
        head={['특보', '주의보', '경보']}
        rows={[
          ['호우', '3시간 60㎜ 이상 또는 12시간 110㎜ 이상 예상', '3시간 90㎜ 이상 또는 12시간 180㎜ 이상 예상'],
          ['강풍(육상)', '풍속 14m/s 이상 또는 순간 20m/s 이상', '풍속 21m/s 이상 또는 순간 26m/s 이상'],
          ['강풍(산지)', '풍속 17m/s 이상 또는 순간 25m/s 이상', '풍속 24m/s 이상 또는 순간 30m/s 이상'],
        ]}
      />
      <ul className="text-sm text-gray-700 mt-4 space-y-1.5 list-disc pl-5">
        <li>이전 시안의 "24시간 강수 50㎜ 이상"은 공식 기준이 아니어서 위 기준으로 교체했어요.</li>
        <li>일부 블로그는 호우 기준을 12시간 60/90㎜로 소개하지만 공식 기준과 달라요.</li>
        <li>캠핑장은 산지에 많아서 강풍은 산지 기준(17/25)이 더 맞을 수 있어요. 위치별 적용 방식은 PRJ-7에서 정해요.</li>
        <li>기상청 단기예보 조회서비스: 개발계정 트래픽 1만 건, 운영계정은 활용사례 등록 후 증설 신청. 순간 호출 제한 사례도 있어 서버 캐시가 필요해요.</li>
        <li>기상특보 조회서비스: 개발계정 트래픽 1만 건, 응답은 XML/JSON이에요. 한도 단위(일/월)는 공식 문서에 없어 활용신청 후 확인하고(PRJ-11), 특보구역코드와 행정구역은 매칭표를 직접 만들어야 해요.</li>
      </ul>
      <div className="text-xs text-gray-600 mt-3">
        출처: <Src href="https://www.weather.go.kr/w/forecast/guide/standard.do">기상청 날씨누리 특보 발표기준</Src> · <Src href="https://www.data.go.kr/data/15084084/openapi.do">공공데이터포털 기상청 단기예보 조회서비스</Src>
      </div>
    </Card>
  );
}

export function DocsPage() {
  const proj = useProject();
  return (
    <div className="space-y-5">
      <Card title="문서"><DataTable head={['이름', '분류', '수정일']} rows={proj.docs} /></Card>
      {proj.extras.includes('kma') && <KmaResearchCard />}
    </div>
  );
}
