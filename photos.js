// Gym photo backdrop: the owner's studio photos fill the background and play like a short film
// (Employee Dashboard → Photos & logo). Each shot gets its own slow camera move (push in, pull back,
// pan, tilt) and dissolves into the next. Only transform and opacity animate, so phones stay smooth. Pages can also jump to a photo with a
// transition of their own: 'blur' (website and dashboard dock) or 'circle' (Member portal and the
// dashboard menu), which opens the new photo from where the person tapped.
// Screens people sit on all day (the Employee Dashboard) pass still: true: photos dissolve but hold still.
// Shared by the website, the Member portal and the Employee Dashboard. Keep copies in sync.
import { photoReel, PORTRAIT_PHOTOS } from './content.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = 'cubic-bezier(.16,1,.3,1)';
const CSS = `.bd{position:fixed;inset:0;z-index:-3;overflow:hidden;background:#0B0908;pointer-events:none}
.bd img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;will-change:transform,opacity}
.bd img.on{opacity:1}
.bd img.kb{animation:var(--bd-move,bd-push) var(--bd-s,8s) cubic-bezier(.33,0,.67,1) both}
@keyframes bd-push{from{transform:scale(1.04)}to{transform:scale(1.17)}}
@keyframes bd-pull{from{transform:scale(1.18)}to{transform:scale(1.05)}}
@keyframes bd-panl{from{transform:scale(1.13) translate3d(3%,0,0)}to{transform:scale(1.13) translate3d(-3%,0,0)}}
@keyframes bd-panr{from{transform:scale(1.13) translate3d(-3%,0,0)}to{transform:scale(1.13) translate3d(3%,0,0)}}
@keyframes bd-hold{from{transform:scale(1.01)}to{transform:scale(1.05)}}
@keyframes bd-rise{from{transform:scale(1.14) translate3d(0,3%,0)}to{transform:scale(1.14) translate3d(0,-2.5%,0)}}
.bd::after{content:"";position:absolute;inset:0;z-index:3;background:var(--bd-scrim,linear-gradient(90deg,rgba(11,9,8,.82),rgba(11,9,8,.5) 60%,rgba(11,9,8,.38)),linear-gradient(0deg,rgba(11,9,8,.7),transparent 45%))}
@media (orientation:portrait){.bd img[data-v=""],.bd img[data-v="-sm"]{object-position:var(--bd-x,50%) 50%}
  .bd img[data-id=exterior-blue]{--bd-x:52%}.bd img[data-id=floor]{--bd-x:58%}.bd img[data-id=strength]{--bd-x:50%}.bd img[data-id=barbell]{--bd-x:40%}.bd img[data-id=dumbbells]{--bd-x:62%}.bd img[data-id=cardio]{--bd-x:35%}.bd img[data-id=machines]{--bd-x:45%}.bd img[data-id=reception]{--bd-x:70%}}
@media (prefers-reduced-motion: reduce){.bd img.kb{animation:none}}
.bd.still img.kb{animation:none}`;

