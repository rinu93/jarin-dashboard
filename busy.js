// Activity badge: a small glass badge in the top-right corner with the JARIN barbell mark doing
// reps, shown whenever the page is talking to the server ("Loading…", "Saving…", "Signing in…",
// "Uploading…"), then a short "Saved ✓" / "Signed in ✓", or "Connection problem" if the network
// drops. It watches every fetch, so new features get it automatically.
// Shared by the website, the Member portal and the Employee Dashboard. Keep copies in sync.
import { MARK } from './brand.js';

const LABEL = { load: 'Loading', save: 'Saving', signin: 'Signing in', signout: 'Signing out', send: 'Sending', upload: 'Uploading', think: 'Thinking', work: 'Processing' };
const DONE = { save: 'Saved', signin: 'Signed in', send: 'Sent', upload: 'Uploaded', work: 'Done' };
const RANK = { load: 0, think: 1, work: 2, save: 3, upload: 4, send: 4, signout: 5, signin: 6 };
const CSS = `.jb{position:fixed;z-index:9990;top:calc(env(safe-area-inset-top,0px) + 84px);right:max(14px,env(safe-area-inset-right,0px));display:flex;align-items:center;gap:9px;padding:7px 14px 7px 9px;border-radius:999px;background:linear-gradient(180deg,rgba(255,240,228,.07),rgba(255,240,228,.01)),rgba(8,6,5,.8);border:1px solid rgba(198,118,70,.42);box-shadow:0 14px 34px -14px rgba(0,0,0,.9),inset 0 1px 0 rgba(255,255,255,.08);-webkit-backdrop-filter:blur(14px) saturate(1.3);backdrop-filter:blur(14px) saturate(1.3);color:#F1EEEA;font:600 13px/1 Inter,system-ui,sans-serif;letter-spacing:.01em;opacity:0;transform:translateY(-10px) scale(.94);transition:opacity .35s ease,transform .45s cubic-bezier(.16,1,.3,1),border-color .3s;pointer-events:none}
body.authpage .jb{top:calc(env(safe-area-inset-top,0px) + 16px)}
.jb.on{opacity:1;transform:none}
.jb .jb-mark{width:26px;height:24px;display:grid;place-items:center;flex:none}
.jb .jb-mark .mark{width:26px;height:24px;display:block;overflow:visible;animation:none!important;filter:drop-shadow(0 0 5px rgba(198,118,70,.55))}
.jb .jb-mark .m1{fill:#E39A6A;animation:jb-a .9s cubic-bezier(.45,0,.25,1) infinite alternate}
.jb .jb-mark .m2{fill:#C6764A;animation:jb-b .9s cubic-bezier(.45,0,.25,1) infinite alternate}
.jb .jb-dots{display:inline-flex;gap:3px;margin-left:-4px}
.jb .jb-dots i{width:3px;height:3px;border-radius:50%;background:#E39A6A;animation:jb-dot 1.2s ease-in-out infinite}
.jb .jb-dots i:nth-child(2){animation-delay:.15s}.jb .jb-dots i:nth-child(3){animation-delay:.3s}
.jb.ok,.jb.err{transition:opacity .35s ease,transform .45s cubic-bezier(.16,1,.3,1)}
.jb.ok .jb-dots,.jb.err .jb-dots{display:none}
.jb.ok::after{content:"";width:12px;height:7px;margin:-3px 0 0 -2px;border-left:2px solid #E39A6A;border-bottom:2px solid #E39A6A;transform:rotate(-45deg)}
.jb.ok .m1,.jb.ok .m2,.jb.err .m1,.jb.err .m2{animation:none}
.jb.err{border-color:rgba(190,108,86,.8)}
.jb.err .m1,.jb.err .m2{fill:#BE6C56}
@keyframes jb-a{from{transform:none}to{transform:translate(14px,-30px)}}
@keyframes jb-b{from{transform:none}to{transform:translate(-14px,30px)}}
@keyframes jb-dot{0%,100%{opacity:.25;transform:none}40%{opacity:1;transform:translateY(-2px)}}
@media (prefers-reduced-motion:reduce){.jb,.jb *{animation:none!important;transition:opacity .2s!important}}`;

