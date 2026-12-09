// Weekly training overview: the body figure behind frosted, tinted tiles, with this week's numbers worked out
// from standard training formulas. The figure lights up as the week's plan gets done.
// Shared by the member portal (jarin-website) and the team dashboard (jarin-dashboard): keep fitcard.js and
// fitcard.css identical in both repos.
//
// Formulas
// - Week complete = sets ticked this week ÷ sets the plan sets for one week.
// - Training load ratio (acute:chronic workload ratio, Gabbett 2016) = load in the last 7 days ÷ average weekly
//   load over the 4 weeks before that. Load = sets × reps. 0.8 to 1.3 is the usual "sweet spot"; above 1.5 the
//   jump in work is linked with more injuries; below 0.8 the member is doing less than they are used to.
// - Energy = MET × body weight (kg) × hours (Compendium of Physical Activities). Strength work is MET 5,
//   cardio MET 7, stretching MET 2.5. Time per set is about 40 seconds of work plus the exercise's rest.
// - Consistency = training days this week ÷ the plan's days per week.
// - Muscles worked = sets ticked this week per muscle, from each exercise's name (the day's title when the name
//   says nothing). The figure reveals each worked muscle, brighter the more sets it got.
import './fitcard.css';

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addD = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const monday = s => { const d = new Date(s + 'T00:00:00'); return addD(s, -((d.getDay() + 6) % 7)); };
const int = (v, dflt) => { const n = parseInt(String(v ?? ''), 10); return n > 0 ? n : dflt; };
const setsOf = x => Math.min(int(x.s, 3), 12);
const repsOf = x => (/min|sec|s$/i.test(String(x.r || '')) ? 10 : Math.min(int(x.r, 10), 50));
const kindOf = x => { const t = `${x.n || ''} ${x.m || ''}`; return /treadmill|run|jog|walk|cycl|bike|rope|skipping|stair|elliptical|rower|cardio/i.test(t) ? 'cardio' : /stretch|mobility|yoga|foam/i.test(t) ? 'mobility' : 'strength'; };
const MET = { strength: 5, cardio: 7, mobility: 2.5 };
// Same rules as training.js in the member portal (kept here so the dashboard can use this file on its own).
const EX = [
  [/leg curl|romanian|\brdl\b|good morning|nordic/i, ['hamstrings', 'glutes']], [/hip thrust|glute|bridge|kickback.*(glute|cable)|abduct/i, ['glutes']],
  [/deadlift/i, ['hamstrings', 'glutes', 'back']], [/calf|calves/i, ['calves']], [/leg press|squat|lunge|step.?up|leg extension|wall sit|hack/i, ['quads', 'glutes']],
  [/burpee|thruster|clean|swing|jumping jack|mountain climber/i, ['quads', 'shoulders', 'core']], [/treadmill|run|jog|walk|cycl|bike|skipping|rope|stair|elliptical|rower/i, ['quads', 'calves']],
  [/bench|chest|push.?up|fly|flye|pec|dip/i, ['chest', 'triceps']], [/overhead|shoulder|military|lateral|front raise|rear delt|face pull|arnold|upright/i, ['shoulders']],
  [/pull.?up|chin.?up|pulldown|lat |row|pullover|shrug|back extension|hyperext/i, ['back', 'biceps']], [/tricep|pushdown|skull|close.?grip|kickback/i, ['triceps']],
  [/curl/i, ['biceps', 'forearms']], [/plank|crunch|sit.?up|leg raise|russian|\babs?\b|core|dead bug|bird dog|hollow|twist|v.?up/i, ['core']], [/farmer|carry|wrist|grip/i, ['forearms']],
];
const DAY = { chest: /chest|push|upper strength/i, shoulders: /shoulder|push|upper strength/i, triceps: /tricep|arms|push/i, biceps: /bicep|arms|pull/i, forearms: /forearm|grip/i,
  back: /back|lats|pull|upper strength/i, core: /core|abs/i, quads: /leg|quad|thigh|lower/i, hamstrings: /hamstring|leg|lower/i, glutes: /glute|leg|lower/i, calves: /calves|calf|leg/i };