export function createBackdrop(site, { scrim, still = false } = {}) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const el = document.createElement('div'); el.className = 'bd'; el.setAttribute('aria-hidden', 'true');
  if (scrim) el.style.setProperty('--bd-scrim', scrim);
  if (still) el.classList.add('still');
  el.innerHTML = '<img alt="" decoding="async"><img alt="" decoding="async">';
  document.body.prepend(el);
  const [a, b] = el.querySelectorAll('img');
  let front = a, back = b, list = [], all = [], subset = null, cur = null, timer = 0, secs = 6, on = true, shot = 0;
  const MOVES = ['bd-push', 'bd-panl', 'bd-rise', 'bd-pull', 'bd-panr'];
  // Hero shots (the building with its sign) stay on screen longer, with a slow, slight zoom so the whole building stays in view.
  const HERO = { 'exterior-dusk': 2 };
  const hold = id => HERO[id] || 1;
  // Phones held upright get the tall version where one exists; sharp screens get full-size photos,
  // and only small, low-resolution screens get the light 800px versions.
  const variant = id => (innerHeight > innerWidth * 1.15 && PORTRAIT_PHOTOS.includes(id)) ? '-p' : (innerWidth < 900 && (devicePixelRatio || 1) < 1.5 ? '-sm' : '');
  const src = id => `/photos/${id}${variant(id)}.webp`;
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (cur && front.dataset.id === cur && front.dataset.v !== variant(cur)) { front.src = src(cur); front.dataset.v = variant(cur); } }, 250); });

  async function show(id, { mode = 'fade', x, y } = {}) {
    if (!id || id === cur || !on) return;
    cur = id; const img = back;
    img.src = src(id); img.dataset.id = id; img.dataset.v = variant(id);
    try { await img.decode(); } catch { /* still show it */ }
    if (cur !== id) return;                                 // a newer request won
    img.getAnimations().forEach(an => an.cancel());
    img.style.setProperty('--bd-move', HERO[id] ? 'bd-hold' : MOVES[shot++ % MOVES.length]);   // a different camera move each shot
    img.style.setProperty('--bd-s', (secs * hold(id) + 2) + 's');
    img.classList.remove('kb'); void img.offsetWidth; img.classList.add('on', 'kb');
    img.style.zIndex = 2; front.style.zIndex = 1;
    const old = front; front = img; back = old;
    if (!reduced) {
      if (mode === 'blur') img.animate([{ opacity: 0, filter: 'blur(26px) brightness(.45)' }, { opacity: 1, filter: 'blur(0) brightness(1)' }], { duration: 1300, easing: ease });
      else if (mode === 'circle') { const cx = x ?? innerWidth - 52, cy = y ?? innerHeight - 52; img.animate([{ clipPath: `circle(0px at ${cx}px ${cy}px)` }, { clipPath: `circle(${Math.hypot(innerWidth, innerHeight)}px at ${cx}px ${cy}px)` }], { duration: 1100, easing: ease }); }
      else img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1600, easing: 'ease-in-out' });
    }
    setTimeout(() => { if (old !== front) old.classList.remove('on', 'kb'); }, mode === 'fade' ? 1700 : 1350);
    schedule();
  }
  // The reel only runs while it can be seen: not in a background tab, and not behind the signed-in member app
  // (which hides it), so it never downloads photos nobody is looking at. It picks up again once it shows.
  const visible = () => !document.hidden && el.getClientRects().length > 0;
  function schedule() { clearTimeout(timer); timer = 0; if (list.length > 1 && on && visible()) timer = setTimeout(() => next(), secs * hold(cur) * 1000); }
  function next(opts) { if (!list.length) return; if (!visible()) { timer = 0; return; } const i = list.indexOf(cur); show(list[(i + 1) % list.length], opts); }
  new MutationObserver(() => { if (!timer && visible()) schedule(); }).observe(document.body, { attributes: true, attributeFilter: ['class', 'hidden'] });
  function setConfig(content) {
    const r = photoReel(content); secs = r.seconds; el.style.setProperty('--bd-s', (secs + 2) + 's');
    all = r.photos.filter(p => p.enabled !== false).map(p => p.id);
    list = pick();
    on = r.sites[site] !== false && list.length > 0;
    el.hidden = !on; document.documentElement.classList.toggle('has-bd', on);
    if (!on) { clearTimeout(timer); return; }
    if (!cur || !list.includes(cur)) { cur = null; show(list[0]); } else schedule();
  }
  // A page can keep the rotation to its own photos. If the owner switched all of them off,
  // the page falls back to the full set so it never goes blank.
  function pick() { const own = subset ? subset.filter(id => all.includes(id)) : []; return own.length ? own : all; }
  function useSet(ids, opts) { subset = ids; list = pick(); if (!on || !list.length) return; if (list.includes(cur)) { schedule(); return; } show(list[0], opts); }
  // Jump to a page's own photo (or the next one, if the owner switched that photo off).
  const go = (id, opts) => { if (list.includes(id)) show(id, opts); else next(opts); };
  document.addEventListener('visibilitychange', schedule);
  return { setConfig, show, next, go, useSet, get enabled() { return on; } };
}
