// JARIN logo in motion, drawn as crisp vector (no video): the two-tone barbell mark and the JARIN lettering,
// tinted copper with a soft glow. Built from the owner's chosen motions:
//   Doors Open (the logo is revealed as two panels part), Iron Lock (the halves slide in and lock),
//   Copper Sweep (one band of light crosses the mark), Rep Pulse (the mark lifts once and a ring goes out).
// Used by the intro screen and both sign-in cards. Shared by the website and the Employee Dashboard; keep copies in sync.
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = 'cubic-bezier(.2,.75,.25,1)';
let uid = 0;

const UPPER = '<path d="M190 245h18v53h-2a16 16 0 0 1-16-16z"/><path d="M245 185h17v172a17 17 0 0 1-17-17z"/><path d="M298 170h18v202a18 18 0 0 1-18-18z"/><rect x="316" y="262" width="250" height="18"/>';
const LOWER = '<rect x="255" y="468" width="250" height="18"/><path d="M505 375h16v202a16 16 0 0 1-16 16z"/><path d="M558 390h17v155a17 17 0 0 1-17 17z"/><path d="M612 450h3a14 14 0 0 1 14 14v39h-17z"/>';

const CSS = `.jm{position:relative;display:grid;justify-items:center;text-align:center;padding:10px 8px 6px;isolation:isolate}
.jm svg{width:clamp(96px,30%,150px);height:auto;display:block;overflow:visible;filter:drop-shadow(0 0 22px rgba(223,150,103,.28))}
.jm-u{color:#F3DCC6}.jm-l{color:#DF9667}
.jm-word{display:grid;justify-items:center;margin-top:10px}
.jm-word b{font:800 clamp(34px,10vw,54px)/1 Outfit,"Segoe UI",system-ui,sans-serif;letter-spacing:.16em;padding-left:.16em;color:#EFA877;text-shadow:0 0 24px rgba(223,150,103,.3)}
.jm-word small{font:600 11.5px/1 Inter,system-ui,sans-serif;letter-spacing:.42em;padding-left:.42em;margin-top:9px;color:#F4EBE2;opacity:.82}
.jm-ring{position:absolute;left:50%;top:36%;width:46%;aspect-ratio:1.3;border:1px solid rgba(239,168,119,.55);border-radius:50%;opacity:0;transform:translate(-50%,-50%);pointer-events:none}
.jm-door{position:absolute;inset:4% 16%;border-left:1px solid #EFA877;border-right:1px solid #EFA877;opacity:0;pointer-events:none}`;

function ensureCss() {
  if (document.getElementById('jm-css')) return;
  const s = document.createElement('style'); s.id = 'jm-css'; s.textContent = CSS; document.head.appendChild(s);
}

// A colour with one moving band of warm light in it (the Copper Sweep).
const grad = (id, c) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="-400" x2="-100" y1="0" y2="0"><stop offset="0" stop-color="${c}"/><stop offset=".35" stop-color="${c}"/><stop offset=".5" stop-color="#FFF4E4"/><stop offset=".65" stop-color="${c}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;

export function logoLockup() {
  const id = 'jm' + (++uid);
  return `<div class="jm" aria-hidden="true"><i class="jm-ring"></i><i class="jm-door"></i>
    <svg viewBox="180 160 460 440"><defs>${grad(id + 'u', '#F3DCC6')}${grad(id + 'l', '#DF9667')}</defs>
      <g class="jm-u" fill="url(#${id}u)">${UPPER}</g><g class="jm-l" fill="url(#${id}l)">${LOWER}</g></svg>
    <div class="jm-word"><b>JARIN</b><small>FITNESS STUDIO</small></div></div>`;
}

const anim = (el, frames, ms, delay = 0, extra = {}) => el.animate(frames, { duration: ms, delay, easing: ease, fill: 'both', ...extra });

// One pass of light across the mark (Copper Sweep).
function sweep(jm, ms = 1300) {
  const gs = jm.querySelectorAll('linearGradient'); if (!gs.length) return;
  const t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / ms); const x = -300 + p * 1100;
    gs.forEach(g => { g.setAttribute('x1', x); g.setAttribute('x2', x + 300); });
    if (p < 1 && jm.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const pulse = jm => {
  anim(jm.querySelector('svg'), [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-12px) scale(1.08)', offset: .45 }, { transform: 'translateY(0) scale(1)' }], 900, 0, { fill: 'none' });
  anim(jm.querySelector('.jm-ring'), [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.7)' }, { opacity: .6, transform: 'translate(-50%,-50%) scale(1)', offset: .35 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.6)' }], 760, 330, { fill: 'none' });
};

// host: an element to fill. mode 'intro' plays Doors Open → Iron Lock → Copper Sweep → Rep Pulse, then keeps sweeping and pulsing;
// mode 'card' plays Iron Lock then a gentle sweep every few seconds. Returns a stop function.
export function playLogo(host, mode = 'card') {
  ensureCss(); host.innerHTML = logoLockup();
  const jm = host.firstElementChild; const u = jm.querySelector('.jm-u'), l = jm.querySelector('.jm-l'), word = jm.querySelector('.jm-word');
  if (reduced()) return () => {};
  const timers = []; const later = (fn, ms) => timers.push(setTimeout(() => jm.isConnected && fn(), ms));
  let t = 0;
  if (mode === 'intro') {
    anim(jm, [{ clipPath: 'inset(0 50%)', opacity: .35 }, { clipPath: 'inset(0 0%)', opacity: 1 }], 1000, 80);
    anim(jm.querySelector('.jm-door'), [{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'scaleX(.34)', opacity: .7, offset: .24 }, { transform: 'scaleX(1)', opacity: 0 }], 1000, 80);
    t = 700;
  }
  anim(u, [{ transform: 'translateX(-56px)', opacity: 0 }, { transform: 'translateX(3px)', opacity: 1, offset: .79 }, { transform: 'translateX(0)', opacity: 1 }], 700, t);
  anim(l, [{ transform: 'translateX(56px)', opacity: 0 }, { transform: 'translateX(-3px)', opacity: 1, offset: .79 }, { transform: 'translateX(0)', opacity: 1 }], 700, t);
  anim(word, [{ opacity: 0, transform: 'translateY(10px)', letterSpacing: '.3em' }, { opacity: 1, transform: 'translateY(0)', letterSpacing: 'normal' }], 650, t + 380);
  if (mode === 'intro') {
    later(() => sweep(jm), t + 900);
    later(() => pulse(jm), t + 2300);
    const loop = () => { sweep(jm); later(() => pulse(jm), 1400); later(loop, 3200); };
    later(loop, t + 3600);
  } else {
    const loop = () => { sweep(jm, 1500); later(loop, 6000); };
    later(loop, t + 1100);
  }
  return () => timers.forEach(clearTimeout);
}
