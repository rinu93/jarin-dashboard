import './styles.css';
import { playLogo } from './logomotion.js';
import { WEBSITE_URL } from './config.js';
import { logoUrl, BRAND, LOCKUP, TAGLINE, MARK } from './brand.js';
import { supabase, configured } from './supabase.js';
import { DEFAULT_CONTENT, contentFromRows, WORKOUT_LEVELS, OFFER_KINDS, LOGO_VIDEOS, WEEK, INTRO_SCREENS, introFor, GYM_PHOTOS, PHOTO_SITES, photoReel, PAGE_PHOTOS, PAGE_NAMES } from './content.js';
import { mountReel } from './reel.js';
import { fitCard, weekStats, afterFitCards } from './fitcard.js';
import { showLoader } from './loader.js';
import { createBackdrop } from './photos.js';
const HOME = location.origin;
import { invoiceData, invoiceHtml, INVOICE_CSS, welcomeText, welcomeSubject, printInvoice } from './invoice.js';
import {
  esc, parse, today, nowTime, addDays, addMonths, diffDays, mKey, curMonth, shiftMonth,
  fmtDate, fmtShort, fmtMonth, fmtMonthS, barChart, pairChart, lineChart, dualChart, donut, gauge, heatmap, funnel, toCsv, download,
} from './lib.js';

/* ======================================================================
   Constants
   ====================================================================== */
const STAFF_ROLES = ['owner', 'manager', 'trainer', 'receptionist'];
const ROLE_LABEL = { owner: 'Owner / Admin', manager: 'Manager', trainer: 'Trainer', receptionist: 'Receptionist', member: 'Member', pending: 'Waiting for approval', expired: 'Access expired' };
const ALL = STAFF_ROLES, MGR = ['owner', 'manager'], OWN = ['owner'];
// [key, label, roles allowed]
const VIEWS = [
  ['overview', 'Dashboard', ALL],
  ['approvals', 'Approvals', OWN],
  ['me', 'My Work', ['manager', 'trainer', 'receptionist']],
  ['clients', 'My Clients', ALL],
  ['workouts', 'Workout plans', ALL],
  ['members', 'Members', ALL],
  ['attendance', 'Check-ins', ALL],
  ['renewals', 'Renewals', ALL],
  ['enquiries', 'Enquiries', ['owner', 'manager', 'receptionist']],
  ['hiring', 'Hiring', MGR],
  ['offers', 'Offers', ['owner', 'manager', 'receptionist']],
  ['finance', 'Income & Expenses', OWN],
  ['build', 'Building loan', OWN],
  ['payroll', 'Payroll', OWN],
  ['staff', 'Team', MGR],
  ['targets', 'Targets', MGR],
  ['equipment', 'Equipment', ALL],
  ['team', 'Logins & Access', OWN],
  ['content', 'Website content', MGR],
  ['themes', 'Photos & logo', MGR],
  ['recovery', 'Owner recovery', ['manager']],
  ['backup', 'Backup & restore', OWN],
];
const PLANS = { 'Monthly': 1, 'Quarterly': 3, 'Half-yearly': 6, 'Annual': 12 };
// Employee records are for employees only; the owner has a separate owner profile.
const JOB_TITLES = ['Manager', 'Trainer', 'Receptionist', 'Housekeeping', 'Other'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EQ_CATS = ['Cardio', 'Strength machine', 'Functional', 'Benches & racks', 'Free weights', 'Accessories', 'Other'];
const EQ_MUSCLES = [['all', 'All'], ['Legs', /quad|hamstring|glute|calves|calf|legs/i], ['Chest', /chest/i], ['Back', /back|lats/i], ['Shoulders', /shoulder/i], ['Arms', /biceps|triceps|forearm|arms|grip/i], ['Core', /core|abs\b|oblique/i], ['Cardio', /heart and lungs/i], ['Full body', /full body/i]];
const EQ_STATES = ['Working', 'Under repair', 'Out of order'];
const GOALS = ['Weight loss', 'Muscle gain', 'General fitness', 'Strength', 'Endurance', 'Flexibility & mobility', 'Rehab / injury recovery', 'Sports performance', 'Other'];
const SOURCES = ['Walk-in', 'Referral', 'Instagram', 'Facebook', 'Google search', 'Google Maps', 'WhatsApp', 'Website', 'Flyer / banner', 'Corporate tie-up', 'Returning member', 'Other'];
const PAY_MODES = ['UPI', 'Cash', 'Card', 'Bank transfer', 'Cheque'];
const EXPENSE_CATS = ['Electricity (current bill)', 'Rent', 'Water', 'Internet & phone', 'Equipment purchase', 'Equipment maintenance', 'Cleaning & supplies', 'Marketing', 'Staff welfare', 'Taxes & fees', 'Software & subscriptions', 'Other'];
const ENQ_STATUS = ['New', 'Contacted', 'Trial booked', 'Joined', 'Not interested'];
const AUD = { public: 'Website only', members: 'Members only', both: 'Website + members' };
const FIELD_LABELS = { name: 'Name', phone: 'Phone', email: 'Email', height_cm: 'Height', weight_kg: 'Weight', goal: 'Goal', source: 'Source', referred_by: 'Referred by', offer: 'Offer', plan: 'Plan', fee: 'Fee', join_date: 'Start date', expiry_date: 'Expiry date', trainer_id: 'Trainer', frozen: 'Frozen', notes: 'Notes', brought_by: 'Brought in by' };
// form key -> db column. Personal fields need the owner's approval when changed by anyone else.
const PERSONAL = { name: 'name', phone: 'phone', email: 'email', heightCm: 'height_cm', goal: 'goal', source: 'source', referredBy: 'referred_by', joinDate: 'join_date', notes: 'notes', broughtBy: 'brought_by' };
const DIRECT = { weightKg: 'weight_kg', trainerId: 'trainer_id', plan: 'plan', fee: 'fee', expiryDate: 'expiry_date', frozen: 'frozen', offer: 'offer' };
const DEFAULT_SETTINGS = { gymName: BRAND, currency: '₹', memberPrefix: 'JFS-M', employeePrefix: 'JFS-E', ownerPrefix: 'JFS-O', registrationFee: 500, paidLeaves: 2, offerWindow: 30, reminder: 'Hi {name}, your {plan} membership at {gym} {when} on {date}. Renew at the front desk to keep training without a break!' };

const S = { members: {}, attendance: {}, staff: {}, pay: {}, staffAtt: [], staffTargets: [], payroll: [], targets: {}, equipment: {}, offers: [], memberOffers: [], enquiries: [], expenses: [], requests: [], invitations: [], profiles: [], content: contentFromRows([]), recovery: { set: false }, recoveryLog: [], settings: { ...DEFAULT_SETTINGS } };
const ui = { hireTab: 'pipeline', hireJob: 'all', hireQ: '', talentSeg: 'all', candId: null, msgCtx: null, jobAll: {}, enqSource: 'all', restore: null, as: '', meMonth: null, clientSeg: 'all', enqFilter: 'open', memberId: null, history: null, historyFor: null, q: '', memberFilter: 'all', attDate: null, attQ: '', renewSeg: 'due7', payMonth: null, finMonth: null, tMonth: null, staffMonth: null, eqFilter: 'all', staffView: null };
let session = null, me = null, view = 'overview', loading = true, recovery = false;

const $ = s => document.querySelector(s);
const root = $('#root');

/* ======================================================================
   Who am I / permissions
   ====================================================================== */
const roleOf = p => (p && p.access_until && p.access_until < today() && p.role !== 'owner') ? 'expired' : (p ? p.role : 'none');
const myRole = () => roleOf(me);
const isOwner = () => myRole() === 'owner';
const isManager = () => ['owner', 'manager'].includes(myRole());
const canOffer = () => ['owner', 'manager', 'trainer'].includes(myRole());
const allowed = k => { const v = VIEWS.find(x => x[0] === k); return v ? v[2].includes(myRole()) : true; };
const myStaff = () => { const e = Object.entries(S.staff).find(([, v]) => v.profileId === me.id); return e ? { id: e[0], ...e[1] } : null; };
// The "context" a dashboard is drawn for: yourself, or (owner only) any employee.
function ctx() {
  if (isOwner() && ui.as && S.staff[ui.as]) {
    const st = S.staff[ui.as]; const p = S.profiles.find(x => x.id === st.profileId);
    return { self: false, staffId: ui.as, profileId: st.profileId, name: st.name, role: p ? roleOf(p) : titleRole(st.title), title: st.title, code: st.code };
  }
  const st = myStaff();
  return { self: true, staffId: st ? st.id : null, profileId: me.id, name: me.full_name || me.email, role: myRole(), title: st ? st.title : ROLE_LABEL[myRole()], code: st ? st.code : '' };
}
const titleRole = t => ({ 'Owner / Admin': 'owner', Manager: 'manager', Trainer: 'trainer', Receptionist: 'receptionist' }[t] || 'receptionist');

/* ======================================================================
   Formatting & derived data
   ====================================================================== */
const money = n => { const v = Math.round(Number(n || 0)); return (v < 0 ? '−' : '') + (S.settings.currency || '') + Math.abs(v).toLocaleString('en-IN'); };
const moneyK = n => {
  n = Number(n || 0); const c = S.settings.currency || ''; const neg = n < 0; n = Math.abs(n);
  const t = (v, u) => (neg ? '−' : '') + c + (v >= 100 ? Math.round(v) : Number(v.toFixed(1))) + u;
  if (c === '₹') { if (n >= 1e7) return t(n / 1e7, 'Cr'); if (n >= 1e5) return t(n / 1e5, 'L'); } else if (n >= 1e6) return t(n / 1e6, 'M');
  return n >= 1000 ? t(n / 1000, 'k') : (neg ? '−' : '') + c + Math.round(n);
};
const list = col => Object.entries(S[col]).map(([id, v]) => ({ id, ...v }));
const staffName = id => (id && S.staff[id] ? S.staff[id].name : '');
const personName = profileId => { if (!profileId) return ''; const st = Object.values(S.staff).find(s => s.profileId === profileId); if (st) return st.name; const p = S.profiles.find(x => x.id === profileId); return p ? (p.full_name || p.email) : (profileId === me.id ? (me.full_name || 'You') : 'Staff member'); };
const t5 = x => x ? String(x).slice(0, 5) : '—';

function bmi(m) { const h = Number(m.heightCm), w = Number(m.weightKg); if (!h || !w) return null; const v = w / ((h / 100) ** 2); const c = v < 18.5 ? ['Underweight', 'warn'] : v < 25 ? ['Healthy', 'good'] : v < 30 ? ['Overweight', 'warn'] : ['Obese', 'bad']; return { v: Math.round(v * 10) / 10, label: c[0], cls: c[1] }; }
const memberHay = m => [m.code, m.name, m.phone, m.email, m.plan, staffName(m.trainerId), m.goal, m.source].join(' ').toLowerCase();
function memberState(m) {
  const left = m.expiryDate ? diffDays(m.expiryDate, today()) : -9999;
  if (m.frozen) return { key: 'frozen', label: 'Frozen', cls: 'neutral', left };
  if (!m.expiryDate) return { key: 'new', label: 'No plan yet', cls: 'neutral', left };
  if (left < 0) return { key: 'expired', label: `Expired ${-left}d ago`, cls: 'bad', left };
  if (left <= 7) return { key: 'due', label: left === 0 ? 'Expires today' : `${left}d left`, cls: 'warn', left };
  if (left <= 30) return { key: 'soon', label: `${left}d left`, cls: 'neutral', left };
  return { key: 'active', label: 'Active', cls: 'good', left };
}
const isActive = m => !m.frozen && m.expiryDate && diffDays(m.expiryDate, today()) >= 0;
const members = () => list('members').sort((a, b) => a.name.localeCompare(b.name));
const activeMembers = () => members().filter(isActive);
const inOfferWindow = m => m.expiryDate && diffDays(m.expiryDate, today()) <= Number(S.settings.offerWindow || 30);
const offersFor = id => S.memberOffers.filter(o => o.member_id === id && o.status === 'active' && (!o.valid_until || o.valid_until >= today()));
function payments(month) { const out = []; for (const m of members()) for (const p of m.payments) if (!month || mKey(p.date) === month) out.push({ ...p, member: m.name, memberId: m.id }); return out; }
const checkins = date => (S.attendance[date]?.checkins) || [];
function monthCheckins(month) { let n = 0; for (const [d, v] of Object.entries(S.attendance)) if (mKey(d) === month) n += v.checkins.length; return n; }
function achieved(month) { const ps = payments(month); return { newMembers: ps.filter(p => p.type === 'new').length, renewals: ps.filter(p => p.type === 'renewal').length, revenue: ps.reduce((s, p) => s + Number(p.amount || 0), 0), checkins: monthCheckins(month) }; }
function personalAchieved(profileId, month) { const ps = payments(month).filter(p => p.by && p.by === profileId); return { newMembers: ps.filter(p => p.type === 'new').length, renewals: ps.filter(p => p.type === 'renewal').length, revenue: ps.reduce((s, p) => s + Number(p.amount || 0), 0) }; }
const lastVisit = id => { let d = ''; for (const [day, v] of Object.entries(S.attendance)) if (day > d && v.checkins.some(c => c.id === id)) d = day; return d; };
const nextService = e => { if (!e.intervalDays) return null; const from = e.lastService || e.purchaseDate; return from ? addDays(from, Number(e.intervalDays)) : null; };
function eqState(e) {
  if (e.status === 'Out of order') return { label: 'Out of order', cls: 'bad' };
  if (e.status === 'Under repair') return { label: 'Under repair', cls: 'warn' };
  if (!e.intervalDays) return { label: 'Working', cls: 'good' };
  const n = nextService(e); if (!n) return { label: 'Add purchase date', cls: 'neutral' };
  const d = diffDays(n, today());
  if (d < 0) return { label: `Service overdue ${-d}d`, cls: 'bad' };
  if (d <= 14) return { label: d === 0 ? 'Service due today' : `Service in ${d}d`, cls: 'warn' };
  return { label: 'Serviced', cls: 'good' };
}
function renewalBuckets(pool = members()) {
  const t = today(), o = { expired: [], due7: [], due30: [] };
  for (const m of pool) { if (m.frozen || !m.expiryDate) continue; const d = diffDays(m.expiryDate, t); if (d < 0 && d >= -60) o.expired.push(m); else if (d >= 0 && d <= 7) o.due7.push(m); else if (d > 7 && d <= 30) o.due30.push(m); }
  for (const k in o) o[k].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  return o;
}
function reminderText(m) {
  const s = memberState(m); const o = offersFor(m.id)[0];
  let t = (S.settings.reminder || DEFAULT_SETTINGS.reminder).replace(/\{name\}/g, m.name.split(' ')[0]).replace(/\{plan\}/g, m.plan || '').replace(/\{gym\}/g, S.settings.gymName || BRAND).replace(/\{date\}/g, fmtDate(m.expiryDate)).replace(/\{when\}/g, s.left < 0 ? 'expired' : 'expires');
  if (o) t += ` Special renewal offer for you: ${o.title}${o.details ? ' (' + o.details + ')' : ''}${o.valid_until ? ', valid till ' + fmtDate(o.valid_until) : ''}.`;
  return t;
}
const waLink = (phone, text) => { let ph = String(phone || '').replace(/\D/g, ''); if (ph.length === 10) ph = '91' + ph; return ph ? `https://wa.me/${ph}?text=${encodeURIComponent(text)}` : ''; };
const myClients = c => members().filter(m => (c.profileId && m.broughtBy === c.profileId) || (c.staffId && m.trainerId === c.staffId));

/* ---------------- payroll ---------------- */
const targetFor = (staffId, month) => S.staffTargets.find(t => t.staff_id === staffId && t.month === month) || {};
function payrollFor(staffId, month) {
  const st = S.staff[staffId]; const salary = Number(S.pay[staffId] || 0);
  const [y, mo] = month.split('-').map(Number); const dim = new Date(y, mo, 0).getDate();
  const td = today(); const join = st.joinDate || '';
  const rec = {}; for (const a of S.staffAtt) if (a.staff_id === staffId && mKey(a.work_date) === month) rec[a.work_date] = a;
  let fullDays = 0, eligible = 0, elapsed = 0, present = 0; const days = [];
  for (let d = 1; d <= dim; d++) {
    const iso = `${month}-${String(d).padStart(2, '0')}`;
    const off = st.weeklyOff && WEEKDAYS[parse(iso).getDay()] === st.weeklyOff;
    if (off) { days.push({ iso, kind: 'off' }); continue; }
    fullDays++;
    if (join && iso < join) { days.push({ iso, kind: 'before' }); continue; }
    eligible++;
    const r = rec[iso]; const val = r ? (r.status === 'leave' ? 0 : r.status === 'half' ? 0.5 : (r.clock_in || r.status === 'present') ? 1 : 0) : 0;
    if (iso < td || (iso === td && val > 0)) { elapsed++; present += val; days.push({ iso, kind: val === 1 ? 'present' : val === 0.5 ? 'half' : 'absent', r }); }
    else days.push({ iso, kind: 'future' });
  }
  const absent = Math.max(0, elapsed - present);
  const allowance = Number(S.settings.paidLeaves ?? 2);
  const paidLeave = Math.min(absent, allowance); const lop = Math.max(0, absent - paidLeave);
  // mark which absent days are covered by paid leave (first ones)
  let cover = paidLeave; for (const d of days) { if (d.kind === 'absent' && cover >= 1) { d.kind = 'paidleave'; cover -= 1; } else if (d.kind === 'half' && cover >= 0.5) { cover -= 0.5; } }
  const base = fullDays ? Math.round(salary * eligible / fullDays) : 0;
  const perDay = fullDays ? salary / fullDays : 0;
  const lopAmt = Math.round(lop * perDay);
  const tg = targetFor(staffId, month);
  const ach = st.profileId ? personalAchieved(st.profileId, month) : { newMembers: 0, renewals: 0, revenue: 0 };
  const checks = [['new_members', 'newMembers'], ['renewals', 'renewals'], ['revenue', 'revenue']].filter(([k]) => Number(tg[k]) > 0);
  const met = checks.length > 0 && checks.every(([k, a]) => ach[a] >= Number(tg[k]));
  const potential = Number(tg.incentive_amount || 0); const incentive = met ? potential : 0;
  const saved = S.payroll.find(p => p.staff_id === staffId && p.month === month) || null;
  return { st, salary, base, fullDays, eligible, elapsed, present, absent, allowance, paidLeave, leaveLeft: Math.max(0, allowance - paidLeave), lop, perDay, lopAmt, tg, ach, met, checks, potential, incentive, net: Math.max(0, base - lopAmt + incentive), saved, days, remaining: eligible - elapsed, future: month > curMonth() };
}

/* ======================================================================
   Data loading
   ====================================================================== */
function friendly(error) {
  const msg = (error && (error.message || error.error_description)) || String(error);
  if (/candidates_phone_key/.test(msg)) return 'An applicant with this phone number is already in the talent database. Search for them under Hiring → Talent database.';
  if (/OWNER_NOT_EMPLOYEE/.test(msg)) return 'The owner has a separate owner profile and can’t be linked to an employee record.';
  if (/OWNER_APPROVAL_REQUIRED/.test(msg)) return 'Personal details need the owner’s approval. Your change was not saved.';
  if (/row-level security|permission denied/i.test(msg)) return 'Your login doesn’t have permission for this. Ask the owner if you need access.';
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Could not reach the server. Check your internet connection and try again.';
  if (/rate limit|too many/i.test(msg)) return 'Too many emails sent recently (Supabase limit). Wait an hour, or set up your own email service (see README).';
  return msg;
}
async function q(promise) { const { data, error } = await promise; if (error) throw error; return data; }

async function loadAll() {
  const since = addDays(today(), -400);
  const [mem, pay, att, eq, logs, tg, st, staff, spay, satt, stg, prl, offers, moff, enq, exp, req, inv, prof, content, recStatus, recLog, wplans, wlogs, eqCosts, svcCosts] = await Promise.all([
    q(supabase.from('members').select('*')),
    q(supabase.from('payments').select('*')),
    q(supabase.from('attendance').select('id,member_id,visit_date,visit_time').gte('visit_date', since).limit(100000)),
    q(supabase.from('equipment').select('*')),
    q(supabase.from('service_logs').select('*')),
    q(supabase.from('targets').select('*')),
    q(supabase.from('settings').select('*').eq('id', 1).maybeSingle()),
    q(supabase.from('staff').select('*')),
    q(supabase.from('staff_pay').select('*')),
    q(supabase.from('staff_attendance').select('*').gte('work_date', since)),
    q(supabase.from('staff_targets').select('*')),
    q(supabase.from('payroll').select('*')),
    q(supabase.from('offers').select('*').order('created_at', { ascending: false })),
    q(supabase.from('member_offers').select('*').order('created_at', { ascending: false })),
    isManager() || myRole() === 'receptionist' ? q(supabase.from('enquiries').select('*').order('created_at', { ascending: false }).limit(500)) : [],
    isOwner() ? q(supabase.from('expenses').select('*').order('spent_on', { ascending: false })) : [],
    q(supabase.from('change_requests').select('*').order('created_at', { ascending: false }).limit(300)),
    isOwner() ? q(supabase.from('invitations').select('*').order('created_at', { ascending: false })) : [],
    isOwner() ? q(supabase.from('profiles').select('*').order('created_at')) : [],
    q(supabase.from('site_content').select('key,value')).catch(() => []),
    q(supabase.rpc('recovery_status')).catch(() => null),
    isOwner() ? q(supabase.from('recovery_log').select('*').order('at', { ascending: false }).limit(30)).catch(() => []) : [],
    q(supabase.from('workout_plans').select('*').order('sort').order('created_at')).catch(() => []),
    q(supabase.from('workout_logs').select('member_id,plan_id,day_no,done_on,items,total').gte('done_on', since).limit(100000)).catch(() => []),
    isOwner() ? q(supabase.from('equipment_costs').select('*')).catch(() => []) : [],
    isOwner() ? q(supabase.from('service_costs').select('*')).catch(() => []) : [],
  ]);
  const M = {};
  for (const m of mem) M[m.id] = { code: m.member_code || '', name: m.name, phone: m.phone, email: m.email, heightCm: m.height_cm, weightKg: m.weight_kg, goal: m.goal, source: m.source, referredBy: m.referred_by, offer: m.offer, plan: m.plan, fee: Number(m.fee), joinDate: m.join_date, expiryDate: m.expiry_date, trainerId: m.trainer_id, broughtBy: m.brought_by, frozen: m.frozen, notes: m.notes, createdAt: m.created_at, payments: [] };
  for (const p of pay) if (M[p.member_id]) M[p.member_id].payments.push({ id: p.id, date: p.paid_on, amount: Number(p.amount), type: p.type, plan: p.plan, offer: p.offer, mode: p.mode, by: p.created_by, inv: p.invoice_no, at: p.created_at, planId: p.workout_plan_id });
  const A = {};
  for (const a of att) (A[a.visit_date] ||= { checkins: [] }).checkins.push({ rowId: a.id, id: a.member_id, name: M[a.member_id]?.name || 'Former member', time: String(a.visit_time).slice(0, 5) });
  const E = {};
  const EC = Object.fromEntries((eqCosts || []).map(c => [c.equipment_id, c])), SC = Object.fromEntries((svcCosts || []).map(c => [c.log_id, Number(c.cost)]));
  for (const e of eq) { const c = EC[e.id]; E[e.id] = { name: e.name, category: e.category, brand: e.brand, model: e.model, qty: Number(e.qty ?? 1), unit: e.unit || 'pcs', specs: e.specs, workouts: e.workouts, muscles: e.muscles, warrantyUntil: e.warranty_until, quoteNo: e.quote_no, purchaseDate: e.purchase_date, vendor: e.vendor, lastService: e.last_service, intervalDays: e.interval_days, status: e.status, notes: e.notes, logs: [],
    cost: c ? { unitPrice: Number(c.unit_price), gstPct: Number(c.gst_pct), quoteDate: c.quote_date, notes: c.notes } : null }; }
  for (const l of logs) if (E[l.equipment_id]) E[l.equipment_id].logs.push({ id: l.id, date: l.serviced_on, cost: SC[l.id] ?? null, tech: l.technician, work: l.work, bill: l.bill_path, by: l.logged_by });
  const T = {}; for (const t of tg) T[t.month] = { revenue: t.revenue, newMembers: t.new_members, renewals: t.renewals, checkins: t.checkins };
  const SF = {}; for (const s of staff) SF[s.id] = { code: s.employee_code || '', name: s.name, title: s.role, phone: s.phone, email: s.email, joinDate: s.join_date, shift: s.shift, weeklyOff: s.weekly_off, active: s.active, notes: s.notes, profileId: s.profile_id };
  const P = {}; for (const p of spay) P[p.staff_id] = Number(p.monthly_salary);
  Object.assign(S, { members: M, attendance: A, equipment: E, targets: T, staff: SF, pay: P, staffAtt: satt, staffTargets: stg, payroll: prl, offers, memberOffers: moff, enquiries: enq, expenses: exp, requests: req, invitations: inv, profiles: prof, content: contentFromRows(content), recovery: recStatus || { set: false }, recoveryLog: recLog || [], wplans: wplans || [], wlogs: wlogs || [] });
  backdrop.setConfig(S.content);
  if (isOwner()) { try { const [bs, be] = await Promise.all([q(supabase.from('build_settings').select('key,value')), q(supabase.from('build_expenses').select('*').order('sort').order('created_at'))]); S.build = { settings: Object.fromEntries((bs || []).map(r => [r.key, r.value])), expenses: be || [] }; } catch (e) { S.build = S.build || { settings: {}, expenses: [] }; } }
  if (st) S.settings = { gymName: st.gym_name, currency: st.currency, memberPrefix: st.member_prefix, employeePrefix: st.employee_prefix, ownerPrefix: st.owner_prefix || 'JFS-O', registrationFee: Number(st.registration_fee), paidLeaves: Number(st.paid_leaves_per_month), offerWindow: Number(st.renewal_offer_window_days), reminder: st.reminder };
  if (isManager()) { try { await loadHire(); } catch (e) { S.hire = S.hire || { jobs: [], comments: [], cands: [], apps: [], events: [] }; } }
  if (view === 'member' && ui.memberId) await loadHistory(ui.memberId);
  loading = false; render();
}
async function loadHistory(id) {
  try { ui.history = await q(supabase.from('member_history').select('*').eq('member_id', id).order('changed_at', { ascending: false })); }
  catch (e) { ui.history = []; }
  ui.historyFor = id;
}
let reloadTimer = null, quietUntil = 0;
// Live updates from other screens reload the data. The echo of this screen's own save is skipped,
// because mutate() has just reloaded everything itself.
function scheduleReload() { if (Date.now() < quietUntil) return; clearTimeout(reloadTimer); reloadTimer = setTimeout(() => loadAll().catch(e => toast(friendly(e))), 400); }
let channel = null;
function subscribeLive() {
  if (channel) supabase.removeChannel(channel);
  channel = supabase.channel('jfs-live');
  for (const t of ['members', 'payments', 'attendance', 'member_offers', 'change_requests', 'staff', 'staff_pay', 'staff_attendance', 'staff_targets', 'payroll', 'targets', 'equipment', 'service_logs', 'expenses', 'offers', 'enquiries', 'settings', 'invitations', 'profiles', 'site_content', 'build_settings', 'build_expenses', 'jobs', 'job_comments', 'candidates', 'applications', 'application_events'])
    channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, scheduleReload);
  channel.subscribe();
}
async function mutate(work, okMsg) {
  try {
    await work(); if (okMsg) toast(okMsg);
    quietUntil = Date.now() + 60000; clearTimeout(reloadTimer);
    try { await loadAll(); } finally { quietUntil = Date.now() + 1500; }
    return true;
  }
  catch (e) { toast(friendly(e)); return false; }
}
const numOrNull = v => v === '' || v == null ? null : Number(v);

/* ======================================================================
   Small UI helpers
   ====================================================================== */
const header = (title, sub, actions = '') => `<div class="head"><div><h1>${esc(title)}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="actions">${actions}</div></div>`;
function progressRow(label, actual, target, fmt = v => v) {
  target = Number(target || 0); const pct = target ? Math.min(100, Math.round(actual / target * 100)) : 0;
  return `<div class="tgt"><div class="tgt-top"><span>${esc(label)}</span><span class="meta">${target ? pct + '%' : 'no target'}</span></div><div class="tgt-top"><b>${esc(fmt(actual))}</b><span class="meta">of ${target ? esc(fmt(target)) : '—'}</span></div><div class="progress ${target && actual >= target ? 'done' : ''}"><i style="width:${pct}%"></i></div></div>`;
}
const kpi = (lbl, val, note = '', { href, alert, style = '' } = {}) => `<${href ? `a href="${href}"` : 'div'} class="kpi ${alert ? 'alert' : ''}"><span class="lbl">${lbl}</span><span class="val" style="${style}">${val}</span><span class="note">${note}</span></${href ? 'a' : 'div'}>`;
function last14() { const out = []; for (let i = 13; i >= 0; i--) { const d = addDays(today(), -i); out.push({ label: fmtShort(d), tick: i % 2 === 0 ? String(parse(d).getDate()) : '', v: checkins(d).length, hl: i === 0 }); } return out; }
const offerPills = id => offersFor(id).map(o => `<span class="pill-offer" title="${esc(o.details || '')}">🎁 ${esc(o.title)}</span>`).join(' ');
function renewalRow(m, { offerBtn = true } = {}) {
  const s = memberState(m); const wa = waLink(m.phone, reminderText(m));
  return `<div class="li"><div><a class="who" href="#member-${m.id}">${esc(m.name)}</a><div class="meta"><span class="mid">${esc(m.code)}</span> · ${esc(m.plan)} · expires ${esc(fmtDate(m.expiryDate))}</div>${offersFor(m.id).length ? `<div style="margin-top:4px">${offerPills(m.id)}</div>` : ''}</div>
  <div class="actions"><span class="chip ${s.cls}">${esc(s.label)}</span>${offerBtn && canOffer() && inOfferWindow(m) ? `<button class="btn sm" data-act="addMemberOffer" data-id="${m.id}">Add offer</button>` : ''}${wa ? `<a class="btn sm" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : `<button class="btn sm" data-act="copyReminder" data-id="${m.id}">Copy reminder</button>`}<button class="btn sm primary" data-act="renew" data-id="${m.id}">Renew</button></div></div>`;
}
function viewAsBar() {
  if (!isOwner()) return '';
  const linked = list('staff').filter(s => s.profileId && s.profileId !== me.id).sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="viewas"><span>${ui.as && S.staff[ui.as] ? `Viewing <b>${esc(S.staff[ui.as].name)}</b>’s dashboard (${esc(ROLE_LABEL[ctx().role] || '')}).` : 'You are viewing your <b>Owner / Admin</b> dashboard.'} Owners can open any employee’s dashboard.</span>
  <select class="field-inline" data-act-change="viewAs" aria-label="View dashboard as"><option value="">Owner / Admin (me)</option>${linked.map(s => { const p = S.profiles.find(x => x.id === s.profileId); return `<option value="${s.id}" ${ui.as === s.id ? 'selected' : ''}>${esc(s.name)} · ${esc(p ? ROLE_LABEL[roleOf(p)] : s.title)}</option>`; }).join('')}${linked.length ? '' : '<option disabled>No employees linked to logins yet</option>'}</select></div>`;
}
const pendingApprovals = () => S.requests.filter(r => r.status === 'pending').length + S.profiles.filter(p => p.extension_requested_at && p.id !== me.id).length + (S.wplans || []).filter(p => p.status === 'pending').length;

/* ======================================================================
   Graphical insights
   ====================================================================== */
const COL = { active: 'var(--good)', due: 'var(--warn)', soon: 'var(--accent)', expired: 'var(--bad)', frozen: 'var(--bar2)' };
function memberDonut(pool = members(), sub = 'members') {
  const c = { active: 0, soon: 0, due: 0, expired: 0, frozen: 0, new: 0 }; for (const m of pool) c[memberState(m).key] = (c[memberState(m).key] || 0) + 1;
  return donut([{ label: 'Active', v: c.active, color: COL.active }, { label: 'Renew in 8–30 days', v: c.soon, color: COL.soon }, { label: 'Renew within 7 days', v: c.due, color: COL.due }, { label: 'Expired', v: c.expired, color: COL.expired }, { label: 'Frozen', v: c.frozen, color: COL.frozen }, ...(c.new ? [{ label: 'Signed up online, no plan yet', v: c.new, color: 'var(--muted)' }] : [])], { center: pool.length, sub });
}
function targetGauges(month = curMonth()) {
  const a = achieved(month), t = S.targets[month] || {};
  const g = (label, val, tg, fmt = v => v) => Number(tg) > 0 ? gauge(val / Number(tg) * 100, { label, sub: `${fmt(val)} of ${fmt(Number(tg))}` }) : gauge(0, { label, sub: 'no target set' });
  return `<div class="gauges">${g('Revenue', a.revenue, t.revenue, moneyK)}${g('New members', a.newMembers, t.newMembers)}${g('Renewals', a.renewals, t.renewals)}</div>`;
}
const SLOTS = [[5, '5a'], [7, '7a'], [9, '9a'], [11, '11a'], [13, '1p'], [15, '3p'], [17, '5p'], [19, '7p'], [21, '9p']];
function peakHours(days = 60) {
  const since = addDays(today(), -days); const M = Array.from({ length: 7 }, () => SLOTS.map(() => 0));
  for (const [d, v] of Object.entries(S.attendance)) {
    if (d < since) continue; const wd = (parse(d).getDay() + 6) % 7;
    for (const c of v.checkins) { const h = Number(String(c.time).slice(0, 2)); let i = SLOTS.findIndex(([s], k) => h >= s && (k === SLOTS.length - 1 || h < SLOTS[k + 1][0])); if (i < 0) i = h < 5 ? 0 : SLOTS.length - 1; M[wd][i]++; }
  }
  return heatmap(M, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], SLOTS.map(x => x[1]));
}
function enquiryFunnel(days = 90) {
  const since = addDays(today(), -days); const e = S.enquiries.filter(x => String(x.created_at).slice(0, 10) >= since);
  const reached = x => ['Contacted', 'Trial booked', 'Joined'].includes(x.status); const trial = x => ['Trial booked', 'Joined'].includes(x.status);
  const bot = e.filter(x => x.source === 'Chatbot').length;
  return funnel([{ label: 'Enquiries', v: e.length, note: `${bot} via chatbot` }, { label: 'Contacted', v: e.filter(reached).length }, { label: 'Trial booked', v: e.filter(trial).length }, { label: 'Joined', v: e.filter(x => x.status === 'Joined').length, note: e.length ? Math.round(e.filter(x => x.status === 'Joined').length / e.length * 100) + '% conversion' : '' }]);
}
function insightsRow() {
  return `<div class="grid3"><section class="panel"><div class="panel-head"><h2>Members at a glance</h2><a class="btn sm" href="#members">Members</a></div>${memberDonut()}</section>
    <section class="panel"><div class="panel-head"><h2>Targets · ${esc(fmtMonthS(curMonth()))}</h2><a class="btn sm" href="#targets">Targets</a></div>${targetGauges()}</section></div>
  <div class="grid2"><section class="panel"><div class="panel-head"><h2>Peak hours · last 60 days</h2><span class="meta">member check-ins</span></div>${peakHours()}</section>
    ${S.enquiries.length || isManager() ? `<section class="panel"><div class="panel-head"><h2>Enquiry funnel · 90 days</h2><a class="btn sm" href="#enquiries">Enquiries</a></div>${enquiryFunnel()}</section>` : ''}</div>`;
}

/* ======================================================================
   DASHBOARDS (one per role)
   ====================================================================== */
function vOverview() {
  const c = ctx(); const r = c.role;
  const body = r === 'owner' ? dashOwner() : r === 'manager' ? dashManager() : r === 'trainer' ? dashTrainer(c) : dashReception(c);
  return viewAsBar() + body;
}
function financeMonth(month) {
  const income = payments(month).reduce((s, p) => s + Number(p.amount || 0), 0);
  const exp = S.expenses.filter(e => mKey(e.spent_on) === month);
  const expTotal = exp.reduce((s, e) => s + Number(e.amount || 0), 0);
  const sal = S.payroll.filter(p => p.month === month).reduce((s, p) => s + Number(p.net_pay || 0), 0);
  return { income, expTotal, sal, out: expTotal + sal, net: income - expTotal - sal, exp };
}
function dashOwner() {
  const m = curMonth(), f = financeMonth(m), rb = renewalBuckets(), a = achieved(m);
  const team = list('staff').filter(s => s.active !== false); const present = team.filter(s => S.staffAtt.some(x => x.staff_id === s.id && x.work_date === today() && x.clock_in));
  const eqs = list('equipment').filter(e => ['bad', 'warn'].includes(eqState(e).cls));
  const hist = []; for (let i = 5; i >= 0; i--) { const k = shiftMonth(m, -i); const fm = financeMonth(k); hist.push({ tick: fmtMonthS(k), a: fm.income, b: fm.out, hl: i === 0 }); }
  const projPayroll = team.reduce((s, x) => s + (S.pay[x.id] ? payrollFor(x.id, m).net : 0), 0);
  const newEnq = S.enquiries.filter(e => e.status === 'New').length; const pa = pendingApprovals();
  return header(S.settings.gymName || BRAND, `Owner / Admin dashboard · ${parse(today()).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}`, `<button class="btn" data-act="addExpense">Add expense</button><button class="btn primary" data-act="addMember">Register member</button>`)
    + `<div class="kpis">
      ${kpi(`Income · ${esc(fmtMonthS(m))}`, esc(moneyK(f.income)), `${a.newMembers} new · ${a.renewals} renewals`, { href: '#finance' })}
      ${kpi(`Expenses · ${esc(fmtMonthS(m))}`, esc(moneyK(f.out)), `${esc(moneyK(f.expTotal))} bills + ${esc(moneyK(f.sal))} salaries`, { href: '#finance' })}
      ${kpi('Net profit', `<span class="${f.net >= 0 ? 'pos' : 'negv'}">${esc(moneyK(f.net))}</span>`, f.income ? (f.net >= 0 ? Math.round(f.net / f.income * 100) + '% margin' : 'expenses exceed income') : 'no income yet', { href: '#finance' })}
      ${kpi('Active members', activeMembers().length, `${rb.due7.length} renewals due this week`, { href: '#members' })}
      ${kpi('Waiting for you', pa, pa ? 'approvals to review' : 'nothing pending', { href: '#approvals', alert: pa > 0 })}
    </div>
    ${insightsRow()}
    <section class="panel"><div class="panel-head"><h2>Income vs expenses · 6 months</h2><span class="legend"><span><i style="background:var(--good)"></i>Income</span><span><i style="background:var(--accent-2)"></i>Expenses</span></span></div>${dualChart(hist, { fmt: moneyK, labels: ['Income', 'Expenses'], h: 200 })}</section>
    <div class="grid2">
      <section class="panel"><div class="panel-head"><h2>Team today</h2><span class="meta">${present.length} of ${team.length} clocked in</span></div>
        <div class="list">${team.map(s => { const x = S.staffAtt.find(a => a.staff_id === s.id && a.work_date === today()); return `<div class="li"><div><div class="who">${esc(s.name)}</div><div class="meta"><span class="empcode">${esc(s.code)}</span> · ${esc(s.title)}</div></div>${x && x.clock_in ? `<span class="chip good">In ${esc(t5(x.clock_in))}${x.clock_out ? ' · out ' + esc(t5(x.clock_out)) : ''}</span>` : s.weeklyOff === WEEKDAYS[new Date().getDay()] ? '<span class="chip neutral">Weekly off</span>' : '<span class="chip warn">Not in</span>'}</div>`; }).join('') || '<div class="empty">Add your team in Team.</div>'}</div></section>
      <section class="panel"><div class="panel-head"><h2>Payroll · ${esc(fmtMonth(m))}</h2><a class="btn sm" href="#payroll">Payroll</a></div>
        <div class="kpis">${kpi('Expected payroll', esc(moneyK(projPayroll)), 'after leave & incentives')}${kpi('Paid', `${S.payroll.filter(p => p.month === m).length} / ${team.filter(s => S.pay[s.id]).length}`, 'employees this month')}</div>
        <div class="meta">${newEnq} new website enquiries · ${eqs.length} machines need attention</div></section>
    </div>
    <section class="panel"><div class="panel-head"><h2>Renewals due this week</h2><a class="btn sm" href="#renewals">All renewals</a></div>${rb.due7.length ? `<div class="list">${rb.due7.map(x => renewalRow(x)).join('')}</div>` : '<div class="empty">No memberships expire in the next 7 days.</div>'}</section>`;
}
function dashManager() {
  const m = curMonth(), rb = renewalBuckets();
  const team = list('staff').filter(s => s.active !== false); const present = team.filter(s => S.staffAtt.some(x => x.staff_id === s.id && x.work_date === today() && x.clock_in));
  const eqs = list('equipment').filter(e => ['bad', 'warn'].includes(eqState(e).cls));
  return header('Manager dashboard', parse(today()).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }), `<button class="btn" data-act="checkinPick">Check in member</button><button class="btn primary" data-act="addMember">Register member</button>`)
    + `<div class="kpis">
      ${kpi('Active members', activeMembers().length, `of ${members().length} on record`, { href: '#members' })}
      ${kpi('Check-ins today', checkins(today()).length, `${monthCheckins(m)} this month`, { href: '#attendance' })}
      ${kpi('Renewals · 7 days', rb.due7.length, `${rb.expired.length} lapsed recently`, { href: '#renewals', alert: rb.due7.length > 0 })}
      ${kpi('New enquiries', S.enquiries.filter(e => e.status === 'New').length, 'from the website', { href: '#enquiries' })}
      ${kpi('Team in today', `${present.length}/${team.length}`, 'clocked in', { href: '#staff' })}
      ${kpi('Equipment alerts', eqs.length, 'need service or repair', { href: '#equipment', alert: eqs.some(e => eqState(e).cls === 'bad') })}
    </div>
    ${insightsRow()}
    <section class="panel"><div class="panel-head"><h2>Member check-ins · 14 days</h2></div>${barChart(last14(), { h: 180 })}</section>
    <div class="grid2"><section class="panel"><div class="panel-head"><h2>Renewals due</h2><a class="btn sm" href="#renewals">All</a></div>${rb.due7.length ? `<div class="list">${rb.due7.map(x => renewalRow(x)).join('')}</div>` : '<div class="empty">No memberships expire this week.</div>'}</section>
      <section class="panel"><div class="panel-head"><h2>Team today</h2><span class="meta">${present.length} in</span></div><div class="list">${team.map(s => { const x = S.staffAtt.find(a => a.staff_id === s.id && a.work_date === today()); return `<div class="li"><span><b>${esc(s.name)}</b> <span class="meta">${esc(s.title)}</span></span>${x && x.clock_in ? `<span class="chip good">In ${esc(t5(x.clock_in))}</span>` : '<span class="chip warn">Not in</span>'}</div>`; }).join('') || '<div class="empty">No team members yet.</div>'}</div></section></div>`;
}
function dashTrainer(c) {
  const mine = myClients(c); const training = mine.filter(m => m.trainerId === c.staffId); const act = mine.filter(isActive);
  const due = mine.filter(m => !m.frozen && m.expiryDate && diffDays(m.expiryDate, today()) <= 30 && diffDays(m.expiryDate, today()) >= -30).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const inToday = new Set(checkins(today()).map(x => x.id)); const here = mine.filter(m => inToday.has(m.id));
  const quiet = act.filter(m => { const lv = lastVisit(m.id); return !lv || diffDays(today(), lv) >= 7; });
  const p = c.staffId ? payrollFor(c.staffId, curMonth()) : null;
  return header(`Trainer dashboard${c.self ? '' : ' · ' + esc(c.name)}`, `${esc(c.name)}${c.code ? ` · <span class="empcode">${esc(c.code)}</span>` : ''}`, `<a class="btn" href="#clients">My clients</a><a class="btn primary" href="#me">My Work</a>`)
    + `<div class="kpis">
      ${kpi('My active clients', act.length, `${training.length} training with me`, { href: '#clients' })}
      ${kpi('Renewals to chase', due.length, 'next 30 days & lapsed', { alert: due.length > 0 })}
      ${kpi('My clients in today', here.length, 'checked in')}
      ${kpi('Not seen 7+ days', quiet.length, 'active clients to motivate')}
      ${p ? kpi('Expected pay', esc(moneyK(p.net)), `${p.leaveLeft} leave day${p.leaveLeft === 1 ? '' : 's'} left · ${p.met ? 'incentive earned' : p.potential ? 'incentive pending' : 'no incentive set'}`, { href: '#me' }) : ''}
    </div>
    <div class="grid3"><section class="panel"><div class="panel-head"><h2>My clients</h2><a class="btn sm" href="#clients">All clients</a></div>${memberDonut(mine, 'clients')}</section>
      <section class="panel"><div class="panel-head"><h2>When my clients train</h2><span class="meta">all members · 60 days</span></div>${peakHours()}</section></div>
    <section class="panel"><div class="panel-head"><h2>Renewals to chase · add a personal offer</h2><span class="meta">offers allowed within ${Number(S.settings.offerWindow)} days of renewal</span></div>${due.length ? `<div class="list">${due.map(x => renewalRow(x)).join('')}</div>` : '<div class="empty">None of your clients are due for renewal soon.</div>'}</section>
    <div class="grid2"><section class="panel"><h2>My clients in today</h2><div class="list">${here.map(m => `<div class="li"><a class="who" href="#member-${m.id}">${esc(m.name)}</a><span class="meta">${esc(m.goal || '')}</span></div>`).join('') || '<div class="empty">None of your clients have checked in yet today.</div>'}</div></section>
      <section class="panel"><h2>Not seen for a week</h2><div class="list">${quiet.slice(0, 8).map(m => { const lv = lastVisit(m.id); const wa = waLink(m.phone, `Hi ${m.name.split(' ')[0]}, we miss you at ${S.settings.gymName}! Shall I book your next session?`); return `<div class="li"><div><a class="who" href="#member-${m.id}">${esc(m.name)}</a><div class="meta">${lv ? 'last visit ' + esc(fmtShort(lv)) : 'no visits yet'}</div></div>${wa ? `<a class="btn sm" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>`; }).join('') || '<div class="empty">All your active clients came in this week. 💪</div>'}</div></section></div>`;
}
function dashReception(c) {
  const t = today(), rb = renewalBuckets(); const todays = payments().filter(p => p.date === t);
  const regs = todays.filter(p => p.type === 'new').length; const coll = todays.reduce((s, p) => s + Number(p.amount || 0), 0);
  const newEnq = S.enquiries.filter(e => e.status === 'New');
  const ci = checkins(t); const inSet = new Set(ci.map(x => x.id)); const qq = ui.attQ.trim().toLowerCase();
  const exact = qq ? activeMembers().filter(m => m.code.toLowerCase() === qq) : [];
  const cands = exact.length ? exact : activeMembers().filter(m => !qq || memberHay(m).includes(qq)).slice(0, 8);
  return header(`Front desk${c.self ? '' : ' · ' + esc(c.name)}`, parse(t).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }), `<button class="btn primary" data-act="addMember">Register member</button>`)
    + `<div class="kpis">
      ${kpi('Check-ins today', ci.length, 'members in so far', { href: '#attendance' })}
      ${kpi('Registered today', regs, 'new members')}
      ${kpi('Collected today', esc(moneyK(coll)), `${todays.length} payments`)}
      ${kpi('Renewals · 7 days', rb.due7.length, `${rb.expired.length} lapsed`, { href: '#renewals', alert: rb.due7.length > 0 })}
      ${kpi('New enquiries', newEnq.length, 'call them back', { href: '#enquiries', alert: newEnq.length > 0 })}
    </div>
    <div class="grid2">
      <section class="panel"><div class="panel-head"><h2>Quick check-in</h2><span class="meta">type a name, phone or ID</span></div>
        <input type="search" id="attSearch" class="field-inline" placeholder="Membership ID, name or phone" value="${esc(ui.attQ)}" data-bind="attQ" aria-label="Find member">
        <div class="list">${cands.map(m => `<div class="li"><div><div class="who">${esc(m.name)}</div><div class="meta"><span class="mid">${esc(m.code)}</span> · ${esc(m.plan)}</div></div>${inSet.has(m.id) ? '<span class="chip good">Checked in</span>' : `<button class="btn sm primary" data-act="checkin" data-id="${m.id}">Check in</button>`}</div>`).join('') || '<div class="empty">No active members match.</div>'}</div></section>
      <section class="panel"><div class="panel-head"><h2>New enquiries</h2><a class="btn sm" href="#enquiries">All</a></div>
        <div class="list">${newEnq.slice(0, 6).map(e => { const wa = waLink(e.phone, `Hi ${e.name.split(' ')[0]}, this is ${S.settings.gymName}. Thanks for your free-trial request! When would you like to come in?`); return `<div class="li"><div><div class="who">${esc(e.name)}</div><div class="meta">${esc(e.interest || '')} · ${esc(e.preferred_time || '')}</div></div><div class="actions">${wa ? `<a class="btn sm" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}<button class="btn sm primary" data-act="enqRegister" data-id="${e.id}">Register</button></div></div>`; }).join('') || '<div class="empty">No new enquiries.</div>'}</div></section>
    </div>
    <section class="panel"><div class="panel-head"><h2>Renewals due this week</h2><a class="btn sm" href="#renewals">All renewals</a></div>${rb.due7.length ? `<div class="list">${rb.due7.map(x => renewalRow(x)).join('')}</div>` : '<div class="empty">No memberships expire in the next 7 days.</div>'}</section>`;
}

/* ======================================================================
   MY WORK — personal payroll dashboard
   ====================================================================== */
function attCalendar(p) {
  const first = parse(p.days[0].iso); const lead = (first.getDay() + 6) % 7; let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span class="cal-d empty"></span>';
  const cls = { present: 'hit', half: 'half', absent: 'abs', paidleave: 'paidleave', off: 'off', before: 'empty', future: '' };
  const tip = { present: 'Present', half: 'Half day', absent: 'Absent (loss of pay)', paidleave: 'Absent (paid leave)', off: 'Weekly off', before: 'Before joining', future: '' };
  for (const d of p.days) cells += `<span class="cal-d ${cls[d.kind]} ${d.iso === today() ? 'now' : ''}" title="${tip[d.kind]}${d.r && d.r.clock_in ? ' · ' + t5(d.r.clock_in) + '–' + t5(d.r.clock_out) : ''}">${parse(d.iso).getDate()}</span>`;
  return `<div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span class="cal-h">${x}</span>`).join('')}${cells}</div>
  <div class="cal-legend"><span><i style="background:#D98E58"></i>Present</span><span><i style="background:linear-gradient(135deg,#C77B49 50%,var(--surface-2) 50%)"></i>Half day</span><span><i style="background:var(--warn-soft);border:1px solid var(--warn)"></i>Paid leave</span><span><i style="background:var(--bad-soft);border:1px solid var(--bad)"></i>Loss of pay</span><span><i style="border:1px dashed var(--line)"></i>Weekly off</span></div>`;
}
function vMe() {
  const c = ctx(); const m = ui.meMonth || curMonth();
  const head = header(c.self ? 'My Work' : `${c.name} · payroll dashboard`, `${esc(c.name)}${c.code ? ` · <span class="empcode">${esc(c.code)}</span>` : ''} · ${esc(c.title || '')}`, `<input type="month" id="meMonth" class="field-inline" value="${m}" data-bind="meMonth" aria-label="Month">`);
  if (!c.staffId) return viewAsBar() + head + `<section class="panel"><div class="empty">${c.self ? 'Your login isn’t linked to an employee record yet, so there’s no attendance, salary or target to show.' : 'This person has no employee record.'}<br>${isOwner() ? 'Link it in <a href="#team">Logins &amp; Access</a> → <b>Employee record</b>.' : 'Ask the owner to link your login to your employee record.'}</div></section>`;
  const p = payrollFor(c.staffId, m); const td = today();
  const rec = S.staffAtt.find(a => a.staff_id === c.staffId && a.work_date === td);
  const clock = !c.self ? '' : !rec || !rec.clock_in
    ? `<button class="btn primary" data-act="clockIn" data-id="${c.staffId}" style="font-size:16px;padding:12px 22px">Clock in now</button><span class="meta">You haven't clocked in today.</span>`
    : !rec.clock_out ? `<button class="btn primary" data-act="clockOut" data-id="${rec.id}" style="font-size:16px;padding:12px 22px">Clock out</button><span class="chip good">Clocked in at ${esc(t5(rec.clock_in))}</span>`
      : `<span class="chip good">Done for today · ${esc(t5(rec.clock_in))} – ${esc(t5(rec.clock_out))}</span>`;
  const slips = S.payroll.filter(x => x.staff_id === c.staffId).sort((a, b) => b.month.localeCompare(a.month));
  const status = p.saved ? `<span class="chip good">Paid ${esc(fmtShort(p.saved.paid_on))} · ${esc(money(p.saved.net_pay))}</span>` : p.future ? '<span class="chip neutral">Upcoming</span>' : m < curMonth() ? '<span class="chip warn">Awaiting payment</span>' : '<span class="chip neutral">In progress</span>';
  return viewAsBar() + head + (c.self ? `<section class="panel" style="flex-direction:row;flex-wrap:wrap;align-items:center;gap:14px;justify-content:space-between"><div><h2>Today · ${esc(fmtDate(td))}</h2><div class="meta">${esc(p.st.shift ? 'Shift ' + p.st.shift : '')}${p.st.weeklyOff ? ' · weekly off ' + esc(p.st.weeklyOff) : ''}</div></div><div class="actions">${clock}</div></section>` : '')
    + `<div class="kpis">
      ${kpi(`${m === curMonth() ? 'Expected' : 'Calculated'} pay · ${esc(fmtMonthS(m))}`, esc(moneyK(p.saved ? p.saved.net_pay : p.net)), status)}
      ${kpi('Days present', `${p.present}<span style="font-size:18px"> / ${p.elapsed}</span>`, `${p.remaining > 0 ? p.remaining + ' working days left' : 'month complete'}`)}
      ${kpi('Leave balance', `${p.leaveLeft}<span style="font-size:18px"> / ${p.allowance}</span>`, 'paid days off this month · no carry forward', { alert: p.lop > 0 })}
      ${kpi('Loss of pay', p.lop ? `<span class="negv">${p.lop}d</span>` : '0', p.lop ? `− ${esc(money(p.lopAmt))} from salary` : 'no deduction')}
      ${kpi('Incentive', p.potential ? (p.met ? `<span class="pos">${esc(moneyK(p.potential))}</span>` : esc(moneyK(p.potential))) : '—', p.potential ? (p.met ? 'earned: all targets met' : 'meet every target to earn it') : 'no incentive set')}
    </div>
    <div class="grid2">
      <section class="panel"><div class="panel-head"><h2>Targets · ${esc(fmtMonth(m))}</h2>${p.potential ? `<span class="chip ${p.met ? 'good' : 'neutral'}">Incentive ${esc(money(p.potential))}</span>` : ''}</div>
        ${p.checks.length ? `<div class="tgt-grid">${progressRow('New members registered', p.ach.newMembers, p.tg.new_members)}${progressRow('Renewals recorded', p.ach.renewals, p.tg.renewals)}${progressRow('Revenue collected', p.ach.revenue, p.tg.revenue, money)}</div>` : '<div class="empty">No personal targets set for this month yet.</div>'}
        ${p.tg.note ? `<div class="meta">Note from owner: ${esc(p.tg.note)}</div>` : ''}<div class="meta">Counted automatically from registrations and renewals saved under ${c.self ? 'your' : 'their'} login.</div></section>
      <section class="panel"><div class="panel-head"><h2>Salary breakdown</h2>${status}</div>
        <div class="payline"><span>Monthly salary</span><b>${esc(money(p.salary))}</b></div>
        ${p.base !== p.salary ? `<div class="payline"><span>Pro-rated (joined ${esc(fmtDate(p.st.joinDate))})</span><b>${esc(money(p.base))}</b></div>` : ''}
        <div class="payline"><span>Absent ${p.absent}d · paid leave ${p.paidLeave}d</span><b>${p.lop ? '− ' + esc(money(p.lopAmt)) : '—'}</b></div>
        <div class="meta" style="margin:-4px 0 4px">${p.allowance} paid leave days a month. Each extra day costs ${esc(money(Math.round(p.perDay)))} (salary ÷ ${p.fullDays} working days).</div>
        <div class="payline"><span>Incentive</span><b>${p.incentive ? '+ ' + esc(money(p.incentive)) : '—'}</b></div>
        ${p.saved && Number(p.saved.adjustment) ? `<div class="payline"><span>Adjustment${p.saved.adjustment_note ? ' · ' + esc(p.saved.adjustment_note) : ''}</span><b>${Number(p.saved.adjustment) > 0 ? '+ ' : '− '}${esc(money(Math.abs(p.saved.adjustment)))}</b></div>` : ''}
        <div class="payline total"><span>${p.saved ? 'Paid' : 'Expected net pay'}</span><b>${esc(money(p.saved ? p.saved.net_pay : p.net))}</b></div></section>
    </div>
    <div class="grid2">
      <section class="panel"><div class="panel-head"><h2>Attendance · ${esc(fmtMonth(m))}</h2><span class="meta">${p.present} present · ${p.absent} absent</span></div>${attCalendar(p)}<div class="meta">Forgot to clock in or out? Ask a manager to correct it.</div></section>
      <section class="panel"><h2>Payslips</h2>${slips.length ? `<div class="tbl-wrap"><table><thead><tr><th>Month</th><th class="num">Present</th><th class="num">LOP</th><th class="num">Incentive</th><th class="num">Net paid</th></tr></thead><tbody>${slips.map(s => `<tr><td>${esc(fmtMonth(s.month))}<div class="meta">${esc(fmtDate(s.paid_on))} · ${esc(s.mode || '')}</div></td><td class="num">${Number(s.present_days)}</td><td class="num">${Number(s.lop_days) ? Number(s.lop_days) + 'd' : '—'}</td><td class="num">${Number(s.incentive) ? esc(money(s.incentive)) : '—'}</td><td class="num"><b>${esc(money(s.net_pay))}</b></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No payslips yet.</div>'}</section>
    </div>`;
}

/* ======================================================================
   MY CLIENTS — members you brought in or train
   ====================================================================== */
function vClients() {
  const c = ctx(); const all = myClients(c).map(m => ({ ...m, st: memberState(m), lv: lastVisit(m.id), rel: [m.broughtBy === c.profileId ? 'Brought in' : '', m.trainerId === c.staffId ? 'Training' : ''].filter(Boolean).join(' · ') }));
  const segs = { all: all, active: all.filter(m => ['active', 'soon', 'due'].includes(m.st.key)), due: all.filter(m => ['due', 'soon'].includes(m.st.key)), inactive: all.filter(m => ['expired', 'frozen'].includes(m.st.key)) };
  const rows = segs[ui.clientSeg] || all;
  return viewAsBar() + header(c.self ? 'My Clients' : `${c.name}’s clients`, 'Members you brought in or train, with their renewal status for follow-up.')
    + `<div class="kpis">${kpi('Active', segs.active.length, 'currently training')}${kpi('Renewal due ≤ 30 days', segs.due.length, 'follow up now', { alert: segs.due.length > 0 })}${kpi('Inactive', segs.inactive.length, 'expired or frozen · win them back')}${kpi('Total', all.length, 'clients linked to you')}</div>
    <section class="panel"><div class="toolbar"><div class="seg" role="group" aria-label="Filter">${[['all', 'All'], ['active', 'Active'], ['due', 'Due soon'], ['inactive', 'Inactive']].map(([k, l]) => `<button data-act="clientSeg" data-v="${k}" aria-pressed="${ui.clientSeg === k}">${l} <span class="meta">${segs[k].length}</span></button>`).join('')}</div></div>
    <div class="tbl-wrap"><table><thead><tr><th>ID</th><th>Member</th><th>Link</th><th>Plan</th><th>Expires</th><th>Status</th><th>Last visit</th><th></th></tr></thead><tbody>
    ${rows.map(m => { const msg = m.st.key === 'expired' ? `Hi ${m.name.split(' ')[0]}, we miss you at ${S.settings.gymName}! Come back this week. Shall I renew your membership?` : reminderText(m); const wa = waLink(m.phone, msg);
      return `<tr><td><a class="mid who" href="#member-${m.id}">${esc(m.code)}</a></td><td><a class="who" href="#member-${m.id}">${esc(m.name)}</a><div class="meta">${esc(m.phone || '')}</div>${offersFor(m.id).length ? offerPills(m.id) : ''}</td><td>${esc(m.rel)}</td><td>${esc(m.plan)}</td><td>${esc(fmtDate(m.expiryDate))}</td><td><span class="chip ${m.st.cls}">${esc(m.st.label)}</span></td><td>${m.lv ? esc(fmtShort(m.lv)) : '—'}</td>
      <td><div class="row-actions">${canOffer() && inOfferWindow(m) ? `<button class="btn sm" data-act="addMemberOffer" data-id="${m.id}">Add offer</button>` : ''}${wa ? `<a class="btn sm" href="${wa}" target="_blank" rel="noopener">Follow up</a>` : ''}<button class="btn sm primary" data-act="renew" data-id="${m.id}">Renew</button></div></td></tr>`; }).join('')}
    </tbody></table>${rows.length ? '' : `<div class="empty">${all.length ? 'Nobody in this group.' : 'No clients linked yet. Members you register are linked to you automatically; members are also linked when you are set as their trainer.'}</div>`}</div></section>`
    ;
}

/* ======================================================================
   MEMBERS
   ====================================================================== */
function sourcesPanel() {
  const m = curMonth(); const all = members(); const joined = all.filter(x => x.payments.some(p => p.type === 'new' && mKey(p.date) === m));
  const count = arr => { const c = {}; for (const x of arr) { const k = x || 'Not recorded'; c[k] = (c[k] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]); };
  const rows = (pairs, total) => pairs.slice(0, 6).map(([k, n]) => `<div class="srcbar"><span>${esc(k)}</span><div class="progress"><i style="width:${Math.round(n / total * 100)}%"></i></div><b style="text-align:right">${n}</b></div>`).join('');
  const goals = count(all.filter(x => x.goal).map(x => x.goal));
  return `<div class="grid2"><section class="panel"><div class="panel-head"><h2>Where new members came from · ${esc(fmtMonthS(m))}</h2><span class="meta">${joined.length} joined</span></div>${joined.length ? rows(count(joined.map(x => x.source)), joined.length) : '<div class="empty">No new members yet this month.</div>'}</section>
  <section class="panel"><div class="panel-head"><h2>Member goals</h2></div>${goals.length ? rows(goals, goals.reduce((s, x) => s + x[1], 0)) : '<div class="empty">Add goals to member profiles to see this.</div>'}</section></div>`;
}
function myExportApproval() { return S.requests.find(r => r.kind === 'export_members' && r.requested_by === me.id && r.status === 'approved' && !r.used_at && (Date.now() - new Date(r.decided_at).getTime()) < 48 * 3600e3); }
function vMembers() {
  const qq = ui.q.trim().toLowerCase();
  let rows = members().map(m => ({ ...m, st: memberState(m) }));
  const counts = { all: rows.length, active: rows.filter(r => ['active', 'soon', 'due'].includes(r.st.key)).length, due: rows.filter(r => r.st.key === 'due').length, expired: rows.filter(r => r.st.key === 'expired').length };
  if (ui.memberFilter === 'active') rows = rows.filter(r => ['active', 'soon', 'due'].includes(r.st.key));
  if (ui.memberFilter === 'due') rows = rows.filter(r => r.st.key === 'due');
  if (ui.memberFilter === 'expired') rows = rows.filter(r => r.st.key === 'expired');
  if (qq) rows = rows.filter(r => memberHay(r).includes(qq));
  const mth = curMonth(); const visits = {}; for (const [d, v] of Object.entries(S.attendance)) if (mKey(d) === mth) for (const x of v.checkins) visits[x.id] = (visits[x.id] || 0) + 1;
  const pendingExport = S.requests.find(r => r.kind === 'export_members' && r.requested_by === me.id && r.status === 'pending');
  const approved = myExportApproval();
  const exportBtn = isOwner() ? `<button class="btn" data-act="exportMembers">Export CSV</button>` : approved ? `<button class="btn" data-act="downloadApproved" data-id="${approved.id}">Download approved export</button>` : pendingExport ? `<button class="btn" disabled>Export requested</button>` : `<button class="btn" data-act="requestExport">Request export</button>`;
  return header('Members', `${counts.active} active · ${counts.all} on record`, `${exportBtn}<button class="btn primary" data-act="addMember">Register member</button>`)
    + `<section class="panel"><div class="toolbar"><input type="search" id="memberSearch" class="field-inline" placeholder="Search ID, name, phone, email" value="${esc(ui.q)}" data-bind="q" aria-label="Search members">
      <div class="seg" role="group" aria-label="Filter">${[['all', 'All'], ['active', 'Active'], ['due', 'Due in 7d'], ['expired', 'Expired']].map(([k, l]) => `<button data-act="memberFilter" data-v="${k}" aria-pressed="${ui.memberFilter === k}">${l} <span class="meta">${counts[k]}</span></button>`).join('')}</div></div>
    <div class="tbl-wrap"><table><thead><tr><th>ID</th><th>Member</th><th>Plan</th><th>Trainer</th><th>Expires</th><th>Status</th><th class="num">Visits (${esc(fmtMonthS(mth))})</th><th></th></tr></thead><tbody>
    ${rows.map(m => `<tr><td><a class="mid who" href="#member-${m.id}">${esc(m.code)}</a></td><td><a class="who" href="#member-${m.id}">${esc(m.name)}</a><div class="meta">${esc(m.phone || '')}</div></td><td>${esc(m.plan || '')}<div class="meta">${esc(money(m.fee))}</div></td><td>${esc(staffName(m.trainerId) || '—')}</td><td>${esc(fmtDate(m.expiryDate))}</td>
      <td><span class="chip ${m.st.cls}">${esc(m.st.label)}</span> ${offersFor(m.id).length ? '<span class="pill-offer">🎁 offer</span>' : ''}</td><td class="num">${visits[m.id] || 0}</td>
      <td><div class="row-actions"><button class="btn sm primary" data-act="renew" data-id="${m.id}">Renew</button><a class="btn sm" href="#member-${m.id}">Profile</a></div></td></tr>`).join('')}
    </tbody></table>${rows.length ? '' : `<div class="empty">${counts.all ? 'No members match this filter.' : 'No members yet. Use Register member to add your first one.'}</div>`}</div>
    ${isOwner() ? '' : '<div class="meta">Downloading member details and changing personal details need the owner’s approval.</div>'}</section>` + (isManager() ? sourcesPanel() : '');
}
function fmtField(k, v) {
  if (v === null || v === undefined || v === '') return '—';
  if (k === 'fee') return money(v); if (k === 'join_date' || k === 'expiry_date') return fmtDate(v);
  if (k === 'height_cm') return v + ' cm'; if (k === 'weight_kg') return v + ' kg'; if (k === 'frozen') return v ? 'Yes' : 'No';
  if (k === 'trainer_id') return staffName(v) || 'Removed'; if (k === 'brought_by') return personName(v);
  return String(v);
}
function vMember() {
  const id = ui.memberId; const m = S.members[id];
  if (!m) return header('Member not found', '') + `<section class="panel"><div class="empty">This member may have been deleted. <a href="#members">Back to members</a></div></section>`;
  const st = memberState(m); const b = bmi(m);
  const visits = []; for (const [d, v] of Object.entries(S.attendance)) for (const x of v.checkins) if (x.id === id) visits.push(d); visits.sort();
  const paid = m.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const hist = ui.historyFor === id ? ui.history : null;
  const wpts = []; if (hist) for (const h of hist.slice().reverse()) { const x = h.changes && h.changes.weight_kg; if (x && x[1] != null) wpts.push({ label: fmtShort(String(h.changed_at).slice(0, 10)), v: Number(x[1]) }); }
  if (!wpts.length && m.weightKg) wpts.push({ label: 'Now', v: Number(m.weightKg) });
  const wDelta = wpts.length > 1 ? Math.round((wpts[wpts.length - 1].v - wpts[0].v) * 10) / 10 : null;
  const dl = pairs => `<dl class="dl">${pairs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const ph = String(m.phone || '').replace(/\D/g, '');
  const pend = S.requests.filter(r => r.kind === 'edit_member' && r.member_id === id && r.status === 'pending');
  const mo = S.memberOffers.filter(o => o.member_id === id);
  return header(m.name, `<span class="mid">${esc(m.code)}</span> · member since ${esc(fmtDate(m.joinDate))}`,
    `<a class="btn" href="#members">All members</a>${visits.includes(today()) ? '<span class="chip good">Checked in today</span>' : `<button class="btn" data-act="checkinToday" data-id="${id}">Check in today</button>`}<button class="btn" data-act="editMember" data-id="${id}">Edit</button><button class="btn primary" data-act="renew" data-id="${id}">Renew</button>`)
    + (pend.length ? `<div class="banner">${pend.length} change${pend.length > 1 ? 's' : ''} to personal details ${pend.length > 1 ? 'are' : 'is'} waiting for the owner’s approval.${isOwner() ? ' <a href="#approvals">Review</a>' : ''}</div>` : '')
    + `<div class="kpis">
      ${kpi('Membership', `<span class="chip ${st.cls}" style="font-size:14px">${esc(st.label)}</span>`, `${esc(m.plan)} · expires ${esc(fmtDate(m.expiryDate))}`, { style: 'font-size:24px' })}
      ${kpi('Visits', visits.filter(d => mKey(d) === curMonth()).length, `this month · ${visits.length} in the last year${visits.length ? ' · last ' + esc(fmtShort(visits[visits.length - 1])) : ''}`)}
      ${kpi('Weight', m.weightKg ? esc(m.weightKg) + '<span style="font-size:18px"> kg</span>' : '—', wDelta !== null ? (wDelta > 0 ? '+' : '') + wDelta + ' kg since first record' : 'record weight to track progress')}
      ${kpi('BMI', b ? b.v : '—', b ? `<span class="chip ${b.cls}">${b.label}</span>` : 'needs height and weight')}
      ${kpi('Total paid', esc(moneyK(paid)), `${m.payments.length} payments${wkBought(id).length ? ` · ${esc(moneyK(wkBought(id).reduce((s, p) => s + p.amount, 0)))} on workout plans` : ''}`)}
    </div>
    <div class="grid2">
      <section class="panel"><div class="panel-head"><h2>Member details</h2><button class="btn sm" data-act="editMember" data-id="${id}">Edit</button></div>
        ${dl([['Membership ID', `<span class="mid">${esc(m.code)}</span>`], ['Phone', esc(m.phone || '—') + (ph ? ` · <a href="${waLink(m.phone, 'Hi ' + m.name.split(' ')[0] + ',')}" target="_blank" rel="noopener">WhatsApp</a>` : '')], ['Email', esc(m.email || '—')], ['Height', m.heightCm ? esc(m.heightCm) + ' cm' : '—'], ['Weight', m.weightKg ? esc(m.weightKg) + ' kg' : '—'], ['Goal', esc(m.goal || '—')], ['Trainer', esc(staffName(m.trainerId) || '—')], ['Source', esc(m.source || '—') + (m.referredBy ? ' · referred by ' + esc(m.referredBy) : '')], ['Brought in by', esc(personName(m.broughtBy) || '—')], ['Joining offer', esc(m.offer || '—')], ['Plan', esc(m.plan) + ' · ' + esc(money(m.fee))], ['Notes', esc(m.notes || '—')]])}
        ${isOwner() ? '' : '<div class="meta">Personal details (name, phone, email, height, goal, source, notes) change only with the owner’s approval. Weight, trainer and membership changes save straight away.</div>'}</section>
      <section class="panel"><div class="panel-head"><h2>Renewal offers</h2>${canOffer() && inOfferWindow(m) ? `<button class="btn sm primary" data-act="addMemberOffer" data-id="${id}">Add offer</button>` : ''}</div>
        ${mo.length ? `<div class="list">${mo.map(o => `<div class="li"><div><b>${esc(o.title)}</b>${o.details ? `<div class="meta">${esc(o.details)}</div>` : ''}<div class="meta">by ${esc(o.created_by_name || 'staff')} · ${esc(fmtShort(String(o.created_at).slice(0, 10)))}${o.valid_until ? ' · valid till ' + esc(fmtDate(o.valid_until)) : ''}</div></div><div class="actions"><span class="chip ${o.status === 'active' ? 'good' : 'neutral'}">${esc(o.status)}</span>${o.status === 'active' ? `<button class="btn sm" data-act="withdrawOffer" data-id="${o.id}">Withdraw</button>` : ''}</div></div>`).join('')}</div>` : `<div class="empty">${inOfferWindow(m) ? 'No personal offer yet. Add one to encourage renewal.' : `Offers can be added from ${Number(S.settings.offerWindow)} days before renewal (from ${esc(fmtDate(addDays(m.expiryDate, -Number(S.settings.offerWindow))))}).`}</div>`}</section>
    </div>
    <div class="grid2">
      <section class="panel"><div class="panel-head"><h2>Weight progress</h2><span class="meta">${wpts.length} record${wpts.length === 1 ? '' : 's'}</span></div>${wpts.length > 1 ? lineChart(wpts) : `<div class="empty">${wpts.length ? 'One weight recorded so far. Update it in Edit at each check-up to see progress.' : 'No weight recorded yet.'}</div>`}</section>
      <section class="panel"><h2>Payments</h2>${m.payments.length ? `<div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Offer</th><th class="num">Amount</th><th>Invoice</th></tr></thead><tbody>${m.payments.slice().sort((a, x) => x.date.localeCompare(a.date) || String(x.inv || '').localeCompare(String(a.inv || ''))).map(p => `<tr><td>${esc(fmtDate(p.date))}<div class="meta">${esc(p.mode || '')}</div></td><td>${payLabel(p)}</td><td>${esc(p.offer || '—')}</td><td class="num">${esc(money(p.amount))}</td><td>${p.inv ? `<button class="btn sm" data-act="invoice" data-id="${m.id}" data-inv="${esc(p.inv)}">${esc(p.inv)}</button>` : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No payments recorded.</div>'}</section>
    </div>
    ${wkMemberPanel({ ...m, id })}
    ${wkMusclePanel({ ...m, id })}
    <section class="panel"><div class="panel-head"><h2>Change history</h2><span class="meta">every edit, with who made it</span></div>
      ${hist === null ? '<div class="empty">Loading history…</div>' : hist.length ? `<div class="timeline">${hist.map(h => { const ch = Object.entries(h.changes || {}); const when = new Date(h.changed_at);
        return `<div class="tl ${h.event}"><i></i><div><div><b>${h.event === 'created' ? 'Registered' : 'Updated'}</b> <span class="meta">· ${esc(when.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }))} ${esc(when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))} · by ${esc(h.changed_by_name || 'system')}</span></div>${h.event === 'created' ? `<div class="meta">${ch.length} details recorded at registration</div>` : `<ul>${ch.map(([k, [o, n]]) => `<li><b>${esc(FIELD_LABELS[k] || k)}</b>: <span class="old">${esc(fmtField(k, o))}</span> → ${esc(fmtField(k, n))}</li>`).join('')}</ul>`}</div></div>`; }).join('')}</div>` : '<div class="empty">No changes recorded yet.</div>'}</section>
    ${isOwner() ? `<div class="actions" style="justify-content:flex-end"><button class="btn danger" data-act="delete" data-col="members" data-id="${id}">Delete member</button></div>` : ''}`;
}

/* ---------------- check-ins & renewals ---------------- */
function vAttendance() {
  const d = ui.attDate || today(); const log = checkins(d).slice().sort((a, b) => b.time.localeCompare(a.time));
  const inSet = new Set(log.map(c => c.id)); const qq = ui.attQ.trim().toLowerCase();
  const exact = qq ? activeMembers().filter(m => m.code.toLowerCase() === qq) : [];
  const cands = exact.length ? exact : activeMembers().filter(m => !qq || memberHay(m).includes(qq)).slice(0, 12);
  const m = mKey(d); const tally = {}; for (const [day, v] of Object.entries(S.attendance)) if (mKey(day) === m) for (const c of v.checkins) { tally[c.id] ||= { name: c.name, n: 0 }; tally[c.id].n++; }
  const top = Object.values(tally).sort((a, b) => b.n - a.n).slice(0, 6);
  return header('Member check-ins', `${log.length} check-ins on ${esc(fmtDate(d))}`, `<input type="date" id="attDate" class="field-inline" value="${d}" data-bind="attDate" aria-label="Date">`)
    + `<div class="grid2"><section class="panel"><div class="panel-head"><h2>Quick check-in</h2><span class="meta">Active members only</span></div>
      <input type="search" id="attSearch" class="field-inline" placeholder="Membership ID, name or phone" value="${esc(ui.attQ)}" data-bind="attQ" aria-label="Find member">
      <div class="list">${cands.map(x => `<div class="li"><div><div class="who">${esc(x.name)}</div><div class="meta"><span class="mid">${esc(x.code)}</span> · ${esc(x.plan)} · ${esc(x.phone || '')}</div></div>${inSet.has(x.id) ? '<span class="chip good">Checked in</span>' : `<button class="btn sm primary" data-act="checkin" data-id="${x.id}">Check in</button>`}</div>`).join('') || '<div class="empty">No active members match.</div>'}</div></section>
    <section class="panel"><div class="panel-head"><h2>Log · ${esc(fmtShort(d))}</h2><span class="meta">${log.length} visits</span></div>
      <div class="list">${log.map(c => `<div class="li"><div><div class="who">${esc(c.name)}</div><div class="meta">${esc(c.time)}</div></div><button class="btn sm danger" data-act="uncheck" data-id="${c.rowId}">Remove</button></div>`).join('') || '<div class="empty">No check-ins recorded for this day.</div>'}</div></section></div>
    <div class="grid3"><section class="panel"><div class="panel-head"><h2>Daily check-ins · 14 days</h2></div>${barChart(last14())}</section>
    <section class="panel"><div class="panel-head"><h2>Most regular · ${esc(fmtMonthS(m))}</h2></div><div class="list">${top.map(t => `<div class="li"><span>${esc(t.name)}</span><b>${t.n}</b></div>`).join('') || '<div class="empty">No visits this month yet.</div>'}</div></section></div>`;
}
function vRenewals() {
  const b = renewalBuckets(); const seg = ui.renewSeg; const rows = b[seg];
  const labels = { due7: 'Due in 7 days', due30: 'Due in 8–30 days', expired: 'Lapsed (last 60 days)' };
  return header('Renewals', `Send reminders and record renewals. ${canOffer() ? `You can add a personal offer within ${Number(S.settings.offerWindow)} days of a member’s renewal date.` : ''}`)
    + `<section class="panel"><div class="toolbar"><div class="seg" role="group" aria-label="Renewal window">${Object.entries(labels).map(([k, l]) => `<button data-act="renewSeg" data-v="${k}" aria-pressed="${seg === k}">${l} <span class="meta">${b[k].length}</span></button>`).join('')}</div></div>
    ${rows.length ? `<div class="list">${rows.map(m => renewalRow(m)).join('')}</div>` : '<div class="empty">Nobody in this window.</div>'}
    <div class="meta">The WhatsApp message includes the member’s personal offer when there is one. Reminder wording is in Gym settings.</div></section>`;
}

/* ---------------- enquiries & offers ---------------- */
function vEnquiries() {
  const all = S.enquiries.filter(e => ui.enqSource === 'all' || (e.source || 'Website form') === ui.enqSource); const open = all.filter(e => !['Joined', 'Not interested'].includes(e.status)); const rows = ui.enqFilter === 'open' ? open : all;
  const bySrc = k => S.enquiries.filter(e => (e.source || 'Website form') === k).length;
  return header('Enquiries', 'Free-trial requests from the website.')
    + `<div class="kpis">${kpi('New', all.filter(e => e.status === 'New').length, 'not contacted yet', { alert: all.some(e => e.status === 'New') })}${kpi('Trials booked', all.filter(e => e.status === 'Trial booked').length, 'awaiting visit')}${kpi(`Joined · ${esc(fmtMonthS(curMonth()))}`, all.filter(e => e.status === 'Joined' && mKey(String(e.created_at).slice(0, 10)) === curMonth()).length, 'from this month’s enquiries')}</div>
    <div class="grid2"><section class="panel"><h2>Funnel · 90 days</h2>${enquiryFunnel()}</section>
      <section class="panel"><h2>Where enquiries come from</h2>${donut([{ label: 'Chatbot', v: bySrc('Chatbot'), color: 'var(--accent)' }, { label: 'Website form', v: bySrc('Website form'), color: 'var(--accent-2)' }, { label: 'Other', v: S.enquiries.length - bySrc('Chatbot') - bySrc('Website form'), color: 'var(--bar2)' }], { sub: 'enquiries' })}</section></div>
    <section class="panel"><div class="toolbar"><div class="seg" role="group" aria-label="Filter">${[['open', 'Open'], ['all', 'All']].map(([k, l]) => `<button data-act="enqFilter" data-v="${k}" aria-pressed="${ui.enqFilter === k}">${l} <span class="meta">${k === 'open' ? open.length : all.length}</span></button>`).join('')}</div>
      <div class="seg" role="group" aria-label="Source">${[['all', 'All sources'], ['Chatbot', 'Chatbot'], ['Website form', 'Website form']].map(([k, l]) => `<button data-act="enqSource" data-v="${k}" aria-pressed="${ui.enqSource === k}">${l}</button>`).join('')}</div></div>
    <div class="tbl-wrap"><table><thead><tr><th>Received</th><th>Source</th><th>Name</th><th>Interested in</th><th>Best time</th><th>Message</th><th>Status</th><th></th></tr></thead><tbody>
    ${rows.map(e => { const when = new Date(e.created_at); const wa = waLink(e.phone, `Hi ${e.name.split(' ')[0]}, this is ${S.settings.gymName}. Thanks for your free-trial request! When would you like to come in?`);
      return `<tr><td>${esc(when.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))}<div class="meta">${esc(when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))}</div></td><td><span class="src ${e.source === 'Chatbot' ? 'bot' : ''}">${e.source === 'Chatbot' ? '💬 Chatbot' : esc(e.source || 'Website form')}</span></td><td><div class="who">${esc(e.name)}</div><div class="meta">${esc(e.phone)}${e.email ? ' · ' + esc(e.email) : ''}</div></td><td>${esc(e.interest || '—')}</td><td>${esc(e.preferred_time || '—')}</td><td style="max-width:280px">${esc(e.message || '—')}</td>
      <td><select class="field-inline" data-act-change="enqStatus" data-id="${e.id}" aria-label="Status for ${esc(e.name)}">${ENQ_STATUS.map(x => `<option ${x === e.status ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
      <td><div class="row-actions">${e.transcript ? `<button class="btn sm" data-act="enqChat" data-id="${e.id}">Read chat</button>` : ''}${wa ? `<a class="btn sm" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${e.status !== 'Joined' ? `<button class="btn sm primary" data-act="enqRegister" data-id="${e.id}">Register</button>` : ''}${isManager() ? `<button class="btn sm danger" data-act="enqDelete" data-id="${e.id}">Delete</button>` : ''}</div></td></tr>`; }).join('')}
    </tbody></table>${rows.length ? '' : '<div class="empty">No enquiries here. Requests from the website’s free-trial form appear here.</div>'}</div></section>`;
}
function offerState(o) { if (!o.active) return { label: 'Hidden', cls: 'neutral' }; if (o.valid_until && o.valid_until < today()) return { label: 'Expired', cls: 'bad' }; return { label: 'Live', cls: 'good' }; }
function vOffers() {
  const os = S.offers; const personal = S.memberOffers.filter(o => o.status === 'active');
  return header('Offers', 'Website & member offers, plus personal renewal offers.', isManager() ? `<button class="btn primary" data-act="addOffer">Add offer</button>` : '')
    + `<section class="panel"><h2>Website & member offers</h2><div class="tbl-wrap"><table><thead><tr><th>Offer</th><th>Type</th><th>Badge</th><th>Shown to</th><th>Valid till</th><th>Status</th><th></th></tr></thead><tbody>
    ${os.slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map(o => { const s = offerState(o); return `<tr><td><div class="who">${esc(o.title)}</div><div class="meta">${esc(o.highlight ? o.highlight + ' · ' : '')}${esc(o.details || '')}</div>${(o.price_rows || []).length ? `<div class="meta">${(o.price_rows || []).map(r => `${esc(r.label)}: ${r.was ? '<s>₹' + Number(r.was).toLocaleString('en-IN') + '</s> ' : ''}₹${Number(r.now).toLocaleString('en-IN')}`).join(' · ')}</div>` : ''}</td><td>${esc(OFFER_KINDS[o.kind || 'seasonal'] || o.kind)}</td><td>${o.tag ? `<span class="chip neutral">${esc(o.tag)}</span>` : '—'}</td><td>${esc(AUD[o.audience] || o.audience)}</td><td>${esc(o.valid_until ? fmtDate(o.valid_until) : 'No end date')}</td><td><span class="chip ${s.cls}">${s.label}</span></td><td><div class="row-actions">${isManager() ? `<button class="btn sm" data-act="editOffer" data-id="${o.id}">Edit</button><button class="btn sm danger" data-act="delOffer" data-id="${o.id}">Delete</button>` : ''}</div></td></tr>`; }).join('')}
    </tbody></table>${os.length ? '' : '<div class="empty">No offers yet.</div>'}</div></section>
    <section class="panel"><h2>Personal renewal offers (active)</h2>${personal.length ? `<div class="tbl-wrap"><table><thead><tr><th>Member</th><th>Offer</th><th>By</th><th>Valid till</th><th>Renewal date</th></tr></thead><tbody>${personal.map(o => { const m = S.members[o.member_id]; return m ? `<tr><td><a class="who" href="#member-${m.id}">${esc(m.name)}</a> <span class="mid">${esc(m.code)}</span></td><td>${esc(o.title)}<div class="meta">${esc(o.details || '')}</div></td><td>${esc(o.created_by_name || '')}</td><td>${esc(o.valid_until ? fmtDate(o.valid_until) : '—')}</td><td>${esc(fmtDate(m.expiryDate))}</td></tr>` : ''; }).join('')}</tbody></table></div>` : '<div class="empty">No personal offers right now. Add them from Renewals or a member’s profile.</div>'}</section>`;
}

/* ======================================================================
   OWNER: approvals, finance, payroll, team & access
   ====================================================================== */
function vApprovals() {
  const pend = S.requests.filter(r => r.status === 'pending'); const ext = S.profiles.filter(p => p.extension_requested_at && p.id !== me.id);
  const done = S.requests.filter(r => r.status !== 'pending').slice(0, 15);
  const memberPayloadKey = { name: 'name', phone: 'phone', email: 'email', height_cm: 'heightCm', goal: 'goal', source: 'source', referred_by: 'referredBy', join_date: 'joinDate', notes: 'notes', brought_by: 'broughtBy' };
  const wkPend = (S.wplans || []).filter(p => p.status === 'pending');
  return header('Approvals', 'Requests that need the owner’s decision.')
    + (wkPend.length ? `<section class="panel"><div class="panel-head"><h2>Workout plans to approve</h2><span class="meta">${wkPend.length} pending · all plans are under <a href="#workouts">Workout plans</a></span></div>
    <div class="list">${wkPend.map(p => `<div class="li"><div><b>${esc(p.title)}</b><div class="meta">${esc(wkLevel(p.level))} · ${esc(money(p.price))} · ${(p.days || []).length} workouts · by ${esc(p.author_name || personName(p.author_id) || 'a trainer')}</div></div>
      <div class="actions"><button class="btn sm" data-act="wkView" data-id="${p.id}">View</button><button class="btn sm" data-act="wkStatus" data-id="${p.id}" data-v="draft">Send back</button><button class="btn sm primary" data-act="wkStatus" data-id="${p.id}" data-v="published">Approve & publish</button></div></div>`).join('')}</div></section>` : '')
    + `<section class="panel"><div class="panel-head"><h2>Member detail changes & exports</h2><span class="meta">${pend.length} pending</span></div>
    ${pend.length ? `<div class="list">${pend.map(r => { const m = r.member_id ? S.members[r.member_id] : null;
      const body = r.kind === 'edit_member' ? `<ul class="diff">${Object.entries(r.payload || {}).map(([k, v]) => `<li><b>${esc(FIELD_LABELS[k] || k)}</b>: <span class="old">${esc(fmtField(k, m ? m[memberPayloadKey[k]] : ''))}</span> → ${esc(fmtField(k, v))}</li>`).join('')}</ul>` : '<div>Download a CSV of all members’ details (one download, valid 48 hours).</div>';
      return `<div class="li" style="align-items:flex-start"><div><b>${r.kind === 'edit_member' ? `Edit ${m ? esc(m.name) + ' <span class="mid">' + esc(m.code) + '</span>' : 'member'}` : 'Export member list'}</b><div class="meta">Requested by ${esc(r.requested_by_name || 'staff')} · ${esc(new Date(r.created_at).toLocaleString())}${r.reason ? ' · “' + esc(r.reason) + '”' : ''}</div>${body}</div>
      <div class="actions"><button class="btn sm" data-act="decide" data-id="${r.id}" data-v="0">Reject</button><button class="btn sm primary" data-act="decide" data-id="${r.id}" data-v="1">Approve</button></div></div>`; }).join('')}</div>` : '<div class="empty">Nothing waiting. 🎉</div>'}</section>
    <section class="panel"><div class="panel-head"><h2>Access extension requests</h2><span class="meta">${ext.length} pending</span></div>
    ${ext.length ? `<div class="list">${ext.map(p => `<div class="li"><div><b>${esc(p.full_name || p.email)}</b> <span class="meta">${esc(ROLE_LABEL[p.role] || p.role)} · ${esc(p.email)}</span><div class="meta">Access ${p.access_until ? 'ended ' + esc(fmtDate(p.access_until)) : 'has no end date'} · asked ${esc(new Date(p.extension_requested_at).toLocaleDateString())}${p.extension_note ? ' · “' + esc(p.extension_note) + '”' : ''}</div></div>
      <div class="actions">${[['3', '+3 months'], ['6', '+6 months'], ['12', '+1 year']].map(([n, l]) => `<button class="btn sm primary" data-act="extendAccess" data-id="${p.id}" data-v="${n}">${l}</button>`).join('')}<button class="btn sm" data-act="dismissExtension" data-id="${p.id}">Decline</button></div></div>`).join('')}</div>` : '<div class="empty">No extension requests.</div>'}</section>
    <section class="panel"><h2>Recently decided</h2>${done.length ? `<div class="tbl-wrap"><table><thead><tr><th>Request</th><th>By</th><th>Decision</th><th>When</th></tr></thead><tbody>${done.map(r => `<tr><td>${r.kind === 'edit_member' ? 'Edit ' + esc(S.members[r.member_id]?.name || 'member') : 'Export members'}</td><td>${esc(r.requested_by_name || '')}</td><td><span class="chip ${r.status === 'approved' ? 'good' : 'bad'}">${esc(r.status)}</span>${r.kind === 'export_members' && r.used_at ? ' <span class="meta">downloaded</span>' : ''}</td><td>${esc(r.decided_at ? new Date(r.decided_at).toLocaleString() : '')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No decisions yet.</div>'}</section>`;
}

function vFinance() {
  const m = ui.finMonth || curMonth(); const f = financeMonth(m);
  const ps = payments(m); const byType = { registration: 0, new: 0, renewal: 0, workout_plan: 0 }; for (const p of ps) byType[p.type] = (byType[p.type] || 0) + Number(p.amount || 0);
  const cats = {}; for (const e of f.exp) cats[e.category] = (cats[e.category] || 0) + Number(e.amount || 0); if (f.sal) cats['Salaries (payroll)'] = f.sal;
  const catRows = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  const hist = []; for (let i = 5; i >= 0; i--) { const k = shiftMonth(m, -i); const fm = financeMonth(k); hist.push({ k, tick: fmtMonthS(k), a: fm.income, b: fm.out, net: fm.net, hl: i === 0 }); }
  const max = Math.max(f.income, f.out, 1); const projPayroll = list('staff').filter(s => S.pay[s.id] && !S.payroll.some(p => p.staff_id === s.id && p.month === m)).reduce((s, x) => s + payrollFor(x.id, m).net, 0);
  return header('Income & Expenses', `Owner view · ${esc(fmtMonth(m))}`, `<input type="month" id="finMonth" class="field-inline" value="${m}" data-bind="finMonth" aria-label="Month"><button class="btn" data-act="exportFinance">Export CSV</button><button class="btn primary" data-act="addExpense">Add expense</button>`)
    + `<div class="grid2">
      <section class="panel"><h2>This month at a glance</h2><div class="cmp">
        <div class="cmp-row"><span>Income</span><div><div class="bar inc" style="width:${(f.income / max * 100).toFixed(1)}%"></div></div><b class="pos">${esc(money(f.income))}</b></div>
        <div class="cmp-row"><span>Expenses</span><div><div class="bar exp" style="width:${(f.out / max * 100).toFixed(1)}%"></div></div><b>${esc(money(f.out))}</b></div>
        <div class="net"><span>${f.net >= 0 ? 'Profit' : 'Loss'} for ${esc(fmtMonthS(m))}${f.income && f.net >= 0 ? ` · ${Math.round(f.net / f.income * 100)}% margin` : ''}</span><b class="${f.net >= 0 ? 'pos' : 'negv'}">${esc(money(f.net))}</b></div>
        ${projPayroll ? `<div class="meta">Salaries not yet paid this month: about ${esc(money(projPayroll))}. They count once you mark them paid in Payroll.</div>` : ''}
      </div></section>
      <section class="panel"><div class="panel-head"><h2>6-month trend</h2><span class="legend"><span><i style="background:var(--good)"></i>Income</span><span><i style="background:var(--accent-2)"></i>Expenses</span></span></div>${dualChart(hist, { fmt: moneyK, labels: ['Income', 'Expenses'] })}
        <div class="meta">${hist.map(h => `${esc(h.tick)}: <b class="${h.net >= 0 ? 'pos' : 'negv'}">${esc(moneyK(h.net))}</b>`).join(' · ')}</div></section>
    </div>
    <div class="grid2">
      <section class="panel"><h2>Income breakdown</h2><div class="breakdown">${[['Registration fees', byType.registration], ['New memberships', byType.new], ['Renewals', byType.renewal], ['Workout plans', byType.workout_plan]].map(([k, v]) => `<div class="srcbar"><span>${k}</span><div class="progress"><i style="width:${f.income ? Math.round(v / f.income * 100) : 0}%;background:var(--good)"></i></div><b style="text-align:right">${esc(moneyK(v))}</b></div>`).join('')}</div><div class="meta">${ps.length} payments recorded this month.</div></section>
      <section class="panel"><h2>Expense breakdown</h2>${catRows.length ? `<div class="breakdown">${catRows.map(([k, v]) => `<div class="srcbar"><span>${esc(k)}</span><div class="progress"><i style="width:${Math.round(v / f.out * 100)}%;background:var(--accent-2)"></i></div><b style="text-align:right">${esc(moneyK(v))}</b></div>`).join('')}</div>` : '<div class="empty">No expenses this month yet.</div>'}</section>
    </div>
    <section class="panel"><div class="panel-head"><h2>Expenses · ${esc(fmtMonth(m))}</h2><span class="meta">${f.exp.length} entries · ${esc(money(f.expTotal))}</span></div>
      ${f.exp.length ? `<div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Paid to</th><th>Mode</th><th class="num">Amount</th><th></th></tr></thead><tbody>${f.exp.map(e => `<tr><td>${esc(fmtDate(e.spent_on))}</td><td>${esc(e.category)}</td><td>${esc(e.description || '—')}</td><td>${esc(e.vendor || '—')}</td><td>${esc(e.mode || '—')}</td><td class="num">${esc(money(e.amount))}</td><td><div class="row-actions"><button class="btn sm" data-act="editExpense" data-id="${e.id}">Edit</button><button class="btn sm danger" data-act="delExpense" data-id="${e.id}">Delete</button></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No expenses recorded for this month. Use Add expense for bills like electricity, rent and water.</div>'}
    </section>`;
}

function vPayroll() {
  const m = ui.payMonth || curMonth(); const team = list('staff').filter(s => s.active !== false || S.payroll.some(p => p.staff_id === s.id && p.month === m)).sort((a, b) => a.code.localeCompare(b.code));
  const rows = team.map(s => ({ s, p: payrollFor(s.id, m) }));
  const total = rows.reduce((t, r) => t + (r.p.saved ? Number(r.p.saved.net_pay) : r.p.net), 0); const paid = rows.filter(r => r.p.saved);
  return header('Payroll', `${esc(fmtMonth(m))} · ${Number(S.settings.paidLeaves)} paid leave days per employee per month, no carry forward`, `<input type="month" id="payMonth" class="field-inline" value="${m}" data-bind="payMonth" aria-label="Payroll month"><button class="btn" data-act="exportPayroll">Export CSV</button>`)
    + `<div class="kpis">${kpi('Total payroll', esc(moneyK(total)), 'after leave deductions & incentives')}${kpi('Paid', `${paid.length} / ${rows.length}`, esc(money(paid.reduce((t, r) => t + Number(r.p.saved.net_pay), 0))))}${kpi('Loss-of-pay days', rows.reduce((t, r) => t + r.p.lop, 0), 'across the team')}${kpi('Incentives earned', esc(moneyK(rows.reduce((t, r) => t + r.p.incentive, 0))), `${rows.filter(r => r.p.met).length} people hit all targets`)}</div>
    <section class="panel"><div class="tbl-wrap"><table><thead><tr><th>Employee</th><th class="num">Salary</th><th class="num">Present</th><th class="num">Absent</th><th class="num">Paid leave</th><th class="num">LOP</th><th class="num">Incentive</th><th class="num">Net pay</th><th>Status</th><th></th></tr></thead><tbody>
    ${rows.map(({ s, p }) => `<tr><td><div class="who">${esc(s.name)}</div><div class="meta"><span class="empcode">${esc(s.code)}</span> · ${esc(s.title)}${s.weeklyOff ? ' · off ' + esc(s.weeklyOff.slice(0, 3)) : ''}</div></td>
      <td class="num">${p.salary ? esc(money(p.salary)) : '<span class="meta">not set</span>'}</td><td class="num">${p.present}/${p.elapsed}</td><td class="num">${p.absent}</td><td class="num">${p.paidLeave}/${p.allowance}</td>
      <td class="num">${p.lop ? `<span class="negv">${p.lop}d · −${esc(moneyK(p.lopAmt))}</span>` : '—'}</td><td class="num">${p.incentive ? `<span class="pos">${esc(money(p.incentive))}</span>` : p.potential ? `<span class="meta">${esc(money(p.potential))} if met</span>` : '—'}</td>
      <td class="num"><b>${esc(money(p.saved ? p.saved.net_pay : p.net))}</b></td><td>${p.saved ? `<span class="chip good">Paid ${esc(fmtShort(p.saved.paid_on))}</span>` : m < curMonth() ? '<span class="chip warn">Due</span>' : '<span class="chip neutral">In progress</span>'}</td>
      <td><div class="row-actions">${p.saved ? `<button class="btn sm" data-act="unpay" data-id="${p.saved.id}">Undo</button>` : `<button class="btn sm primary" data-act="pay" data-id="${s.id}" ${p.salary ? '' : 'disabled'}>Review &amp; pay</button>`}${s.profileId ? `<button class="btn sm" data-act="viewEmp" data-id="${s.id}">Dashboard</button>` : ''}</div></td></tr>`).join('')}
    </tbody></table>${rows.length ? '' : '<div class="empty">No employees yet. Add them in Team.</div>'}</div>
    <div class="meta">Net pay = salary (pro-rated if they joined this month) − loss of pay + incentive. Loss of pay = absent days beyond the ${Number(S.settings.paidLeaves)} paid leave days × salary ÷ working days. Weekly offs aren’t counted as absences. Change the leave allowance in Gym settings.</div></section>`;
}

function vStaff() {
  const m = ui.staffMonth || curMonth(); const staff = list('staff').sort((a, b) => a.code.localeCompare(b.code));
  return header('Team', `${staff.filter(s => s.active !== false).length} active employees`, `<input type="month" id="staffMonth" class="field-inline" value="${m}" data-bind="staffMonth" aria-label="Month">${isOwner() ? '<button class="btn primary" data-act="addStaff">Add employee</button>' : ''}`)
    + `<section class="panel"><div class="tbl-wrap"><table><thead><tr><th>Employee</th><th>Phone</th><th>Shift</th><th>Weekly off</th><th>Login</th><th class="num">Present · ${esc(fmtMonthS(m))}</th>${isOwner() ? '<th class="num">Salary</th>' : ''}<th></th></tr></thead><tbody>
    ${staff.map(s => { const p = S.profiles.find(x => x.id === s.profileId); const days = S.staffAtt.filter(a => a.staff_id === s.id && mKey(a.work_date) === m).reduce((t, a) => t + (a.status === 'leave' ? 0 : a.status === 'half' ? 0.5 : a.clock_in || a.status === 'present' ? 1 : 0), 0);
      return `<tr><td><div class="who">${esc(s.name)}${s.active === false ? ' <span class="chip neutral">inactive</span>' : ''}</div><div class="meta"><span class="empcode">${esc(s.code)}</span> · ${esc(s.title)}${s.joinDate ? ' · joined ' + esc(fmtDate(s.joinDate)) : ''}</div></td><td>${esc(s.phone || '—')}</td><td>${esc(s.shift || '—')}</td><td>${esc(s.weeklyOff || 'None')}</td>
      <td>${s.profileId ? `<span class="chip good">${esc(p ? ROLE_LABEL[roleOf(p)] : 'Linked')}</span>` : '<span class="chip warn">No login</span>'}</td><td class="num">${days}</td>${isOwner() ? `<td class="num">${S.pay[s.id] ? esc(money(S.pay[s.id])) : '—'}</td>` : ''}
      <td><div class="row-actions"><button class="btn sm" data-act="staffAtt" data-id="${s.id}">Attendance</button>${isOwner() ? `<button class="btn sm" data-act="staffTarget" data-id="${s.id}">Targets</button><button class="btn sm" data-act="editStaff" data-id="${s.id}">Edit</button>${s.profileId ? `<button class="btn sm" data-act="viewEmp" data-id="${s.id}">Dashboard</button>` : ''}` : ''}</div></td></tr>`; }).join('')}
    </tbody></table>${staff.length ? '' : `<div class="empty">No employees yet.${isOwner() ? ' Use Add employee. Each one gets an Employee ID automatically.' : ''}</div>`}</div></section>`;
}

function vTargets() {
  const m = ui.tMonth || curMonth(); const a = achieved(m), t = S.targets[m] || {};
  const hist = []; for (let i = 5; i >= 0; i--) { const k = shiftMonth(m, -i); hist.push({ k, tick: fmtMonthS(k), target: Number((S.targets[k] || {}).revenue || 0), actual: achieved(k).revenue, hl: i === 0 }); }
  const team = list('staff').filter(s => s.active !== false).sort((x, y) => x.code.localeCompare(y.code));
  return header('Targets', `Gym and team targets · ${esc(fmtMonth(m))}`, `<input type="month" id="tMonth" class="field-inline" value="${m}" data-bind="tMonth" aria-label="Month">${isManager() ? `<button class="btn primary" data-act="setTargets">Set gym targets</button>` : ''}`)
    + `<section class="panel"><h2>Gym targets</h2><div class="tgt-grid">${progressRow('Revenue collected', a.revenue, t.revenue, money)}${progressRow('New members', a.newMembers, t.newMembers)}${progressRow('Renewals', a.renewals, t.renewals)}${progressRow('Total check-ins', a.checkins, t.checkins)}</div></section>
    <section class="panel"><div class="panel-head"><h2>Team targets & incentives</h2>${isOwner() ? '<span class="meta">Only the owner sets personal targets and incentives</span>' : ''}</div><div class="tbl-wrap"><table><thead><tr><th>Employee</th><th class="num">New members</th><th class="num">Renewals</th><th class="num">Revenue</th><th class="num">Incentive</th><th></th></tr></thead><tbody>
    ${team.map(s => { const tg = targetFor(s.id, m); const ach = s.profileId ? personalAchieved(s.profileId, m) : { newMembers: 0, renewals: 0, revenue: 0 }; const p = payrollFor(s.id, m);
      return `<tr><td><div class="who">${esc(s.name)}</div><div class="meta"><span class="empcode">${esc(s.code)}</span> · ${esc(s.title)}</div></td><td class="num">${ach.newMembers}${tg.new_members ? ' / ' + tg.new_members : ''}</td><td class="num">${ach.renewals}${tg.renewals ? ' / ' + tg.renewals : ''}</td><td class="num">${esc(moneyK(ach.revenue))}${tg.revenue ? ' / ' + esc(moneyK(tg.revenue)) : ''}</td><td class="num">${p.potential ? `<span class="chip ${p.met ? 'good' : 'neutral'}">${esc(money(p.potential))}${p.met ? ' earned' : ''}</span>` : '—'}</td><td>${isOwner() ? `<button class="btn sm" data-act="staffTarget" data-id="${s.id}">Set</button>` : ''}</td></tr>`; }).join('')}
    </tbody></table>${team.length ? '' : '<div class="empty">No employees yet.</div>'}</div></section>
    <section class="panel"><div class="panel-head"><h2>Revenue · 6 months</h2><span class="legend"><span><i style="background:var(--surface-2);border:1px dashed var(--bar2)"></i>Target</span><span><i style="background:var(--bar2)"></i>Achieved</span></span></div>${pairChart(hist, { fmt: moneyK })}</section>`;
}

const eqQty = e => e.unit === 'kg' ? `${Number(e.qty).toLocaleString('en-IN')} kg` : String(Number(e.qty || 1));
const eqLine = e => e.cost ? e.cost.unitPrice * Number(e.qty || 1) : 0;
const eqGst = e => e.cost ? eqLine(e) * e.cost.gstPct / 100 : 0;
const svcSpend = e => e.logs.reduce((t, l) => t + Number(l.cost || 0), 0);
function vEquipment() { return isManager() ? vEquipmentFull() : vEquipmentFloor(); }
function vEquipmentFull() {
  const all = list('equipment').map(e => ({ ...e, st: eqState(e), next: nextService(e) }));
  const cats = EQ_CATS.filter(c => all.some(e => e.category === c));
  let rows = all.slice().sort((a, b) => (EQ_CATS.indexOf(a.category) - EQ_CATS.indexOf(b.category)) || a.name.localeCompare(b.name));
  const c = { all: rows.length, attention: rows.filter(r => ['bad', 'warn'].includes(r.st.cls)).length };
  if (ui.eqFilter === 'attention') rows = rows.filter(r => ['bad', 'warn'].includes(r.st.cls));
  if (ui.eqCat && ui.eqCat !== 'all') rows = rows.filter(r => r.category === ui.eqCat);
  const own = isOwner();
  let kpis = '';
  if (own) {
    const line = all.reduce((t, e) => t + eqLine(e), 0), gst = all.reduce((t, e) => t + eqGst(e), 0), svc = all.reduce((t, e) => t + svcSpend(e), 0);
    const quotes = [...new Set(all.map(e => e.quoteNo).filter(Boolean))];
    kpis = `<div class="kpis">${kpi('Equipment cost', esc(money(line + gst)), `${esc(money(line))} + ${esc(money(gst))} GST`)}${kpi('Items', String(all.length), `${all.filter(e => e.intervalDays).length} on a service schedule`)}${kpi('Service spend', esc(money(svc)), (n => `${n} service${n === 1 ? '' : 's'} logged`)(all.reduce((t, e) => t + e.logs.length, 0)))}${kpi('Purchase dates', String(all.filter(e => e.purchaseDate).length) + ' / ' + all.length, quotes.length ? 'Quote ' + esc(quotes.join(', ')) : 'Add them when items arrive', { alert: all.some(e => !e.purchaseDate) })}</div>`;
  }
  return header('Equipment', `${c.all} items · ${c.attention} need attention${own ? '' : ' · prices are visible to the owner only'}`, `<button class="btn primary" data-act="addEquipment">Add equipment</button>`) + kpis
    + `<section class="panel"><div class="toolbar"><div class="seg" role="group" aria-label="Filter">${[['all', 'All'], ['attention', 'Needs attention']].map(([k, l]) => `<button data-act="eqFilter" data-v="${k}" aria-pressed="${ui.eqFilter === k}">${l} <span class="meta">${c[k]}</span></button>`).join('')}</div>
      <select class="field-inline eq-cat" data-act-change="eqCat" aria-label="Category"><option value="all">All categories</option>${cats.map(k => `<option ${ui.eqCat === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></div>
    <div class="tbl-wrap"><table class="eq-tbl"><thead><tr><th>Equipment</th><th>Category</th><th class="num">Qty</th><th>Purchased</th><th>Next service</th><th>Status</th>${own ? '<th class="num">Cost (incl. GST)</th>' : ''}<th></th></tr></thead><tbody>
    ${rows.map(e => `<tr><td><button class="linkish who" data-act="eqDetails" data-id="${e.id}">${esc(e.name)}</button><div class="meta">${esc([e.brand, e.model].filter(Boolean).join(' '))}</div></td><td>${esc(e.category || '')}</td><td class="num">${esc(eqQty(e))}</td>
      <td>${e.purchaseDate ? esc(fmtDate(e.purchaseDate)) : '<span class="meta">Not set</span>'}</td>
      <td>${e.intervalDays ? `${e.next ? esc(fmtDate(e.next)) + ' ' : ''}<span class="meta">every ${Number(e.intervalDays)}d</span>` : '<span class="meta">No schedule</span>'}</td><td><span class="chip ${e.st.cls}">${esc(e.st.label)}</span></td>
      ${own ? `<td class="num">${e.cost ? esc(money(eqLine(e) + eqGst(e))) + `<div class="meta">${esc(eqQty(e))} × ${esc(money(e.cost.unitPrice))}${e.unit === 'kg' ? '/kg' : ''}</div>` : '<span class="meta">Not set</span>'}</td>` : ''}
      <td><div class="row-actions">${e.intervalDays || e.logs.length ? `<button class="btn sm primary" data-act="logService" data-id="${e.id}">Log service</button>` : ''}<button class="btn sm" data-act="eqDetails" data-id="${e.id}">Details</button><button class="btn sm" data-act="editEquipment" data-id="${e.id}">Edit</button></div></td></tr>`).join('')}
    </tbody></table>${rows.length ? '' : `<div class="empty">${c.all ? 'Nothing here.' : 'No equipment yet.'}</div>`}</div></section>`;
}
function vEquipmentFloor() {
  const m = EQ_MUSCLES.find(x => x[0] === ui.eqMuscle) || EQ_MUSCLES[0];
  const all = list('equipment').filter(e => e.muscles !== '—');
  const rows = m[0] === 'all' ? all : all.filter(e => m[1].test(e.muscles || '') || (m[0] !== 'Full body' && m[0] !== 'Cardio' && /full body/i.test(e.muscles || '')));
  const groups = EQ_CATS.map(c => [c, rows.filter(e => e.category === c).sort((a, b) => a.name.localeCompare(b.name))]).filter(g => g[1].length);
  const down = all.filter(e => e.status !== 'Working');
  return header('Equipment', 'What is on the floor and what each one trains')
    + (down.length ? `<div class="banner">Not in use right now: ${down.map(e => `<b>${esc(e.name)}</b> (${esc(e.status.toLowerCase())})`).join(', ')}. Tell the manager if you spot anything else.</div>` : '')
    + `<section class="panel"><div class="toolbar"><div class="seg wrap" role="group" aria-label="Find by muscle">${EQ_MUSCLES.map(([k]) => `<button data-act="eqMuscle" data-v="${esc(k)}" aria-pressed="${m[0] === k}">${esc(k === 'all' ? 'All' : k)}</button>`).join('')}</div></div>
    ${groups.map(([cat, list]) => `<h3 class="eq-h">${esc(cat)} <span class="meta">${list.length}</span></h3><ul class="eq-floor">${list.map(e => `<li><div class="eq-top"><b>${esc(e.name)}</b>${Number(e.qty) > 1 || e.unit === 'kg' ? `<span class="meta">× ${esc(eqQty(e))}</span>` : ''}${e.status !== 'Working' ? `<span class="chip ${e.status === 'Out of order' ? 'bad' : 'warn'}">${esc(e.status)}</span>` : ''}</div>
      <div class="eq-use">${esc(e.workouts || '')}</div>${e.muscles ? `<div class="eq-mus">${e.muscles.split(/,\s*|\s+and\s+(?=heart)/).map(x => `<span>${esc(x.charAt(0).toUpperCase() + x.slice(1))}</span>`).join('')}</div>` : ''}</li>`).join('')}</ul>`).join('') || '<div class="empty">No equipment for this muscle group.</div>'}</section>`;
}

function accessChip(p) {
  if (!p.access_until) return '<span class="chip neutral">No end date</span>';
  const d = diffDays(p.access_until, today());
  return d < 0 ? `<span class="chip bad">Expired ${esc(fmtShort(p.access_until))}</span>` : d <= 14 ? `<span class="chip warn">Ends in ${d}d</span>` : `<span class="chip good">Until ${esc(fmtDate(p.access_until))}</span>`;
}
function vTeam() {
  const staffLogins = S.profiles.filter(p => p.role !== 'member' && !(p.role === 'pending' && p.portal === 'member'));
  const pending = staffLogins.filter(p => p.role === 'pending');
  const active = staffLogins.filter(p => p.role !== 'pending');
  const memberLogins = S.profiles.filter(p => p.role === 'member' || (p.role === 'pending' && p.portal === 'member'));
  const staffList = list('staff').sort((a, b) => a.code.localeCompare(b.code)); const linkedTo = pid => staffList.find(s => s.profileId === pid);
  const inv = S.invitations.filter(i => i.status === 'pending');
  const roleSel = (p, attr) => `<select class="field-inline" ${attr} aria-label="Role">${['pending', ...STAFF_ROLES].map(r => `<option value="${r}" ${p.role === r ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select>`;
  const empSel = p => { if (p.role === 'owner') return `<span class="chip neutral">Owner profile${p.owner_code ? ' · ' + esc(p.owner_code) : ''}</span>`; const ln = linkedTo(p.id); return `<select class="field-inline" data-act-change="linkStaff" data-id="${p.id}" aria-label="Employee record"><option value="">Not linked</option>${staffList.map(s => `<option value="${s.id}" ${ln && ln.id === s.id ? 'selected' : ''} ${s.profileId && s.profileId !== p.id ? 'disabled' : ''}>${esc(s.code)} · ${esc(s.name)}</option>`).join('')}</select>`; };
  return header('Logins & Access', 'Invite people, choose their role and how long their access lasts.', `<button class="btn" data-act="inviteMember">Invite member</button><button class="btn primary" data-act="inviteStaff">Invite team member</button>`)
    + recoveryPanel()
    + `<div class="kpis">${kpi('Team logins', active.length, 'Owner/Admin, Manager, Trainer, Receptionist')}${kpi('Waiting for approval', pending.length, 'signed up themselves', { alert: pending.length > 0 })}${kpi('Invitations sent', inv.length, 'not accepted yet')}${kpi('Member logins', memberLogins.filter(p => p.role === 'member').length, 'using the Member portal')}</div>
    ${pending.length ? `<section class="panel"><h2>Waiting for approval</h2><div class="tbl-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Signed up</th><th>Give role</th></tr></thead><tbody>${pending.map(p => `<tr><td class="who">${esc(p.full_name || '')}</td><td>${esc(p.email)}</td><td>${esc(fmtDate(String(p.created_at).slice(0, 10)))}</td><td>${roleSel(p, `data-act-change="setRole" data-id="${p.id}"`)}</td></tr>`).join('')}</tbody></table></div><div class="meta">Approving a self sign-up gives access with no end date. Set an end date afterwards, or use <b>Invite team member</b> to choose the period up front.</div></section>` : ''}
    <section class="panel"><h2>Team logins</h2><div class="tbl-wrap"><table><thead><tr><th>Name</th><th>Role & dashboard</th><th>Employee record</th><th>Access until</th><th></th></tr></thead><tbody>
    ${active.map(p => { const self = p.id === me.id; return `<tr><td><div class="who">${esc(p.full_name || '')}${self ? ' <span class="meta">(you)</span>' : ''}</div><div class="meta">${esc(p.email)}</div>${p.extension_requested_at ? '<span class="chip warn">Asked for extension</span>' : ''}</td>
      <td>${self ? `<span class="chip neutral">${ROLE_LABEL[p.role]}</span>` : roleSel(p, `data-act-change="setRole" data-id="${p.id}"`)}</td><td>${empSel(p)}</td>
      <td>${self ? accessChip(p) : `<div class="actions">${accessChip(p)}<input type="date" class="field-inline" value="${p.access_until || ''}" data-act-change="setAccess" data-id="${p.id}" aria-label="Access until"><button class="btn sm" data-act="clearAccess" data-id="${p.id}" title="Remove end date">No end</button></div>`}</td>
      <td>${!self && linkedTo(p.id) ? `<button class="btn sm" data-act="viewEmp" data-id="${linkedTo(p.id).id}">View dashboard</button>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div></section>
    ${inv.length ? `<section class="panel"><h2>Invitations not yet accepted</h2><div class="tbl-wrap"><table><thead><tr><th>Email</th><th>Role</th><th>Access until</th><th>Sent</th><th></th></tr></thead><tbody>${inv.map(i => `<tr><td>${esc(i.email)}<div class="meta">${esc(i.full_name || '')}</div></td><td>${esc(ROLE_LABEL[i.role])}${i.member_id && S.members[i.member_id] ? ' · ' + esc(S.members[i.member_id].code) : ''}</td><td>${esc(i.access_until ? fmtDate(i.access_until) : 'No end date')}</td><td>${esc(fmtDate(String(i.created_at).slice(0, 10)))}</td><td><div class="row-actions"><button class="btn sm" data-act="resendInvite" data-id="${i.id}">Resend email</button><button class="btn sm danger" data-act="cancelInvite" data-id="${i.id}">Cancel</button></div></td></tr>`).join('')}</tbody></table></div></section>` : ''}
    <section class="panel"><h2>Member logins</h2><div class="tbl-wrap"><table><thead><tr><th>Name</th><th>Membership</th><th>Status</th><th>Access until</th><th></th></tr></thead><tbody>
    ${memberLogins.map(p => { const m = p.member_id && S.members[p.member_id]; return `<tr><td><div class="who">${esc(p.full_name || '')}</div><div class="meta">${esc(p.email)}</div></td><td>${m ? `<a class="mid who" href="#member-${p.member_id}">${esc(m.code)}</a> ${esc(m.name)}` : '—'}</td><td>${p.role === 'member' ? '<span class="chip good">Linked</span>' : '<span class="chip warn">Not linked</span>'}${p.extension_requested_at ? ' <span class="chip warn">Asked for extension</span>' : ''}</td>
      <td>${p.role === 'member' ? `<div class="actions">${accessChip(p)}<input type="date" class="field-inline" value="${p.access_until || ''}" data-act-change="setAccess" data-id="${p.id}" aria-label="Access until"></div>` : '—'}</td><td>${p.role === 'member' ? `<button class="btn sm danger" data-act="unlinkMember" data-id="${p.id}">Remove access</button>` : ''}</td></tr>`; }).join('')}
    </tbody></table>${memberLogins.length ? '' : '<div class="empty">No member logins yet. Use Invite member, or members can sign up from the website and link with their Membership ID.</div>'}</div></section>`;
}

/* ======================================================================
   OWNER: photos & logo (the moving photo backdrop and the logo intros)
   ====================================================================== */
function vThemes() {
  return header('Photos & logo', 'Gym photos play behind the website, Member portal and this dashboard, moving like a slow film. Choose which photos play, how fast they change, and which logo animations open each page. Changes go live straight away.')
    + photosPanel() + logoPanel();
}
const reelCfg = () => S.content.logo_reel || DEFAULT_CONTENT.logo_reel;
const saveContent = (key, value, msg = 'Website updated') => mutate(() => q(supabase.from('site_content').upsert({ key, value })), msg);
const photoCfg = () => photoReel(S.content);
function photosPanel() {
  const r = photoCfg(); const own = isManager(); const dis = own ? '' : 'disabled';
  return `<section class="panel"><div class="panel-head"><h2>Gym photos</h2><span class="meta">${r.photos.filter(p => p.enabled !== false).length} of ${r.photos.length} on</span></div>
    <p class="meta" style="margin:0">Studio photos fill the background and change on their own. On the website each page rotates only its own photos, shown under each picture.${own ? '' : ' Only the owner or a manager can change these.'}</p>
    <div class="ph-ctl"><label class="lbl" for="phSecs">Change photo every</label><select id="phSecs" class="field-inline" data-act-change="phSecs" ${dis}>${[5, 6, 8, 10, 15, 20, 30, 60].map(n => `<option value="${n}" ${n === r.seconds ? 'selected' : ''}>${n} seconds</option>`).join('')}</select>
      <div class="ph-sites">${Object.entries(PHOTO_SITES).map(([k, l]) => `<label class="switch"><input type="checkbox" data-act-change="phSite" data-site="${k}" ${r.sites[k] !== false ? 'checked' : ''} ${dis}><span>${esc(l)}</span></label>`).join('')}</div></div>
    <div class="ph-grid">${r.photos.map((p, i) => `<figure class="ph ${p.enabled === false ? 'off' : ''}"><img src="/photos/${esc(p.id)}-sm.webp" alt="${esc(GYM_PHOTOS[p.id])}" loading="lazy"><figcaption><b>${esc(GYM_PHOTOS[p.id])}</b><span class="meta">${(k => k ? `Website: ${esc(PAGE_NAMES[k])} page` : 'Member portal and dashboard')(Object.keys(PAGE_PHOTOS).find(k => PAGE_PHOTOS[k].includes(p.id)))}</span>
      <span class="row-actions"><label class="switch"><input type="checkbox" data-act-change="phOn" data-id="${esc(p.id)}" ${p.enabled !== false ? 'checked' : ''} ${dis} aria-label="Show ${esc(GYM_PHOTOS[p.id])}"><span>${p.enabled !== false ? 'On' : 'Off'}</span></label>
      ${own ? `<button class="btn sm" data-act="phMove" data-id="${esc(p.id)}" data-v="-1" ${i === 0 ? 'disabled' : ''} aria-label="Show ${esc(GYM_PHOTOS[p.id])} earlier">↑</button><button class="btn sm" data-act="phMove" data-id="${esc(p.id)}" data-v="1" ${i === r.photos.length - 1 ? 'disabled' : ''} aria-label="Show ${esc(GYM_PHOTOS[p.id])} later">↓</button>` : ''}</span></figcaption></figure>`).join('')}</div>
    <p class="meta" style="margin:0">These are AI concept images of the facilities. Real photos of the studio can replace them later.</p></section>`;
}
function logoPanel() {
  // The logo intro is drawn live (Doors Open, Iron Lock, Copper Sweep, Rep Pulse), so there are no clips to pick: only where it plays and for how long.
  const rc = reelCfg(); const dis = isManager() ? '' : 'disabled';
  setTimeout(() => { const el = document.getElementById('logoPrev'); if (el) playLogo(el, 'intro'); }, 0);
  return `<section class="panel"><div class="panel-head"><h2>Logo intro</h2><button class="btn sm" data-act="logoReplay">Replay</button></div>
    <p class="meta" style="margin:0 0 10px">Plays once when each page first opens in a browser tab: the two halves of the mark lock together, a band of copper light crosses it and it pulses once, then the page fades in through frosted glass.</p>
    <div class="logo-prev" id="logoPrev" aria-label="Logo intro preview"></div>
    <div class="intro-list">${Object.entries(INTRO_SCREENS).map(([k, l]) => { const c = introFor(rc, k); return `<div class="intro-row ${c.on ? '' : 'off'}">
      <label class="switch"><input type="checkbox" data-act-change="introOn" data-screen="${k}" ${c.on ? 'checked' : ''} ${dis} aria-label="Play the intro on the ${esc(l)}"><span>${esc(l)}</span></label>
      <select class="field-inline" data-act-change="introSecs" data-screen="${k}" aria-label="${esc(l)} intro length" ${c.on ? '' : 'disabled'} ${dis}>${[3, 4, 5, 6, 8, 10].map(n => `<option value="${n}" ${n === c.seconds ? 'selected' : ''}>${n} seconds</option>`).join('')}</select></div>`; }).join('')}</div></section>`;
}


/* ======================================================================
   BUILDING LOAN TRACKER (owner only)
   Replicates the owner's "Loan vs Expense Tracker" workbook: loan summary, status overview,
   monthly commitments and income, the expense log with a running loan balance, and the
   workbook's dashboard (spend by status, payees, cash flow, watch-outs).
   Expenses can be typed in here or uploaded from Excel; an upload adds and updates rows and
   never deletes any. Data: build_settings + build_expenses.
   ====================================================================== */
const B_STATUSES = ['Yet to Start', 'Material Booked', 'Material in Transit', 'Material Delivered', 'In Progress', 'Completed', 'On Hold'];
const B_COLOR = { 'Yet to Start': '#8A9099', 'Material Booked': '#4A90D9', 'Material in Transit': '#9A7BD1', 'Material Delivered': '#2FA875', 'In Progress': '#D9A21B', 'Completed': '#4CC36A', 'On Hold': '#E0663F' };
const B_DEFAULTS = { loan: { amount: 0, rate: 0.084, years: 30 }, commitments: [], income: [] };
const inr = n => { const v = Math.round(Number(n || 0)); return (v < 0 ? '−₹' : '₹') + Math.abs(v).toLocaleString('en-IN'); };
const inr2 = n => { const v = Number(n || 0); return (v < 0 ? '−₹' : '₹') + Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
// Indian units: ₹80 Lakhs, ₹40.11 Lakhs, ₹1.39 Crore; small amounts stay in rupees.
const lakh = n => { const a = Math.abs(Number(n || 0)), sg = n < 0 ? '−' : ''; const t = x => String(+x.toFixed(2)); if (a >= 1e7) return `${sg}₹${t(a / 1e7)} Crore`; if (a >= 1e5) { const v = t(a / 1e5); return `${sg}₹${v} ${v === '1' ? 'Lakh' : 'Lakhs'}`; } return inr(n); };
const pctS = (x, d = 1) => (x * 100).toFixed(d) + '%';
const pmt = (rate, n, pv) => rate === 0 ? pv / n : pv * rate / (1 - Math.pow(1 + rate, -n));
const bDate = d => d ? fmtDate(d) : '—';

function buildModel() {
  const st = { ...B_DEFAULTS, ...(S.build || {}).settings };
  const loan = { ...B_DEFAULTS.loan, ...st.loan };
  const rows = ((S.build || {}).expenses || []).slice().sort((a, b) => (a.sort - b.sort) || String(a.created_at).localeCompare(String(b.created_at)));
  let run = 0; const ex = rows.map(r => { run += Number(r.amount || 0); return { ...r, amount: Number(r.amount || 0), balance: Number(loan.amount || 0) - run }; });
  const spent = run;
  const emi = loan.amount && loan.years ? pmt(Number(loan.rate) / 12, loan.years * 12, Number(loan.amount)) : 0;
  const interest = emi * loan.years * 12 - Number(loan.amount || 0);
  const byStatus = B_STATUSES.map(s => { const items = ex.filter(e => e.status === s); return { s, n: items.length, v: items.reduce((t, e) => t + e.amount, 0) }; });
  const commitments = (st.commitments || []).filter(c => c.name), income = (st.income || []).filter(c => c.name);
  const commitTotal = commitments.reduce((t, c) => t + Number(c.amount || 0), 0), incomeTotal = income.reduce((t, c) => t + Number(c.amount || 0), 0);
  const constr = commitments.find(c => c.construction);
  return { st, loan, ex, spent, emi, interest, byStatus, commitments, income, commitTotal, incomeTotal, surplus: incomeTotal - commitTotal, ratio: incomeTotal ? commitTotal / incomeTotal : 0, constr, emiDiff: constr ? emi - Number(constr.amount || 0) : null,
    remaining: Number(loan.amount || 0) - spent, util: loan.amount ? spent / loan.amount : 0, open: ex.filter(e => e.status !== 'Completed').length };
}
const bChip = s => `<span class="bchip" style="--c:${B_COLOR[s] || '#8A9099'}">${esc(s || 'No status')}</span>`;
function buildWatch(M) {
  const w = [];
  if (M.remaining < 0) w.push(['bad', `Spending is ${lakh(-M.remaining)} over the loan amount.`]);
  const noDate = M.ex.filter(e => e.amount > 0 && !e.paid_on); if (noDate.length) w.push(['warn', `${noDate.length} payment${noDate.length === 1 ? ' has' : 's have'} no paid date: ${noDate.map(e => e.name).join(', ')}.`]);
  const hold = M.ex.filter(e => e.status === 'On Hold'); if (hold.length) w.push(['warn', `${hold.length} item${hold.length === 1 ? ' is' : 's are'} on hold, worth ${lakh(hold.reduce((t, e) => t + e.amount, 0))}: ${hold.map(e => e.name).join(', ')}.`]);
  const doneNoEnd = M.ex.filter(e => e.status === 'Completed' && !e.work_end); if (doneNoEnd.length) w.push(['info', `${doneNoEnd.length} completed item${doneNoEnd.length === 1 ? ' has' : 's have'} no work end date.`]);
  if (M.emiDiff != null && Math.abs(M.emiDiff) >= 1) w.push(['info', `The calculated EMI is ${inr(Math.abs(M.emiDiff))} ${M.emiDiff > 0 ? 'more' : 'less'} than the listed construction EMI (${inr(M.constr.amount)}).`]);
  if (M.ratio > 0.5) w.push(['warn', `Loan commitments take ${pctS(M.ratio)} of monthly income.`]);
  return w;
}
function vBuild() {
  const M = buildModel(); const f = ui.bf || (ui.bf = { statuses: [], q: '', sort: null, dir: 1 });
  const pass = e => (!f.statuses.length || f.statuses.includes(e.status)) && (!f.q || `${e.name} ${e.paid_to || ''} ${e.status} ${e.notes || ''}`.toLowerCase().includes(f.q.toLowerCase()));
  const shown = M.ex.filter(pass); const sum = a => a.reduce((t, e) => t + e.amount, 0);
  if (f.sort) { const k = f.sort; shown.sort((a, b) => { const x = a[k] ?? '', y = b[k] ?? ''; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * f.dir; }); }
  const L = M.loan; const watch = buildWatch(M);
  const scale = Math.max(Number(L.amount || 0), M.spent, 1);
  const segs = M.byStatus.filter(x => x.v > 0);
  const stMax = Math.max(1, ...M.byStatus.map(x => x.v));
  const payees = {}; shown.forEach(e => { const k = e.paid_to || '(not set)'; payees[k] = (payees[k] || 0) + e.amount; });
  const payRows = Object.entries(payees).sort((a, b) => b[1] - a[1]).slice(0, 8); const payMax = Math.max(1, ...payRows.map(p => p[1]));
  const months = {}; shown.filter(e => e.paid_on).forEach(e => { const k = String(e.paid_on).slice(0, 7); months[k] = (months[k] || 0) + e.amount; });
  const monRows = Object.entries(months).sort(); const monMax = Math.max(1, ...monRows.map(m => m[1]));
  const cashMax = Math.max(1, M.incomeTotal, M.commitTotal);
  const th = (k, l, num) => `<th class="${num ? 'num' : ''}"><button class="sortbtn" data-act="bSort" data-k="${k}" aria-label="Sort by ${esc(l)}">${esc(l)}${f.sort === k ? (f.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
  return header('Building loan', `Steel building construction · SBI home loan of ${esc(lakh(L.amount))} at ${esc(pctS(Number(L.rate), 2))} for ${esc(L.years)} years · owner only`,
    `<button class="btn" data-act="bSettings">Loan &amp; cash flow</button><button class="btn" data-act="bUpload">Upload Excel</button><button class="btn" data-act="bExport">Download Excel</button><button class="btn primary" data-act="bAdd">Add expense</button><input type="file" id="bFile" accept=".xlsx" hidden>`)
  + `<div class="kpis">${kpi('Loan amount', esc(lakh(L.amount)), 'sanctioned')}${kpi('Spent so far', esc(lakh(M.spent)), esc(pctS(M.util)) + ' of the loan')}${kpi('Remaining balance', `<span class="${M.remaining < 0 ? 'negv' : 'pos'}">${esc(lakh(M.remaining))}</span>`, 'left to spend', { alert: M.remaining < 0 })}${kpi('Monthly EMI', esc(inr(M.emi)), 'interest over tenure ' + esc(lakh(M.interest)))}${kpi('Items tracked', String(M.ex.length), `${M.open} not yet completed`)}</div>
  <section class="panel"><div class="panel-head"><h2>How much of the loan is spent</h2><span class="meta">${esc(lakh(M.spent))} of ${esc(lakh(L.amount))}</span></div>
    <div class="bprog" role="img" aria-label="${esc(pctS(M.util))} of the loan spent">${segs.map(x => `<span style="width:${(x.v / scale * 100).toFixed(2)}%;background:${B_COLOR[x.s]}" title="${esc(x.s)}: ${esc(lakh(x.v))}"></span>`).join('')}</div>
    <div class="legend">${segs.map(x => `<span><i style="background:${B_COLOR[x.s]}"></i>${esc(x.s)} ${esc(lakh(x.v))}</span>`).join('')}<span><i style="background:var(--surface-2);border:1px solid var(--line)"></i>Not spent ${esc(lakh(Math.max(0, M.remaining)))}</span></div></section>
  <div class="grid2">
    <section class="panel"><h2>Loan summary</h2><dl class="dl">
      ${[['Loan amount', `${lakh(L.amount)} (${inr(L.amount)})`], ['Interest rate (p.a.)', pctS(Number(L.rate), 1)], ['Tenure', `${L.years} years`], ['Monthly EMI', inr2(M.emi)], ['Total interest over tenure', lakh(M.interest)], ['Total repayment over tenure', lakh(Number(L.amount || 0) + M.interest)], ['Interest as % of loan', pctS(L.amount ? M.interest / L.amount : 0)], ['Total spent', lakh(M.spent)], ['Remaining loan balance', lakh(M.remaining)], ['% of loan utilised', pctS(M.util)]].map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>
    <section class="panel"><div class="panel-head"><h2>Spend by status</h2><span class="meta">Tap a status to filter the log</span></div>
      <div class="breakdown">${M.byStatus.map(x => `<button class="srcbar bsrc ${f.statuses.includes(x.s) ? 'on' : ''}" data-act="bStatus" data-s="${esc(x.s)}" aria-pressed="${f.statuses.includes(x.s)}"><span>${esc(x.s)}</span><div class="progress"><i style="width:${(x.v / stMax * 100).toFixed(1)}%;background:${B_COLOR[x.s]}"></i></div><b>${x.n} · ${esc(lakh(x.v))}</b></button>`).join('')}</div>
      <div class="meta">Total: ${M.ex.length} items · ${esc(lakh(M.spent))}</div></section>
  </div>
  <section class="panel"><div class="panel-head"><h2>Monthly cash flow</h2><span class="meta">Rent income against all loan EMIs</span></div>
    <div class="cmp"><div class="cmp-row"><span>Income</span><div><div class="bar inc" style="width:${(M.incomeTotal / cashMax * 100).toFixed(1)}%"></div></div><b class="pos">${esc(inr(M.incomeTotal))}</b></div>
      <div class="cmp-row"><span>Loan EMIs</span><div><div class="bar exp" style="width:${(M.commitTotal / cashMax * 100).toFixed(1)}%"></div></div><b>${esc(inr(M.commitTotal))}</b></div>
      <div class="net"><span>Net monthly surplus · commitments are ${esc(pctS(M.ratio))} of income</span><b class="${M.surplus >= 0 ? 'pos' : 'negv'}">${esc(inr(M.surplus))}</b></div></div>
    <div class="grid2 tight"><div><h3>Monthly loan commitments</h3><dl class="dl">${M.commitments.map(c => `<dt>${esc(c.name)}${c.construction ? ' <span class="chip neutral">construction</span>' : ''}</dt><dd>${esc(inr(c.amount))}</dd>`).join('')}<dt><b>Total commitment</b></dt><dd><b>${esc(inr(M.commitTotal))}</b></dd></dl></div>
      <div><h3>Monthly income</h3><dl class="dl">${M.income.map(c => `<dt>${esc(c.name)}</dt><dd>${esc(inr(c.amount))}</dd>`).join('')}<dt><b>Total income</b></dt><dd><b>${esc(inr(M.incomeTotal))}</b></dd></dl></div></div></section>
  <div class="grid2">
    <section class="panel"><h2>Spend over time</h2>${monRows.length ? `<div class="breakdown">${monRows.map(([k, v]) => `<div class="srcbar"><span>${esc(fmtMonth(k))}</span><div class="progress"><i style="width:${(v / monMax * 100).toFixed(1)}%"></i></div><b>${esc(lakh(v))}</b></div>`).join('')}</div>` : '<div class="empty">No paid dates in the current selection.</div>'}</section>
    <section class="panel"><div class="panel-head"><h2>Paid to</h2><span class="meta">Top payees in the current selection</span></div>${payRows.length ? `<div class="breakdown">${payRows.map(([k, v]) => `<div class="srcbar"><span>${esc(k)}</span><div class="progress"><i style="width:${(v / payMax * 100).toFixed(1)}%"></i></div><b>${esc(lakh(v))}</b></div>`).join('')}</div>` : '<div class="empty">No payments in the current selection.</div>'}</section>
  </div>
  <section class="panel"><div class="panel-head"><h2>Watch-outs</h2><span class="meta">Checked automatically</span></div>${watch.length ? `<ul class="watch">${watch.map(([c, t]) => `<li class="${c}">${esc(t)}</li>`).join('')}</ul>` : '<div class="empty">Nothing needs attention.</div>'}</section>
  <section class="panel"><div class="panel-head"><h2>Expense log</h2><span class="meta">${shown.length} of ${M.ex.length} · ${esc(lakh(sum(shown)))}</span></div>
    <div class="bfilters"><div class="seg wrap" role="group" aria-label="Filter by status">${B_STATUSES.map(s => `<button data-act="bStatus" data-s="${esc(s)}" aria-pressed="${f.statuses.includes(s)}">${esc(s)}</button>`).join('')}</div>
      <input type="search" id="bSearch" class="field-inline" placeholder="Search expenses" value="${esc(f.q)}" data-act-input="bSearch" aria-label="Search expenses">
      ${f.statuses.length || f.q || f.sort ? '<button class="btn sm" data-act="bReset">Reset filters</button>' : ''}</div>
    <div class="tbl-wrap"><table class="blog"><thead><tr>${th('name', 'Expense')}${th('amount', 'Paid amount', 1)}${th('paid_to', 'Paid to')}${th('paid_on', 'Paid date')}${th('work_start', 'Work start')}${th('work_end', 'Work end')}${th('status', 'Status')}${th('balance', 'Remaining loan balance', 1)}<th>Notes</th><th></th></tr></thead><tbody>
    ${shown.map(e => `<tr><td><b>${esc(e.name)}</b></td><td class="num">${esc(inr(e.amount))}</td><td>${esc(e.paid_to || '—')}</td><td>${esc(bDate(e.paid_on))}</td><td>${esc(bDate(e.work_start))}</td><td>${esc(bDate(e.work_end))}</td><td>${bChip(e.status)}</td><td class="num ${e.balance < 0 ? 'negv' : ''}">${esc(lakh(e.balance))}</td><td class="meta">${esc(e.notes || '')}</td>
      <td><div class="row-actions"><button class="btn sm" data-act="bEdit" data-id="${e.id}">Edit</button><button class="btn sm" data-act="bDel" data-id="${e.id}" aria-label="Delete ${esc(e.name)}">Delete</button></div></td></tr>`).join('')}
    </tbody></table>${shown.length ? '' : `<div class="empty">${M.ex.length ? 'No expenses match these filters.' : 'No expenses yet. Add one, or upload your Excel.'}</div>`}</div>
    <div class="meta">Remaining loan balance is the running balance after each row, in the order expenses were entered. Uploading Excel adds new rows and updates matching ones; it never deletes anything here.</div></section>
  <section class="panel"><h2>Status overview</h2><div class="tbl-wrap"><table><thead><tr><th>Status</th><th class="num">Items</th><th class="num">Paid amount</th></tr></thead><tbody>${M.byStatus.map(x => `<tr><td>${bChip(x.s)}</td><td class="num">${x.n}</td><td class="num">${esc(inr(x.v))}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="num">${M.ex.length}</td><td class="num">${esc(inr(M.spent))}</td></tr></tbody></table></div></section>`;
}
function buildExpenseForm(e = {}) {
  return fieldsHtml([
    { k: 'name', label: 'Expense name', req: true, full: true },
    { k: 'amount', label: 'Paid amount (₹)', type: 'number', req: true },
    { k: 'paid_to', label: 'Paid to' },
    { k: 'status', label: 'Status', type: 'select', options: B_STATUSES, def: 'Yet to Start' },
    { k: 'paid_on', label: 'Paid date', type: 'date' },
    { k: 'work_start', label: 'Work start date', type: 'date' },
    { k: 'work_end', label: 'Work end date', type: 'date' },
    { k: 'notes', label: 'Notes', type: 'textarea', full: true },
  ], e);
}
const bClean = v => ({ name: String(v.name || '').trim(), amount: Number(v.amount || 0), paid_to: String(v.paid_to || '').trim() || null, status: v.status || 'Yet to Start', paid_on: v.paid_on || null, work_start: v.work_start || null, work_end: v.work_end || null, notes: String(v.notes || '').trim() || null });
function buildSettingsForm() {
  const st = buildModel().st; const L = { ...B_DEFAULTS.loan, ...st.loan };
  const rows = (key, list, extra = 1, constr = false) => [...(list || []), ...Array.from({ length: extra }, () => ({}))].map((r, i) => `<div class="brow"><input name="${key}_name_${i}" value="${esc(r.name || '')}" placeholder="Name" aria-label="${key} name ${i + 1}"><input name="${key}_amt_${i}" type="number" min="0" step="any" value="${esc(r.amount ?? '')}" placeholder="₹" aria-label="${key} amount ${i + 1}">${constr ? `<label class="meta"><input type="radio" name="constr" value="${i}" ${r.construction ? 'checked' : ''}> construction loan</label>` : ''}</div>`).join('');
  return fieldsHtml([
    { sec: 'Loan summary' },
    { k: 'lakhs', label: 'Loan amount (in lakhs)', type: 'number', step: '0.01', req: true, hint: 'For example 80 for ₹80 Lakhs' },
    { k: 'rate', label: 'Interest rate (% p.a.)', type: 'number', step: '0.01', req: true },
    { k: 'years', label: 'Tenure (years)', type: 'number', req: true },
    { sec: 'Monthly loan commitments (EMIs)' },
    { html: rows('com', st.commitments, 1, true) },
    { sec: 'Monthly income' },
    { html: rows('inc', st.income, 1) },
    { html: '<span class="hint">Leave a name empty to remove that row.</span>' },
  ], { lakhs: +(Number(L.amount || 0) / 1e5).toFixed(2), rate: +(Number(L.rate) * 100).toFixed(4), years: L.years });
}
function readRows(v, key) { const out = []; for (let i = 0; i < 40; i++) { if (v[`${key}_name_${i}`] === undefined) break; const n = String(v[`${key}_name_${i}`] ?? '').trim(); if (n) out.push({ name: n, amount: Number(v[`${key}_amt_${i}`] || 0), i }); } return out; }

/* ---------- Excel download: same layout as the workbook, with live formulas ---------- */
async function buildExport() {
  const M = buildModel(); const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook(); wb.creator = BRAND; wb.created = new Date();
  const ws = wb.addWorksheet('Expense Tracker', { views: [{ showGridLines: false }] });
  const RS = '"₹"#,##,##0'; const H = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3864' } } };
  const head = (cell, text) => { const c = ws.getCell(cell); c.value = text; c.font = { bold: true, size: 12, color: { argb: 'FF1F3864' } }; };
  const set = (ref, value, numFmt) => { const c = ws.getCell(ref); c.value = value; if (numFmt) c.numFmt = numFmt; };
  set('B1', 'Steel Building Construction – Expense vs SBI Home Loan Tracker'); ws.getCell('B1').font = { bold: true, size: 15 };
  set('B2', `Exported from the JARIN dashboard on ${fmtDate(today())}. Add rows to the Expense Log and upload this file back; nothing on the website is deleted.`);
  head('B3', 'Loan Summary'); head('E3', 'Status Overview'); head('I3', '1. Monthly Loan Commitments');
  const first = 16, last = first + M.ex.length + 49; const R = col => `${col}${first}:${col}${last}`;
  [['Loan Amount (₹)', Number(M.loan.amount), RS], ['Interest Rate (p.a.)', Number(M.loan.rate), '0.0%'], ['Tenure (Years)', Number(M.loan.years), '0" years"'], ['Monthly EMI (₹)', { formula: 'PMT(C5/12,C6*12,-C4)' }, RS + '.00'], ['Total Interest over Tenure (₹)', { formula: 'C7*C6*12-C4' }, RS + '.00'], ['Total Spent (₹)', { formula: `SUM(${R('C')})` }, RS], ['Remaining Loan Balance (₹)', { formula: 'C4-C9' }, RS], ['% of Loan Utilised', { formula: 'IF(C4=0,0,C9/C4)' }, '0.0%']]
    .forEach(([l, v, f], i) => { set(`B${4 + i}`, l); set(`C${4 + i}`, v, f); });
  ['Status', 'Items', 'Paid Amount'].forEach((t, i) => Object.assign(ws.getCell(4, 5 + i), { value: t }, H));
  B_STATUSES.forEach((s, i) => { const r = 5 + i; set(`E${r}`, s); set(`F${r}`, { formula: `COUNTIF(${R('H')},E${r})` }); set(`G${r}`, { formula: `SUMIFS(${R('C')},${R('H')},E${r})` }, RS); });
  set('E12', 'Total'); set('F12', { formula: 'SUM(F5:F11)' }); set('G12', { formula: 'SUM(G5:G11)' }, RS);
  let r = 4; const c0 = r;
  M.commitments.forEach(c => { set(`I${r}`, c.name); set(`J${r}`, Number(c.amount || 0), RS); r++; });
  set(`I${r}`, 'Total Commitment'); set(`J${r}`, { formula: `SUM(J${c0}:J${Math.max(c0, r - 1)})` }, RS); r++;
  head(`I${r}`, '2. Monthly Income'); r++; const i0 = r;
  M.income.forEach(c => { set(`I${r}`, c.name); set(`J${r}`, Number(c.amount || 0), RS); r++; });
  set(`I${r}`, 'Total Income'); set(`J${r}`, { formula: `SUM(J${i0}:J${Math.max(i0, r - 1)})` }, RS);
  head('B14', 'Expense Log - type in the first empty row; upload the file to add it to the website');
  ['Expense Name', 'Paid Amount', 'Paid To', 'Paid Date', 'Work Start Date', 'Work End Date', 'Status', 'Remaining Loan Balance', 'Notes'].forEach((t, i) => Object.assign(ws.getCell(15, 2 + i), { value: t }, H));
  const dt = d => d ? new Date(d + 'T00:00:00Z') : null;
  for (let k = 0; k <= last - first; k++) {
    const rr = first + k; const e = M.ex[k];
    if (e) { set(`B${rr}`, e.name); set(`C${rr}`, e.amount, RS); set(`D${rr}`, e.paid_to); set(`H${rr}`, e.status); set(`J${rr}`, e.notes); [['E', e.paid_on], ['F', e.work_start], ['G', e.work_end]].forEach(([c, d]) => { if (d) set(`${c}${rr}`, dt(d), 'dd-mm-yyyy'); }); }
    else { ['C'].forEach(c => { ws.getCell(`${c}${rr}`).numFmt = RS; }); ['E', 'F', 'G'].forEach(c => { ws.getCell(`${c}${rr}`).numFmt = 'dd-mm-yyyy'; }); }
    set(`I${rr}`, { formula: `IF(B${rr}="","",$C$4-SUM($C$${first}:C${rr}))` }, RS);
    ws.getCell(`H${rr}`).dataValidation = { type: 'list', allowBlank: true, formulae: ['$E$5:$E$11'] };
  }
  ws.columns.forEach((c, i) => { c.width = [2, 36, 16, 18, 13, 15, 15, 22, 22, 30][i] || 14; });
  const buf = await wb.xlsx.writeBuffer(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = `Loan_vs_Expense_Tracker_${today()}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- Excel upload: every row in the file ends up on the website; nothing is deleted ---------- */
// Reads the expense log from any sheet that has "Expense Name" and "Paid Amount" headings
// (your original workbook or a downloaded copy). A row matches an existing expense when the
// name, amount and paid date are the same: it is updated with what the file says (blank cells
// never clear anything). Every other row is added. Expenses that are only on the website stay.
const B_COLS = { name: ['expense name', 'expense'], amount: ['paid amount', 'amount'], paid_to: ['paid to'], paid_on: ['paid date'], work_start: ['work start date', 'work start'], work_end: ['work end date', 'work end'], status: ['status'], notes: ['notes'] };
function cellVal(c) { let v = c && c.value; if (v && typeof v === 'object' && !(v instanceof Date)) { if ('result' in v) v = v.result; else if (v.richText) v = v.richText.map(t => t.text).join(''); else if ('text' in v) v = v.text; } return v; }
function xlDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString().slice(0, 10);
  if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 864e5)); return isNaN(d) ? null : d.toISOString().slice(0, 10); }
  const s = String(v).trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}
const bKey = e => `${String(e.name || '').trim().toLowerCase()}|${Math.round(Number(e.amount || 0) * 100)}|${e.paid_on || ''}`;
async function buildReadExcel(file) {
  const { default: ExcelJS } = await import('exceljs');
  const raw = await file.arrayBuffer(); let wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(raw); }
  catch (e) {   // some programs save Excel "tables" in a form the reader trips on; the cells are all we need
    const { default: JSZip } = await import('jszip'); const zip = await JSZip.loadAsync(raw);
    for (const f of Object.keys(zip.files)) {
      if (/^xl\/worksheets\/sheet\d+\.xml$/.test(f)) zip.file(f, (await zip.file(f).async('string')).replace(/<tableParts\b[^>]*\/>/, '').replace(/<tableParts\b[^>]*>[\s\S]*?<\/tableParts>/, ''));
      if (/^xl\/tables\//.test(f)) zip.remove(f);
      if (/^xl\/worksheets\/_rels\//.test(f)) zip.file(f, (await zip.file(f).async('string')).replace(/<Relationship[^>]*relationships\/table"[^>]*\/>/g, ''));
    }
    wb = new ExcelJS.Workbook(); await wb.xlsx.load(await zip.generateAsync({ type: 'arraybuffer' }));
  }
  for (const ws of wb.worksheets) {
    if (!ws) continue;
    let hdr = null, map = null;
    ws.eachRow((row, rn) => {
      if (hdr) return;
      const labels = {}; row.eachCell((c, cn) => { const t = String(cellVal(c) ?? '').trim().toLowerCase(); if (t) labels[t] = cn; });
      if (labels['expense name'] && labels['paid amount']) { hdr = rn; map = Object.fromEntries(Object.entries(B_COLS).map(([k, names]) => [k, names.map(n => labels[n]).find(Boolean)])); }
    });
    if (!hdr) continue;
    const out = []; const skipped = [];
    for (let rn = hdr + 1; rn <= ws.rowCount; rn++) {
      const row = ws.getRow(rn); const g = k => map[k] ? cellVal(row.getCell(map[k])) : null;
      const name = String(g('name') ?? '').trim(); const amtRaw = g('amount');
      if (!name && (amtRaw == null || amtRaw === '')) continue;
      if (/^total$/i.test(name)) continue;
      const amount = Number(String(amtRaw ?? 0).replace(/[^\d.-]/g, '')) || 0;
      if (!name) { skipped.push(`Row ${rn}: amount ${inr(amount)} without an expense name`); continue; }
      const st = String(g('status') ?? '').trim(); const status = B_STATUSES.find(s => s.toLowerCase() === st.toLowerCase()) || (st ? null : 'Yet to Start');
      const notes = String(g('notes') ?? '').trim();
      out.push({ row: rn, name, amount, paid_to: String(g('paid_to') ?? '').trim() || null, paid_on: xlDate(g('paid_on')), work_start: xlDate(g('work_start')), work_end: xlDate(g('work_end')), status: status || 'Yet to Start', notes: status ? (notes || null) : [notes, `Status in Excel: ${st}`].filter(Boolean).join(' · ') });
    }
    return { sheet: ws.name, rows: out, skipped };
  }
  throw new Error('No expense log found. The file needs a row with "Expense Name" and "Paid Amount" headings.');
}
function buildPlanImport(rows) {
  const pool = {}; for (const e of ((S.build || {}).expenses || [])) (pool[bKey(e)] ||= []).push(e);
  const add = [], update = [], same = [];
  for (const r of rows) {
    const ex = (pool[bKey(r)] || []).shift();
    if (!ex) { add.push(r); continue; }
    const patch = {}; for (const k of ['paid_to', 'work_start', 'work_end', 'status', 'notes']) { if (r[k] != null && r[k] !== '' && String(r[k]) !== String(ex[k] ?? '')) patch[k] = r[k]; }
    if (Object.keys(patch).length) update.push({ id: ex.id, name: ex.name, patch }); else same.push(r);
  }
  return { add, update, same };
}
async function buildUpload(file) {
  let res; try { res = await buildReadExcel(file); } catch (e) { toast(e.message || friendly(e)); return; }
  const plan = buildPlanImport(res.rows); const total = res.rows.reduce((t, r) => t + r.amount, 0);
  ui.bImport = plan;
  const list = (a, f) => a.length ? `<ul class="imp">${a.slice(0, 12).map(f).join('')}${a.length > 12 ? `<li class="meta">and ${a.length - 12} more</li>` : ''}</ul>` : '';
  openModal('Upload expenses from Excel', `<p>Found <b>${res.rows.length}</b> expense${res.rows.length === 1 ? '' : 's'} (${esc(lakh(total))}) on the sheet <b>${esc(res.sheet)}</b>.</p>
    <div class="kpis imp-k">${kpi('New', String(plan.add.length), 'will be added')}${kpi('Changed', String(plan.update.length), 'will be updated')}${kpi('Already here', String(plan.same.length), 'no change')}</div>
    ${list(plan.add, r => `<li><b>${esc(r.name)}</b> · ${esc(inr(r.amount))}${r.paid_on ? ' · ' + esc(fmtDate(r.paid_on)) : ''} · ${esc(r.status)}</li>`)}
    ${plan.update.length ? `<p class="meta">Updated: ${plan.update.map(u => esc(u.name) + ' (' + esc(Object.keys(u.patch).join(', ').replace(/_/g, ' ')) + ')').join('; ')}</p>` : ''}
    ${res.skipped.length ? `<p class="meta">Skipped: ${res.skipped.map(esc).join('; ')}</p>` : ''}
    <p class="meta">Nothing already on the website is deleted. A row counts as the same expense when its name, amount and paid date match.</p>`,
    { submit: () => buildApplyImport(), submitLabel: plan.add.length || plan.update.length ? `Add ${plan.add.length} and update ${plan.update.length}` : 'Close' });
}
function buildApplyImport() {
  const plan = ui.bImport; ui.bImport = null; if (!plan || (!plan.add.length && !plan.update.length)) return;
  const max = Math.max(0, ...((S.build || {}).expenses || []).map(e => Number(e.sort) || 0));
  return mutate(async () => {
    if (plan.add.length) await q(supabase.from('build_expenses').insert(plan.add.map((r, i) => ({ sort: max + 1 + i, name: r.name, amount: r.amount, paid_to: r.paid_to, paid_on: r.paid_on, work_start: r.work_start, work_end: r.work_end, status: r.status, notes: r.notes }))));
    for (const u of plan.update) await q(supabase.from('build_expenses').update({ ...u.patch, updated_at: new Date().toISOString() }).eq('id', u.id));
  }, `Excel uploaded: ${plan.add.length} added, ${plan.update.length} updated`);
}

/* ---------- WEBSITE CONTENT (owner + manager) ---------- */
const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
const num = v => Number(String(v ?? '').replace(/[^\d.]/g, '')) || 0;
const cm = n => '₹' + Number(n || 0).toLocaleString('en-IN');
function contentCard(key, title, body, extra = '') {
  return `<section class="panel ccard"><div class="panel-head"><h2>${esc(title)}</h2><div class="row-actions">${extra}<button class="btn sm" data-act="cEdit" data-k="${key}">Edit</button><button class="btn sm" data-act="cReset" data-k="${key}" title="Go back to the fee guide values">Reset</button></div></div>${body}</section>`;
}
function vContent() {
  const c = S.content; const f = c.fees; const fmtT = t => { const [h, m] = String(t).split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
  return header('Website content', 'Everything visitors read about plans, prices and services. Changes appear on the website and in the chat assistant within seconds.', `<a class="btn" href="${WEBSITE_URL}" target="_blank" rel="noopener">View website</a>`)
    + `<div class="grid2">`
    + contentCard('fees', 'Fees', `<div class="hkv"><span>Registration (one time)</span><b>${cm(f.registration)}</b><span>Personal trainer</span><b>${cm(f.ptMonthly)} / month</b><span>One-day trial pass</span><b>${f.trialPass ? cm(f.trialPass) : 'Free'}</b><span>Personal locker</span><b>${cm(f.locker)} / month</b><span>Top banner</span><b>${esc(f.banner || '—')}</b></div>`)
    + contentCard('hours', 'Opening hours', `<div class="hkv"><span>Open</span><b>${fmtT(c.hours.open)} – ${fmtT(c.hours.close)}</b><span>Closed on</span><b>${esc((c.hours.closed || []).join(', ') || 'Never')}</b><span>Note</span><b>${esc(c.hours.note || '—')}</b></div>`)
    + `</div>`
    + `<section class="panel"><div class="panel-head"><h2>Membership plans</h2><div class="row-actions"><button class="btn sm primary" data-act="planEdit">Add plan</button><button class="btn sm" data-act="cReset" data-k="plans">Reset</button></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>Plan</th><th class="num">Price</th><th class="num">Months</th><th class="num">Per month</th><th>Cult app</th><th>Badge</th><th>Status</th><th></th></tr></thead><tbody>
      ${c.plans.map((p, i) => `<tr><td class="who">${esc(p.name)}</td><td class="num">${cm(p.price)}</td><td class="num">${p.months}</td><td class="num">${cm(Math.round(p.price / Math.max(1, p.months)))}</td><td>${p.cult ? '<span class="chip good">Included</span>' : '—'}</td><td>${p.popular ? '<span class="chip neutral">Most chosen</span>' : '—'}</td><td><span class="chip ${p.enabled !== false ? 'good' : 'neutral'}">${p.enabled !== false ? 'On website' : 'Hidden'}</span></td>
        <td><div class="row-actions"><button class="btn sm" data-act="planMove" data-i="${i}" data-v="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button class="btn sm" data-act="planMove" data-i="${i}" data-v="1" ${i === c.plans.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button><button class="btn sm" data-act="planEdit" data-i="${i}">Edit</button><button class="btn sm danger" data-act="planDelete" data-i="${i}">Delete</button></div></td></tr>`).join('')}
      </tbody></table></div><p class="meta">The registration fee is added on top of every plan. Plans with “Cult app” get the Cult app row in the benefits table.</p></section>`
    + `<div class="grid2">`
    + contentCard('facts', 'Hero facts (4)', `<div class="kv">${c.facts.map(x => `<span>${esc(x.value)}</span><b>${esc(x.label)}</b>`).join('')}</div><p class="meta">Shown once, under the headline. Other sections don’t repeat them.</p>`)
    + contentCard('benefits', 'What you get', `<ul class="clist">${c.benefits.map(b => `<li>${esc(b.text)} <span class="chip ${b.who === 'all' ? 'neutral' : 'good'}">${b.who === 'all' ? 'Every plan' : 'Cult app plans'}</span></li>`).join('')}</ul>`)
    + `</div>`
    + `<section class="panel"><div class="panel-head"><h2>Go further: extra services</h2><div class="row-actions"><button class="btn sm primary" data-act="svcEdit">Add group</button><button class="btn sm" data-act="cReset" data-k="services">Reset</button></div></div>
      <div class="svc-grid">${c.services.map((g, i) => `<div class="svc"><div class="panel-head"><b>${esc(g.title)}</b><div class="row-actions"><button class="btn sm" data-act="svcEdit" data-i="${i}">Edit</button><button class="btn sm danger" data-act="svcDelete" data-i="${i}">Delete</button></div></div><ul class="clist">${(g.items || []).map(([n, pr]) => `<li><span>${esc(n)}</span><b>${cm(pr)}</b></li>`).join('')}</ul>${g.note ? `<div class="meta">${esc(g.note)}</div>` : ''}</div>`).join('')}</div></section>`
    + contentCard('terms', 'Good to know', `<ul class="clist">${c.terms.map(t => `<li>${esc(t)}</li>`).join('')}<li class="meta">${esc(f.gstNote)}</li></ul>`);
}
function contentForm(key) {
  const c = S.content;
  if (key === 'fees') return openModal('Fees', fieldsHtml([{ k: 'registration', label: 'One-time registration fee', type: 'number', req: true }, { k: 'ptMonthly', label: 'Personal trainer, per month', type: 'number' }, { k: 'trialPass', label: 'One-day trial pass (0 = free)', type: 'number' }, { k: 'locker', label: 'Personal locker, per month', type: 'number' }, { k: 'banner', label: 'Top banner on the website', full: true, hint: 'Leave empty to hide. e.g. Grand opening · December 2026' }, { k: 'gstNote', label: 'Tax note', full: true }], c.fees),
    { submit: v => saveContent('fees', { registration: num(v.registration), ptMonthly: num(v.ptMonthly), trialPass: num(v.trialPass), locker: num(v.locker), banner: v.banner || '', gstNote: v.gstNote || '' }, 'Fees updated') });
  if (key === 'hours') return openModal('Opening hours', fieldsHtml([{ k: 'open', label: 'Opens', type: 'time', req: true }, { k: 'close', label: 'Closes', type: 'time', req: true }, { sec: 'Closed on' }, ...WEEK.map(d => ({ k: 'closed_' + d, label: d, type: 'checkbox' })), { k: 'note', label: 'Note (optional)', full: true, ph: 'e.g. Closed on 26 January' }],
    { open: c.hours.open, close: c.hours.close, note: c.hours.note, ...Object.fromEntries(WEEK.map(d => ['closed_' + d, (c.hours.closed || []).includes(d)])) }),
    { submit: v => { if (!v.open || !v.close || v.close <= v.open) return toast('Closing time must be after opening time.'); return saveContent('hours', { open: v.open, close: v.close, closed: WEEK.filter(d => v['closed_' + d]), note: v.note || '' }, 'Opening hours updated'); } });
  if (key === 'facts') return openModal('Hero facts', fieldsHtml(c.facts.slice(0, 4).concat(Array(4).fill({ value: '', label: '' })).slice(0, 4).flatMap((x, i) => [{ k: 'v' + i, label: `Fact ${i + 1}: big text`, def: x.value }, { k: 'l' + i, label: 'Small text', def: x.label }])),
    { submit: v => saveContent('facts', [0, 1, 2, 3].map(i => ({ value: v['v' + i], label: v['l' + i] })).filter(x => x.value), 'Hero facts updated') });
  if (key === 'benefits') return openModal('What you get', fieldsHtml([{ k: 'all', label: 'Included with every plan (one per line)', type: 'textarea', full: true }, { k: 'annual', label: 'Only with plans that include the Cult app (one per line)', type: 'textarea', full: true }],
    { all: c.benefits.filter(b => b.who === 'all').map(b => b.text).join('\n'), annual: c.benefits.filter(b => b.who !== 'all').map(b => b.text).join('\n') }),
    { submit: v => saveContent('benefits', [...lines(v.all).map(t => ({ text: t, who: 'all' })), ...lines(v.annual).map(t => ({ text: t, who: 'annual' }))], 'Benefits updated') });
  if (key === 'terms') return openModal('Good to know', fieldsHtml([{ k: 'terms', label: 'Terms (one per line)', type: 'textarea', full: true, hint: 'The tax note from Fees is added automatically.' }], { terms: c.terms.join('\n') }), { submit: v => saveContent('terms', lines(v.terms), 'Terms updated') });
}
function planForm(i) {
  const list = S.content.plans.slice(); const p = i == null ? { name: '', price: 0, months: 1, cult: false, popular: false, enabled: true } : list[i];
  openModal(i == null ? 'Add plan' : `Edit plan · ${p.name}`, fieldsHtml([{ k: 'name', label: 'Plan name', req: true }, { k: 'price', label: 'Price (₹)', type: 'number', req: true }, { k: 'months', label: 'Length in months', type: 'number', req: true }, { k: 'cult', label: 'Includes the Cult app', type: 'checkbox', full: true }, { k: 'popular', label: 'Show “Most chosen” badge', type: 'checkbox', full: true }, { k: 'enabled', label: 'Show on the website', type: 'checkbox', full: true }], p), {
    submit: v => { if (!v.name || !num(v.price) || !num(v.months)) return toast('Fill in the plan name, price and months.');
      const row = { id: p.id || v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: v.name, price: num(v.price), months: Math.max(1, Math.round(num(v.months))), cult: !!v.cult, popular: !!v.popular, enabled: !!v.enabled };
      if (row.popular) list.forEach(x => { x.popular = false; });
      if (i == null) list.push(row); else list[i] = row; return saveContent('plans', list, 'Plan saved'); },
  });
}
function svcForm(i) {
  const list = S.content.services.slice(); const g = i == null ? { title: '', note: '', items: [] } : list[i];
  openModal(i == null ? 'Add service group' : `Edit · ${g.title}`, fieldsHtml([{ k: 'title', label: 'Group name', req: true, full: true }, { k: 'items', label: 'Items with prices, one per line', type: 'textarea', full: true, hint: 'Write: Item name | price   e.g.  Protein shake | 180' }, { k: 'note', label: 'Small print', full: true }], { title: g.title, note: g.note, items: (g.items || []).map(([n, pr]) => `${n} | ${pr}`).join('\n') }), {
    submit: v => { if (!v.title) return toast('Give the group a name.'); const items = lines(v.items).map(l => { const k = l.lastIndexOf('|'); return k > 0 ? [l.slice(0, k).trim(), num(l.slice(k + 1))] : [l, 0]; }).filter(x => x[0]);
      const row = { title: v.title, note: v.note || '', items }; if (i == null) list.push(row); else list[i] = row; return saveContent('services', list, 'Services updated'); },
  });
}



/* ======================================================================
   Invoices & welcome note (members)
   ====================================================================== */
let invCssAdded = false;
function invoiceModal(memberId, invNo, welcome = false) {
  const m = S.members[memberId]; if (!m) return;
  const groups = [...new Set(m.payments.filter(p => p.inv).map(p => p.inv))];
  const no = invNo || groups.sort().pop(); if (!no) return;
  if (!invCssAdded) { const st = document.createElement('style'); st.textContent = INVOICE_CSS + '.inv-preview{max-height:52vh;overflow:auto;border-radius:12px;border:1px solid var(--line)}.inv-preview .inv{padding:22px}.inv-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}'; document.head.appendChild(st); invCssAdded = true; }
  const rows = m.payments.filter(p => p.inv === no).map(p => ({ invoice_no: p.inv, paid_on: p.date, amount: p.amount, type: p.type, plan: p.plan, offer: p.offer, mode: p.mode }));
  const inv = invoiceData({ code: m.code, name: m.name, phone: m.phone, email: m.email, plan: m.plan, joinDate: m.joinDate, expiryDate: m.expiryDate }, rows, { portal: WEBSITE_URL + '/member' });
  ui.inv = inv;
  const text = welcomeText(inv); const wa = waLink(m.phone, text);
  const mail = m.email ? `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(welcomeSubject(inv))}&body=${encodeURIComponent(text)}` : '';
  openModal(welcome ? (inv.isNew ? `Welcome ${m.name.split(' ')[0]} · send the invoice` : `Renewal saved · send the invoice`) : `Invoice ${no}`,
    `${welcome ? `<div class="meta">Send ${esc(m.name.split(' ')[0])} a welcome note with their subscription summary. It works as their invoice.</div>` : ''}
    <div class="inv-preview">${invoiceHtml(inv)}</div>
    <div class="inv-actions">${mail ? `<a class="btn primary" href="${mail}">Email to ${esc(m.email)}</a>` : '<span class="meta">No email on file. Add one to email the invoice.</span>'}${wa ? `<a class="btn" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}<button class="btn" type="button" data-act="invPrint">Print / Save as PDF</button><button class="btn" type="button" data-act="invCopy">Copy message</button></div>`);
}

/* ======================================================================
   Owner recovery PIN
   ====================================================================== */
function recoveryPanel() {
  const r = S.recovery || {}; const log = S.recoveryLog.slice(0, 5);
  const act = { pin_set: 'PIN set', pin_check: 'PIN check', reset_link: 'Reset link sent', set_login: 'Login changed' };
  return `<section class="panel"><div class="panel-head"><h2>Owner recovery PIN</h2><button class="btn sm ${r.set ? '' : 'primary'}" data-act="setPin">${r.set ? 'Change PIN' : 'Set PIN'}</button></div>
    <p class="meta" style="margin:0 0 10px">If you lose your password or can’t use your email, a Manager can restore your login with this PIN: send you a reset link, or set a new email and password. Five wrong tries lock it for 30 minutes. Share the PIN only with a Manager you trust.</p>
    <div>${r.set ? `<span class="chip good">PIN set${r.set_at ? ' on ' + esc(fmtDate(String(r.set_at).slice(0, 10))) : ''}</span>` : '<span class="chip warn">No PIN yet</span>'}${r.locked_until && r.locked_until > new Date().toISOString() ? ' <span class="chip bad">Locked after wrong tries</span>' : ''}</div>
    ${log.length ? `<div class="tbl-wrap" style="margin-top:10px"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Result</th></tr></thead><tbody>${log.map(x => `<tr><td>${esc(new Date(x.at).toLocaleString())}</td><td>${esc(x.manager_name || '')}</td><td>${esc(act[x.action] || x.action)}</td><td><span class="chip ${x.ok ? 'good' : 'bad'}">${x.ok ? 'OK' : 'Failed'}</span> <span class="meta">${esc(x.detail || '')}</span></td></tr>`).join('')}</tbody></table></div>` : ''}</section>`;
}
function pinForm() {
  openModal(S.recovery && S.recovery.set ? 'Change recovery PIN' : 'Set recovery PIN', fieldsHtml([{ k: 'pin', label: 'New PIN (6 to 8 digits)', type: 'password', req: true }, { k: 'pin2', label: 'Type the PIN again', type: 'password', req: true }]) + '<div class="meta">Avoid easy PINs like 123456 or your birthday. The PIN is stored scrambled; nobody can read it back, including you.</div>', {
    submitLabel: 'Save PIN',
    submit: async v => {
      if (!/^\d{6,8}$/.test(v.pin || '')) return toast('Use 6 to 8 digits.');
      if (v.pin !== v.pin2) return toast('The two PINs don’t match.');
      if (/^(\d)\1+$/.test(v.pin) || '0123456789'.includes(v.pin) || '9876543210'.includes(v.pin)) return toast('That PIN is too easy to guess. Choose another.');
      const { data, error } = await supabase.rpc('set_recovery_pin', { p_pin: v.pin });
      if (error || !data || !data.ok) return toast(error ? friendly(error) : 'Only the owner can set the PIN.');
      toast('Recovery PIN saved'); await loadAll();
    },
  });
}
function vRecovery() {
  const r = S.recovery || {};
  return header('Owner recovery', 'Use this only when the owner has lost their password or can’t use their email, and has given you the recovery PIN.')
    + (!r.set ? '<section class="panel"><div class="empty">The owner hasn’t set a recovery PIN yet. They can set one in Logins &amp; Access.</div></section>'
    : `<section class="panel" style="max-width:640px"><form id="recoveryForm" class="form" autocomplete="off">
      <label for="r_pin">Owner’s recovery PIN<input id="r_pin" name="pin" type="password" inputmode="numeric" required autocomplete="off"></label>
      <div class="full"><label class="radio"><input type="radio" name="action" value="reset_link" checked> Send a password reset link to the owner’s email</label>
        <label class="radio"><input type="radio" name="action" value="set_login"> Set a new email and password for the owner now</label></div>
      <label for="r_email">New owner email (optional)<input id="r_email" name="new_email" type="email" autocomplete="off"><span class="hint">Only for “set a new email and password”. Leave empty to keep the current email.</span></label>
      <label for="r_pw">New owner password<input id="r_pw" name="new_password" type="password" minlength="10" autocomplete="new-password"><span class="hint">At least 10 characters. Give it to the owner in person; they should change it after signing in.</span></label>
      <div class="full" id="recoveryMsg"></div>
      <button class="btn primary full" type="submit">Restore the owner’s access</button></form>
      <p class="meta">Every attempt is recorded and shown to the owner, with your name.</p></section>`);
}
async function runRecovery(form) {
  const v = formValues(form); const msg = $('#recoveryMsg'); const btn = form.querySelector('[type=submit]');
  const say = (cls, t) => { msg.innerHTML = `<div class="${cls}">${t}</div>`; };
  if (v.action === 'set_login' && (v.new_password || '').length < 10) return say('err', 'The new password needs at least 10 characters.');
  btn.disabled = true;
  try {
    const { data, error } = await supabase.functions.invoke('owner-recovery', { body: { pin: v.pin, action: v.action, new_email: v.new_email || '', new_password: v.new_password || '', redirect_to: HOME + '/' } });
    if (error) throw error;
    const reasons = { wrong_pin: `Wrong PIN. ${data.tries_left ?? ''} tries left before it locks.`, locked: 'Too many wrong tries. The PIN is locked for 30 minutes.', no_pin: 'The owner hasn’t set a PIN.', not_manager: 'Only a Manager can use owner recovery.', weak_password: 'The new password needs at least 10 characters.', bad_email: 'That email address doesn’t look right.', email_taken: 'That email is already used by another login.', send_failed: 'The reset email couldn’t be sent. Try “set a new email and password” instead.' };
    if (!data || !data.ok) return say('err', reasons[data && data.reason] || 'That didn’t work. Try again.');
    form.reset();
    say('ok', v.action === 'reset_link' ? `Done. A password reset link was sent to ${esc(data.sent_to || 'the owner’s email')}.` : `Done. The owner can now sign in${data.email_changed ? ' with the new email' : ''} and the new password.`);
  } catch (e) { say('err', friendly(e)); } finally { btn.disabled = false; }
}

/* ======================================================================
   OWNER: backup & restore (Excel)
   ====================================================================== */
const BACKUP_TABLES = ['settings', 'members', 'workout_plans', 'payments', 'attendance', 'workout_logs', 'member_health', 'food_logs', 'daily_logs', 'member_history', 'member_offers', 'staff', 'staff_pay', 'staff_attendance', 'staff_targets', 'payroll', 'targets', 'equipment', 'equipment_costs', 'service_logs', 'service_costs', 'expenses', 'offers', 'enquiries'];
const JSON_COLS = new Set(['changes', 'payload', 'price_rows', 'days', 'items']);
function vBackup() {
  const r = ui.restore;
  return header('Backup & restore', 'Keep a safe copy of every record as an Excel file, and load it back if data is lost or you move to a new website.')
    + `<div class="grid2">
      <section class="panel"><h2>Download a backup</h2><p class="meta">One Excel workbook with a sheet per table: members, payments, visits, history, offers, workout plans and ticks, staff, attendance, payroll, targets, equipment, expenses and enquiries. Logins and passwords are never included.</p>
        <div><button class="btn primary" data-act="backupDownload">Download Excel backup</button></div>
        <p class="meta">Tip: download one at the end of every month and keep it in OneDrive or Google Drive. Store it safely, because it contains members’ personal details.</p></section>
      <section class="panel"><h2>Restore from a backup</h2><p class="meta">Upload a JARIN backup workbook. Records already in this database are skipped, so uploading the same file twice is safe. People need to be invited again afterwards.</p>
        <label class="drop" id="dropZone"><input type="file" id="restoreFile" accept=".xlsx" hidden><b>Choose a backup file (.xlsx)</b><span class="meta">or drop it here</span></label></section>
    </div>
    ${r ? `<section class="panel"><div class="panel-head"><h2>Ready to restore: ${esc(r.name)}</h2><span class="meta">${r.format ? esc(r.format) : 'unknown format'}</span></div>
      <div class="tbl-wrap"><table class="restore-table"><thead><tr><th>Sheet</th><th class="num">Rows in file</th>${r.result ? '<th class="num">Added</th>' : ''}</tr></thead><tbody>${Object.entries(r.counts).map(([t, n]) => `<tr><td>${esc(t)}</td><td class="num">${n}</td>${r.result ? `<td class="num">${r.result[t] ?? (t === 'settings' ? 'updated' : 0)}</td>` : ''}</tr>`).join('')}</tbody></table></div>
      ${r.result ? '<div class="banner">Restore finished. Rows that already existed were skipped.</div>' : `<div class="actions"><button class="btn" data-act="restoreCancel">Cancel</button><button class="btn primary" data-act="restoreRun">Restore these records</button></div>`}</section>` : ''}`;
}
async function backupDownload() {
  toast('Preparing backup…');
  try {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook(); wb.creator = BRAND; wb.created = new Date();
    const readme = wb.addWorksheet('README'); const counts = {};
    const sheets = {};
    for (const t of BACKUP_TABLES) {
      const rows = []; let from = 0;
      for (;;) { const { data, error } = await supabase.from(t).select('*').range(from, from + 999); if (error) throw error; rows.push(...data); if (data.length < 1000) break; from += 1000; }
      counts[t] = rows.length; sheets[t] = rows;
    }
    readme.addRows([[`${BRAND} · data backup`], ['Created', new Date().toLocaleString()], ['Format', 'jarin-backup-v1 — one sheet per table, first row = column names'], [], ['How to restore', 'Employee Dashboard → Backup & restore → Restore from a backup.'], ['Do not', 'rename sheets or column headers, or change ids.'], [], ['Sheet', 'Rows'], ...BACKUP_TABLES.map(t => [t, counts[t]])]);
    readme.getColumn(1).width = 18; readme.getColumn(2).width = 90; readme.getCell('A1').font = { bold: true, size: 14 };
    for (const t of BACKUP_TABLES) {
      const ws = wb.addWorksheet(t); const rows = sheets[t]; const cols = rows.length ? Object.keys(rows[0]) : [];
      if (!cols.length) { ws.addRow(['(no rows)']); continue; }
      ws.addRow(cols); ws.getRow(1).font = { bold: true }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8A272' } };
      for (const r of rows) ws.addRow(cols.map(c => (r[c] !== null && typeof r[c] === 'object') ? JSON.stringify(r[c]) : r[c]));
      cols.forEach((c, i) => { ws.getColumn(i + 1).width = Math.min(48, Math.max(10, c.length + 2)); });
      ws.views = [{ state: 'frozen', ySplit: 1 }];
    }
    const meta = wb.addWorksheet('_meta', { state: 'hidden' }); meta.addRows([['format', 'jarin-backup-v1'], ['created', new Date().toISOString()]]);
    const buf = await wb.xlsx.writeBuffer();
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `JARIN-backup-${today()}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Backup downloaded');
  } catch (e) { toast('Backup failed: ' + friendly(e)); }
}
async function restoreRead(file) {
  try {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
    const data = {}; const counts = {}; let format = '';
    const metaWs = wb.getWorksheet('_meta'); if (metaWs) metaWs.eachRow(r => { if (r.getCell(1).value === 'format') format = String(r.getCell(2).value); });
    for (const t of BACKUP_TABLES) {
      const ws = wb.getWorksheet(t); if (!ws) continue;
      const head = []; ws.getRow(1).eachCell({ includeEmpty: false }, (c, i) => { head[i] = String(c.value); });
      if (!head.length || head[1] === '(no rows)') { data[t] = []; counts[t] = 0; continue; }
      const rows = [];
      ws.eachRow((row, n) => {
        if (n === 1) return; const o = {}; let any = false;
        head.forEach((h, i) => { if (!h) return; let v = row.getCell(i).value; if (v && typeof v === 'object' && !(v instanceof Date)) v = v.text ?? v.result ?? v.richText?.map(x => x.text).join('') ?? null;
          if (v instanceof Date) v = v.toISOString(); if (v === '' || v === undefined) v = null;
          if (v !== null && JSON_COLS.has(h) && typeof v === 'string') { try { v = JSON.parse(v); } catch { /* keep text */ } }
          if (v !== null) any = true; o[h] = v; });
        if (any) rows.push(o);
      });
      data[t] = rows; counts[t] = rows.length;
    }
    if (!Object.keys(counts).length) { toast('This file has no JARIN backup sheets. Choose a file made by “Download Excel backup”.'); return; }
    ui.restore = { name: file.name, format, counts, data, result: null }; render();
  } catch (e) { toast('Could not read that file. Make sure it is an .xlsx backup.'); }
}
async function restoreRun() {
  const r = ui.restore; if (!r) return;
  const { data, error } = await supabase.rpc('restore_backup', { p: r.data });
  if (error || !data || !data.ok) { toast(error ? friendly(error) : 'Only the owner can restore backups.'); return; }
  r.result = data.inserted; toast('Restore finished'); await loadAll();
}

/* ======================================================================
   Hiring (owner and managers): job posts, applicant pipeline, applicant profiles with a
   timeline of notes, status changes and messages, interview invites, status-page access
   codes, and a talent database of everyone who ever applied.
   ====================================================================== */
const JOB_TYPES = ['Full-time', 'Part-time', 'Contract', 'Freelance', 'Internship'];
const JOB_STATES = ['Open', 'Paused', 'Closed'];
const APP_STAGES = ['New', 'Screening', 'Interview', 'Offer', 'Hired'];
const APP_CLOSED = ['On hold', 'Rejected', 'Withdrawn'];
const APP_ALL = [...APP_STAGES, ...APP_CLOSED];
const CAND_SOURCES = ['Website', 'Walk-in', 'Referral', 'Phone', 'WhatsApp', 'Social media', 'Other'];
const STUDIO_PLACE = 'JARIN Fitness Studio, first floor, behind Vasanth & Co, Main Road, Thuckalay';
const CAND_COLS = 'id,code,name,phone,email,city,experience_years,present_role,qualifications,links,about,resume_path,keep_on_file,source,rating,tags,notes,portal_pin_set_at,portal_last_login,created_at,updated_at';
const H = () => S.hire || { jobs: [], comments: [], cands: [], apps: [], events: [] };
const candById = id => H().cands.find(c => c.id === id);
const jobById = id => H().jobs.find(j => j.id === id);
const appsOf = cid => H().apps.filter(a => a.candidate_id === cid).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
const eventsOf = cid => H().events.filter(e => e.candidate_id === cid).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
const stageCls = s => ({ New: 'warn', Screening: 'neutral', Interview: 'good', Offer: 'good', Hired: 'good', 'On hold': 'neutral', Rejected: 'bad', Withdrawn: 'neutral' }[s] || 'neutral');
const firstName = n => String(n || '').trim().split(/\s+/)[0] || 'there';
const ago = ts => { const d = diffDays(today(), String(ts).slice(0, 10)); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : fmtDate(String(ts).slice(0, 10)); };
const whenText = ts => ts ? new Date(ts).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }) : '';
const stars = n => n ? '★'.repeat(n) + '<span style="opacity:.25">' + '★'.repeat(5 - n) + '</span>' : '';
const statusUrl = () => `${WEBSITE_URL}/#careers`;
const mailLink = (to, subject, body) => to ? `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : '';
const smsLink = (phone, body) => { let p = String(phone || '').replace(/\D/g, ''); if (p.length === 10) p = '91' + p; return p ? `sms:+${p}?&body=${encodeURIComponent(body)}` : ''; };

const MSG_TPL = {
  invite: ['Interview invite', (c, a) => `Hi ${firstName(c.name)}, thank you for applying for the ${a ? a.job_title : ''} role at ${S.settings.gymName}. We would like to meet you for an interview on ${a && a.interview_at ? whenText(a.interview_at) : '[date and time]'} at ${(a && a.interview_place) || STUDIO_PLACE}. Please bring your CV and certificates, and reply to confirm.`],
  shortlist: ['Shortlisted', (c, a) => `Hi ${firstName(c.name)}, thanks for applying for the ${a ? a.job_title : ''} role at ${S.settings.gymName}. Your profile is shortlisted and our manager will call you soon.`],
  offer: ['Offer', (c, a) => `Hi ${firstName(c.name)}, congratulations! We would like to offer you the ${a ? a.job_title : ''} role at ${S.settings.gymName}. Please reply or call us so we can go through the details and your joining date.`],
  hold: ['On hold', (c, a) => `Hi ${firstName(c.name)}, thank you for your patience. Your application for ${a ? a.job_title : 'a role'} at ${S.settings.gymName} is on hold for now. We will get back to you as soon as we can.`],
  regret: ['Not selected', (c, a) => `Hi ${firstName(c.name)}, thank you for your interest in the ${a ? a.job_title : ''} role at ${S.settings.gymName}. We have chosen another candidate this time, but we have kept your details on file and will contact you when a suitable role opens.`],
  custom: ['Custom message', c => `Hi ${firstName(c.name)}, `],
};

function hireBoardCard(a) {
  const c = candById(a.candidate_id); if (!c) return '';
  return `<div class="hcard"><a class="who" href="#cand-${c.id}">${esc(c.name)}</a>
    <div class="meta">${esc(a.job_title)}${c.experience_years != null ? ` · ${esc(String(Number(c.experience_years)))} yrs` : ''}${c.city ? ` · ${esc(c.city)}` : ''}</div>
    <div class="meta">${esc(a.code)} · ${esc(ago(a.created_at))}${c.resume_path ? ' · 📄 CV' : ''}${c.rating ? ` · <span class="stars">${stars(c.rating)}</span>` : ''}</div>
    ${a.status === 'Interview' && a.interview_at ? `<div class="meta" style="color:var(--good)">Interview ${esc(new Date(a.interview_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))}</div>` : ''}
    <select class="field-inline" data-act-change="appStatus" data-id="${a.id}" aria-label="Status for ${esc(c.name)}">${APP_ALL.map(s => `<option ${s === a.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>`;
}
function vHiring() {
  const h = H(); const tab = ui.hireTab || 'pipeline';
  const apps = h.apps.filter(a => ui.hireJob === 'all' || (ui.hireJob === 'pool' ? !a.job_id : a.job_id === ui.hireJob));
  const qq = (ui.hireQ || '').trim().toLowerCase();
  const match = c => !qq || [c.name, c.phone, c.email, c.code, c.city, c.present_role, c.qualifications, (c.tags || []).join(' ')].some(x => String(x || '').toLowerCase().includes(qq));
  const shown = apps.filter(a => { const c = candById(a.candidate_id); return c && match(c); });
  const month = curMonth();
  const tabs = `<div class="seg" role="group" aria-label="Hiring sections">${[['pipeline', 'Applicants', h.apps.filter(a => !APP_CLOSED.includes(a.status) && a.status !== 'Hired').length], ['jobs', 'Jobs', h.jobs.length], ['talent', 'Talent database', h.cands.length]].map(([k, l, n]) => `<button data-act="hireTab" data-v="${k}" aria-pressed="${tab === k}">${l} <span class="meta">${n}</span></button>`).join('')}</div>`;
  const jobSel = `<select class="field-inline" data-act-change="hireJob" aria-label="Filter by job"><option value="all">All jobs</option>${h.jobs.map(j => `<option value="${j.id}" ${ui.hireJob === j.id ? 'selected' : ''}>${esc(j.title)}${j.status !== 'Open' ? ` (${esc(j.status)})` : ''}</option>`).join('')}<option value="pool" ${ui.hireJob === 'pool' ? 'selected' : ''}>Talent pool</option></select>`;
  const search = `<input type="search" id="hireSearch" class="field-inline" placeholder="Search name, phone, skills" value="${esc(ui.hireQ || '')}" data-act-input="hireQ" aria-label="Search applicants">`;
  let body = '';
  if (tab === 'pipeline') {
    body = `<div class="kpis">${kpi('New applicants', apps.filter(a => a.status === 'New').length, 'not reviewed yet', { alert: apps.some(a => a.status === 'New') })}${kpi('Interviews', apps.filter(a => a.status === 'Interview').length, 'scheduled or due')}${kpi('Offers out', apps.filter(a => a.status === 'Offer').length, 'waiting for a reply')}${kpi(`Hired · ${esc(fmtMonthS(month))}`, apps.filter(a => a.status === 'Hired' && mKey(String(a.updated_at).slice(0, 10)) === month).length, 'joined the team')}</div>
      <section class="panel"><div class="toolbar">${jobSel}${search}</div>
      <div class="board">${APP_STAGES.map(st => { const col = shown.filter(a => a.status === st); return `<div class="bcol"><div class="bcol-h"><span class="chip ${stageCls(st)}">${esc(st)}</span><span class="meta">${col.length}</span></div>${col.map(hireBoardCard).join('') || '<div class="empty sm">Nobody here</div>'}</div>`; }).join('')}</div>
      ${shown.some(a => APP_CLOSED.includes(a.status)) ? `<details class="closed-apps"><summary>On hold, not selected or withdrawn <span class="meta">${shown.filter(a => APP_CLOSED.includes(a.status)).length}</span></summary><div class="board board-flat">${shown.filter(a => APP_CLOSED.includes(a.status)).map(hireBoardCard).join('')}</div></details>` : ''}
      ${h.apps.length ? '' : '<div class="empty">No applications yet. They arrive here as soon as someone applies on the website’s Careers section.</div>'}</section>`;
  } else if (tab === 'jobs') {
    body = h.jobs.map(j => {
      const ja = h.apps.filter(a => a.job_id === j.id); const cm = h.comments.filter(c => c.job_id === j.id).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
      const showAll = (ui.jobAll || {})[j.id]; const list = showAll ? cm : cm.slice(-3);
      return `<section class="panel job-p"><div class="panel-head"><div><h2>${esc(j.title)}</h2><div class="meta">${esc([j.employment_type, j.openings + (j.openings === 1 ? ' opening' : ' openings'), j.shift, j.salary].filter(Boolean).join(' · '))}</div></div>
        <div class="actions"><select class="field-inline" data-act-change="jobState" data-id="${j.id}" aria-label="Status of ${esc(j.title)}">${JOB_STATES.map(s => `<option ${s === j.status ? 'selected' : ''}>${s}</option>`).join('')}</select><span class="chip ${j.status === 'Open' ? 'good' : j.status === 'Paused' ? 'warn' : 'neutral'}">${j.status === 'Open' ? 'On the website' : 'Hidden'}</span><button class="btn sm" data-act="editJob" data-id="${j.id}">Edit</button>${isOwner() ? `<button class="btn sm danger" data-act="delJob" data-id="${j.id}">Delete</button>` : ''}</div></div>
        ${j.summary ? `<p class="meta" style="margin:0 0 10px">${esc(j.summary)}</p>` : ''}
        <div class="stage-row">${APP_ALL.filter(s => ja.some(a => a.status === s)).map(s => `<span class="chip ${stageCls(s)}">${esc(s)} ${ja.filter(a => a.status === s).length}</span>`).join('') || '<span class="meta">No applicants yet</span>'}${ja.length ? `<button class="btn sm" data-act="jobApplicants" data-id="${j.id}">View ${ja.length} applicant${ja.length === 1 ? '' : 's'}</button>` : ''}</div>
        <div class="comments"><h3>Team comments${cm.length > 3 ? ` <button class="btn sm" data-act="jobAll" data-id="${j.id}">${showAll ? 'Show fewer' : `Show all ${cm.length}`}</button>` : ''}</h3>
          ${list.map(c => `<div class="cmt"><b>${esc(c.author_name || 'Staff')}</b><span class="meta"> · ${esc(ago(c.created_at))}</span><p>${esc(c.body)}</p></div>`).join('') || '<div class="meta">No comments yet. Discuss the role, the shortlist or the salary here.</div>'}
          <div class="cmt-add"><input class="field-inline" id="jc_${j.id}" maxlength="2000" placeholder="Add a comment for the team" aria-label="Comment on ${esc(j.title)}"><button class="btn sm primary" data-act="jobComment" data-id="${j.id}">Post</button></div></div></section>`;
    }).join('') || '<section class="panel"><div class="empty">No jobs yet. Add one and it appears on the website’s Careers section while it is Open.</div></section>';
  } else {
    const seg = ui.talentSeg || 'all';
    const rows = h.cands.filter(match).filter(c => seg === 'all' || (seg === 'keep' && c.keep_on_file) || (seg === 'cv' && c.resume_path) || (seg === 'hired' && appsOf(c.id).some(a => a.status === 'Hired')))
      .sort((a, b) => String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)));
    body = `<section class="panel"><div class="toolbar"><div class="seg" role="group" aria-label="Filter">${[['all', 'Everyone'], ['keep', 'Kept on file'], ['cv', 'With CV'], ['hired', 'Hired']].map(([k, l]) => `<button data-act="talentSeg" data-v="${k}" aria-pressed="${seg === k}">${l}</button>`).join('')}</div>${search}<button class="btn sm" data-act="talentCsv">Export CSV</button></div>
      <div class="tbl-wrap"><table><thead><tr><th>ID</th><th>Name</th><th>Town</th><th>Experience</th><th>Applied for</th><th>Source</th><th>Last update</th></tr></thead><tbody>
      ${rows.map(c => `<tr><td><a class="mid who" href="#cand-${c.id}">${esc(c.code)}</a></td><td><a class="who" href="#cand-${c.id}">${esc(c.name)}</a><div class="meta">${esc(c.phone)}${c.email ? ' · ' + esc(c.email) : ''}</div>${c.rating ? `<div class="stars">${stars(c.rating)}</div>` : ''}</td><td>${esc(c.city || '—')}</td><td>${c.experience_years != null ? esc(String(Number(c.experience_years))) + ' yrs' : '—'}${c.present_role ? `<div class="meta">${esc(c.present_role)}</div>` : ''}</td>
        <td>${appsOf(c.id).map(a => `<div><span class="chip ${stageCls(a.status)}">${esc(a.status)}</span> ${esc(a.job_title)}</div>`).join('')}</td><td>${esc(c.source)}${c.keep_on_file ? '' : '<div class="meta">Not kept on file</div>'}</td><td>${esc(ago(c.updated_at || c.created_at))}</td></tr>`).join('')}
      </tbody></table>${rows.length ? '' : '<div class="empty">Nobody matches. Everyone who applies, and anyone you add, is kept here for future openings.</div>'}</div></section>`;
  }
  const act = tab === 'jobs' ? '<button class="btn primary" data-act="addJob">Add job</button>' : '<button class="btn primary" data-act="addCand">Add applicant</button>';
  return header('Hiring', 'Open jobs show on the website’s Careers section. Applications arrive here.', act) + `<div class="toolbar" style="margin-bottom:14px">${tabs}</div>` + body;
}

const EV_ICON = { applied: '📥', note: '📝', status: '🔁', message: '💬', invite: '📅', credentials: '🔑' };
function vCandidate() {
  const c = candById(ui.candId);
  if (!c) return header('Applicant', '') + `<section class="panel"><div class="empty">${S.hire ? 'This applicant was not found. They may have been deleted.' : 'Loading…'}</div><a class="btn" href="#hiring">Back to Hiring</a></section>`;
  const apps = appsOf(c.id); const evs = eventsOf(c.id);
  const wa = waLink(c.phone, `Hi ${firstName(c.name)}, this is ${S.settings.gymName} about your job application.`);
  const row = (l, v) => v ? `<div class="hkv"><span>${esc(l)}</span><div>${v}</div></div>` : '';
  const link = v => /^https?:\/\//i.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>` : esc(v);
  return header(c.name, `<span class="mid">${esc(c.code)}</span> · ${esc(c.phone)}${c.email ? ' · ' + esc(c.email) : ''}`,
    `<a class="btn" href="#hiring">Back</a>${wa ? `<a class="btn" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}<a class="btn" href="tel:${esc(c.phone)}">Call</a><button class="btn" data-act="candMsg" data-id="${c.id}">Message</button><button class="btn primary" data-act="candAccess" data-id="${c.id}">${c.portal_pin_set_at ? 'New access code' : 'Send access code'}</button>`)
    + `<div class="grid2"><div>
      <section class="panel"><div class="panel-head"><h2>Applications</h2><button class="btn sm" data-act="candApply" data-id="${c.id}">Add to another job</button></div>
        ${apps.map(a => `<div class="app-row"><div><b>${esc(a.job_title)}</b><div class="meta">${esc(a.code)} · applied ${esc(ago(a.created_at))}</div>${a.cover_note ? `<p class="meta" style="margin:6px 0 0">${esc(a.cover_note)}</p>` : ''}
          ${a.status === 'Interview' && a.interview_at ? `<div class="meta" style="color:var(--good);margin-top:4px">Interview ${esc(whenText(a.interview_at))}${a.interview_place ? ' · ' + esc(a.interview_place) : ''}</div>` : ''}</div>
          <div class="actions"><select class="field-inline" data-act-change="appStatus" data-id="${a.id}" aria-label="Status">${APP_ALL.map(s => `<option ${s === a.status ? 'selected' : ''}>${s}</option>`).join('')}</select><button class="btn sm" data-act="appInvite" data-id="${a.id}">${a.interview_at ? 'Reschedule' : 'Invite to interview'}</button><button class="btn sm" data-act="candMsg" data-id="${c.id}" data-app="${a.id}">Message</button></div></div>`).join('') || '<div class="empty">No applications.</div>'}</section>
      <section class="panel"><div class="panel-head"><h2>Profile</h2><div class="actions">${c.resume_path ? `<button class="btn sm primary" data-act="openCv" data-id="${c.id}">Open CV</button>` : ''}<button class="btn sm" data-act="editCand" data-id="${c.id}">Edit</button></div></div>
        ${row('Town', esc(c.city || ''))}${row('Experience', c.experience_years != null ? esc(String(Number(c.experience_years))) + ' years' : '')}${row('Current role', esc(c.present_role || ''))}${row('Qualifications', esc(c.qualifications || ''))}${row('Links', c.links ? link(c.links) : '')}${row('About', esc(c.about || ''))}${row('Source', esc(c.source))}${row('Tags', (c.tags || []).map(t => `<span class="chip neutral">${esc(t)}</span>`).join(' '))}${row('Private notes', esc(c.notes || ''))}
        <div class="hkv"><span>Rating</span><div><select class="field-inline" data-act-change="candRating" data-id="${c.id}" aria-label="Rating">${[0, 1, 2, 3, 4, 5].map(n => `<option value="${n}" ${Number(c.rating || 0) === n ? 'selected' : ''}>${n ? '★'.repeat(n) : 'Not rated'}</option>`).join('')}</select></div></div>
        <div class="hkv"><span>Talent database</span><div><label class="switch"><input type="checkbox" data-act-change="candKeep" data-id="${c.id}" ${c.keep_on_file ? 'checked' : ''}><span>${c.keep_on_file ? 'Kept on file for future roles' : 'Not kept on file'}</span></label></div></div>
        <div class="hkv"><span>Status page</span><div>${c.portal_pin_set_at ? `Access code sent ${esc(ago(c.portal_pin_set_at))}${c.portal_last_login ? ` · last checked ${esc(ago(c.portal_last_login))}` : ' · not used yet'}` : 'No access code yet'}</div></div>
        <div class="row-actions" style="margin-top:12px"><button class="btn sm danger" data-act="delCand" data-id="${c.id}">Delete applicant</button></div></section></div>
      <section class="panel"><h2>Timeline</h2>
        <div class="cmt-add"><textarea class="field-inline" id="candNote" maxlength="4000" rows="2" placeholder="Add a note: call outcome, interview feedback, salary talk…" aria-label="Add a note"></textarea><button class="btn sm primary" data-act="candNote" data-id="${c.id}">Add note</button></div>
        <div class="htl">${evs.map(e => `<div class="htl-i ${e.kind}"><span class="htl-ic" aria-hidden="true">${EV_ICON[e.kind] || '•'}</span><div><div class="meta"><b>${esc(e.author_name || (e.kind === 'applied' ? 'Website' : 'System'))}</b> · ${esc(new Date(e.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))}${e.visible_to_candidate ? ' · <span class="chip good">Shown to applicant</span>' : ''}</div><p>${esc(e.body || '')}</p></div></div>`).join('') || '<div class="empty">Nothing yet.</div>'}</div></section></div>`;
}

function jobForm(id) {
  const j = id ? jobById(id) : null;
  const v = j ? { ...j, responsibilities: (j.responsibilities || []).join('\n'), requirements: (j.requirements || []).join('\n'), perks: (j.perks || []).join('\n') } : { employment_type: 'Full-time', openings: 1, status: 'Open', sort: H().jobs.length + 1, salary: 'Discussed at interview' };
  openModal(j ? 'Edit job' : 'Add job', fieldsHtml([
    { k: 'title', label: 'Job title', req: true, full: true }, { k: 'department', label: 'Team' },
    { k: 'employment_type', label: 'Type', type: 'select', options: JOB_TYPES }, { k: 'openings', label: 'Openings', type: 'number', step: 1 },
    { k: 'status', label: 'Status', type: 'select', options: [['Open', 'Open: show on the website'], ['Paused', 'Paused: hidden, keep applicants'], ['Closed', 'Closed: filled or cancelled']] },
    { k: 'shift', label: 'Shift or hours', full: true }, { k: 'salary', label: 'Salary (shown on the website; leave empty to hide)', full: true },
    { k: 'summary', label: 'Summary', type: 'textarea', full: true },
    { k: 'responsibilities', label: 'What they will do (one per line)', type: 'textarea', full: true },
    { k: 'requirements', label: 'What they need (one per line)', type: 'textarea', full: true },
    { k: 'perks', label: 'What they get (one per line)', type: 'textarea', full: true },
    { k: 'sort', label: 'Order on the website', type: 'number', step: 1 },
  ], v), { submitLabel: j ? 'Save job' : 'Add job', submit: f => {
    const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 20);
    if (!f.title) { toast('Enter a job title.'); return; }
    const row = { title: f.title, department: f.department || null, employment_type: f.employment_type, openings: Math.max(0, Math.round(Number(f.openings) || 0)), status: f.status, shift: f.shift || null, salary: f.salary || null, summary: f.summary || null, responsibilities: lines(f.responsibilities), requirements: lines(f.requirements), perks: lines(f.perks), sort: Math.round(Number(f.sort) || 0) };
    return mutate(() => q(j ? supabase.from('jobs').update(row).eq('id', j.id) : supabase.from('jobs').insert(row)), j ? 'Job saved' : (row.status === 'Open' ? 'Job added and live on the website' : 'Job added'));
  } });
}
function candForm(id, jobId) {
  const c = id ? candById(id) : null;
  const open = H().jobs.filter(j => j.status !== 'Closed');
  const fields = [
    { k: 'name', label: 'Full name', req: true }, { k: 'phone', label: 'Phone', req: true, type: 'tel' }, { k: 'email', label: 'Email', type: 'email' }, { k: 'city', label: 'Town or city' },
    { k: 'experience_years', label: 'Years of experience', type: 'number', step: 0.5 }, { k: 'present_role', label: 'Current or last role' },
    { k: 'qualifications', label: 'Qualifications and certifications', full: true }, { k: 'links', label: 'Portfolio or profile link', full: true },
    { k: 'about', label: 'About them', type: 'textarea', full: true }, { k: 'source', label: 'Source', type: 'select', options: CAND_SOURCES },
    { k: 'tags', label: 'Tags (comma separated)', ph: 'female trainer, Malayalam, weekends' }, { k: 'notes', label: 'Private notes', type: 'textarea', full: true },
    { k: 'keep_on_file', label: 'Keep in the talent database for future openings', type: 'checkbox', full: true },
  ];
  if (!c) fields.unshift({ k: 'job', label: 'Applying for', type: 'select', full: true, options: [...open.map(j => [j.id, j.title]), ['', 'Talent pool (no specific job)']] });
  const v = c ? { ...c, tags: (c.tags || []).join(', ') } : { job: jobId || (open[0] && open[0].id) || '', source: 'Walk-in', keep_on_file: true };
  openModal(c ? 'Edit applicant' : 'Add applicant', fieldsHtml(fields, v), { submitLabel: c ? 'Save' : 'Add applicant', submit: async f => {
    if (!f.name || String(f.phone).replace(/\D/g, '').length < 8) { toast('Enter a name and a phone number with at least 8 digits.'); return; }
    const row = { name: f.name, phone: f.phone, email: f.email || null, city: f.city || null, experience_years: f.experience_years === '' ? null : Number(f.experience_years), present_role: f.present_role || null, qualifications: f.qualifications || null, links: f.links || null, about: f.about || null, source: f.source, tags: String(f.tags || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 12), notes: f.notes || null, keep_on_file: !!f.keep_on_file };
    if (c) return mutate(() => q(supabase.from('candidates').update(row).eq('id', c.id)), 'Applicant saved');
    let newId = null;
    const ok = await mutate(async () => {
      const [cand] = await q(supabase.from('candidates').insert(row).select('id'));
      const j = f.job ? jobById(f.job) : null;
      const [app] = await q(supabase.from('applications').insert({ candidate_id: cand.id, job_id: j ? j.id : null, job_title: j ? j.title : 'Talent pool', cover_note: row.about }).select('id'));
      await q(supabase.from('application_events').insert({ candidate_id: cand.id, application_id: app.id, kind: 'applied', body: `Added by staff (${row.source})` }));
      newId = cand.id;
    }, 'Applicant added');
    if (ok && newId) location.hash = 'cand-' + newId;
  } });
}
function inviteForm(appId) {
  const a = H().apps.find(x => x.id === appId); const c = a && candById(a.candidate_id); if (!a || !c) return;
  const d = a.interview_at ? new Date(a.interview_at) : null; const pad = n => String(n).padStart(2, '0');
  openModal(`Interview: ${c.name}`, fieldsHtml([
    { k: 'date', label: 'Date', type: 'date', req: true }, { k: 'time', label: 'Time', type: 'time', req: true },
    { k: 'place', label: 'Place', full: true }, { k: 'show', label: 'Show the interview on the applicant’s status page', type: 'checkbox', full: true },
  ], { date: d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : addDays(today(), 2), time: d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '11:00', place: a.interview_place || STUDIO_PLACE, show: true }), { submitLabel: 'Save and write invite', submit: async f => {
    if (!f.date || !f.time) { toast('Pick a date and time.'); return; }
    const at = new Date(`${f.date}T${f.time}`); const upd = { status: 'Interview', interview_at: at.toISOString(), interview_place: f.place || STUDIO_PLACE };
    const ok = await mutate(async () => {
      await q(supabase.from('applications').update(upd).eq('id', a.id));
      await q(supabase.from('application_events').insert({ candidate_id: c.id, application_id: a.id, kind: 'invite', body: `Interview for ${a.job_title} on ${whenText(upd.interview_at)} at ${upd.interview_place}.`, visible_to_candidate: !!f.show }));
    }, 'Interview scheduled');
    if (ok) sendModal(c, MSG_TPL.invite[1](c, { ...a, ...upd }), `Interview for ${a.job_title} · ${S.settings.gymName}`);
  } });
}
function msgForm(candId, appId) {
  const c = candById(candId); if (!c) return; const a = (appId && H().apps.find(x => x.id === appId)) || appsOf(c.id)[0] || null;
  ui.msgCtx = { candId, appId: a && a.id };
  const tpl = a ? ({ Screening: 'shortlist', Interview: 'invite', Offer: 'offer', 'On hold': 'hold', Rejected: 'regret' }[a.status] || 'custom') : 'custom';
  openModal(`Message ${c.name}`, fieldsHtml([
    { k: 'tpl', label: 'Template', type: 'select', full: true, options: Object.entries(MSG_TPL).map(([k, [l]]) => [k, l]) },
    { k: 'body', label: 'Message', type: 'textarea', req: true, full: true },
    { k: 'show', label: 'Also show this message on the applicant’s status page', type: 'checkbox', full: true },
  ], { tpl, body: MSG_TPL[tpl][1](c, a), show: tpl !== 'custom' }), { submitLabel: 'Save and choose how to send', submit: async f => {
    if (!f.body) { toast('Write a message first.'); return; }
    const ok = await mutate(() => q(supabase.from('application_events').insert({ candidate_id: c.id, application_id: a ? a.id : null, kind: 'message', body: f.body, visible_to_candidate: !!f.show })), 'Message saved to the timeline');
    if (ok) sendModal(c, f.body, `${a ? a.job_title + ' · ' : ''}${S.settings.gymName}`);
  } });
}
// The dashboard never sends messages itself: these buttons open WhatsApp, email or SMS with the text ready.
function sendModal(c, body, subject, extra = '') {
  const wa = waLink(c.phone, body), ml = mailLink(c.email, subject, body), sms = smsLink(c.phone, body);
  openModal(`Send to ${c.name}`, `${extra}<p class="meta">Choose how to send it. Your app opens with the message ready; check it and press send.</p><div class="msg-preview">${esc(body)}</div>
    <div class="send-row">${wa ? `<a class="btn primary" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${ml ? `<a class="btn" href="${ml}">Email</a>` : ''}${sms ? `<a class="btn" href="${sms}">SMS</a>` : ''}<button type="button" class="btn" data-act="copyText" data-text="${esc(body)}">Copy</button></div>`);
}
function accessForm(candId) {
  const c = candById(candId); if (!c) return;
  openModal(c.portal_pin_set_at ? 'Create a new access code?' : 'Send status-page access', `<p>${esc(c.name)} can sign in on the website’s Careers section with their ID <b>${esc(c.code)}</b> and a 6-digit access code to see their application status, interview time and your messages.</p>${c.portal_pin_set_at ? '<p class="meta">Their old code stops working.</p>' : ''}<p class="meta">The code is shown once. Only a scrambled copy is stored.</p>`, { submitLabel: 'Create access code', submit: async () => {
    try {
      const r = await q(supabase.rpc('candidate_issue_code', { p_candidate: c.id }));
      if (!r || !r.ok) { toast('Could not create a code. Only the owner and managers can do this.'); return; }
      const body = `Hi ${firstName(c.name)}, you can check your job application at ${S.settings.gymName} any time: ${statusUrl()}\nYour ID: ${r.code}\nAccess code: ${r.pin}\nPlease keep this code private.`;
      sendModal(c, body, `Your application status · ${S.settings.gymName}`, `<div class="code-box"><span>ID</span><b>${esc(r.code)}</b><span>Access code</span><b>${esc(r.pin)}</b></div>`);
      loadAll().catch(() => {});
    } catch (e) { toast(friendly(e)); }
  } });
}
const HIRE_ACT = {
  hireTab: d => { ui.hireTab = d.v; render(); },
  talentSeg: d => { ui.talentSeg = d.v; render(); },
  addJob: () => jobForm(), editJob: d => jobForm(d.id),
  delJob: d => { const j = jobById(d.id); if (j) openModal('Delete job?', `<p>This removes <b>${esc(j.title)}</b> and its comments. Applicants stay in the talent database. To stop showing it, you can set it to Closed instead.</p>`, { danger: true, submitLabel: 'Delete job', submit: () => mutate(() => q(supabase.from('jobs').delete().eq('id', j.id)), 'Job deleted') }); },
  jobApplicants: d => { ui.hireJob = d.id; ui.hireTab = 'pipeline'; render(); },
  jobAll: d => { ui.jobAll = { ...(ui.jobAll || {}), [d.id]: !(ui.jobAll || {})[d.id] }; render(); },
  jobComment: d => { const el = document.getElementById('jc_' + d.id); const body = el && el.value.trim(); if (!body) { toast('Write a comment first.'); return; } mutate(() => q(supabase.from('job_comments').insert({ job_id: d.id, body })), 'Comment posted'); },
  addCand: () => candForm(null, ui.hireJob !== 'all' && ui.hireJob !== 'pool' ? ui.hireJob : null), editCand: d => candForm(d.id),
  candApply: d => { const c = candById(d.id); const have = appsOf(d.id).map(a => a.job_id); const open = H().jobs.filter(j => j.status !== 'Closed' && !have.includes(j.id)); if (!c) return; if (!open.length) { toast('They have already applied for every open job.'); return; }
    openModal(`Add ${c.name} to a job`, fieldsHtml([{ k: 'job', label: 'Job', type: 'select', full: true, options: open.map(j => [j.id, j.title]) }]), { submitLabel: 'Add', submit: f => { const j = jobById(f.job); return mutate(async () => { const [app] = await q(supabase.from('applications').insert({ candidate_id: c.id, job_id: j.id, job_title: j.title }).select('id')); await q(supabase.from('application_events').insert({ candidate_id: c.id, application_id: app.id, kind: 'applied', body: `Added to ${j.title} by staff` })); }, `Added to ${j.title}`); } }); },
  candNote: d => { const el = $('#candNote'); const body = el && el.value.trim(); if (!body) { toast('Write a note first.'); return; } mutate(() => q(supabase.from('application_events').insert({ candidate_id: d.id, kind: 'note', body })), 'Note added'); },
  candMsg: d => msgForm(d.id, d.app), appInvite: d => inviteForm(d.id), candAccess: d => accessForm(d.id),
  openCv: async d => { const c = candById(d.id); if (!c || !c.resume_path) return; const w = window.open('', '_blank');
    const { data, error } = await supabase.storage.from('resumes').createSignedUrl(c.resume_path, 300);
    if (error || !data) { if (w) w.close(); toast('Could not open the CV. It may have been removed.'); return; } if (w) w.location = data.signedUrl; else location.href = data.signedUrl; },
  delCand: d => { const c = candById(d.id); if (c) openModal('Delete applicant?', `<p>This permanently removes <b>${esc(c.name)}</b>, all their applications, notes and their CV. To keep them for later, switch “Kept on file” instead.</p>`, { danger: true, submitLabel: 'Delete', submit: async () => { const ok = await mutate(async () => { if (c.resume_path) await supabase.storage.from('resumes').remove([c.resume_path]); await q(supabase.from('candidates').delete().eq('id', c.id)); }, 'Applicant deleted'); if (ok) location.hash = 'hiring'; } }); },
  copyText: async d => { try { await navigator.clipboard.writeText(d.text); toast('Copied'); } catch (e) { toast('Copy failed; select the text and copy it.'); } },
  talentCsv: () => { const rows = [['ID', 'Name', 'Phone', 'Email', 'Town', 'Experience (yrs)', 'Current role', 'Qualifications', 'Links', 'Source', 'Kept on file', 'Rating', 'Tags', 'Applications', 'First applied', 'Last update']];
    for (const c of H().cands) rows.push([c.code, c.name, c.phone, c.email || '', c.city || '', c.experience_years ?? '', c.present_role || '', c.qualifications || '', c.links || '', c.source, c.keep_on_file ? 'Yes' : 'No', c.rating || '', (c.tags || []).join('; '), appsOf(c.id).map(a => `${a.job_title}: ${a.status}`).join('; '), String(c.created_at).slice(0, 10), String(c.updated_at || c.created_at).slice(0, 10)]);
    download(`JARIN-talent-database-${today()}.csv`, toCsv(rows)); },
};
// change events from the Hiring screens; returns true when handled
function hireChange(el) {
  const a = el.dataset && el.dataset.actChange;
  if (el.id === 'f_tpl' && ui.msgCtx) { const c = candById(ui.msgCtx.candId); const ap = H().apps.find(x => x.id === ui.msgCtx.appId) || null; const t = MSG_TPL[el.value]; if (c && t) { $('#f_body').value = t[1](c, ap); const sh = $('#f_show'); if (sh) sh.checked = el.value !== 'custom'; } return true; }
  if (a === 'hireJob') { ui.hireJob = el.value; render(); return true; }
  if (a === 'appStatus') { const ap = H().apps.find(x => x.id === el.dataset.id); if (!ap) return true; if (el.value === 'Interview' && !ap.interview_at) { el.value = ap.status; inviteForm(ap.id); return true; }
    const to = el.value; mutate(() => q(supabase.from('applications').update({ status: to }).eq('id', ap.id)), `Moved to ${to}`).then(ok => { if (ok && ['Screening', 'Offer', 'Rejected', 'On hold'].includes(to)) { const c = candById(ap.candidate_id); if (c) msgForm(c.id, ap.id); } }); return true; }
  if (a === 'jobState') { mutate(() => q(supabase.from('jobs').update({ status: el.value }).eq('id', el.dataset.id)), el.value === 'Open' ? 'Job is live on the website' : `Job ${el.value.toLowerCase()} and hidden from the website`); return true; }
  if (a === 'candRating') { mutate(() => q(supabase.from('candidates').update({ rating: Number(el.value) || null }).eq('id', el.dataset.id)), 'Rating saved'); return true; }
  if (a === 'candKeep') { mutate(() => q(supabase.from('candidates').update({ keep_on_file: el.checked }).eq('id', el.dataset.id)), el.checked ? 'Kept in the talent database' : 'Marked as not kept on file'); return true; }
  return false;
}
async function loadHire() {
  const [jobs, comments, cands, apps, events] = await Promise.all([
    q(supabase.from('jobs').select('*').order('sort').order('created_at')),
    q(supabase.from('job_comments').select('*').order('created_at')),
    q(supabase.from('candidates').select(CAND_COLS).order('created_at', { ascending: false }).limit(5000)),
    q(supabase.from('applications').select('*').order('created_at', { ascending: false }).limit(5000)),
    q(supabase.from('application_events').select('*').order('created_at', { ascending: false }).limit(10000)),
  ]);
  S.hire = { jobs, comments, cands, apps, events };
}

const VIEW_FN = { hiring: vHiring, candidate: vCandidate, build: vBuild, recovery: vRecovery, content: vContent, themes: vThemes, backup: vBackup, overview: vOverview, approvals: vApprovals, workouts: vWorkouts, me: vMe, clients: vClients, member: vMember, members: vMembers, attendance: vAttendance, renewals: vRenewals, enquiries: vEnquiries, offers: vOffers, finance: vFinance, payroll: vPayroll, staff: vStaff, targets: vTargets, equipment: vEquipment, team: vTeam };

/* ======================================================================
   App shell & auth screens
   ====================================================================== */
function renderApp() {
  if (!$('#main')) {
    root.innerHTML = `<div class="app ab">
      <header class="topbar"><a class="brand pill" href="#overview" style="text-decoration:none;color:inherit" aria-label="${BRAND} dashboard">${LOCKUP}</a>
        <div class="me pill"><b id="meName"></b><span id="meRole"></span></div></header>
      <main id="main"></main>
      <nav class="rail" id="rail" aria-label="All sections"></nav>
      <nav class="dock glass" id="dock" aria-label="Main sections"></nav>
      <div class="lens" id="lensMenu" role="dialog" aria-modal="true" aria-label="All sections"><img class="lens-peek" alt="" aria-hidden="true">
        <div class="lens-in"><div class="lens-acct"><button class="la" type="button" data-act="settings"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg><span>Gym settings</span></button><a class="la" href="${WEBSITE_URL}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg><span>Website</span></a><button class="la la-out" type="button" data-act="signOut"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/></svg><span>Sign out</span></button><button class="la-x" type="button" data-lens="close" aria-label="Close menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="lens-grid" id="nav"></div></div></div>
    </div>`;
  }
  const main = $('#main'); const a = document.activeElement; const fid = a && a.id && main.contains(a) ? a.id : null; let ss = null;
  try { ss = fid ? a.selectionStart : null; } catch (e) { /* ignore */ }
  const needPw = session.user.user_metadata && session.user.user_metadata.invited_role && !session.user.user_metadata.password_set;
  const recent = isOwner() ? S.recoveryLog.find(r => r.ok && ['set_login', 'reset_link'].includes(r.action) && diffDays(today(), String(r.at).slice(0, 10)) <= 14) : null;
  main.innerHTML = (recent ? `<div class="banner warn">On ${esc(fmtDate(String(recent.at).slice(0, 10)))}, ${esc(recent.manager_name || 'a manager')} used your recovery PIN (${recent.action === 'set_login' ? 'changed your login' : 'sent a password reset link'}). If you didn’t ask for this, change your PIN in <a href="#team">Logins &amp; Access</a>.</div>` : '') + (needPw ? `<div class="banner" style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"><span>You signed in with an email link. Set a password so you can sign in normally next time.</span><button class="btn sm primary" data-act="setPassword">Set password</button></div>` : '') + (loading ? '<div class="empty">Loading your gym records…</div>' : VIEW_FN[view]());
  const rb = renewalBuckets();
  const badges = { renewals: rb.due7.length, equipment: list('equipment').filter(e => eqState(e).cls === 'bad').length, enquiries: S.enquiries.filter(e => e.status === 'New').length, hiring: isManager() && S.hire ? S.hire.apps.filter(a => a.status === 'New').length : 0, approvals: isOwner() ? pendingApprovals() : 0, workouts: isManager() ? (S.wplans || []).filter(p => p.status === 'pending').length : 0, team: S.profiles.filter(p => p.role === 'pending' && p.portal !== 'member').length };
  renderNav(badges);
  viewChanged(); afterFitCards(main);
  document.body.classList.remove('authpage');
  $('#meName').textContent = me.full_name || me.email;
  const st = isOwner() ? null : myStaff(); const myCode = isOwner() ? me.owner_code : st && st.code; $('#meRole').innerHTML = `${esc(ROLE_LABEL[myRole()] || '')}${myCode ? ` · <span class="empcode">${esc(myCode)}</span>` : ''}`;
  document.title = 'Employee Dashboard · ' + (S.settings.gymName || BRAND);
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); try { if (ss !== null) el.setSelectionRange(ss, ss); } catch (e) { /* ignore */ } } }
}
/* ---------- design A + B: a dock for the main screens, a glass lens for everything ---------- */
const DOCK_FOR = { owner: ['overview', 'members', 'attendance', 'finance'], manager: ['overview', 'members', 'attendance', 'renewals'], trainer: ['overview', 'me', 'clients', 'attendance'], receptionist: ['overview', 'members', 'attendance', 'enquiries'] };
const DOCK_ICON = {
  approvals: '<path d="M4 12.5l5 5L20 6.5"/>',
  hiring: '<rect x="3.5" y="7" width="17" height="12.5" rx="2"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12.5h17"/>',
  offers: '<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.5"/>',
  build: '<path d="M3 20.5h18M5 20.5V10l7-5.5 7 5.5v10.5M10 20.5v-6h4v6"/>',
  payroll: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9.5v5M17.5 9.5v5"/>',
  staff: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/><path d="M3 11.5a3 3 0 0 1 3-4.5M21 11.5a3 3 0 0 0-3-4.5"/>',
  targets: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  equipment: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  workouts: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.5 10l1.5 1.5 3-3M8.5 16l1.5 1.5 3-3M15 10.5h1M15 16.5h1"/>',
  team: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8.5-8.5M16.5 6.5l2.5 2.5M14.5 8.5l2 2"/>',
  content: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M14.5 7.5l3 3"/>',
  themes: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M20.5 16l-5-5-9 8.5"/>',
  recovery: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  backup: '<path d="M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/>',
  overview: '<rect x="3.5" y="3.5" width="7" height="8" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="5" rx="1.5"/><rect x="13.5" y="11.5" width="7" height="9" rx="1.5"/><rect x="3.5" y="14.5" width="7" height="6" rx="1.5"/>',
  members: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20v-1a5.5 5.5 0 0 1 11 0v1"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20v-1a5.5 5.5 0 0 0-3.5-5.1"/>',
  attendance: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M8.5 14.5l2.3 2.3 4.7-4.6"/>',
  finance: '<path d="M4 20V4M4 20h16"/><path d="M7.5 15l3.5-4 3 2.5 4.5-6"/>',
  renewals: '<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/>',
  me: '<circle cx="12" cy="7" r="3.5"/><path d="M4.5 21v-1.5A5.5 5.5 0 0 1 10 14h4a5.5 5.5 0 0 1 5.5 5.5V21"/>',
  clients: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  enquiries: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/>',
  all: '<circle cx="6" cy="6" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="12" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
};
const DOCK_LABEL = { overview: 'Home', members: 'Members', attendance: 'Check-ins', finance: 'Money', renewals: 'Renewals', me: 'My work', clients: 'Clients', enquiries: 'Enquiries' };
const VIEW_PHOTO = k => { const ids = Object.keys(GYM_PHOTOS); const i = VIEWS.findIndex(v => v[0] === k); return ids[(i < 0 ? 0 : i) % ids.length]; };
const svgI = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
function renderNav(badges) {
  const cur = view === 'member' ? 'members' : view === 'candidate' ? 'hiring' : view;
  const mine = (DOCK_FOR[myRole()] || DOCK_FOR.receptionist).filter(allowed).slice(0, 4);
  const inDock = mine.includes(cur);
  $('#dock').innerHTML = `<span class="dock-lens" aria-hidden="true"></span>` + mine.map(k => `<a href="#${k}" data-nav="dock" ${k === cur ? 'aria-current="page"' : ''}>${svgI(DOCK_ICON[k] || DOCK_ICON.overview)}<span>${esc(DOCK_LABEL[k] || (VIEWS.find(v => v[0] === k) || [])[1] || k)}</span>${badges[k] ? `<i class="count">${badges[k]}</i>` : ''}</a>`).join('')
    + `<button type="button" class="dock-all" data-lens="open" aria-expanded="false" aria-controls="lensMenu" ${inDock ? '' : 'aria-current="page"'}>${svgI(DOCK_ICON.all)}<span>${inDock ? 'All' : esc((VIEWS.find(v => v[0] === cur) || [])[1] || 'All')}</span>${Object.entries(badges).some(([k, n]) => n && !mine.includes(k)) ? '<i class="dot"></i>' : ''}</button>`;
  $('#nav').innerHTML = VIEWS.filter(([k]) => allowed(k)).map(([k, l]) => `<a href="#${k}" data-nav="lens" data-photo="${VIEW_PHOTO(k)}" ${k === cur ? 'aria-current="page"' : ''}><span>${esc(l)}</span>${badges[k] ? `<i class="count">${badges[k]}</i>` : ''}</a>`).join('');
  const rail = $('#rail');
  if (rail) rail.innerHTML = `<div class="rail-list">${VIEWS.filter(([k]) => allowed(k)).map(([k, l]) => `<a href="#${k}" data-nav="rail" ${k === cur ? 'aria-current="page"' : ''}>${svgI(DOCK_ICON[k] || DOCK_ICON.overview)}<span>${esc(l)}</span>${badges[k] ? `<i class="count">${badges[k]}</i>` : ''}</a>`).join('')}</div>
    <div class="rail-foot"><button type="button" data-act="settings">${svgI(DOCK_ICON.settings)}<span>Gym settings</span></button><a href="${WEBSITE_URL}" target="_blank" rel="noopener">${svgI(DOCK_ICON.web)}<span>Website</span></a><button type="button" class="rail-out" data-act="signOut">${svgI(DOCK_ICON.out)}<span>Sign out</span></button></div>`;
  requestAnimationFrame(placeDockLens);
}
function placeDockLens() {
  const lens = document.querySelector('#dock .dock-lens'); const on = document.querySelector('#dock [aria-current]'); if (!lens || !on) return;
  lens.style.transform = `translateX(${on.offsetLeft}px)`; lens.style.width = on.offsetWidth + 'px';
}
function openLens(open) {
  const m = $('#lensMenu'); if (!m) return; m.classList.toggle('open', open);
  document.querySelector('#dock [data-lens]')?.setAttribute('aria-expanded', String(open)); document.documentElement.classList.toggle('lens-open', open);
  if (open) (m.querySelector('[aria-current]') || m.querySelector('a'))?.focus(); else document.querySelector('#dock [data-lens]')?.focus({ preventScroll: true });
}
// The next view change animates with the dock's blur, or the lens's circle from where it was tapped.
let navFx = { mode: 'blur' }, shownView = null;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function viewChanged() {
  const cur = view === 'member' ? 'members' : view;
  if (shownView === cur) return; const first = shownView === null; shownView = cur;
  backdrop.go(VIEW_PHOTO(cur), first ? { mode: 'fade' } : navFx); navFx = { mode: 'blur' };
  if (!first && !reduceMotion) [...$('#main').children].slice(0, 4).forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(26px)', filter: 'blur(10px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 750, delay: 60 + i * 90, easing: 'cubic-bezier(.16,1,.3,1)' }));
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-lens="open"]')) { openLens(!$('#lensMenu').classList.contains('open')); return; }
  if (e.target.closest('[data-lens="close"]')) { openLens(false); return; }
  const a = e.target.closest('[data-nav]'); if (!a) return;
  if (a.dataset.nav === 'lens') { const r = a.getBoundingClientRect(); navFx = { mode: 'circle', x: e.clientX || r.left + 30, y: e.clientY || r.top + r.height / 2 }; openLens(false); }
  else navFx = { mode: 'blur' };
});
document.addEventListener('pointerover', e => { const a = e.target.closest('#nav [data-photo]'); const img = document.querySelector('#lensMenu .lens-peek'); if (a && img) { img.src = `/photos/${a.dataset.photo}-sm.webp`; img.classList.add('on'); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#lensMenu')?.classList.contains('open')) openLens(false); });
addEventListener('resize', () => placeDockLens());

function authCard(inner) {
  document.body.classList.add('authpage');
  setTimeout(mountAuthReel, 0);
  root.innerHTML = `<div class="auth"><div class="auth-card"><div class="auth-reel" id="authReel" aria-hidden="true"></div><img class="auth-logo" src="${logoUrl}" alt="${BRAND} – ${TAGLINE}" width="1000" height="375"><div class="meta" style="font-size:13px;font-weight:600">Employee Dashboard</div>${inner}<a class="meta" href="${WEBSITE_URL}" style="text-decoration:none">Go to the JARIN website</a></div></div>`;
}
showLoader('employee');
const backdrop = createBackdrop('dashboard', { scrim: 'linear-gradient(rgba(11,9,8,.85),rgba(11,9,8,.9))', still: true });
backdrop.setConfig(DEFAULT_CONTENT);
let authReelCfg = null;
// Signing in: the card lifts away, then the dashboard settles in piece by piece.
let authLeaving = null;
function leaveAuth() {
  document.querySelector('.auth-card')?.classList.add('leaving');
  document.documentElement.classList.add('just-in'); setTimeout(() => document.documentElement.classList.remove('just-in'), 2600);
  authLeaving = new Promise(r => setTimeout(r, 520)).then(() => { authLeaving = null; });
}
function mountAuthReel() {
  // The sign-in card shows the vector JARIN logo in motion (Iron Lock, then a slow Copper Sweep), tinted copper on the glass.
  const el = document.getElementById('authReel'); if (!el || el.dataset.on) return;
  el.dataset.on = '1'; el.hidden = false; el.classList.add('jm-host');
  document.querySelector('.auth-card')?.classList.add('with-reel');
  playLogo(el, 'card');
}
if (configured) supabase.from('site_content').select('value').eq('key', 'logo_reel').maybeSingle().then(({ data }) => { authReelCfg = data ? data.value : DEFAULT_CONTENT.logo_reel; mountAuthReel(); }, () => {});
if (configured) supabase.from('site_content').select('value').eq('key', 'photo_reel').maybeSingle().then(({ data }) => { if (data) backdrop.setConfig({ photo_reel: data.value }); }, () => {});

function renderLogin(mode = 'signin', msg = '') {
  const signup = mode === 'signup', forgot = mode === 'forgot';
  authCard(`<h2>${signup ? 'Create your account' : forgot ? 'Reset your password' : 'Employee sign in'}</h2>
  ${signup ? '<p class="meta" style="margin:0">If the owner invited you, use the link in your invitation email instead. Otherwise create an account and the owner will approve it.</p>' : ''}
  <form id="authForm" class="form" data-mode="${mode}">${signup ? `<label for="a_name">Full name<input id="a_name" name="name" required autocomplete="name"></label>` : ''}
    <label for="a_email">Email<input id="a_email" name="email" type="email" required autocomplete="email"></label>
    ${forgot ? '' : `<label for="a_pw">Password<input id="a_pw" name="password" type="password" required minlength="8" autocomplete="${signup ? 'new-password' : 'current-password'}">${signup ? '<span class="hint">At least 8 characters</span>' : ''}</label>`}
    <div id="authMsg">${msg}</div><button class="btn primary" type="submit">${signup ? 'Create account' : forgot ? 'Send reset link' : 'Sign in'}</button></form>
  <div class="meta" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">${signup || forgot ? `<button class="linkbtn" data-auth="signin">Back to sign in</button>` : `<button class="linkbtn" data-auth="signup">Create account</button><button class="linkbtn" data-auth="forgot">Forgot password?</button>`}</div>`);
}
const renderPending = () => authCard(`<h2>Waiting for approval</h2><p>Hi ${esc(me.full_name || '')}, your account has been created. The owner needs to approve it before you can see any records. Ask them to open <b>Logins &amp; Access</b>.</p><div class="actions"><button class="btn" data-act="recheck">Check again</button><button class="btn" data-act="signOut">Sign out</button></div>`);
const renderMemberAccount = () => authCard(`<h2>This is a member login</h2><p>${esc(me.email)} is a gym member account, so it opens the Member portal.</p><div class="actions"><a class="btn primary" href="${WEBSITE_URL}/member">Go to Member portal</a><button class="btn" data-act="signOut">Sign out</button></div>`);
function renderExpired() {
  const asked = me.extension_requested_at;
  authCard(`<h2>Your access has ended</h2><p>Your access to the Employee portal ended on <b>${esc(fmtDate(me.access_until))}</b>. The owner can extend it.</p>
  ${asked ? `<div class="ok">Extension requested on ${esc(new Date(asked).toLocaleDateString())}. You’ll be able to sign in as soon as the owner approves it.</div>` : `<form id="extForm" class="form"><label for="x_note">Message to the owner (optional)<textarea id="x_note" name="note" maxlength="300" placeholder="e.g. Please extend my access for the next 6 months"></textarea></label><div id="authMsg"></div><button class="btn primary" type="submit">Request extension</button></form>`}
  <div class="actions"><button class="btn" data-act="recheck">Check again</button><button class="btn" data-act="signOut">Sign out</button></div>`);
}
const renderNewPassword = () => authCard(`<h2>Choose a new password</h2><form id="pwForm" class="form"><label for="np">New password<input id="np" name="password" type="password" minlength="8" required autocomplete="new-password"></label><div id="authMsg"></div><button class="btn primary" type="submit">Save password</button></form>`);

function render() {
  if (!configured) return authCard(`<h2>Almost there</h2><p>This website isn’t connected to its database yet. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in Vercel, then redeploy.</p>`);
  if (recovery) return renderNewPassword();
  if (!session) return renderLogin();
  if (!me) return authCard('<div class="empty">Signing you in…</div>');
  const r = myRole();
  if (r === 'member' || (r === 'pending' && me.portal === 'member')) return renderMemberAccount();
  if (r === 'expired') return me.role === 'member' ? renderMemberAccount() : renderExpired();
  if (!STAFF_ROLES.includes(r)) return renderPending();
  renderApp();
}
function route() {
  const h = location.hash.slice(1);
  if (h.startsWith('member-')) { view = 'member'; const id = h.slice(7); if (ui.memberId !== id) { ui.memberId = id; ui.history = null; ui.historyFor = null; } if (session && !loading) loadHistory(id).then(render); }
  else if (h.startsWith('cand-')) { view = 'candidate'; ui.candId = h.slice(5); }
  else view = VIEW_FN[h] && h !== 'member' && h !== 'candidate' ? h : 'overview';
  if (me && view === 'candidate' && !isManager()) view = 'overview';
  if (me && view !== 'member' && view !== 'candidate' && !allowed(view)) view = 'overview';
  render(); window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
// The logo is the Home button: it opens the Overview, or goes back to the top if you are already there.
document.addEventListener('click', e => {
  const a = e.target.closest('a.brand');
  if (!a || a.getAttribute('href') !== '#overview' || location.hash !== '#overview') return;
  e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' });
});

async function loadMe() {
  const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  me = data || { id: session.user.id, email: session.user.email, full_name: '', role: 'pending' };
}
let sessionUser = null;
async function onSession(s) {
  const uid = s ? s.user.id : null;
  if (uid && uid === sessionUser && me) { session = s; return; }
  sessionUser = uid; session = s;
  if (!session) { me = null; loading = true; if (channel) { supabase.removeChannel(channel); channel = null; } render(); return; }
  await loadMe();
  if (!STAFF_ROLES.includes(myRole())) {   // apply an invitation if the owner sent one
    try { const { data } = await supabase.rpc('claim_invitation'); if (data && data.ok) await loadMe(); } catch (e) { /* ignore */ }
  }
  if (STAFF_ROLES.includes(myRole())) { route(); try { await loadAll(); subscribeLive(); } catch (e) { toast(friendly(e)); loading = false; render(); } }
  else render();
}

/* ======================================================================
   Modal & forms
   ====================================================================== */
let modalSubmit = null;
function closeModal() { $('#modalRoot').innerHTML = ''; modalSubmit = null; if (typeof modalStage !== 'undefined' && modalStage) { modalStage.stage.destroy(); modalStage = null; } }
function openModal(title, body, { submit, submitLabel = 'Save', danger = false } = {}) {
  modalSubmit = submit || null;
  $('#modalRoot').innerHTML = `<div class="overlay" data-act="overlay"><form class="modal" id="modalForm" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${body}
  <div class="modal-foot"><button type="button" class="btn" data-act="closeModal">${submit ? 'Cancel' : 'Close'}</button>${submit ? `<button type="submit" class="btn primary" ${danger ? 'style="background:var(--bad);border-color:var(--bad);color:#fff"' : ''}>${esc(submitLabel)}</button>` : ''}</div></form></div>`;
  const first = $('#modalForm').querySelector('input:not([type=hidden]),select,textarea'); if (first) first.focus();
}
function fieldsHtml(fields, v = {}) {
  return `<div class="form">${fields.map(f => {
    if (f.sec) return `<div class="sec">${esc(f.sec)}</div>`;
    if (f.calc) return `<div class="calc" id="${f.calc}"></div>`;
    if (f.html) return `<div class="full">${f.html}</div>`;
    const id = 'f_' + f.k; const val = v[f.k] ?? f.def ?? ''; const cls = f.full ? 'full' : '';
    let inp;
    if (f.type === 'select') inp = `<select id="${id}" name="${f.k}">${f.blank ? `<option value="">${esc(f.blank === true ? '— Select —' : f.blank)}</option>` : ''}${f.options.map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`;
    else if (f.type === 'textarea') inp = `<textarea id="${id}" name="${f.k}" ${f.req ? 'required' : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>${esc(val)}</textarea>`;
    if (f.type === 'file') inp = `<input id="${id}" name="${f.k}" type="file" ${f.accept ? `accept="${esc(f.accept)}"` : ''} ${f.req ? 'required' : ''}>`;
    else if (f.type === 'checkbox') return `<label class="${cls}" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="${id}" name="${f.k}" ${val ? 'checked' : ''} style="width:auto"> ${esc(f.label)}</label>`;
    else inp = `<input id="${id}" name="${f.k}" type="${f.type || 'text'}" value="${esc(val)}" ${f.req ? 'required' : ''} ${f.type === 'number' ? `${f.allowNeg ? '' : 'min="0"'} step="${f.step || 'any'}"` : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>`;
    return `<label class="${cls}" for="${id}">${esc(f.label)}${f.req ? ' *' : ''}${inp}${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}</label>`;
  }).join('')}</div>`;
}
function formValues(form) { const o = {}; for (const el of form.elements) { if (!el.name || (el.type === 'radio' && !el.checked)) continue; o[el.name] = el.type === 'file' ? (el.files[0] || null) : el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value.trim(); } return o; }
const trainerOptions = () => list('staff').filter(s => s.active !== false && /trainer|owner|manager/i.test(s.title)).sort((a, b) => a.name.localeCompare(b.name)).map(s => [s.id, `${s.name} (${s.title})`]);
const staffLoginOptions = (current) => {
  const opts = [[me.id, `Me (${me.full_name || 'owner'})`], ...list('staff').filter(s => s.profileId && s.profileId !== me.id).map(s => [s.profileId, `${s.name} (${s.code})`])];
  if (current && !opts.some(o => o[0] === current)) opts.push([current, personName(current)]);
  return opts;
};

function memberFields(isNew, current) {
  return [
    { sec: 'Contact' }, { k: 'name', label: 'Full name', req: true, full: true }, { k: 'phone', label: 'Phone', type: 'tel', req: true, hint: 'With country code for WhatsApp, e.g. +91 98765 43210' }, { k: 'email', label: 'Email', type: 'email', hint: 'Needed for the Member portal' },
    { sec: 'Body & goal' }, { k: 'heightCm', label: 'Height (cm)', type: 'number', step: '0.1' }, { k: 'weightKg', label: 'Weight (kg)', type: 'number', step: '0.1', hint: 'Update at each check-up' }, { calc: 'bmiCalc' },
    { k: 'goal', label: 'Fitness goal', type: 'select', options: GOALS, blank: true }, { k: 'trainerId', label: 'Assigned trainer', type: 'select', options: trainerOptions(), blank: 'No trainer' },
    { sec: 'How they found us' }, { k: 'source', label: 'Source', type: 'select', options: SOURCES, blank: true }, { k: 'referredBy', label: 'Referred by', hint: 'Name or Membership ID' },
    ...(isOwner() ? [{ k: 'broughtBy', label: 'Brought in by (credited employee)', type: 'select', options: staffLoginOptions(current), full: true, hint: 'Counts towards their targets and My Clients' }] : []),
    { k: 'offer', label: 'Joining offer', full: true, ph: 'e.g. Diwali 20% off' },
    { sec: 'Membership' }, { k: 'plan', label: 'Plan', type: 'select', options: Object.keys(PLANS) }, { k: 'fee', label: 'Plan fee paid', type: 'number', req: true },
    ...(isNew ? [{ k: 'chargeReg', label: `Charge one-time registration fee`, type: 'checkbox' }, { k: 'regFee', label: 'Registration fee', type: 'number' }, { k: 'mode', label: 'Payment mode', type: 'select', options: PAY_MODES }] : []),
    { k: 'joinDate', label: 'Start date', type: 'date', req: true }, { k: 'expiryDate', label: 'Expiry date', type: 'date', hint: 'Leave blank to calculate from the plan' },
    { k: 'frozen', label: 'Membership frozen (paused)', type: 'checkbox', full: true }, { k: 'notes', label: 'Notes', type: 'textarea', full: true, hint: 'Medical conditions, injuries, preferences' },
  ];
}
const memberRow = v => ({ name: v.name, phone: v.phone || null, email: v.email || null, height_cm: numOrNull(v.heightCm), weight_kg: numOrNull(v.weightKg), goal: v.goal || null, source: v.source || null, referred_by: v.referredBy || null, offer: v.offer || null, plan: v.plan, fee: Number(v.fee || 0), join_date: v.joinDate, expiry_date: v.expiryDate, trainer_id: v.trainerId || null, frozen: !!v.frozen, notes: v.notes || null });
function memberForm(id, prefill = null, enquiryId = null) {
  const isNew = !id; const m = id ? S.members[id] : (prefill || { plan: 'Monthly', joinDate: today() });
  const v0 = { ...m, chargeReg: isNew ? true : false, regFee: S.settings.registrationFee, mode: 'UPI', broughtBy: isNew ? me.id : (m.broughtBy || me.id) };
  openModal(isNew ? 'Register new member' : `Edit ${m.name} · ${m.code}`, (isNew ? `<div class="meta">A Membership ID (e.g. ${esc(S.settings.memberPrefix)}-0001) is assigned automatically.</div>` : isOwner() ? '' : '<div class="banner">Changes to <b>personal details</b> (name, phone, email, height, goal, source, referral, start date, notes) are sent to the owner for approval. Weight, trainer and membership changes save straight away.</div>') + fieldsHtml(memberFields(isNew, isNew ? null : m.broughtBy), v0), {
    submitLabel: isNew ? 'Register member' : 'Save changes',
    submit: async v => {
      if (!v.expiryDate) v.expiryDate = addDays(addMonths(v.joinDate, PLANS[v.plan] || 1), -1);
      if (isNew) {
        let newId = null, code = '';
        const ok = await mutate(async () => {
          const row = { ...memberRow(v) }; if (isOwner() && v.broughtBy && v.broughtBy !== me.id) row.brought_by = v.broughtBy;
          const r = await q(supabase.from('members').insert(row).select('id,member_code').single()); newId = r.id; code = r.member_code;
          const pays = [{ member_id: r.id, paid_on: v.joinDate, amount: Number(v.fee || 0), type: 'new', plan: v.plan, offer: v.offer || null, mode: v.mode }];
          if (v.chargeReg && Number(v.regFee) > 0) pays.unshift({ member_id: r.id, paid_on: v.joinDate, amount: Number(v.regFee), type: 'registration', mode: v.mode });
          await q(supabase.from('payments').insert(pays));
          if (enquiryId) await q(supabase.from('enquiries').update({ status: 'Joined' }).eq('id', enquiryId));
        });
        if (ok && newId) { toast(`Registered · Membership ID ${code}`); location.hash = 'member-' + newId; setTimeout(() => invoiceModal(newId, null, true), 350); }
        return;
      }
      const row = memberRow(v); if (isOwner()) row.brought_by = v.broughtBy || m.broughtBy || me.id;
      const current = { name: m.name, phone: m.phone, email: m.email, height_cm: m.heightCm, goal: m.goal, source: m.source, referred_by: m.referredBy, join_date: m.joinDate, notes: m.notes, brought_by: m.broughtBy };
      const norm = x => (x === undefined || x === null || x === '') ? null : String(x);
      if (isOwner()) { await mutate(() => q(supabase.from('members').update(row).eq('id', id)), 'Member updated'); if (view === 'member') loadHistory(id).then(render); return; }
      const changed = {}; for (const col of Object.values(PERSONAL)) if (col !== 'brought_by' && norm(row[col]) !== norm(current[col])) changed[col] = row[col];
      const direct = {}; for (const col of Object.values(DIRECT)) direct[col] = row[col];
      await mutate(async () => {
        await q(supabase.from('members').update(direct).eq('id', id));
        if (Object.keys(changed).length) await q(supabase.from('change_requests').insert({ kind: 'edit_member', member_id: id, payload: changed }));
      }, Object.keys(changed).length ? 'Saved. Personal detail changes were sent to the owner for approval.' : 'Member updated');
      if (view === 'member') loadHistory(id).then(render);
    },
  });
  updateBmi();
}
function updateBmi() { const el = document.getElementById('bmiCalc'); if (!el) return; const b = bmi({ heightCm: document.getElementById('f_heightCm')?.value, weightKg: document.getElementById('f_weightKg')?.value }); el.innerHTML = b ? `BMI <b>${b.v}</b> · <span class="chip ${b.cls}">${b.label}</span>` : 'Enter height and weight to see BMI.'; }
function renewForm(id) {
  const m = S.members[id]; if (!m) return; const start = m.expiryDate && diffDays(m.expiryDate, today()) >= 0 ? addDays(m.expiryDate, 1) : today();
  const offs = offersFor(id); const first = !m.expiryDate && !m.payments.length;
  const wk = wkSinceRenewal(m);
  const reward = !first && wk.amount > 0 ? `<div class="banner">${esc(m.name.split(' ')[0])} bought ${wk.n} workout plan${wk.n === 1 ? '' : 's'} (${esc(money(wk.amount))}) since the last renewal. Reward idea: ${esc(money(Math.round(wk.amount * 0.1 / 50) * 50 || 50))} off this renewal (about 10%). Enter it under "Other offer applied".</div>` : '';
  openModal(first ? `Start membership · ${m.name}` : `Renew ${m.name}`, (first ? `<div class="meta">${esc(m.name)} signed up online (${esc(m.code)}) and has no plan yet.</div>` : `<div class="meta">Current expiry: ${esc(fmtDate(m.expiryDate))}</div>`) + reward + fieldsHtml([
    ...(first ? [{ k: 'chargeReg', label: 'Charge the one-time registration fee', type: 'checkbox' }, { k: 'regFee', label: 'Registration fee', type: 'number' }] : []),
    { k: 'plan', label: 'Plan', type: 'select', options: Object.keys(PLANS) }, { k: 'amount', label: 'Amount received', type: 'number', req: true },
    { k: 'start', label: 'New period starts', type: 'date', req: true }, { k: 'paidOn', label: 'Payment date', type: 'date', req: true }, { k: 'mode', label: 'Payment mode', type: 'select', options: PAY_MODES },
    ...(offs.length ? [{ k: 'memberOffer', label: 'Apply personal offer', type: 'select', options: offs.map(o => [o.id, o.title]), blank: 'No offer', full: true }] : []),
    { k: 'offer', label: 'Other offer applied', full: true, ph: 'e.g. Renewal discount 10%' }], { plan: m.plan, amount: m.fee || '', start, paidOn: today(), mode: 'UPI', memberOffer: offs[0] ? offs[0].id : '', chargeReg: first, regFee: S.settings.registrationFee }), {
    submitLabel: first ? 'Start membership' : 'Record renewal',
    submit: v => {
      const exp = addDays(addMonths(v.start, PLANS[v.plan] || 1), -1); const mo = offs.find(o => o.id === v.memberOffer);
      return mutate(async () => {
        await q(supabase.from('members').update({ plan: v.plan, fee: Number(v.amount || 0), expiry_date: exp, frozen: false }).eq('id', id));
        const pays = [{ member_id: id, paid_on: v.paidOn, amount: Number(v.amount || 0), type: first ? 'new' : 'renewal', plan: v.plan, mode: v.mode, offer: [mo ? mo.title : '', v.offer].filter(Boolean).join(' + ') || null, member_offer_id: mo ? mo.id : null }];
        if (first && v.chargeReg && Number(v.regFee) > 0) pays.unshift({ member_id: id, paid_on: v.paidOn, amount: Number(v.regFee), type: 'registration', mode: v.mode });
        if (first) await q(supabase.from('members').update({ join_date: v.start }).eq('id', id)).catch(() => {});
        await q(supabase.from('payments').insert(pays));
        if (mo) await q(supabase.from('member_offers').update({ status: 'used' }).eq('id', mo.id));
      }, first ? `Membership started · valid until ${fmtDate(exp)}` : `Renewed until ${fmtDate(exp)}`).then(ok => { if (ok) { if (view === 'member') loadHistory(id).then(render); setTimeout(() => invoiceModal(id, null, true), 350); } });
    },
  });
}
function memberOfferForm(id) {
  const m = S.members[id]; if (!m) return;
  openModal(`Personal renewal offer · ${m.name}`, `<div class="meta">Renewal date: <b>${esc(fmtDate(m.expiryDate))}</b>. The offer shows in their Member portal and in the WhatsApp reminder.</div>` + fieldsHtml([
    { k: 'title', label: 'Offer', req: true, full: true, ph: 'e.g. 10% off if you renew this week' }, { k: 'details', label: 'Details', type: 'textarea', full: true, ph: 'e.g. Valid on Quarterly or Annual plans. Includes 1 free PT session.' },
    { k: 'validUntil', label: 'Valid till', type: 'date' }], { validUntil: addDays(m.expiryDate, 7) }), {
    submitLabel: 'Add offer',
    submit: v => mutate(() => q(supabase.from('member_offers').insert({ member_id: id, title: v.title, details: v.details || null, valid_until: v.validUntil || null })), 'Offer added'),
  });
}
const STAFF_FIELDS = () => [{ k: 'name', label: 'Full name', req: true, full: true }, { k: 'title', label: 'Job title', type: 'select', options: JOB_TITLES }, { k: 'phone', label: 'Phone', type: 'tel' }, { k: 'email', label: 'Email', type: 'email' }, { k: 'joinDate', label: 'Joining date', type: 'date' },
  { k: 'salary', label: 'Monthly salary', type: 'number', req: true }, { k: 'shift', label: 'Shift', ph: 'e.g. 6 AM – 2 PM' }, { k: 'weeklyOff', label: 'Weekly off', type: 'select', options: WEEKDAYS.slice(1).concat('Sunday'), blank: 'No fixed weekly off', hint: 'Not counted as an absence' },
  { k: 'active', label: 'Currently employed', type: 'checkbox', full: true }, { k: 'notes', label: 'Notes', type: 'textarea', full: true }];
async function saveStaff(id, v) {
  const row = { name: v.name, role: v.title, phone: v.phone || null, email: v.email || null, join_date: v.joinDate || null, shift: v.shift || null, weekly_off: v.weeklyOff || null, active: !!v.active, notes: v.notes || null };
  let sid = id;
  if (id) await q(supabase.from('staff').update(row).eq('id', id)); else sid = (await q(supabase.from('staff').insert(row).select('id').single())).id;
  await q(supabase.from('staff_pay').upsert({ staff_id: sid, monthly_salary: Number(v.salary || 0), updated_at: new Date().toISOString() }));
  return sid;
}
function staffForm(id) {
  const s = id ? { ...S.staff[id], salary: S.pay[id] } : { title: 'Trainer', joinDate: today(), active: true };
  openModal(id ? `Edit ${s.name} · ${s.code}` : 'Add employee', (id ? '' : `<div class="meta">An Employee ID (e.g. ${esc(S.settings.employeePrefix)}-0001) is assigned automatically. Employee records are for staff only; the owner has a separate owner profile.</div>`) + fieldsHtml(STAFF_FIELDS(), s), {
    submit: v => mutate(() => saveStaff(id, v), id ? 'Employee updated' : 'Employee added'),
  });
}
const EQ_FIELDS = () => [{ sec: 'Item' }, { k: 'name', label: 'Equipment name', req: true, full: true }, { k: 'category', label: 'Category', type: 'select', options: EQ_CATS }, { k: 'brand', label: 'Brand' }, { k: 'model', label: 'Model number' }, { k: 'qty', label: 'Quantity', type: 'number', def: 1 }, { k: 'unit', label: 'Counted in', type: 'select', options: [['pcs', 'Pieces'], ['kg', 'Kilograms (total weight)']] },
  { k: 'specs', label: 'Specifications', type: 'textarea', full: true },
  { sec: 'For trainers' }, { k: 'workouts', label: 'Workouts it is used for', type: 'textarea', full: true, ph: 'e.g. Squats, bench press, shoulder press' }, { k: 'muscles', label: 'Muscles trained', full: true, ph: 'e.g. Legs, chest, shoulders' },
  { sec: 'Purchase and service' }, { k: 'purchaseDate', label: 'Purchase / installation date', type: 'date', hint: 'Service reminders count from this date until the first service' }, { k: 'warrantyUntil', label: 'Warranty until', type: 'date' }, { k: 'quoteNo', label: 'Quote / invoice number' }, { k: 'vendor', label: 'Service vendor' },
  { k: 'lastService', label: 'Last service date', type: 'date' }, { k: 'intervalDays', label: 'Service every (days)', type: 'number', hint: 'Leave blank for items that need no servicing' }, { k: 'status', label: 'Condition', type: 'select', options: EQ_STATES }, { k: 'notes', label: 'Notes', type: 'textarea', full: true },
  ...(isOwner() ? [{ sec: 'Cost (only you can see this)' }, { k: 'unitPrice', label: 'Price per piece / per kg (before GST)', type: 'number' }, { k: 'gstPct', label: 'GST %', type: 'number', def: 18 }] : [])];
const eqRow = v => ({ name: v.name, category: v.category, brand: v.brand || null, model: v.model || null, qty: Number(v.qty || 1), unit: v.unit || 'pcs', specs: v.specs || null, workouts: v.workouts || null, muscles: v.muscles || null, purchase_date: v.purchaseDate || null, warranty_until: v.warrantyUntil || null, quote_no: v.quoteNo || null, vendor: v.vendor || null, last_service: v.lastService || null, interval_days: v.intervalDays === '' || v.intervalDays == null ? null : Number(v.intervalDays), status: v.status, notes: v.notes || null });
function eqForm(id) {
  const e = id ? { ...S.equipment[id], unitPrice: S.equipment[id].cost?.unitPrice ?? '', gstPct: S.equipment[id].cost?.gstPct ?? 18 } : { category: 'Cardio', intervalDays: 90, status: 'Working', qty: 1, unit: 'pcs', gstPct: 18 };
  openModal(id ? `Edit · ${e.name}` : 'Add equipment', fieldsHtml(EQ_FIELDS(), e) + (id ? `<div class="modal-extra"><button type="button" class="btn sm danger" data-act="delete" data-col="equipment" data-id="${id}">Delete this item</button></div>` : ''), {
    submit: v => mutate(async () => {
      let eid = id;
      if (id) await q(supabase.from('equipment').update(eqRow(v)).eq('id', id));
      else eid = (await q(supabase.from('equipment').insert(eqRow(v)).select('id').single())).id;
      if (isOwner() && eid && v.unitPrice !== '') await q(supabase.from('equipment_costs').upsert({ equipment_id: eid, unit_price: Number(v.unitPrice || 0), gst_pct: Number(v.gstPct ?? 18), updated_at: new Date().toISOString() }, { onConflict: 'equipment_id' }));
    }, id ? 'Equipment updated' : 'Equipment added'),
  });
}
const billName = f => `${Date.now()}-${String(f.name || 'bill').replace(/[^\w.-]+/g, '_').slice(-60)}`;
async function uploadBill(eqId, file) {
  if (!file) return null; if (file.size > 10 * 1024 * 1024) throw new Error('The bill is larger than 10 MB. Take a smaller photo or a PDF.');
  const path = `${eqId}/${billName(file)}`; const { error } = await supabase.storage.from('equipment-bills').upload(path, file, { contentType: file.type || undefined }); if (error) throw error; return path;
}
const BILL_FIELD = { k: 'bill', label: 'Bill or receipt', type: 'file', accept: 'application/pdf,image/*', full: true, hint: 'PDF or photo, up to 10 MB. Optional.' };
function serviceForm(id) {
  const e = S.equipment[id]; if (!e) return;
  openModal(`Log service · ${e.name}`, fieldsHtml([{ k: 'date', label: 'Service date', type: 'date', req: true }, { k: 'tech', label: 'Technician / vendor', def: e.vendor || '' }, { k: 'status', label: 'Condition after service', type: 'select', options: EQ_STATES }, { k: 'work', label: 'Work done', type: 'textarea', full: true, req: true }, BILL_FIELD,
    ...(isOwner() ? [{ k: 'cost', label: 'Cost', type: 'number' }, { k: 'asExpense', label: 'Also record the cost as an expense', type: 'checkbox' }] : [])], { date: today(), status: 'Working', asExpense: true }), {
    submitLabel: 'Save service record',
    submit: v => mutate(async () => {
      const log = await q(supabase.from('service_logs').insert({ equipment_id: id, serviced_on: v.date, technician: v.tech || null, work: v.work }).select('id').single());
      if (v.bill) { const path = await uploadBill(id, v.bill); await q(supabase.from('service_logs').update({ bill_path: path }).eq('id', log.id)); }
      if (isOwner() && Number(v.cost) > 0) await q(supabase.from('service_costs').upsert({ log_id: log.id, cost: Number(v.cost) }, { onConflict: 'log_id' }));
      const upd = { status: v.status }; if (!e.lastService || v.date >= e.lastService) upd.last_service = v.date; await q(supabase.from('equipment').update(upd).eq('id', id));
      if (isOwner() && v.asExpense && Number(v.cost) > 0) await q(supabase.from('expenses').insert({ spent_on: v.date, category: 'Equipment maintenance', description: `${e.name}: ${v.work}`, vendor: v.tech || null, amount: Number(v.cost) }));
    }, 'Service recorded'),
  });
}
function billForm(eqId, logId) {
  const e = S.equipment[eqId]; if (!e) return;
  openModal(`Attach bill · ${e.name}`, fieldsHtml([{ ...BILL_FIELD, req: true, hint: 'PDF or photo, up to 10 MB.' }]), { submitLabel: 'Attach bill', submit: v => mutate(async () => { if (!v.bill) throw new Error('Choose a file first.'); const path = await uploadBill(eqId, v.bill); await q(supabase.from('service_logs').update({ bill_path: path }).eq('id', logId)); }, 'Bill attached') });
}
function svcCostForm(eqId, logId) {
  const e = S.equipment[eqId]; const l = e && e.logs.find(x => x.id === logId); if (!l) return;
  openModal(`Service cost · ${e.name}`, `<div class="meta">${esc(fmtDate(l.date))} · ${esc(l.work)}</div>` + fieldsHtml([{ k: 'cost', label: 'Cost', type: 'number', req: true }, { k: 'asExpense', label: 'Also record it as an expense', type: 'checkbox' }], { cost: l.cost ?? '', asExpense: l.cost == null }), {
    submit: v => mutate(async () => { await q(supabase.from('service_costs').upsert({ log_id: logId, cost: Number(v.cost || 0) }, { onConflict: 'log_id' })); if (v.asExpense && Number(v.cost) > 0) await q(supabase.from('expenses').insert({ spent_on: l.date, category: 'Equipment maintenance', description: `${e.name}: ${l.work}`, vendor: l.tech || null, amount: Number(v.cost) })); }, 'Cost saved'),
  });
}
function eqHistoryTable(id) {
  const e = S.equipment[id]; const logs = e.logs.slice().sort((a, b) => b.date.localeCompare(a.date)); const own = isOwner();
  if (!logs.length) return '<div class="empty">No services logged yet.</div>';
  return `<div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Work done</th><th>By</th><th>Bill</th>${own ? '<th class="num">Cost</th>' : ''}</tr></thead><tbody>${logs.map(l => `<tr><td>${esc(fmtDate(l.date))}</td><td>${esc(l.work)}</td><td>${esc(l.tech || '—')}${l.by ? `<div class="meta">Logged by ${esc(personName(l.by))}</div>` : ''}</td>
    <td>${l.bill ? `<button type="button" class="btn sm" data-act="openBill" data-id="${id}" data-log="${l.id}">View bill</button>` : `<button type="button" class="btn sm" data-act="attachBill" data-id="${id}" data-log="${l.id}">Attach bill</button>`}</td>
    ${own ? `<td class="num">${l.cost != null ? esc(money(l.cost)) : ''} <button type="button" class="btn sm" data-act="svcCost" data-id="${id}" data-log="${l.id}">${l.cost != null ? 'Edit' : 'Add cost'}</button></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}
function eqHistory(id) { const e = S.equipment[id]; if (!e) return; openModal(`${e.name} · service history`, eqHistoryTable(id)); }
function eqDetails(id) {
  const e = S.equipment[id]; if (!e) return; const st = eqState(e), n = nextService(e), own = isOwner();
  const dl = rows => `<dl class="eq-dl">${rows.filter(r => r[1]).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const body = `<div class="eq-detail-head"><span class="chip ${st.cls}">${esc(st.label)}</span><span class="meta">${esc([e.category, [e.brand, e.model].filter(Boolean).join(' ')].filter(Boolean).join(' · '))}</span></div>`
    + dl([['Quantity', esc(eqQty(e))], ['Specifications', esc(e.specs || '')], ['Workouts', esc(e.workouts || '')], ['Muscles', esc(e.muscles || '')]])
    + `<div class="sec">Purchase and service</div>` + dl([['Purchased', e.purchaseDate ? esc(fmtDate(e.purchaseDate)) : 'Not set yet'], ['Warranty until', e.warrantyUntil ? esc(fmtDate(e.warrantyUntil)) : ''], ['Quote / invoice', esc(e.quoteNo || '')], ['Service vendor', esc(e.vendor || '')], ['Service schedule', e.intervalDays ? `Every ${Number(e.intervalDays)} days` : 'None needed'], ['Last service', e.lastService ? esc(fmtDate(e.lastService)) : ''], ['Next service', n ? esc(fmtDate(n)) : ''], ['Notes', esc(e.notes || '')]])
    + (own ? `<div class="sec">Cost (only you can see this)</div>` + (e.cost ? dl([['Price', `${esc(money(e.cost.unitPrice))}${e.unit === 'kg' ? ' per kg' : ' each'} × ${esc(eqQty(e))}`], ['Before GST', esc(money(eqLine(e)))], [`GST ${e.cost.gstPct}%`, esc(money(eqGst(e)))], ['Total', `<b>${esc(money(eqLine(e) + eqGst(e)))}</b>`], ['Quote date', e.cost.quoteDate ? esc(fmtDate(e.cost.quoteDate)) : ''], ['Service spend so far', esc(money(svcSpend(e)))]]) : '<div class="meta">No price yet. Add it with Edit.</div>') : '')
    + `<div class="sec">Service history</div>` + eqHistoryTable(id)
    + `<div class="modal-extra">${e.intervalDays || e.logs.length ? `<button type="button" class="btn sm primary" data-act="logService" data-id="${id}">Log service</button>` : ''}<button type="button" class="btn sm" data-act="editEquipment" data-id="${id}">Edit</button></div>`;
  openModal(e.name, body);
}
function offerForm(id) {
  const o = id ? S.offers.find(x => x.id === id) : { audience: 'both', active: true, kind: 'seasonal', price_rows: [], sort: (S.offers.length + 1) };
  openModal(id ? 'Edit offer' : 'Add offer', fieldsHtml([{ k: 'title', label: 'Offer title', req: true, full: true }, { k: 'kind', label: 'Type', type: 'select', options: Object.entries(OFFER_KINDS) }, { k: 'tag', label: 'Badge (short)', ph: 'e.g. 35% OFF' },
    { k: 'highlight', label: 'Highlight chip', ph: 'e.g. First 150 registrations' }, { k: 'sort', label: 'Order on the website', type: 'number' },
    { k: 'startsOn', label: 'Starts on', type: 'date', hint: 'Shown as “Starts …” until then' }, { k: 'validUntil', label: 'Valid till', type: 'date' },
    { k: 'rows', label: 'Prices (one per line)', type: 'textarea', full: true, hint: 'Write: Plan | old price | offer price   e.g.  12 months + Cult app | 24000 | 15600' },
    { k: 'details', label: 'Details', type: 'textarea', full: true }, { k: 'audience', label: 'Show to', type: 'select', options: Object.entries(AUD), full: true }, { k: 'active', label: 'Live', type: 'checkbox', full: true }],
    { title: o.title, tag: o.tag, details: o.details, audience: o.audience, validUntil: o.valid_until, active: o.active, kind: o.kind || 'seasonal', highlight: o.highlight, sort: o.sort ?? 0, startsOn: o.starts_on, rows: (o.price_rows || []).map(r => `${r.label} | ${r.was || ''} | ${r.now}`).join('\n') }), {
    submit: v => {
      const price_rows = String(v.rows || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(p => p[0] && p.length >= 2).map(p => p.length >= 3 ? { label: p[0], was: Number(p[1].replace(/[^\d.]/g, '')) || null, now: Number(p[2].replace(/[^\d.]/g, '')) || 0 } : { label: p[0], was: null, now: Number(p[1].replace(/[^\d.]/g, '')) || 0 });
      const row = { title: v.title, tag: v.tag || null, details: v.details || null, audience: v.audience || 'both', valid_until: v.validUntil || null, active: !!v.active, kind: v.kind || 'seasonal', highlight: v.highlight || null, sort: Number(v.sort) || 0, starts_on: v.startsOn || null, price_rows };
      if (row.starts_on && row.valid_until && row.valid_until < row.starts_on) return toast('“Valid till” must be after the start date.');
      return mutate(() => id ? q(supabase.from('offers').update(row).eq('id', id)) : q(supabase.from('offers').insert(row)), id ? 'Offer updated' : 'Offer added'); },
  });
}
function expenseForm(id) {
  const e = id ? S.expenses.find(x => x.id === id) : { spent_on: today(), category: EXPENSE_CATS[0], mode: 'UPI' };
  openModal(id ? 'Edit expense' : 'Add expense', fieldsHtml([{ k: 'spent_on', label: 'Date', type: 'date', req: true }, { k: 'category', label: 'Category', type: 'select', options: EXPENSE_CATS }, { k: 'amount', label: 'Amount', type: 'number', req: true }, { k: 'mode', label: 'Paid by', type: 'select', options: PAY_MODES }, { k: 'description', label: 'Description', full: true, ph: 'e.g. KSEB bill Oct–Nov, consumer no. 1234' }, { k: 'vendor', label: 'Paid to', full: true, ph: 'e.g. KSEB, landlord, cleaning agency' }], e), {
    submit: v => { const row = { spent_on: v.spent_on, category: v.category, amount: Number(v.amount || 0), mode: v.mode, description: v.description || null, vendor: v.vendor || null }; return mutate(() => id ? q(supabase.from('expenses').update(row).eq('id', id)) : q(supabase.from('expenses').insert(row)), id ? 'Expense updated' : 'Expense added'); },
  });
}
function staffTargetForm(staffId) {
  const st = S.staff[staffId]; const m = ui.tMonth || ui.staffMonth || curMonth(); const t = targetFor(staffId, m); const ach = st.profileId ? personalAchieved(st.profileId, m) : null;
  openModal(`Targets & incentive · ${st.name} · ${fmtMonth(m)}`, (ach ? `<div class="meta">So far: ${ach.newMembers} new members, ${ach.renewals} renewals, ${money(ach.revenue)} collected.</div>` : '<div class="meta">No login linked, so achievements can’t be counted yet.</div>')
    + fieldsHtml([{ k: 'newMembers', label: 'New members', type: 'number' }, { k: 'renewals', label: 'Renewals', type: 'number' }, { k: 'revenue', label: 'Revenue to collect', type: 'number' }, { k: 'incentive', label: 'Incentive if all targets are met', type: 'number', hint: 'Added to that month’s salary automatically' }, { k: 'note', label: 'Note for the employee', full: true }], { newMembers: t.new_members, renewals: t.renewals, revenue: t.revenue, incentive: t.incentive_amount, note: t.note }), {
    submit: v => mutate(() => q(supabase.from('staff_targets').upsert({ staff_id: staffId, month: m, new_members: numOrNull(v.newMembers), renewals: numOrNull(v.renewals), revenue: numOrNull(v.revenue), incentive_amount: numOrNull(v.incentive), note: v.note || null }, { onConflict: 'staff_id,month' })), 'Targets saved'),
  });
}
function staffAttModal(staffId) {
  const st = S.staff[staffId]; const m = ui.staffMonth || curMonth(); const p = payrollFor(staffId, m); const att = S.staffAtt.filter(a => a.staff_id === staffId && mKey(a.work_date) === m).sort((a, b) => b.work_date.localeCompare(a.work_date));
  openModal(`${st.name} · attendance ${fmtMonth(m)}`, `<div class="meta">${p.present} present · ${p.absent} absent · ${p.paidLeave} paid leave · ${p.lop} loss of pay</div>${attCalendar(p)}
    ${att.length ? `<div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Status</th><th>In</th><th>Out</th><th></th></tr></thead><tbody>${att.map(a => `<tr><td>${esc(parse(a.work_date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }))}</td><td>${esc(a.status)}</td><td>${esc(t5(a.clock_in))}</td><td>${esc(t5(a.clock_out))}</td><td><button type="button" class="btn sm" data-act="attEdit" data-sid="${staffId}" data-date="${a.work_date}">Edit</button></td></tr>`).join('')}</tbody></table></div>` : ''}
    <div><button type="button" class="btn sm primary" data-act="attEdit" data-sid="${staffId}" data-date="">Add or correct a day</button></div>`);
}
function staffAttForm(staffId, date) {
  const st = S.staff[staffId]; const a = date ? S.staffAtt.find(x => x.staff_id === staffId && x.work_date === date) : null;
  openModal(`${st.name} · attendance`, fieldsHtml([{ k: 'date', label: 'Date', type: 'date', req: true }, { k: 'status', label: 'Status', type: 'select', options: [['present', 'Present'], ['half', 'Half day'], ['leave', 'On leave (counts as a day off)']] }, { k: 'in', label: 'Clock in', type: 'time' }, { k: 'out', label: 'Clock out', type: 'time' }, { k: 'note', label: 'Note', full: true }], { date: date || today(), status: a ? a.status : 'present', in: a ? t5(a.clock_in) : '', out: a ? t5(a.clock_out) : '', note: a ? a.note : '' }), {
    submit: v => mutate(() => q(supabase.from('staff_attendance').upsert({ staff_id: staffId, work_date: v.date, status: v.status, clock_in: v.in || null, clock_out: v.out || null, note: v.note || null }, { onConflict: 'staff_id,work_date' })), 'Attendance saved'),
  });
}
function payForm(staffId) {
  const m = ui.payMonth || curMonth(); const p = payrollFor(staffId, m); const st = S.staff[staffId];
  openModal(`Pay ${st.name} · ${fmtMonth(m)}`, `<div class="payline"><span>Salary${p.base !== p.salary ? ' (pro-rated)' : ''}</span><b>${esc(money(p.base))}</b></div>
    <div class="payline"><span>Working days ${p.eligible} · present ${p.present} · absent ${p.absent}</span><span></span></div>
    <div class="payline"><span>Paid leave used ${p.paidLeave} of ${p.allowance} · loss of pay ${p.lop}d</span><b>${p.lop ? '− ' + esc(money(p.lopAmt)) : '—'}</b></div>
    <div class="payline"><span>Incentive ${p.potential ? (p.met ? '(all targets met)' : '(targets not met)') : ''}</span><b>${p.incentive ? '+ ' + esc(money(p.incentive)) : '—'}</b></div>
    <div class="payline total"><span>Calculated net pay</span><b>${esc(money(p.net))}</b></div>
    ${p.remaining > 0 ? `<div class="banner">${p.remaining} working day${p.remaining > 1 ? 's are' : ' is'} still to come this month. Paying now uses attendance so far.</div>` : ''}`
    + fieldsHtml([{ k: 'adjustment', label: 'Adjustment (+ bonus / − deduction)', type: 'number', allowNeg: true, def: 0 }, { k: 'adjNote', label: 'Reason for adjustment' }, { k: 'paidOn', label: 'Paid on', type: 'date', req: true }, { k: 'mode', label: 'Mode', type: 'select', options: PAY_MODES }], { adjustment: 0, paidOn: today(), mode: 'Bank transfer' }), {
    submitLabel: 'Approve & mark paid',
    submit: v => { const adj = Number(v.adjustment || 0); return mutate(() => q(supabase.from('payroll').upsert({ staff_id: staffId, month: m, base_salary: p.base, working_days: p.eligible, present_days: p.present, absent_days: p.absent, paid_leave_used: p.paidLeave, lop_days: p.lop, lop_amount: p.lopAmt, incentive: p.incentive, adjustment: adj, adjustment_note: v.adjNote || null, net_pay: Math.max(0, p.net + adj), paid_on: v.paidOn, mode: v.mode }, { onConflict: 'staff_id,month' })), 'Salary approved and marked paid'); },
  });
}
function targetsForm() { const m = ui.tMonth || curMonth(); const t = S.targets[m] || {}; openModal(`Gym targets · ${fmtMonth(m)}`, fieldsHtml([{ k: 'revenue', label: 'Revenue target', type: 'number' }, { k: 'newMembers', label: 'New members', type: 'number' }, { k: 'renewals', label: 'Renewals', type: 'number' }, { k: 'checkins', label: 'Total check-ins', type: 'number' }], t), { submit: v => mutate(() => q(supabase.from('targets').upsert({ month: m, revenue: numOrNull(v.revenue), new_members: numOrNull(v.newMembers), renewals: numOrNull(v.renewals), checkins: numOrNull(v.checkins) })), 'Targets saved') }); }
function settingsForm() {
  openModal('Gym settings', fieldsHtml([{ k: 'gymName', label: 'Gym name', full: true }, { k: 'currency', label: 'Currency symbol' }, { k: 'registrationFee', label: 'One-time registration fee', type: 'number' },
    { k: 'memberPrefix', label: 'Membership ID prefix', hint: 'e.g. JFS-M → JFS-M-0001' }, { k: 'employeePrefix', label: 'Employee ID prefix', hint: 'e.g. JFS-E → JFS-E-0001' }, { k: 'ownerPrefix', label: 'Owner ID prefix', hint: 'e.g. JFS-O → JFS-O-0001' },
    { k: 'paidLeaves', label: 'Paid leave days per employee per month', type: 'number', step: '0.5', hint: 'Unused days don’t carry forward' }, { k: 'offerWindow', label: 'Personal renewal offers allowed from (days before renewal)', type: 'number' },
    { k: 'reminder', label: 'Renewal reminder message', type: 'textarea', full: true, hint: 'Placeholders: {name} {plan} {gym} {date} {when}' }], S.settings) + (isOwner() ? '' : '<div class="meta">Only the owner can change gym settings.</div>'), {
    submit: isOwner() ? v => mutate(() => q(supabase.from('settings').update({ gym_name: v.gymName || BRAND, currency: v.currency || '₹', registration_fee: Number(v.registrationFee || 0), member_prefix: (v.memberPrefix || 'JFS-M').toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/-+$/, '') || 'JFS-M', employee_prefix: (v.employeePrefix || 'JFS-E').toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/-+$/, '') || 'JFS-E', owner_prefix: (v.ownerPrefix || 'JFS-O').toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/-+$/, '') || 'JFS-O', paid_leaves_per_month: Number(v.paidLeaves || 0), renewal_offer_window_days: Math.max(1, Number(v.offerWindow || 30)), reminder: v.reminder || DEFAULT_SETTINGS.reminder }).eq('id', 1)), 'Settings saved') : null,
  });
}
function confirmDelete(col, id) {
  const o = S[col][id]; if (!o) return;
  openModal('Delete record?', `<p>This permanently removes <b>${esc(o.name)}</b>${col === 'members' ? ' with their payments, visits and history' : col === 'staff' ? ' with their attendance, targets and payslips' : ' and its service history'}. It can’t be undone.</p>`, { danger: true, submitLabel: 'Delete', submit: () => mutate(() => q(supabase.from(col).delete().eq('id', id)), 'Deleted').then(ok => { if (ok && view === 'member') location.hash = 'members'; }) });
}
const periodDate = (p, custom) => p === 'none' ? null : p === 'custom' ? (custom || null) : addMonths(today(), Number(p));
const PERIODS = [['3', '3 months'], ['6', '6 months'], ['12', '1 year'], ['none', 'No end date'], ['custom', 'Custom date']];
async function sendInviteEmail(inv) {
  const portal = inv.role === 'member' ? 'member' : 'staff';
  const { error } = await supabase.auth.signInWithOtp({ email: inv.email, options: { shouldCreateUser: true, emailRedirectTo: portal === 'member' ? `${WEBSITE_URL}/member` : `${HOME}/`, data: { full_name: inv.full_name || '', portal, invited_role: inv.role, access_until: inv.access_until || 'no end date' } } });
  return error;
}
function inviteStaffForm() {
  const free = list('staff').filter(s => !s.profileId).sort((a, b) => a.code.localeCompare(b.code));
  openModal('Invite team member', '<div class="meta">They get an email with a sign-in link. Their role and access period apply as soon as they sign in. When the period ends, they must ask you for an extension.</div>' + fieldsHtml([
    { k: 'name', label: 'Full name', req: true }, { k: 'email', label: 'Email', type: 'email', req: true },
    { k: 'role', label: 'Role (decides their dashboard)', type: 'select', options: STAFF_ROLES.map(r => [r, ROLE_LABEL[r]]) },
    { k: 'staffId', label: 'Employee record', type: 'select', options: [['new', 'Create a new employee record'], ...free.map(s => [s.id, `${s.code} · ${s.name}`])] },
    { k: 'salary', label: 'Monthly salary (for a new record)', type: 'number' }, { k: 'weeklyOff', label: 'Weekly off (for a new record)', type: 'select', options: WEEKDAYS.slice(1).concat('Sunday'), blank: 'No fixed weekly off' },
    { k: 'period', label: 'Access period', type: 'select', options: PERIODS }, { k: 'custom', label: 'Custom end date', type: 'date', hint: 'Only used with “Custom date”' }], { role: 'trainer', staffId: 'new', period: '12' }), {
    submitLabel: 'Send invitation',
    submit: async v => {
      if (!v.email || !v.name) return toast('Name and email are required.');
      const access = periodDate(v.period, v.custom); let emailErr = null;
      const ok = await mutate(async () => {
        let sid = v.staffId === 'new' ? null : v.staffId;
        if (!sid) sid = await saveStaff(null, { name: v.name, title: ROLE_LABEL[v.role], email: v.email, joinDate: today(), salary: v.salary || 0, weeklyOff: v.weeklyOff, active: true });
        const inv = { email: v.email.toLowerCase(), full_name: v.name, role: v.role, staff_id: sid, access_until: access };
        await q(supabase.from('invitations').insert(inv));
        emailErr = await sendInviteEmail(inv);
      });
      if (ok) toast(emailErr ? `Invitation saved, but the email couldn’t be sent (${friendly(emailErr)}). They can sign up with ${v.email} and it applies automatically.` : `Invitation emailed to ${v.email}`);
    },
  });
}
function inviteMemberForm() {
  const linked = new Set(S.profiles.filter(p => p.member_id).map(p => p.member_id)); const pend = new Set(S.invitations.filter(i => i.status === 'pending' && i.member_id).map(i => i.member_id));
  const opts = members().filter(m => m.email && !linked.has(m.id) && !pend.has(m.id)).map(m => [m.id, `${m.code} · ${m.name} · ${m.email}`]);
  if (!opts.length) { openModal('Invite member', '<div class="empty">Every member with an email already has a login or an invitation. Add an email to a member first (Members → Edit).</div>'); return; }
  openModal('Invite member to the Member portal', '<div class="meta">They get an email with a sign-in link to their membership card, visits, payments and offers.</div>' + fieldsHtml([{ k: 'memberId', label: 'Member', type: 'select', options: opts, full: true }, { k: 'period', label: 'Portal access period', type: 'select', options: PERIODS }, { k: 'custom', label: 'Custom end date', type: 'date' }], { period: 'none' }), {
    submitLabel: 'Send invitation',
    submit: async v => {
      const m = S.members[v.memberId]; if (!m) return; const access = periodDate(v.period, v.custom); let emailErr = null;
      const ok = await mutate(async () => { const inv = { email: m.email.toLowerCase(), full_name: m.name, role: 'member', member_id: m.id, access_until: access }; await q(supabase.from('invitations').insert(inv)); emailErr = await sendInviteEmail(inv); });
      if (ok) toast(emailErr ? `Invitation saved, but the email couldn’t be sent (${friendly(emailErr)}).` : `Invitation emailed to ${m.email}`);
    },
  });
}
function requestExportForm() {
  openModal('Request member export', '<div class="meta">Downloading member details needs the owner’s approval. Once approved, you can download it once within 48 hours.</div>' + fieldsHtml([{ k: 'reason', label: 'Why do you need it?', type: 'textarea', full: true, req: true }]), {
    submitLabel: 'Send request', submit: v => mutate(() => q(supabase.from('change_requests').insert({ kind: 'export_members', reason: v.reason })), 'Request sent to the owner'),
  });
}
function membersCsv() {
  const rows = [['Membership ID', 'Name', 'Phone', 'Email', 'Height (cm)', 'Weight (kg)', 'BMI', 'Goal', 'Trainer', 'Source', 'Referred by', 'Brought in by', 'Plan', 'Fee', 'Start date', 'Expiry date', 'Status', 'Notes']];
  for (const m of members().sort((a, b) => a.code.localeCompare(b.code))) rows.push([m.code, m.name, m.phone, m.email, m.heightCm, m.weightKg, bmi(m)?.v ?? '', m.goal, staffName(m.trainerId), m.source, m.referredBy, personName(m.broughtBy), m.plan, m.fee, m.joinDate, m.expiryDate, memberState(m).label, m.notes]);
  download(`members-${today()}.csv`, toCsv(rows));
}

/* ======================================================================
   Actions
   ====================================================================== */
/* ---------------- workout plans (in My Clients and on each member) ---------------- */
// Trainers write plans and send them for approval; the Owner or a Manager publishes them.
// Plan purchases are payments of type 'workout_plan' on the member, so they appear in income,
// targets, invoices and the member's own payments list.
const WK_STATUS = { draft: ['Draft', 'neutral'], pending: ['Waiting for approval', 'warn'], published: ['Published', 'good'], archived: ['Hidden', 'neutral'] };
const wkLevel = lv => (WORKOUT_LEVELS[lv] || { label: lv }).label;
const wkCanEdit = p => isManager() || (p.author_id === me.id && ['draft', 'pending'].includes(p.status));
const wkBought = memberId => (S.members[memberId]?.payments || []).filter(p => p.type === 'workout_plan');
const wkBuyers = planId => list('members').filter(m => m.payments.some(p => p.type === 'workout_plan' && p.planId === planId)).length;
function wkAccess(m, plan) {
  if (wkBought(m.id).some(p => p.planId === plan.id)) return 'bought';
  if (plan.level === 'beginner' && m.plan === 'Annual' && m.expiryDate && m.expiryDate >= today()) return 'annual';
  return null;
}
function vWorkouts() {
  return header('Workout plans', isManager() ? 'Plans members see in the Member portal. Trainers write plans and send them to you for approval.' : 'Write a workout plan and send it for approval. It goes live for members once the Owner or a Manager approves it.') + wkPanel();
}
function wkPanel() {
  const plans = (S.wplans || []).filter(p => isManager() || p.status === 'published' || p.author_id === me.id);
  const pend = plans.filter(p => p.status === 'pending').length;
  return `<section class="panel"><div class="panel-head"><div><h2>All plans</h2><div class="meta">Members see published plans in the Member portal. Day 1 is a free preview; the rest unlocks when a payment is recorded on the member.${isManager() ? '' : ' Your plans go live after the Owner or a Manager approves them.'}</div></div>
    <div class="actions">${isManager() && pend ? `<span class="chip warn">${pend} waiting for approval</span>` : ''}<button class="btn primary" data-act="wkNew">New plan</button></div></div>
    ${plans.length ? `<div class="tbl-wrap"><table><thead><tr><th>Plan</th><th>Level</th><th class="num">Price</th><th>Workouts</th><th>By</th><th>Status</th><th class="num">Members</th><th></th></tr></thead><tbody>
    ${plans.map(p => { const [sl, sc] = WK_STATUS[p.status] || [p.status, 'neutral'];
      return `<tr><td><b>${esc(p.title)}</b><div class="meta">${p.weeks ? p.weeks + ' weeks · ' : ''}${p.days_per_week ? p.days_per_week + ' days a week' : ''}</div></td><td>${esc(wkLevel(p.level))}</td><td class="num">${esc(money(p.price))}${p.level === 'beginner' ? '<div class="meta">free for Annual</div>' : ''}</td><td>${(p.days || []).length}</td><td>${esc(p.author_name || personName(p.author_id) || '—')}</td><td><span class="chip ${sc}">${esc(sl)}</span></td><td class="num">${wkBuyers(p.id)}</td>
      <td><div class="row-actions"><button class="btn sm" data-act="wkView" data-id="${p.id}">View</button>${wkCanEdit(p) ? `<button class="btn sm" data-act="wkEdit" data-id="${p.id}">Edit</button>` : ''}
      ${!isManager() && p.author_id === me.id && p.status === 'draft' ? `<button class="btn sm primary" data-act="wkStatus" data-id="${p.id}" data-v="pending">Send for approval</button>` : ''}
      ${isManager() && p.status !== 'published' ? `<button class="btn sm primary" data-act="wkStatus" data-id="${p.id}" data-v="published">${p.status === 'pending' ? 'Approve & publish' : 'Publish'}</button>` : ''}
      ${isManager() && p.status === 'published' ? `<button class="btn sm" data-act="wkStatus" data-id="${p.id}" data-v="archived">Hide</button>` : ''}
      ${isManager() && p.status === 'pending' ? `<button class="btn sm" data-act="wkStatus" data-id="${p.id}" data-v="draft">Send back</button>` : ''}</div></td></tr>`; }).join('')}
    </tbody></table></div>` : '<div class="empty">No workout plans yet. Create the first one.</div>'}</section>`;
}
// Builder: one block per workout day, one row per exercise.
const wkExRow = (d, j, x = {}) => `<div class="wk-ex" data-ex>
  <input name="d${d}x${j}n" placeholder="Exercise" value="${esc(x.n || '')}" aria-label="Exercise">
  <input name="d${d}x${j}m" placeholder="Machine" value="${esc(x.m || '')}" aria-label="Machine" list="wkMachines">
  <input name="d${d}x${j}s" placeholder="Sets" value="${esc(x.s ?? '')}" aria-label="Sets" inputmode="numeric">
  <input name="d${d}x${j}r" placeholder="Reps / time" value="${esc(x.r || '')}" aria-label="Reps or time">
  <input name="d${d}x${j}rest" placeholder="Rest" value="${esc(x.rest || '')}" aria-label="Rest">
  <input class="wk-how" name="d${d}x${j}h" placeholder="How to do it (one or two short lines)" value="${esc(x.h || '')}" aria-label="How to do it">
  <button type="button" class="btn sm" data-act="wkExDel" aria-label="Remove exercise">✕</button></div>`;
const wkDayBlock = (d, day = { x: [{}, {}, {}] }) => `<fieldset class="wk-day" data-day="${d}"><legend>Workout ${d + 1}</legend>
  <div class="wk-day-head"><input name="d${d}t" placeholder="Name, e.g. Chest or Day 1 · Push" value="${esc(day.t || '')}" aria-label="Workout name"><input name="d${d}f" placeholder="Muscles worked" value="${esc(day.f || '')}" aria-label="Muscles worked"><button type="button" class="btn sm" data-act="wkDayDel" aria-label="Remove workout">Remove</button></div>
  <input name="d${d}c" placeholder="Note for this workout (optional), e.g. warm up 8 min on the bike" value="${esc(day.c || '')}" aria-label="Note">
  <div class="wk-exs">${(day.x || []).map((x, j) => wkExRow(d, j, x)).join('')}</div>
  <button type="button" class="btn sm" data-act="wkExAdd">Add exercise</button></fieldset>`;
const WK_MACHINES = ['45° leg press', 'Multipress (chest)', 'Multipress (shoulder)', 'High pulley', 'High pulley with rope', 'Low pulley / row', 'Leg curl machine', 'Leg extension machine', 'Chest fly / pec deck', 'Biceps curl machine', 'Triceps machine', 'Dumbbells', 'Adjustable bench + dumbbells', 'Kettlebell', 'Treadmill', 'Exercise bike', 'Cross-trainer', 'Battle ropes', 'Turf area', 'Mat', 'Floor'];
function wkForm(id) {
  const p = id ? (S.wplans || []).find(x => x.id === id) : { title: '', level: 'beginner', price: WORKOUT_LEVELS.beginner.price, weeks: 4, days_per_week: 3, summary: '', days: [{ x: [{}, {}, {}] }] };
  if (!p) return;
  openModal(id ? `Edit ${p.title}` : 'New workout plan', fieldsHtml([
    { k: 'title', label: 'Plan name', req: true, full: true, ph: 'e.g. Beginner Foundations' },
    { k: 'level', label: 'Level', type: 'select', options: Object.entries(WORKOUT_LEVELS).map(([k, v]) => [k, `${v.label} (usually ${money(v.price)})`]) },
    { k: 'price', label: 'Price', type: 'number', req: true, hint: 'Beginner plans are free for members on an active Annual plan.' },
    { k: 'weeks', label: 'Length (weeks)', type: 'number' }, { k: 'days_per_week', label: 'Days a week', type: 'number' },
    { k: 'summary', label: 'What members get', type: 'textarea', full: true, ph: 'Goal, who it suits and the suggested weekly schedule' },
  ], p) + `<datalist id="wkMachines">${WK_MACHINES.map(m => `<option value="${esc(m)}">`).join('')}</datalist>
    <div class="sec">Workouts</div><div class="meta">Write the machine name exactly as on the machine, so members can follow the guide on it.</div>
    <div id="wkDays">${(p.days.length ? p.days : [{ x: [{}] }]).map((d, i) => wkDayBlock(i, d)).join('')}</div>
    <button type="button" class="btn" data-act="wkDayAdd">Add workout</button>`, {
    submitLabel: id ? 'Save plan' : 'Save as draft',
    submit: v => {
      const days = [];
      for (let d = 0; d < 60; d++) {
        if (!(`d${d}t` in v)) continue;
        const x = [];
        for (let j = 0; j < 60; j++) { if (!(`d${d}x${j}n` in v)) continue; const n = v[`d${d}x${j}n`]; if (!n) continue; x.push({ n, m: v[`d${d}x${j}m`], s: Number(v[`d${d}x${j}s`]) || v[`d${d}x${j}s`], r: v[`d${d}x${j}r`], rest: v[`d${d}x${j}rest`], h: v[`d${d}x${j}h`] }); }
        if (v[`d${d}t`] || x.length) days.push({ t: v[`d${d}t`] || `Workout ${days.length + 1}`, f: v[`d${d}f`] || '', ...(v[`d${d}c`] ? { c: v[`d${d}c`] } : {}), x });
      }
      if (!v.title) return toast('Give the plan a name.');
      if (!days.length || !days.some(d => d.x.length)) return toast('Add at least one workout with an exercise.');
      const row = { title: v.title, level: v.level, price: Number(v.price || 0), weeks: numOrNull(v.weeks), days_per_week: numOrNull(v.days_per_week), summary: v.summary || null, days, updated_at: new Date().toISOString() };
      if (!id) Object.assign(row, { author_name: ctx().name, status: 'draft' });
      return mutate(() => q(id ? supabase.from('workout_plans').update(row).eq('id', id) : supabase.from('workout_plans').insert(row)), id ? 'Plan saved' : isManager() ? 'Draft saved. Publish it when ready.' : 'Draft saved. Send it for approval when ready.');
    },
  });
  const lv = $('#f_level'), pr = $('#f_price'); if (lv && pr) lv.addEventListener('change', () => { pr.value = WORKOUT_LEVELS[lv.value].price; });
}
function wkView(id) {
  const p = (S.wplans || []).find(x => x.id === id); if (!p) return;
  openModal(p.title, `<div class="meta">${esc(wkLevel(p.level))} · ${esc(money(p.price))}${p.weeks ? ` · ${p.weeks} weeks` : ''}${p.days_per_week ? ` · ${p.days_per_week} days a week` : ''} · by ${esc(p.author_name || '—')}</div>${p.summary ? `<p>${esc(p.summary)}</p>` : ''}
    ${(p.days || []).map(d => `<div class="sec">${esc(d.t)}${d.f ? ` <span class="meta">· ${esc(d.f)}</span>` : ''}</div>${d.c ? `<div class="meta">${esc(d.c)}</div>` : ''}<div class="tbl-wrap"><table><thead><tr><th>Exercise</th><th>Machine</th><th>Sets × reps</th><th>Rest</th></tr></thead><tbody>${(d.x || []).map(x => `<tr><td><b>${esc(x.n)}</b>${x.h ? `<div class="meta">${esc(x.h)}</div>` : ''}</td><td>${esc(x.m || '—')}</td><td>${esc(x.s)} × ${esc(x.r)}</td><td>${esc(x.rest || '—')}</td></tr>`).join('')}</tbody></table></div>`).join('')}`);
}
function wkRenumber() {
  document.querySelectorAll('#wkDays .wk-day').forEach((f, d) => {
    f.dataset.day = d; f.querySelector('legend').textContent = `Workout ${d + 1}`;
    for (const el of f.querySelectorAll('[name]')) el.name = el.name.replace(/^d\d+/, 'd' + d);
    f.querySelectorAll('[data-ex]').forEach((r, j) => { for (const el of r.querySelectorAll('[name]')) el.name = el.name.replace(/^d(\d+)x\d+/, `d$1x${j}`); });
  });
}
// Member page: plans the member has, workouts logged, and recording a plan payment.
function wkMemberPanel(m) {
  const plans = (S.wplans || []).filter(p => p.status === 'published');
  const bought = wkBought(m.id); const spent = bought.reduce((s, p) => s + p.amount, 0);
  const logs = (S.wlogs || []).filter(l => l.member_id === m.id && l.items && l.items.length);
  const days = new Set(logs.map(l => l.done_on)); const thisMonth = [...days].filter(d => mKey(d) === curMonth()).length;
  const have = plans.map(p => ({ p, a: wkAccess(m, p) })).filter(x => x.a);
  return `<section class="panel"><div class="panel-head"><h2>Workout plans</h2><button class="btn sm primary" data-act="wkUnlock" data-id="${m.id}">Unlock a plan</button></div>
    <div class="meta">${days.size} workout day${days.size === 1 ? '' : 's'} logged · ${thisMonth} this month · ${esc(money(spent))} spent on plans</div>
    ${have.length ? `<div class="list">${have.map(({ p, a }) => { const pl = logs.filter(l => l.plan_id === p.id); return `<div class="li"><div><b>${esc(p.title)}</b><div class="meta">${esc(wkLevel(p.level))} · ${pl.length} workout${pl.length === 1 ? '' : 's'} ticked${pl.length ? ' · last ' + esc(fmtShort(pl.map(l => l.done_on).sort().pop())) : ''}</div></div><span class="chip good">${a === 'annual' ? 'Free with Annual' : 'Unlocked'}</span></div>`; }).join('')}</div>` : '<div class="empty">No plans unlocked yet. Members can still try Day 1 of every plan in the Member portal.</div>'}</section>`;
}
// Trainer view of the member's week: figure behind frosted tiles with numbers from standard training formulas (see fitcard.js).
function wkMusclePanel(m) {
  const all = S.wplans || []; const logs = (S.wlogs || []).filter(l => l.member_id === m.id && l.items && l.items.length);
  if (!logs.length) return '';
  const last = logs.slice().sort((a, b) => a.done_on.localeCompare(b.done_on)).pop(); const plan = all.find(p => p.id === last.plan_id) || null;
  return `<section class="panel"><div class="panel-head"><h2>Training this week</h2><span class="meta">Resets every Monday</span></div>
    ${fitCard({ id: `m-${m.id}`, sex: 'male', who: String(m.name || 'this member').split(' ')[0], s: weekStats(all, logs, { plan, today: today(), kg: m.weightKg }) })}</section>`;
}
function wkUnlockForm(memberId) {
  const m0 = S.members[memberId]; if (!m0) return; const m = { ...m0, id: memberId };
  const opts = (S.wplans || []).filter(p => p.status === 'published' && !wkAccess(m, p));
  if (!opts.length) return toast(`${m.name} already has every published plan.`);
  openModal(`Unlock a plan · ${m.name}`, fieldsHtml([
    { k: 'plan', label: 'Workout plan', type: 'select', options: opts.map(p => [p.id, `${p.title} (${wkLevel(p.level)}) · ${money(p.price)}`]), full: true },
    { k: 'amount', label: 'Amount received', type: 'number', req: true }, { k: 'paidOn', label: 'Payment date', type: 'date', req: true },
    { k: 'mode', label: 'Payment mode', type: 'select', options: PAY_MODES }, { k: 'offer', label: 'Offer applied', ph: 'optional', full: true },
  ], { plan: opts[0].id, amount: opts[0].price, paidOn: today(), mode: 'UPI' }), {
    submitLabel: 'Record payment & unlock',
    submit: v => { const p = opts.find(x => x.id === v.plan); if (!p) return;
      return mutate(() => q(supabase.from('payments').insert({ member_id: memberId, paid_on: v.paidOn, amount: Number(v.amount || 0), type: 'workout_plan', plan: p.title, workout_plan_id: p.id, mode: v.mode, offer: v.offer || null })), `${p.title} unlocked for ${m.name}`)
        .then(ok => { if (ok) setTimeout(() => invoiceModal(memberId, null, true), 350); }); },
  });
  const sel = $('#f_plan'), amt = $('#f_amount'); if (sel && amt) sel.addEventListener('change', () => { const p = opts.find(x => x.id === sel.value); if (p) amt.value = p.price; });
}
// Plan spend since the member's last membership payment, shown at renewal as a reward hint.
function wkSinceRenewal(m) {
  const last = m.payments.filter(p => p.type === 'new' || p.type === 'renewal').map(p => p.date).sort().pop() || '0000';
  const ps = m.payments.filter(p => p.type === 'workout_plan' && p.date >= last);
  return { n: ps.length, amount: ps.reduce((s, p) => s + p.amount, 0) };
}
const payLabel = p => p.type === 'registration' ? 'Registration fee' : p.type === 'new' ? 'Joining · ' + esc(p.plan || '') : p.type === 'workout_plan' ? 'Workout plan · ' + esc(p.plan || '') : 'Renewal · ' + esc(p.plan || '');
const WK_ACT = {
  wkNew: () => wkForm(null), wkEdit: d => wkForm(d.id), wkView: d => wkView(d.id), wkUnlock: d => wkUnlockForm(d.id),
  wkStatus: d => { const v = d.v; const row = { status: v, updated_at: new Date().toISOString(), ...(v === 'published' ? { approved_by: me.id } : {}) };
    mutate(() => q(supabase.from('workout_plans').update(row).eq('id', d.id)), { published: 'Plan published. Members can see it now.', pending: 'Sent to the Owner and Managers for approval', archived: 'Plan hidden from members', draft: 'Sent back to the trainer as a draft' }[v]); },
  wkDayAdd: () => { const box = $('#wkDays'); if (!box) return; box.insertAdjacentHTML('beforeend', wkDayBlock(box.children.length)); wkRenumber(); },
  wkDayDel: (d, el) => { const f = el && el.closest('.wk-day'); if (f && $('#wkDays').children.length > 1) { f.remove(); wkRenumber(); } },
  wkExAdd: (d, el) => { const f = el && el.closest('.wk-day'); if (!f) return; const box = f.querySelector('.wk-exs'); box.insertAdjacentHTML('beforeend', wkExRow(Number(f.dataset.day), box.children.length)); wkRenumber(); },
  wkExDel: (d, el) => { const r = el && el.closest('[data-ex]'); if (r && r.parentElement.children.length > 1) { r.remove(); wkRenumber(); } },
};

const ACT = {
  bAdd: () => openModal('Add expense', buildExpenseForm(), { submit: v => { const r = bClean(v); if (!r.name) return toast('Enter an expense name.'); const max = Math.max(0, ...((S.build || {}).expenses || []).map(e => Number(e.sort) || 0)); return mutate(() => q(supabase.from('build_expenses').insert({ ...r, sort: max + 1 })), `${r.name} added`).then(ok => ok && closeModal()); }, submitLabel: 'Add expense' }),
  bEdit: d => { const e = ((S.build || {}).expenses || []).find(x => x.id === d.id); if (!e) return; openModal('Edit expense', buildExpenseForm(e), { submit: v => { const r = bClean(v); if (!r.name) return toast('Enter an expense name.'); return mutate(() => q(supabase.from('build_expenses').update({ ...r, updated_at: new Date().toISOString() }).eq('id', e.id)), 'Expense saved').then(ok => ok && closeModal()); } }); },
  bDel: d => { const e = ((S.build || {}).expenses || []).find(x => x.id === d.id); if (!e) return; openModal('Delete expense?', `<p>Delete <b>${esc(e.name)}</b> (${esc(inr(e.amount))})? The running loan balance below it will change.</p>`, { submit: () => mutate(() => q(supabase.from('build_expenses').delete().eq('id', e.id)), 'Expense deleted').then(ok => ok && closeModal()), submitLabel: 'Delete', danger: true }); },
  bSettings: () => openModal('Loan & cash flow', buildSettingsForm(), { submit: v => {
    const constr = v.constr === undefined || v.constr === '' ? null : Number(v.constr);
    const loan = { amount: Math.round(Number(v.lakhs || 0) * 1e5), rate: Number(v.rate || 0) / 100, years: Number(v.years || 0) };
    if (!loan.amount || !loan.years) return toast('Enter the loan amount and tenure.');
    const commitments = readRows(v, 'com').map(r => ({ name: r.name, amount: r.amount, ...(r.i === constr ? { construction: true } : {}) }));
    const income = readRows(v, 'inc').map(r => ({ name: r.name, amount: r.amount }));
    return mutate(() => q(supabase.from('build_settings').upsert([{ key: 'loan', value: loan }, { key: 'commitments', value: commitments }, { key: 'income', value: income }].map(x => ({ ...x, updated_at: new Date().toISOString() })))), 'Loan details saved');
  } }),
  bUpload: () => $('#bFile')?.click(),
  bExport: () => buildExport().catch(e => toast(friendly(e))),
  bStatus: d => { const f = ui.bf; const i = f.statuses.indexOf(d.s); if (i < 0) f.statuses.push(d.s); else f.statuses.splice(i, 1); render(); },
  bSort: d => { const f = ui.bf; if (f.sort === d.k) { if (f.dir > 0) f.dir = -1; else { f.sort = null; f.dir = 1; } } else { f.sort = d.k; f.dir = 1; } render(); },
  bReset: () => { ui.bf = { statuses: [], q: '', sort: null, dir: 1 }; render(); },
  addMember: () => memberForm(), editMember: d => memberForm(d.id), renew: d => renewForm(d.id), addMemberOffer: d => memberOfferForm(d.id),
  withdrawOffer: d => mutate(() => q(supabase.from('member_offers').update({ status: 'withdrawn' }).eq('id', d.id)), 'Offer withdrawn'),
  addStaff: () => staffForm(), editStaff: d => staffForm(d.id), pay: d => payForm(d.id),
  unpay: d => openModal('Undo payment?', '<p>This removes the payslip so you can recalculate and pay again.</p>', { danger: true, submitLabel: 'Undo', submit: () => mutate(() => q(supabase.from('payroll').delete().eq('id', d.id)), 'Payslip removed') }),
  addEquipment: () => eqForm(), editEquipment: d => eqForm(d.id), logService: d => serviceForm(d.id), eqHistory: d => eqHistory(d.id), eqDetails: d => eqDetails(d.id),
  attachBill: d => billForm(d.id, d.log), svcCost: d => svcCostForm(d.id, d.log), eqMuscle: d => { ui.eqMuscle = d.v; render(); },
  openBill: async d => { const l = S.equipment[d.id]?.logs.find(x => x.id === d.log); if (!l || !l.bill) return; const w = window.open('', '_blank');
    const { data, error } = await supabase.storage.from('equipment-bills').createSignedUrl(l.bill, 300);
    if (error || !data) { if (w) w.close(); toast('Could not open the bill. It may have been removed.'); return; } if (w) w.location = data.signedUrl; else location.href = data.signedUrl; },
  setTargets: () => targetsForm(), settings: () => settingsForm(), delete: d => confirmDelete(d.col, d.id),
  addExpense: () => expenseForm(), editExpense: d => expenseForm(d.id),
  delExpense: d => openModal('Delete expense?', '<p>This removes the expense permanently.</p>', { danger: true, submitLabel: 'Delete', submit: () => mutate(() => q(supabase.from('expenses').delete().eq('id', d.id)), 'Expense deleted') }),
  checkin: d => { const m = S.members[d.id]; const date = ui.attDate || today(); return withPulse(mutate(() => q(supabase.from('attendance').insert({ member_id: d.id, visit_date: date, visit_time: date === today() ? nowTime() : '12:00' })), `${m ? m.name : 'Member'} checked in`)); },
  checkinToday: d => { const m = S.members[d.id]; return withPulse(mutate(() => q(supabase.from('attendance').insert({ member_id: d.id, visit_date: today(), visit_time: nowTime() })), `${m ? m.name : 'Member'} checked in`)); },
  uncheck: d => mutate(() => q(supabase.from('attendance').delete().eq('id', d.id))),
  checkinPick: () => { ui.attDate = today(); location.hash = 'attendance'; setTimeout(() => { const s = $('#attSearch'); if (s) s.focus(); }, 50); },
  memberFilter: d => { ui.memberFilter = d.v; render(); }, renewSeg: d => { ui.renewSeg = d.v; render(); }, eqFilter: d => { ui.eqFilter = d.v; render(); }, enqFilter: d => { ui.enqFilter = d.v; render(); }, clientSeg: d => { ui.clientSeg = d.v; render(); },
  copyReminder: async d => { const txt = reminderText(S.members[d.id]); try { await navigator.clipboard.writeText(txt); toast('Reminder copied'); } catch (e) { openModal('Reminder message', `<textarea class="field-inline" style="width:100%;min-height:110px" id="remTxt" readonly>${esc(txt)}</textarea>`); $('#remTxt').select(); } },
  exportMembers: () => { if (isOwner()) membersCsv(); },
  requestExport: () => requestExportForm(),
  downloadApproved: async d => { const { data, error } = await supabase.rpc('use_export_approval', { p_id: d.id }); if (error || !data || !data.ok) { toast('This approval has expired or was already used. Request a new export.'); return; } membersCsv(); toast('Downloaded. This approval is now used.'); scheduleReload(); },
  decide: d => mutate(async () => { const { data, error } = await supabase.rpc('decide_change_request', { p_id: d.id, p_approve: d.v === '1', p_note: null }); if (error) throw error; if (!data.ok) throw new Error('This request was already decided.'); }, d.v === '1' ? 'Approved' : 'Rejected'),
  extendAccess: d => { const p = S.profiles.find(x => x.id === d.id); const base = p && p.access_until && p.access_until > today() ? p.access_until : today(); return mutate(() => q(supabase.from('profiles').update({ access_until: addMonths(base, Number(d.v)), extension_requested_at: null, extension_note: null }).eq('id', d.id)), 'Access extended'); },
  dismissExtension: d => mutate(() => q(supabase.from('profiles').update({ extension_requested_at: null, extension_note: null }).eq('id', d.id)), 'Request declined'),
  clearAccess: d => mutate(() => q(supabase.from('profiles').update({ access_until: null, extension_requested_at: null }).eq('id', d.id)), 'Access has no end date now'),
  inviteStaff: () => inviteStaffForm(), inviteMember: () => inviteMemberForm(),
  resendInvite: async d => { const inv = S.invitations.find(i => i.id === d.id); if (!inv) return; const err = await sendInviteEmail(inv); toast(err ? friendly(err) : `Invitation re-sent to ${inv.email}`); },
  cancelInvite: d => mutate(() => q(supabase.from('invitations').update({ status: 'cancelled' }).eq('id', d.id)), 'Invitation cancelled'),
  unlinkMember: d => openModal('Remove member access?', '<p>They will no longer see their membership in the Member portal. Their membership record isn’t changed.</p>', { danger: true, submitLabel: 'Remove access', submit: () => mutate(() => q(supabase.from('profiles').update({ role: 'pending', member_id: null }).eq('id', d.id)), 'Access removed') }),
  viewEmp: d => { ui.as = d.id; location.hash = 'overview'; render(); },
  enqRegister: d => { const e = S.enquiries.find(x => x.id === d.id); if (e) memberForm(null, { name: e.name, phone: e.phone, email: e.email || '', source: 'Website', notes: [e.interest, e.message].filter(Boolean).join(' · '), plan: 'Monthly', joinDate: today() }, e.id); },
  enqDelete: d => openModal('Delete enquiry?', '<p>This removes the enquiry permanently.</p>', { danger: true, submitLabel: 'Delete', submit: () => mutate(() => q(supabase.from('enquiries').delete().eq('id', d.id)), 'Enquiry deleted') }),
  addOffer: () => offerForm(), editOffer: d => offerForm(d.id),
  delOffer: d => openModal('Delete offer?', '<p>It disappears from the website and Member portal straight away.</p>', { danger: true, submitLabel: 'Delete', submit: () => mutate(() => q(supabase.from('offers').delete().eq('id', d.id)), 'Offer deleted') }),
  clockIn: d => mutate(() => q(supabase.from('staff_attendance').upsert({ staff_id: d.id, work_date: today(), clock_in: nowTime(), status: 'present' }, { onConflict: 'staff_id,work_date' })), `Clocked in at ${nowTime()}`),
  clockOut: d => mutate(() => q(supabase.from('staff_attendance').update({ clock_out: nowTime() }).eq('id', d.id)), `Clocked out at ${nowTime()}`),
  staffAtt: d => staffAttModal(d.id), staffTarget: d => staffTargetForm(d.id), attEdit: d => staffAttForm(d.sid, d.date),
  exportPayroll: () => { const m = ui.payMonth || curMonth(); const rows = [['Employee ID', 'Name', 'Title', 'Month', 'Salary', 'Working days', 'Present', 'Absent', 'Paid leave', 'LOP days', 'LOP amount', 'Incentive', 'Adjustment', 'Net pay', 'Paid on', 'Mode']]; for (const s of list('staff')) { const p = payrollFor(s.id, m); const sv = p.saved; rows.push([s.code, s.name, s.title, m, p.salary, p.eligible, p.present, p.absent, p.paidLeave, p.lop, p.lopAmt, p.incentive, sv ? sv.adjustment : '', sv ? sv.net_pay : p.net, sv ? sv.paid_on : '', sv ? sv.mode : '']); } download(`payroll-${m}.csv`, toCsv(rows)); },
  exportFinance: () => { const m = ui.finMonth || curMonth(); const rows = [['Date', 'Type', 'Category', 'Description', 'Amount']]; for (const p of payments(m)) rows.push([p.date, 'Income', p.type === 'registration' ? 'Registration fee' : p.type === 'new' ? 'New membership' : p.type === 'workout_plan' ? 'Workout plan' : 'Renewal', `${p.member} · ${p.plan || ''}`, p.amount]); for (const e of S.expenses.filter(x => mKey(x.spent_on) === m)) rows.push([e.spent_on, 'Expense', e.category, e.description || '', -Number(e.amount)]); for (const p of S.payroll.filter(x => x.month === m)) rows.push([p.paid_on, 'Expense', 'Salaries (payroll)', staffName(p.staff_id), -Number(p.net_pay)]); download(`income-expenses-${m}.csv`, toCsv(rows)); },
  setPassword: () => openModal('Set your password', fieldsHtml([{ k: 'pw', label: 'New password', type: 'password', req: true, hint: 'At least 8 characters' }]), { submit: async v => { if ((v.pw || '').length < 8) return toast('Use at least 8 characters.'); const { error } = await supabase.auth.updateUser({ password: v.pw, data: { password_set: true } }); if (error) return toast(friendly(error)); const { data } = await supabase.auth.getSession(); session = data.session || session; toast('Password saved'); render(); } }),
  signOut: async () => { closeModal(); await supabase.auth.signOut(); location.hash = ''; me = null; sessionUser = null; session = null; render(); },
  recheck: async () => { me = null; sessionUser = null; await onSession(session); },
  enqSource: d => { ui.enqSource = d.v; render(); },
  enqChat: d => { const e = S.enquiries.find(x => x.id === d.id); if (e) openModal(`Chat with ${e.name}`, `<div class="meta">${esc(new Date(e.created_at).toLocaleString())} · ${esc(e.phone)}</div><div class="transcript">${esc(e.transcript || '')}</div>`); },
  backupDownload: () => backupDownload(), restoreRun: () => restoreRun(), restoreCancel: () => { ui.restore = null; render(); },
  reelMove: d => { const rc = { ...reelCfg(), videos: reelCfg().videos.slice() }; const i = rc.videos.findIndex(v => v.id === d.id); const j = i + Number(d.v); if (i < 0 || j < 0 || j >= rc.videos.length) return; [rc.videos[i], rc.videos[j]] = [rc.videos[j], rc.videos[i]]; return saveContent('logo_reel', rc, 'Order updated'); },
  logoReplay: () => { const el = document.getElementById('logoPrev'); if (el) playLogo(el, 'intro'); },
  phMove: d => { if (!isManager()) return; const r = photoCfg(); const ps = r.photos.slice(); const i = ps.findIndex(p => p.id === d.id); const j = i + Number(d.v); if (i < 0 || j < 0 || j >= ps.length) return; [ps[i], ps[j]] = [ps[j], ps[i]]; return saveContent('photo_reel', { ...r, photos: ps }, 'Photo order updated'); },
  reelPreview: d => openModal(LOGO_VIDEOS[d.id] || 'Logo animation', `<video class="reel-preview" src="/media/${esc(d.id)}.mp4" poster="/media/${esc(d.id)}.jpg" autoplay muted playsinline controls></video>`),
  cEdit: d => contentForm(d.k),
  cReset: d => openModal('Reset to the fee guide?', `<p>This replaces the current <b>${esc(d.k)}</b> on the website with the values from the JARIN fee guide.</p>`, { submitLabel: 'Reset', submit: () => saveContent(d.k, DEFAULT_CONTENT[d.k], 'Reset to the fee guide') }),
  planEdit: d => planForm(d.i == null ? null : Number(d.i)),
  planMove: d => { const l = S.content.plans.slice(); const i = Number(d.i), j = i + Number(d.v); if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; return saveContent('plans', l, 'Order updated'); },
  planDelete: d => { const l = S.content.plans.slice(); const p = l[Number(d.i)]; if (!p) return; if (l.length <= 1) return toast('Keep at least one plan.'); openModal('Delete plan?', `<p><b>${esc(p.name)}</b> will be removed from the website. Existing members on this plan aren’t affected.</p>`, { danger: true, submitLabel: 'Delete', submit: () => { l.splice(Number(d.i), 1); return saveContent('plans', l, 'Plan deleted'); } }); },
  svcEdit: d => svcForm(d.i == null ? null : Number(d.i)),
  svcDelete: d => { const l = S.content.services.slice(); const g = l[Number(d.i)]; if (g) openModal('Delete group?', `<p><b>${esc(g.title)}</b> will be removed from the website.</p>`, { danger: true, submitLabel: 'Delete', submit: () => { l.splice(Number(d.i), 1); return saveContent('services', l, 'Group deleted'); } }); },
  invoice: d => invoiceModal(d.id, d.inv), setPin: () => pinForm(),
  invPrint: () => { if (ui.inv && !printInvoice(ui.inv)) toast('Allow pop-ups to print the invoice.'); },
  invCopy: async () => { if (!ui.inv) return; try { await navigator.clipboard.writeText(welcomeText(ui.inv)); toast('Message copied'); } catch (e) { toast('Copy failed. Select the text in the invoice instead.'); } },
  closeModal: () => closeModal(),
};

Object.assign(ACT, HIRE_ACT, WK_ACT);
document.addEventListener('click', e => {
  const auth = e.target.closest('[data-auth]'); if (auth) { e.preventDefault(); renderLogin(auth.dataset.auth); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.dataset.act === 'overlay') { if (e.target === el) closeModal(); return; }
  const fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el.dataset, el); }
});
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.actInput === 'bSearch') { ui.bf.q = e.target.value; render(); } if (e.target.dataset && e.target.dataset.actInput === 'hireQ') { ui.hireQ = e.target.value; render(); } });
document.addEventListener('change', e => {
  if (e.target.id === 'restoreFile' && e.target.files[0]) { restoreRead(e.target.files[0]); return; }
  if (e.target.id === 'bFile' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; buildUpload(f); return; }
  const el = e.target; const a = el.dataset && el.dataset.actChange;
  if (hireChange(el)) return;
  if (a === 'viewAs') { ui.as = el.value; render(); return; }
  if (a === 'eqCat') { ui.eqCat = el.value; render(); return; }
  if (a === 'phSecs' || a === 'phSite' || a === 'phOn') {
    if (!isManager()) return;
    const r = photoCfg();
    if (a === 'phSecs') r.seconds = Number(el.value);
    else if (a === 'phSite') r.sites = { ...r.sites, [el.dataset.site]: el.checked };
    else { if (!el.checked && r.photos.filter(p => p.enabled !== false).length <= 1) { el.checked = true; toast('Keep at least one photo on, or switch photos off for each site above.'); return; } r.photos = r.photos.map(p => p.id === el.dataset.id ? { ...p, enabled: el.checked } : p); }
    saveContent('photo_reel', r, a === 'phSecs' ? `Photos now change every ${r.seconds} seconds` : a === 'phSite' ? `${PHOTO_SITES[el.dataset.site]} photos ${el.checked ? 'on' : 'off'}` : `${GYM_PHOTOS[el.dataset.id]} ${el.checked ? 'added' : 'removed'}`); return;
  }
  if (a === 'reelDash') { saveContent('logo_reel', { ...reelCfg(), dashboard: el.checked }, 'Logo animations updated'); return; }
  if (a === 'introOn' || a === 'introClip' || a === 'introSecs') {
    if (!isManager()) return;
    const rc = reelCfg(); const k = el.dataset.screen; const name = INTRO_SCREENS[k];
    const screens = Object.fromEntries(Object.keys(INTRO_SCREENS).map(s => [s, introFor(rc, s)]));
    const c = screens[k];
    if (a === 'introOn') c.on = el.checked; else if (a === 'introClip') c.clip = el.value; else c.seconds = Number(el.value);
    const msg = a === 'introOn' ? `${name} intro ${c.on ? 'on' : 'off'}` : a === 'introClip' ? `${name} intro: ${c.clip === 'all' ? 'all animations' : LOGO_VIDEOS[c.clip]}` : `${name} intro set to ${c.seconds} seconds`;
    saveContent('logo_reel', { ...rc, screens }, msg); return;
  }
  if (a === 'reelVid') { const rc = reelCfg(); if (!el.checked && rc.videos.filter(v => v.enabled !== false).length <= 1) { el.checked = true; toast('Keep at least one animation on, or switch the reel off above.'); return; } saveContent('logo_reel', { ...rc, videos: rc.videos.map(v => v.id === el.dataset.id ? { ...v, enabled: el.checked } : v) }, el.checked ? 'Animation added to the reel' : 'Animation removed from the reel'); return; }
  if (a === 'enqStatus') { mutate(() => q(supabase.from('enquiries').update({ status: el.value }).eq('id', el.dataset.id)), 'Status updated'); return; }
  if (a === 'setRole') { mutate(() => q(supabase.from('profiles').update({ role: el.value, portal: 'staff' }).eq('id', el.dataset.id)), 'Role updated'); return; }
  if (a === 'setAccess') { mutate(() => q(supabase.from('profiles').update({ access_until: el.value || null, extension_requested_at: null }).eq('id', el.dataset.id)), el.value ? `Access until ${fmtDate(el.value)}` : 'Access has no end date'); return; }
  if (a === 'linkStaff') { const pid = el.dataset.id, sid = el.value; mutate(async () => { const prev = list('staff').find(s => s.profileId === pid); if (prev && prev.id !== sid) await q(supabase.from('staff').update({ profile_id: null }).eq('id', prev.id)); if (sid) await q(supabase.from('staff').update({ profile_id: pid }).eq('id', sid)); }, sid ? 'Login linked to employee record' : 'Link removed'); return; }
  const k = el.dataset && el.dataset.bind; if (!k || el.type === 'search') return; ui[k] = el.value || null; render();
});
document.addEventListener('input', e => {
  if (e.target.id === 'f_heightCm' || e.target.id === 'f_weightKg') updateBmi();
  const k = e.target.dataset && e.target.dataset.bind; if (!k || e.target.type !== 'search') return; ui[k] = e.target.value; render();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modalRoot').innerHTML) closeModal(); });
document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('#dropZone'); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('#dropZone'); if (z) z.classList.remove('over'); });
document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('#dropZone'); if (z) { e.preventDefault(); z.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) restoreRead(f); } });
document.addEventListener('submit', async e => {
  const form = e.target;
  if (form.id === 'recoveryForm') { e.preventDefault(); runRecovery(form); return; }
  if (form.id === 'modalForm') { e.preventDefault(); const fn = modalSubmit; const v = formValues(form); closeModal(); if (fn) await fn(v); return; }
  if (form.id === 'authForm') {
    e.preventDefault(); const v = formValues(form); const msg = $('#authMsg'); const btn = form.querySelector('[type=submit]'); btn.disabled = true; msg.innerHTML = '';
    try {
      if (form.dataset.mode === 'signup') { const { data, error } = await supabase.auth.signUp({ email: v.email, password: v.password, options: { data: { full_name: v.name, portal: 'staff' }, emailRedirectTo: HOME + '/' } }); if (error) throw error; if (!data.session) { renderLogin('signin', `<div class="ok">Account created. Open the confirmation link sent to ${esc(v.email)}, then sign in.</div>`); return; } }
      else if (form.dataset.mode === 'forgot') { const { error } = await supabase.auth.resetPasswordForEmail(v.email, { redirectTo: HOME + '/' }); if (error) throw error; msg.innerHTML = `<div class="ok">If ${esc(v.email)} has an account, a reset link is on its way.</div>`; }
      else { const { error } = await supabase.auth.signInWithPassword({ email: v.email, password: v.password }); if (error) throw error; leaveAuth(); }
    } catch (err) { msg.innerHTML = `<div class="err">${esc(/Invalid login/i.test(err.message) ? 'That email and password don’t match. If you were invited, use the link in your invitation email, or reset your password.' : friendly(err))}</div>`; }
    finally { btn.disabled = false; }
    return;
  }
  if (form.id === 'extForm') { e.preventDefault(); const v = formValues(form); const { error } = await supabase.rpc('request_access_extension', { p_note: v.note || null }); if (error) { $('#authMsg').innerHTML = `<div class="err">${esc(friendly(error))}</div>`; return; } await loadMe(); render(); return; }
  if (form.id === 'pwForm') { e.preventDefault(); const v = formValues(form); const { error } = await supabase.auth.updateUser({ password: v.password, data: { password_set: true } }); if (error) { $('#authMsg').innerHTML = `<div class="err">${esc(friendly(error))}</div>`; return; } recovery = false; toast('Password updated'); me = null; sessionUser = null; await onSession(session); }
});
let toastT;
// Rep Pulse: a successful check-in is confirmed by the barbell lifting once and a copper ring pulsing out.
async function withPulse(done) {
  const ok = await done;
  if (ok === false || matchMedia('(prefers-reduced-motion: reduce)').matches) return ok;
  const el = document.createElement('div'); el.className = 'rep-pulse'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = MARK + '<i></i>'; document.body.append(el);
  const ease = 'cubic-bezier(.2,.75,.25,1)';
  el.animate([{ opacity: 0, transform: 'translateY(12px) scale(.9)' }, { opacity: 1, transform: 'none', offset: .18 }, { opacity: 1, offset: .82 }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 1600, easing: ease });
  el.querySelector('.mark').animate([{ transform: 'none' }, { transform: 'none', offset: .3 }, { transform: 'translateY(-9px) scale(1.1)', offset: .68 }, { transform: 'none' }], { duration: 990, delay: 150, easing: ease });
  el.querySelector('i').animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: .7, transform: 'scale(1)', offset: .38 }, { opacity: 0, transform: 'scale(1.55)' }], { duration: 630, delay: 520, easing: 'ease-out' });
  setTimeout(() => el.remove(), 1650);
  return ok;
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3800); }

/* ======================================================================
   Boot
   ====================================================================== */
if (!configured) render();
else {
  authCard('<div class="empty">Loading…</div>');
  supabase.auth.onAuthStateChange((event, s) => {
    if (event === 'PASSWORD_RECOVERY') { session = s; recovery = true; render(); return; }
    if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') { session = s; return; }
    setTimeout(() => (authLeaving || Promise.resolve()).then(() => onSession(s)), 0);
  });
}

// Login card motion: the logo tumbles while signing in, and flips once when another button on the card is pressed.
document.addEventListener("submit", e => { const card = e.target.closest?.(".auth-card"); if (!card) return; card.classList.add("busy"); setTimeout(() => card.classList.remove("busy"), 2600); }, true);
document.addEventListener("click", e => { const b = e.target.closest?.(".auth-card button:not([type=submit]), .auth-card a"); if (!b) return; const card = b.closest(".auth-card"); card.classList.remove("tap"); void card.offsetWidth; card.classList.add("tap"); setTimeout(() => card.classList.remove("tap"), 850); }, true);
