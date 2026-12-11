// Edge 헤드리스 + CDP 최소 래퍼 (외부 패키지 없음, Node 22+). Edge는 run-ui.mjs 가 직접 띄운다.
import fs from 'node:fs';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function open(url, { W = 1600, H = 1000, port = 9333, ctx } = {}) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?` + encodeURIComponent(url), { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); const logs = []; const net = []; const handlers = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); return; }
    if (d.method === 'Runtime.consoleAPICalled') logs.push(d.params.type + ': ' + d.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (d.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
    else if (d.method === 'Network.requestWillBeSent') net.push({ id: d.params.requestId, method: d.params.request.method, url: d.params.request.url, body: d.params.request.postData, t: Date.now() });
    else if (d.method === 'Network.responseReceived') { const n = net.find((x) => x.id === d.params.requestId); if (n) n.status = d.params.response.status; }
    else if (d.method === 'Network.loadingFailed') { const n = net.find((x) => x.id === d.params.requestId); if (n) n.failed = d.params.errorText; }
    for (const h of handlers) h(d); };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  const resize = (w, h = 1000) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await resize(W, H);
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval err'); return r.result.result.value; };
  const waitFor = async (expr, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await ev(expr)) return true; } catch { } await sleep(150); } return false; };
  const rect = (sel, txt) => ev(`(()=>{const els=[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e=>!${JSON.stringify(txt ?? null)}||e.textContent.trim().includes(${JSON.stringify(txt ?? '')}));const e=els[0];if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,n:els.length}})()`);
  const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
  const click = async (sel, txt) => { const r = await rect(sel, txt); if (!r) throw new Error('요소 없음: ' + sel + (txt ? ` "${txt}"` : '')); await mouse('mouseMoved', r.x, r.y); await mouse('mousePressed', r.x, r.y); await mouse('mouseReleased', r.x, r.y); await sleep(150); };
  const type = async (text) => { await send('Input.insertText', { text }); await sleep(60); };
  const fill = async (sel, v) => { await click(sel); await ev(`document.querySelector(${JSON.stringify(sel)}).select()`); await type(v); };
  const codes = { Enter: 13, Escape: 27, Tab: 9, ' ': 32, ArrowDown: 40, Backspace: 8 };
  const key = async (k, mods = 0) => { const base = { key: k, code: k === ' ' ? 'Space' : k, windowsVirtualKeyCode: codes[k] || k.charCodeAt(0), modifiers: mods };
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base, text: k === 'Enter' ? '\r' : undefined });
    if (k === 'Enter' || k === ' ') await send('Input.dispatchKeyEvent', { type: 'char', ...base, text: k === 'Enter' ? '\r' : k });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base }); await sleep(150); };
  const drag = async (from, to) => { const evs = []; const h = (d) => { if (d.method === 'Input.dragIntercepted') evs.push(d); }; handlers.push(h);
    await send('Input.setInterceptDrags', { enabled: true });
    await mouse('mouseMoved', from.x, from.y); await mouse('mousePressed', from.x, from.y);
    for (let i = 1; i <= 6; i++) await mouse('mouseMoved', from.x + (to.x - from.x) * i / 6, from.y + (to.y - from.y) * i / 6, { buttons: 1 });
    await sleep(300); const di = evs[0]; handlers.splice(handlers.indexOf(h), 1);
    if (!di) { await mouse('mouseReleased', to.x, to.y); await send('Input.setInterceptDrags', { enabled: false }); return false; }
    const data = di.params.data;
    await send('Input.dispatchDragEvent', { type: 'dragEnter', x: to.x, y: to.y, data }); await send('Input.dispatchDragEvent', { type: 'dragOver', x: to.x, y: to.y, data });
    await send('Input.dispatchDragEvent', { type: 'drop', x: to.x, y: to.y, data }); await mouse('mouseReleased', to.x, to.y); await send('Input.setInterceptDrags', { enabled: false }); await sleep(250); return true; };
  // /api 요청 가로채기: rule(req) → undefined(그냥 통과) | {delay:ms} | {status,body} | {fail:'ConnectionFailed'}
  let icH = null;
  const intercept = async (rule) => { if (icH) handlers.splice(handlers.indexOf(icH), 1); await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] });
    icH = (async (d) => { if (d.method !== 'Fetch.requestPaused') return; const rq = d.params.request; const a = rule(rq); const rid = d.params.requestId;
      if (!a) return send('Fetch.continueRequest', { requestId: rid });
      if (a.delay) { await sleep(a.delay); return send('Fetch.continueRequest', { requestId: rid }); }
      if (a.fail) return send('Fetch.failRequest', { requestId: rid, errorReason: a.fail });
      return send('Fetch.fulfillRequest', { requestId: rid, responseCode: a.status, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(typeof a.body === 'string' ? a.body : JSON.stringify(a.body)).toString('base64') }); }); handlers.push(icH); };
  const stopIntercept = async () => { if (icH) { handlers.splice(handlers.indexOf(icH), 1); icH = null; } await send('Fetch.disable'); };
  const shot = async (file) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); };
  const cookies = () => send('Network.getCookies', { urls: [new URL(url).origin] }).then((r) => r.result.cookies);
  const clearCookies = () => send('Network.clearBrowserCookies');
  const text = () => ev('document.body.innerText');
  const close = async () => { ws.close(); await fetch(`http://127.0.0.1:${port}/json/close/` + t.id); };
  return { send, ev, waitFor, rect, click, type, fill, key, drag, intercept, stopIntercept, shot, cookies, clearCookies, text, close, logs, net, sleep, mouse, resize, navigate: (u) => send('Page.navigate', { url: u }), reload: () => send('Page.reload') };
}