const musclesOf = (x, day) => { for (const [re, l] of EX) if (re.test(x.n || '')) return l; const t = `${day.t || ''} ${day.f || ''}`;
  const l = Object.keys(DAY).filter(k => DAY[k].test(t)); return l.length && !/whole body|full body|hiit|conditioning|circuit|stamina/i.test(t) ? l : Object.keys(DAY); };
// Muscle colours on the figure (the studio's spectrum palette) and where each muscle's picture sits on each view,
// as left/top/width/height in % of the figure. Pictures are cut from the muscle layer by scratchpad tooling.
export const MUSCLE = { chest: ['Chest', '#3A8FD9'], shoulders: ['Shoulders', '#F2B544'], biceps: ['Biceps', '#F27A24'], triceps: ['Triceps', '#F27A24'], forearms: ['Forearms', '#E8452C'],
  back: ['Back', '#3FC1B4'], core: ['Core', '#3FC1B4'], quads: ['Quads', '#F27A24'], hamstrings: ['Hamstrings', '#F2B544'], glutes: ['Glutes', '#E8452C'], calves: ['Calves', '#8BD649'] };
// ChatGPT's anatomy clips (public/media/muscles): poster first, the video loads when a member opens it.
const CLIPS = { chest: [['01-chest', 'Chest', 'Pectoralis major']], shoulders: [['02-shoulders', 'Front and side', 'Front and side deltoids'], ['03-rear-shoulders', 'Rear', 'Posterior deltoids']],
  biceps: [['04-biceps', 'Biceps', 'Biceps brachii']], triceps: [['05-triceps', 'Triceps', 'Triceps brachii']], forearms: [['06-forearms', 'Forearms', 'Wrist flexors and extensors']],
  core: [['07-abs-obliques', 'Abs & obliques', 'Rectus abdominis and obliques']], back: [['08-upper-back-traps', 'Upper back', 'Trapezius and shoulder blades'], ['09-lats', 'Lats', 'Latissimus dorsi'], ['10-lower-back', 'Lower back', 'Erector spinae']],
  glutes: [['11-glutes', 'Glutes', 'Gluteus maximus']], quads: [['12-quads', 'Quads', 'Quadriceps femoris']], hamstrings: [['13-hamstrings', 'Hamstrings', 'Back of the thigh']], calves: [['14-calves', 'Calves', 'Gastrocnemius and soleus']] };
export const ART = {"male-front":{"chest":[35.81,17.01,28.65,12.93],"core":[36.2,28.12,27.86,16.67],"shoulders":[27.47,19.01,45.18,10.42],"biceps":[25.39,25.95,49.35,10.94],"forearms":[18.23,33.85,63.54,17.71],"quads":[33.98,59.12,32.55,12.15],"calves":[32.42,69.62,35.16,19.7]},"male-back":{"back":[35.16,17.01,29.82,25.35],"shoulders":[27.34,19.7,45.18,9.55],"triceps":[24.48,26.04,51.04,10.68],"forearms":[17.97,34.38,63.8,17.01],"hamstrings":[33.46,59.12,32.94,12.15],"calves":[32.03,69.53,35.68,19.79]},"female-front":{"core":[39.06,31.94,22.27,11.02],"shoulders":[30.08,17.01,39.97,11.2],"biceps":[28.12,23.44,43.88,12.76],"forearms":[20.44,33.07,57.81,16.84],"quads":[33.85,53.65,32.68,15.1],"calves":[33.85,67.19,32.68,22.14]},"female-back":{"back":[36.98,17.01,26.04,24.22],"shoulders":[30.47,19.36,39.06,8.85],"triceps":[27.73,25.26,44.53,10.76],"forearms":[20.57,33.33,58.72,16.06],"hamstrings":[33.72,54.08,32.81,15.19],"calves":[33.46,68.06,33.07,21.27]}};
const minutesOf = x => { const r = String(x.r || ''); const m = r.match(/(\d+)\s*min/i); if (m) return Number(m[1]) * Math.max(1, int(x.s, 1));
  const rest = int(String(x.rest || '').replace(/\D/g, ''), 90); return setsOf(x) * (40 + Math.min(rest, 240)) / 60; };

