'use strict';
// 오류 응답 형식: { error: { code, message, details? } }
class ApiError extends Error {
  constructor(status, code, message, details) { super(message); this.status = status; this.code = code; this.details = details; }
}
const bad = (message, details) => new ApiError(400, 'validation_error', message, details);
const notFound = (message = '찾을 수 없어요.') => new ApiError(404, 'not_found', message);

function sendError(res, e) {
  const status = e.status || 500;
  if (!e.status) console.error('[server error]', e);
  res.status(status).json({ error: { code: e.code || 'internal_error', message: e.status ? e.message : '서버 오류가 났어요.', ...(e.details ? { details: e.details } : {}) } });
}
const wrap = (fn) => (req, res, next) => { try { const r = fn(req, res, next); if (r && r.catch) r.catch(next); } catch (e) { next(e); } };

// 간단한 메모리 시도 횟수 제한 (로컬 데모용, 재시작하면 초기화)
function limiter({ max, windowMs, code = 'rate_limited' }) {
  const hits = new Map();
  const get = (key) => {
    const now = Date.now(); let h = hits.get(key);
    if (!h || h.reset <= now) { h = { n: 0, reset: now + windowMs }; hits.set(key, h); }
    return h;
  };
  return {
    // 한도 초과면 ApiError, 아니면 통과 (횟수는 올리지 않음)
    check(key) {
      const h = get(key);
      if (h.n >= max) { const e = new ApiError(429, code, '시도가 너무 많아요. 잠시 후 다시 해주세요.'); e.retryAfter = Math.ceil((h.reset - Date.now()) / 1000); throw e; }
    },
    hit(key) { get(key).n++; },
    clear(key) { hits.delete(key); },
    sweep() { const now = Date.now(); for (const [k, v] of hits) if (v.reset <= now) hits.delete(k); },
  };
}

module.exports = { ApiError, bad, notFound, sendError, wrap, limiter };
