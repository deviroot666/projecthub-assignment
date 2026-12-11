import React, { useEffect, useRef, useState } from 'react';
import { useAuthStore } from './store.js';

// ───── 서버 연결 ─────
// http(s)로 열면 같은 출처의 Spring 서버(/api)에 연결한다. file:// 이거나 서버가 없으면(me 요청 실패) 기존 목업 데모로 동작한다.
// 서버가 변경 요청(POST 등)에 요구하는 표식(관리자 모드 ADM-008⑥). 모든 /api 변경 요청에 붙인다.
export const HUB_HDR = { 'X-Hub-Client': 'web' };
export const canUseApi = location.protocol === 'http:' || location.protocol === 'https:';
export const apiErr = (message, status = 0, code = '', retryAfter = null) => Object.assign(new Error(message), { status, code, retryAfter });
export async function api(method, path, body, opts = {}) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method, credentials: 'same-origin', keepalive: !!opts.keepalive, signal: opts.signal,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(method === 'GET' ? {} : HUB_HDR) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    if (e?.name === 'AbortError') throw apiErr('응답이 오래 걸려요.', 0, 'timeout');
    throw apiErr('서버에 연결하지 못했어요.', 0, 'network');
  }
  let data = null;
  try { data = await res.json(); } catch { /* JSON이 아닌 응답 */ }
  if (!res.ok) {
    const e = Object.assign(apiErr(data?.error?.message || `요청을 처리하지 못했어요. (${res.status})`, res.status, data?.error?.code || '', res.headers.get('Retry-After')), { details: data?.error?.details && typeof data.error.details === 'object' ? data.error.details : null });
    if (res.status === 401 && !path.startsWith('/auth/')) useAuthStore.getState().sessionEnded();
    throw e;
  }
  if (res.status === 204 || (res.status === 202 && !data)) return {};
  if (!data || typeof data !== 'object') throw apiErr('서버 응답을 읽지 못했어요.', res.status, 'bad_response');
  return data;
}
// 429는 Retry-After(초)를 그대로 안내하고, 나머지는 서버가 준 한국어 message를 그대로 보여준다
export function waitText(e) {
  const s = parseInt(e.retryAfter, 10);
  return !Number.isFinite(s) ? '잠시' : s >= 60 ? `약 ${Math.ceil(s / 60)}분` : `${s}초`;
}
export function errText(e) {
  if (e.status === 429) return `시도가 너무 많아요. ${waitText(e)} 뒤에 다시 시도해주세요.`;
  return e.message;
}
