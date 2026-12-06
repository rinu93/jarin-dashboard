// Intro screen: plays the owner's chosen JARIN logo animation the first time a screen opens in a
// browser tab (website, Employee login, Member login), for the length the owner set, then dissolves
// through frosted glass into the page. Settings: Employee Dashboard → Themes → Logo animations.
// Shared by the website, the Member portal and the Employee Dashboard. Keep copies in sync.
import { DEFAULT_CONTENT, LOGO_VIDEOS, introFor } from './content.js';
import { supabase, configured } from './supabase.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CACHE = 'jarin-logo-reel';
// The intro sits on a photo of the JARIN building; the logo animation glows straight on it, with a soft dark halo behind.
const WALL = 'exterior-night';
const CSS = `html.jl-on,html.jl-on body{overflow:hidden}
.jl{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;overflow:hidden;background:#020202;
  -webkit-backdrop-filter:blur(30px) saturate(1.6);backdrop-filter:blur(30px) saturate(1.6);
  transition:background-color .9s cubic-bezier(.4,0,.2,1),-webkit-backdrop-filter 1s cubic-bezier(.4,0,.2,1),backdrop-filter 1s cubic-bezier(.4,0,.2,1),opacity .6s ease}
.jl-wp{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 25%;opacity:0;transform:scale(1.1);filter:saturate(.8) brightness(.9);transition:opacity 1.4s ease,transform 12s cubic-bezier(.2,.6,.2,1)}
.jl-wp.on{opacity:1;transform:scale(1)}
.jl-shade{position:absolute;inset:0;background:radial-gradient(38% 34% at 50% 50%,rgba(5,5,5,.8),rgba(5,5,5,.3) 70%,rgba(5,5,5,.55));pointer-events:none}
.jl-card{position:relative;z-index:2;width:min(420px,84vw);display:grid;justify-items:center;gap:14px;transition:transform 1.1s cubic-bezier(.2,.7,.2,1),opacity .8s ease,filter .9s ease}
.jl-reel{width:100%;aspect-ratio:1;-webkit-mask-image:radial-gradient(closest-side,#000 62%,transparent 100%);mask-image:radial-gradient(closest-side,#000 62%,transparent 100%)}
.jl-reel video{width:100%;height:100%;object-fit:cover;display:block;mix-blend-mode:screen;transition:opacity .35s ease}
.jl-reel.swap video{opacity:0}
.jl-bar{width:70%;height:2px;border-radius:2px;background:rgba(244,235,226,.14);overflow:hidden;transition:opacity .4s}
.jl-bar i{display:block;height:100%;width:100%;transform:scaleX(0);transform-origin:left center;background:linear-gradient(90deg,#8C4422,#EBB48F)}
.jl-bar i.run{animation:jl-bar linear forwards}
@keyframes jl-bar{to{transform:scaleX(1)}}
.jl-card{animation:jl-in 1.1s cubic-bezier(.2,.8,.2,1) .15s both}
@keyframes jl-in{from{opacity:0;transform:translateY(24px) scale(.94);filter:blur(10px)}to{opacity:1;transform:none;filter:none}}
.jl::after{content:"";position:absolute;inset:-20%;pointer-events:none;opacity:0;z-index:3;
  background:linear-gradient(105deg,transparent 35%,rgba(255,240,228,.12) 47%,rgba(255,255,255,.22) 50%,rgba(255,240,228,.12) 53%,transparent 65%);transform:translateX(-60%)}
.jl.glass{background:rgba(5,5,5,.28)}
.jl.glass::after{opacity:1;transform:translateX(60%);transition:transform 1.1s cubic-bezier(.4,0,.2,1),opacity .3s}
.jl.glass .jl-card{transform:scale(1.08);opacity:0;filter:blur(12px)}
.jl.glass .jl-wp{opacity:0;transition:opacity .7s ease}
.jl.glass .jl-shade{opacity:0;transition:opacity .7s ease}
.jl.out{background:rgba(5,5,5,0);-webkit-backdrop-filter:blur(0) saturate(1);backdrop-filter:blur(0) saturate(1);opacity:0}
@media (prefers-reduced-motion: reduce){.jl,.jl-card,.jl-wp,.jl::after{transition-duration:.01s!important;animation:none!important}}`;