// All the week's numbers for one member. plans: every plan (need days); logs: this member's workout logs.
export function weekStats(plans, logs, { plan = null, today = iso(new Date()), kg = null } = {}) {
  const byId = new Map((plans || []).map(p => [p.id, p])); const ws = monday(today); const w = Number(kg) > 25 ? Number(kg) : null;
  const items = l => { const p = byId.get(l.plan_id); const day = p && p.days && p.days[l.day_no]; return day ? (l.items || []).map(i => day.x && day.x[i]).filter(Boolean) : []; };
  const load = (from, to) => (logs || []).filter(l => l.done_on >= from && l.done_on <= to).reduce((t, l) => t + items(l).reduce((s, x) => s + setsOf(x) * repsOf(x), 0), 0);
  const week = (logs || []).filter(l => l.done_on >= ws && l.done_on <= today && (l.items || []).length);
  let sets = 0, kcal = 0, min = 0; const mus = {};
  for (const l of week) { const p = byId.get(l.plan_id); const dy = (p && p.days && p.days[l.day_no]) || {};
    for (const x of items(l)) { sets += setsOf(x); const m = minutesOf(x); min += m; kcal += MET[kindOf(x)] * (w || 70) * m / 60;
      for (const k of musclesOf(x, dy)) mus[k] = (mus[k] || 0) + setsOf(x); } }
  let planned = 0; let perWeek = 0;
  if (plan && plan.days && plan.days.length) { perWeek = Number(plan.days_per_week) || plan.days.length;
    const all = plan.days.reduce((t, d) => t + (d.x || []).reduce((s, x) => s + setsOf(x), 0), 0); planned = Math.round(all * perWeek / plan.days.length); }
  const days = new Set(week.map(l => l.done_on)).size;
  const acute = load(addD(today, -6), today); const chronicTotal = load(addD(today, -34), addD(today, -7));
  const history = (logs || []).some(l => l.done_on <= addD(today, -21));
  const acwr = history && chronicTotal > 0 ? Math.round(acute / (chronicTotal / 4) * 100) / 100 : null;
  return { sets, planned, pct: planned ? Math.min(1, sets / planned) : 0, days, perWeek, kcal: Math.round(kcal), min: Math.round(min), kgKnown: !!w, acwr, acute, ws, today, planTitle: plan ? plan.title : '', mus };
}
const zone = r => r == null ? ['Building baseline', 'base'] : r < 0.8 ? ['Below usual', 'low'] : r <= 1.3 ? ['Sweet spot', 'ok'] : r <= 1.5 ? ['Ramping up fast', 'warn'] : ['Too big a jump', 'high'];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString('en-IN');
const day = s => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

// The statue figure, front and back, with each muscle worked this week revealed in its colour. Shows first the side
// that got more work; the member can turn it.
function figure(sex, mus) {
  const max = Math.max(1, ...Object.values(mus)); let order = 0;
  const face = side => { const v = `${sex}-${side}`; const a = ART[v];
    const parts = Object.keys(a).filter(k => mus[k] > 0).map(k => { const [x, y, w, h] = a[k];
      return `<img class="fx-m" src="/media/body/${v}-${k}.webp" alt="" decoding="async" draggable="false" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;--c:${MUSCLE[k][1]};--v:${(0.45 + 0.55 * mus[k] / max).toFixed(2)};--i:${order++}">`; }).join('');
    return `<div class="fx-face ${side}"><img class="fx-base" src="/media/body/${v}.webp" alt="" width="768" height="1152" decoding="async" draggable="false">${parts}</div>`; };
  const sum = side => Object.keys(ART[`${sex}-${side}`]).reduce((t, k) => t + (mus[k] || 0), 0);
  return { html: face('front') + face('back'), back: sum('back') > sum('front') };
}

