import React, { useEffect, useRef, useState } from 'react';

export function Card({ title, children, className = '' }) {
  return (
    <section className={`bg-white border border-gray-200 rounded-xl p-5 ${className}`}>
      {title && <h2 className="font-bold mb-3">{title}</h2>}
      {children}
    </section>
  );
}

export function StatCard({ label, value, sub }) {
  return (
    <Card>
      <div className="text-sm text-gray-500">{label}</div>
      <div className="text-3xl font-bold mt-2">{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    </Card>
  );
}

export const PHASES = ['기획', '설계', '개발', '테스트', '배포'];

export function Badge({ children, tone = 'gray' }) {
  const tones = {
    gray: 'bg-gray-100 text-gray-600', red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-700', green: 'bg-green-50 text-green-700', indigo: 'bg-indigo-50 text-indigo-700',
  };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export function DataTable({ head, rows }) {
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr className="bg-gray-50 text-left text-gray-500">
        {head.map((h) => <th key={h} scope="col" className="p-2 font-medium">{h}</th>)}
      </tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-gray-100">
            {r.map((c, j) => <td key={j} className="p-2">{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}