let el = null, txt = null, n = 0, kind = 'load', showT = 0, hideT = 0, shownAt = 0, failed = false, finished = '';
function mount() {
  if (el || !document.body) return !!el;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  el = document.createElement('div'); el.className = 'jb'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<span class="jb-mark" aria-hidden="true">${MARK}</span><span class="jb-t"></span><span class="jb-dots" aria-hidden="true"><i></i><i></i><i></i></span>`;
  txt = el.querySelector('.jb-t'); document.body.appendChild(el); return true;
}
const say = (cls, text) => { if (!mount()) return; el.className = 'jb on ' + cls; txt.textContent = text; };
const hide = () => { if (el) el.classList.remove('on'); };
function show() { shownAt = Date.now(); say(kind, LABEL[kind] + '…'); }
function flash(cls, text, ms) { clearTimeout(hideT); say(cls, text); hideT = setTimeout(hide, ms); }

function begin(k) {
  n++; clearTimeout(hideT);
  if (n === 1 || RANK[k] > RANK[kind]) kind = k;
  if (el && el.classList.contains('on') && !el.classList.contains('ok') && !el.classList.contains('err')) { txt.textContent = LABEL[kind] + '…'; el.className = 'jb on ' + kind; return; }
  clearTimeout(showT); showT = setTimeout(show, kind === 'load' ? 320 : 120);
}
function end(netOk, ok) {
  n = Math.max(0, n - 1); if (!netOk) failed = true; else if (ok && DONE[kind]) finished = DONE[kind];
  if (n) return;
  clearTimeout(showT);
  const visible = el && el.classList.contains('on');
  const finish = () => {
    if (failed) flash('err', 'Connection problem', 3200);
    else if (finished) flash('ok', finished, 1400);
    else hide();
    failed = false; finished = ''; kind = 'load';
  };
  if (visible) hideT = setTimeout(finish, Math.max(0, 650 - (Date.now() - shownAt))); else finish();
}

// What kind of work a request is, from its address and method (null = don't show the badge).
function kindOf(url, method) {
  if (/\/auth\/v1\/token/.test(url)) return /grant_type=password/.test(url) ? 'signin' : null;   // token refreshes stay quiet
  if (/\/auth\/v1\/signup/.test(url)) return 'signin';
  if (/\/auth\/v1\/logout/.test(url)) return 'signout';
  if (/\/auth\/v1\/(recover|otp|magiclink|invite)/.test(url)) return 'send';
  if (/\/auth\/v1\/user/.test(url)) return method === 'GET' ? 'load' : 'save';
  if (/\/rest\/v1\/rpc\/(apply_for_job)\b/.test(url)) return 'send';
  if (/\/rest\/v1\/rpc\/(candidate_portal|recovery_status)\b/.test(url)) return 'load';
  if (/\/rest\/v1\/rpc\//.test(url)) return 'work';
  if (/\/rest\/v1\/enquiries\b/.test(url) && method === 'POST') return 'send';
  if (/\/rest\/v1\//.test(url)) return method === 'GET' || method === 'HEAD' ? 'load' : 'save';
  if (/\/storage\/v1\/object\/sign\//.test(url)) return 'load';
  if (/\/storage\/v1\//.test(url)) return method === 'GET' ? 'load' : method === 'DELETE' ? 'save' : 'upload';
  if (/\/functions\/v1\//.test(url)) return 'work';
  if (/\/api\/chat\b/.test(url)) return 'think';
  return null;
}

const native = globalThis.fetch ? globalThis.fetch.bind(globalThis) : null;
export function busyFetch(input, init = {}) {
  const url = typeof input === 'string' ? input : (input && input.url) || String(input);
  const method = String(init.method || (input && input.method) || 'GET').toUpperCase();
  const k = kindOf(url, method);
  if (!k) return native(input, init);
  begin(k);
  return native(input, init).then(r => { end(true, r.ok); return r; }, e => { end(e && e.name === 'AbortError'); throw e; });
}
// Work that isn't a network request (reading a spreadsheet, building a backup…).
export async function track(k, work) { begin(LABEL[k] ? k : 'work'); try { const out = await work(); end(true, true); return out; } catch (e) { end(true, false); throw e; } }

if (native && !globalThis.__jfsBusy) { globalThis.__jfsBusy = true; globalThis.fetch = busyFetch; }