// opts: id (stable per member), sex ('male' | 'female'), s (from weekStats), who ('you' for the member, a first name for staff).
export function fitCard({ id = 'fx', sex = 'male', s, who = 'you' } = {}) {
  const sx = sex === 'female' ? 'female' : 'male'; const pc = Math.round(s.pct * 100); const full = s.planned && pc >= 100;
  const [zl, zc] = zone(s.acwr); const you = who === 'you'; const mus = s.mus || {}; const fig = figure(sx, mus);
  const w = seen.get(String(id)); const back = w && w.side ? w.side === 'back' : fig.back;
  const worked = Object.keys(MUSCLE).filter(k => mus[k] > 0).sort((a, b) => mus[b] - mus[a]);
  const head = !s.planned ? (s.sets ? `${s.sets} sets done this week` : 'No plan yet') : full ? 'Week complete' : `${pc}% of this week's plan done`;
  const sub = !s.planned ? `${you ? 'Unlock' : 'Unlock for them'} a workout plan to set a weekly target.` : full ? `Every planned set is done${you ? '. Great work.' : ` for ${esc(who)}.`}` : `${s.sets} of ${s.planned} planned sets · ${s.days} of ${s.perWeek} training days`;
  const tile = (k, label, val, unit, note, formula, extra = '') => `<div class="fx-t ${extra}" data-k="${k}"><small>${label}</small><b>${val}${unit ? `<i>${unit}</i>` : ''}</b><span>${note}</span><code title="How it is worked out">${formula}</code></div>`;
  return `<div class="fx${full ? ' full' : ''}${back ? ' back' : ''}" data-fx="${esc(id)}" data-pct="${pc}" style="--p:${s.pct.toFixed(3)}">
    <div class="fx-fig" aria-hidden="true"><div class="fx-turn">${fig.html}</div></div>
    <button type="button" class="fx-flip" aria-label="Turn the figure">${back ? 'Show front' : 'Show back'}</button>
    <div class="fx-body">
      <small class="fx-wk">Week of ${day(s.ws)}${s.planTitle ? ` · ${esc(s.planTitle)}` : ''}</small>
      <h3>${full ? '<span class="fx-ok">✓</span>' : ''}${head}</h3><p>${sub}</p>
      ${s.planned ? `<div class="fx-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}" aria-label="Week complete"><i></i></div>` : ''}
      ${worked.length ? `<ul class="fx-mus" aria-label="Muscles worked this week">${worked.map(k => `<li style="--c:${MUSCLE[k][1]}"><button type="button" data-clip="${k}" aria-label="${MUSCLE[k][0]}, ${mus[k]} sets. Play the ${MUSCLE[k][0].toLowerCase()} clip">${MUSCLE[k][0]}<i>${mus[k]} sets</i><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3 2l5 3-5 3z"/></svg></button></li>`).join('')}</ul>` : `<p class="fx-none">Tick off a workout and the muscles it trains light up here.</p>`}
      <div class="fx-tiles">
        ${tile('done', 'Week complete', s.planned ? pc : '—', s.planned ? '%' : '', s.planned ? `${s.sets} of ${s.planned} sets` : 'needs a plan', 'sets done ÷ sets planned')}
        ${tile('acwr', 'Training load ratio', s.acwr == null ? '—' : s.acwr.toFixed(2), '', zl, 'last 7 days ÷ 4-week average', `z-${zc}`)}
        ${tile('kcal', 'Energy burned', fmt(s.kcal), 'kcal', `${s.min} min of training${s.kgKnown ? '' : ', at 70 kg'}`, 'MET × kg × hours')}
        ${tile('days', 'Consistency', s.days, s.perWeek ? `/${s.perWeek}` : ' days', s.perWeek ? (s.days >= s.perWeek ? 'Target days met' : `${s.perWeek - s.days} more day${s.perWeek - s.days === 1 ? '' : 's'} to go`) : 'this week', 'days trained ÷ plan days')}
      </div>
    </div></div>`;
}