const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch { return null; } };
const writeCache = v => { try { localStorage.setItem(CACHE, JSON.stringify(v)); } catch { /* storage off */ } };

// screen: 'website' | 'employee' | 'member'. Returns a promise that resolves when the page is revealed.
export function showLoader(screen = 'website') {
  if (document.querySelector('.jl')) return Promise.resolve();
  // Once per tab: reloads and return visits in the same tab open straight to the page.
  const SEEN = 'jarin-intro-' + screen;
  try { if (sessionStorage.getItem(SEEN)) return Promise.resolve(); sessionStorage.setItem(SEEN, '1'); } catch { /* storage off: play it */ }
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const el = document.createElement('div');
  el.className = 'jl'; el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'JARIN Fitness Studio');
  const tall = innerHeight > innerWidth * 1.15;
  el.innerHTML = `<img class="jl-wp" alt="" aria-hidden="true" decoding="async" src="/photos/${WALL}${tall ? '-p' : (innerWidth < 900 && (devicePixelRatio || 1) < 1.5 ? '-sm' : '')}.webp"><div class="jl-shade" aria-hidden="true"></div>
    <div class="jl-card"><div class="jl-reel" aria-hidden="true"><video muted playsinline preload="auto" disablepictureinpicture></video></div><div class="jl-bar" aria-hidden="true"><i></i></div></div>`;
  const wp = el.querySelector('.jl-wp'); const showWp = () => wp.classList.add('on'); if (wp.complete) requestAnimationFrame(showWp); else wp.addEventListener('load', showWp);
  document.body.appendChild(el);
  document.documentElement.classList.add('jl-on');
  const reel = el.querySelector('.jl-reel'); const v = el.querySelector('video'); const bar = el.querySelector('.jl-bar i');
  v.muted = true;

  let done; const revealed = new Promise(r => { done = r; });
  let closed = false;
  const close = (fast = false) => {
    if (closed) return; closed = true;
    document.documentElement.classList.remove('jl-on');
    const finish = () => { v.pause(); el.remove(); style.remove(); done(); };
    if (fast) { el.classList.add('out'); setTimeout(finish, 600); return; }
    el.classList.add('glass');                                   // page appears behind frosted glass
    setTimeout(() => el.classList.add('out'), 650);               // glass clears
    setTimeout(finish, 1700);
  };

  let list = [], i = 0;
  const load = () => { const id = list[i]; v.poster = `/media/${id}.jpg`; v.src = `/media/${id}.mp4`; if (!reduced) v.play().catch(() => {}); };
  v.addEventListener('ended', () => {
    if (list.length < 2) return;
    reel.classList.add('swap');
    setTimeout(() => { i = (i + 1) % list.length; load(); reel.classList.remove('swap'); }, 300);
  });

  const start = rc => {
    const c = introFor(rc, screen);
    const enabled = ((rc && rc.videos) || DEFAULT_CONTENT.logo_reel.videos).filter(x => x.enabled !== false && LOGO_VIDEOS[x.id]).map(x => x.id);
    list = c.clip === 'all' ? enabled : [c.clip];
    if (!c.on || !list.length) { close(true); return; }
    v.loop = list.length === 1;
    load();
    const secs = reduced ? 1.5 : c.seconds;
    bar.style.animationDuration = secs + 's'; bar.classList.add('run');
    setTimeout(() => close(), secs * 1000);
  };

  // Use the owner's latest settings; fall back to the last ones seen on this device, then the defaults.
  let started = false;
  const go = rc => { if (!started) { started = true; start(rc); } };
  // Settings seen on this device start at once (the fresh copy is saved for next time); a first visit waits briefly for them.
  const cached = readCache();
  if (cached) go(cached); else setTimeout(() => go(DEFAULT_CONTENT.logo_reel), 900);
  if (configured) supabase.from('site_content').select('value').eq('key', 'logo_reel').maybeSingle()
    .then(({ data }) => { const rc = data ? data.value : DEFAULT_CONTENT.logo_reel; writeCache(rc); go(rc); }, () => go(readCache() || DEFAULT_CONTENT.logo_reel));
  else go(DEFAULT_CONTENT.logo_reel);
  return revealed;
}