// Call after the page HTML is replaced. Plays the light-up when a figure first appears (carrying on across
// redraws in its first seconds), then a light sweep only when the week's number moves.
const seen = new Map(); let io = null;
const start = el => { const w = seen.get(el.dataset.fx); if (!w || w.t0) return; w.t0 = performance.now(); el.classList.remove('pre'); el.style.setProperty('--p0', '0'); el.classList.add('enter'); count(el, 0, 0); };
export function afterFitCards(root = document) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!io && 'IntersectionObserver' in window) io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); start(e.target); } }), { threshold: 0.35 });
  for (const el of root.querySelectorAll('.fx[data-fx]')) {
    const id = el.dataset.fx; const btn = el.querySelector('.fx-flip');
    for (const b of el.querySelectorAll('[data-clip]')) b.onclick = () => openClip(b.dataset.clip, b);
    if (btn) btn.onclick = () => { const w = seen.get(id); const toBack = !el.classList.contains('back'); if (w) w.side = toBack ? 'back' : 'front';
      const swap = () => { el.classList.toggle('back', toBack); btn.textContent = toBack ? 'Show front' : 'Show back'; };
      if (still) return swap(); el.classList.remove('turn'); void el.offsetWidth; el.classList.add('turn'); setTimeout(swap, 280); }; const pc = Number(el.dataset.pct); const now = performance.now(); let w = seen.get(id);
    if (!w) { w = { pc, t0: still || !io ? now - 1e6 : 0 }; seen.set(id, w); }
    if (!w.t0) { w.pc = pc; el.classList.add('pre'); io.observe(el); continue; }
    const age = now - w.t0; const prev = w.pc; w.pc = pc;
    if (age < 2600) { el.style.setProperty('--t', `-${Math.round(age)}ms`); el.style.setProperty('--p0', '0'); el.classList.add('enter'); count(el, 0, age); continue; }
    if (pc !== prev) { el.style.setProperty('--p0', String(prev / 100)); el.classList.add(pc >= 100 && prev < 100 ? 'won' : 'bump'); count(el, prev, 0); }
  }
}
function count(el, from, age) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const b = el.querySelector('.fx-t[data-k="done"] b'); if (!b || !/^\d/.test(b.textContent)) return; const to = Number(el.dataset.pct); const t0 = performance.now() - age;
  const step = now => { const k = Math.min(1, (now - t0) / 1100); const e = 1 - (1 - k) ** 3; b.firstChild.textContent = String(Math.round(from + (to - from) * e)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// One shared player: the muscle's clip in a dialog, muted and inline so phones play it in place.
let dlg = null;
function openClip(k, from) {
  const list = CLIPS[k]; if (!list) return; const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!dlg) { dlg = document.createElement('dialog'); dlg.className = 'fx-clip'; document.body.appendChild(dlg);
    dlg.addEventListener('close', () => { const v = dlg.querySelector('video'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); } if (dlg._from) dlg._from.focus(); });
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); }
  const show = i => { const [f, t, d] = list[i]; const v = dlg.querySelector('video');
    v.poster = `/media/muscles/${f}.webp`; v.src = `/media/muscles/${f}.mp4`; dlg.querySelector('.fx-cd').textContent = d;
    dlg.querySelectorAll('[data-i]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === i)));
    if (!still) v.play().catch(() => {}); };
  dlg.style.setProperty('--c', MUSCLE[k][1]); dlg._from = from;
  dlg.innerHTML = `<div class="fx-ch"><div><b>${MUSCLE[k][0]}</b><span class="fx-cd"></span></div><button type="button" class="fx-cx" aria-label="Close">✕</button></div>
    ${list.length > 1 ? `<div class="fx-ct" role="group" aria-label="View">${list.map((c, i) => `<button type="button" data-i="${i}">${c[1]}</button>`).join('')}</div>` : ''}
    <video playsinline muted controls preload="none" width="540" height="960"></video>`;
  dlg.querySelector('.fx-cx').onclick = () => dlg.close();
  dlg.querySelectorAll('[data-i]').forEach(b => b.onclick = () => show(Number(b.dataset.i)));
  dlg.showModal(); show(0);
}
