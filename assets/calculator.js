// The "safe to spend" calculator. The math is the app's own first plan
// (start-plan.js), copied from the app repository; nothing is calculated about
// money here. Figures stay in this page: nothing is sent or saved.
import { CUSHION, MAX_PAYDAY_DAYS, daysUntil, likelyPaydays, startPlan, typedAmount, ymd } from './start-plan.js';
import { paydayPath } from './payday-path.js';
import { layGoal, layNames, openValley } from './valley.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const plusDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayOf = (s) => new Date(`${s}T00:00:00`);
// No year: a payday is never more than two months away.
const short = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const money = (n) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

// `at`: how far along the way to payday a new bill's date starts, as in the app.
const KINDS = [
  { id: 'rent', name: 'Rent', place: 'home', at: .5 },
  { id: 'car', name: 'Car payment', place: 'car', at: .3 },
  { id: 'card', name: 'Credit card', place: 'bank', at: .75 },
  { id: 'phone', name: 'Phone', place: 'tower', at: .45 },
  { id: 'power', name: 'Electric', place: 'turbine', at: .6 },
  { id: 'subs', name: 'Subscriptions', place: 'cinema', at: .2 },
  { id: 'other', name: 'Other', place: 'jetty', at: .5 },
];
const THUMB = 12; // half a slider thumb: its centre stops this far from the ends of the line
const kind = (id) => KINDS.find((k) => k.id === id);

// "1,480", "$1480.50" and "1480,50" are amounts; anything else is null.
function typed(text) {
  let s = text.replace(/[\s$]/g, '');
  if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  s = s.replace(/,/g, '');
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? typedAmount(s) : null;
}

const state = { balance: '', pay: '', payDate: '', other: false, bills: [] };
let today = new Date(), nextId = 1;

// ── the example, until the three figures are there ──
function example() {
  const on = (n) => ymd(plusDays(today, n));
  return startPlan({ balance: 2000, payDate: on(12), payAmount: 2600, today, bills: [
    { ...kind('car'), amount: 289, date: on(3) }, { ...kind('rent'), amount: 1150, date: on(6) }, { ...kind('phone'), amount: 65, date: on(9) },
  ] });
}

// Rent is due on the 1st more often than not.
function suggestedDate(id) {
  const days = daysUntil(state.payDate, today) || 14, first = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return ymd(id === 'rent' && first <= plusDays(today, days) ? first : plusDays(today, Math.max(1, Math.round(days * kind(id).at))));
}

// ── the river: the home page's valley, with a lantern for every bill typed in.
// Until it loads, or without WebGL, a still picture of the same river stands here.
const canvas = $('river'), signs = $('signs'), range = $('range');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const REST_AFTER_MS = 60000; // water and cars rest a minute after the last touch, and at once while figures are typed
const GLIDE_MS = 90, SNAP_MS = 200; // how closely the boat follows the finger; how it settles on a day
const TYPED_MS = 250; // the river takes in a new figure once the typing pauses
// Frames this far apart while sailing (or at rest, where 30 a second is enough) → a smaller picture, step by step. The boat never jumps for it.
const LATE_MS = 38, LATE_AT_REST_MS = 60, RATIOS = [1.5, 1, .7];
// A big bill is a big lantern, as on the home page. Far ones are drawn larger
// than life, so the bills ahead are in sight from today (the same in the app).
const lampSize = (amount) => .72 + .70 * clamp((Math.log10(Math.max(1, amount)) - 1) / 2.4);
const farther = (way) => 1 + 1.5 * ease(.08, .7, way);
let valley = null, path, lamps = [], names = [], dots = [], payday, horizon = .56, under = 0, day = 0, aim = 0, x = 0, speed = 0, raf = 0, painted = 0, late = 0, sailed = 0, idle = 0, level = 0, awake = 0, seen = true, held = false, typing = 0;
const sign = (cls, text) => { const s = el('span', { className: cls, textContent: text }); signs.append(s); return s; };
const put = (s, at) => { s.style.opacity = at ? 1 : 0; if (at) s.style.transform = `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px)`; };
function setRiver() {
  signs.replaceChildren();
  lamps = path.bills.map((b, i) => ({ day: b.day, p: b.day / path.days, side: i % 2 ? 1 : -1, base: lampSize(b.amount), short: b.after < 0, passed: false, paid: false }));
  names = path.bills.map((b) => sign(b.after < 0 ? 'sign short' : 'sign', `${b.name} ${money(b.amount)}`));
  payday = sign('sign sign-payday', `Payday +${money(path.payday.amount)}`);
  // A dot on the line for every day with a bill; it gives way to the thumb.
  dots.forEach((d) => d.at.remove());
  dots = [...new Set(path.bills.map((b) => b.day))].map((n) => { const at = el('i', { className: 'dot' }); at.style.left = `calc(${THUMB}px + (100% - ${2 * THUMB}px) * ${n / path.days})`; $('slide').append(at); return { at, day: n, short: path.bills.some((b) => b.day === n && b.after < 0) }; });
  setDots(day);
}
function setDots(n) { dots.forEach((d) => { d.at.className = `dot${d.short ? ' short' : day > 0 && d.day <= day ? ' paid' : ''}${Math.abs(n - d.day) / path.days < .035 ? ' under' : ''}`; }); }
// The far bank starts under the words, however many lines those take, and the boat stays in the picture.
function fit() {
  const a = $('answer'), w = canvas.clientWidth, h = Math.max(1, canvas.clientHeight), wide = ease(.85, 1.25, w / h);
  under = a.offsetTop + a.offsetHeight + 2;
  horizon = clamp((under + 32) / h, .5, .73 - .13 * wide);
  next();
}
function frame(now) {
  raf = 0;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!valley || !path || !w || !h || document.hidden) return;
  const target = aim / path.days, moving = Math.abs(target - x) > .0008, gap = now - painted, due = gap > (moving || held ? 7 : 31);
  if (due) {
    painted = now;
    const before = x;
    x = moving && !still ? x + (target - x) * (1 - Math.exp(-Math.min(120, gap) / (held ? GLIDE_MS : SNAP_MS))) : target;
    speed += (clamp(Math.abs(x - before) * 1400 / clamp(gap, 8, 60)) - speed) * .12;
    // Only frames in a row while sailing count: a pause or the loading is not a slow phone.
    const row = moving ? (idle = 0, ++sailed) : (sailed = 0, ++idle), limit = moving ? LATE_MS : LATE_AT_REST_MS;
    if (row === 1) late = 0;
    if (row > 2) late += (Math.min(gap, 200) - late) * .1;
    if (row > 20 && late > limit) { if (level < RATIOS.length - 1) level++; else if (!moving) awake = 0; sailed = idle = 0; } // the smallest picture is still too much: rest
    lamps.forEach((l) => { l.passed = x * path.days >= l.day - .12; l.paid = l.passed && !l.short; l.size = l.base * farther(l.p - x); });
    const at = valley.draw({ w, h, ratio: Math.min(RATIOS[level], devicePixelRatio || 1), p: x, dawn: ease(.1, .97, x), now: now / 1000, still, focusX: .5, horizon, zoom: 1, speed, lamps });
    if (at) {
      canvas.classList.add('on');
      const first = lamps.findIndex((l) => !l.passed), from = first < 0 ? lamps.length : first;
      const items = [from, from + 1, from + 2, from - 1].filter((i) => names[i] && (i >= from || x * path.days - lamps[i].day < 1.1)).map((i) => ({ el: names[i], a: at.lamps[i], high: 28, must: i === from }));
      const top = under, laid = layNames(items, at.boat, w);
      const seen = (it) => (it?.at && it.at[1] > top && it.at[1] < h - 32 ? it.at : null);
      put(payday, layGoal(payday, at.payday, laid, { top, floor: h - 32, high: 28, width: w, still }));
      names.forEach((n, i) => { const it = laid.find((o) => o.el === n); if (!it) n.spot = -1; n.classList.toggle('paid', lamps[i].paid); put(n, seen(it)); });
    }
  }
  if (!due || held || Math.abs(target - x) > .0008 || (!still && seen && now < awake)) next();
}
function next() { if (!raf && valley) raf = requestAnimationFrame(frame); }
const busy = () => document.activeElement?.matches('input:not([type=range])');
function wake() { if (busy()) return; idle = 0; awake = performance.now() + REST_AFTER_MS; next(); }
function load() {
  if (navigator.connection?.saveData) return;
  // Setting the scene up takes the phone a moment: not under someone's typing.
  if (busy()) { setTimeout(load, 1500); return; }
  openValley(canvas).then((v) => { valley = v; if (v) { v.changed = () => { next(); wake(); }; next(); } }).catch(() => {});
}
document.addEventListener('focusin', () => { if (busy()) awake = 0; });
document.addEventListener('focusout', () => setTimeout(wake)); // after the next field has taken the focus
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); valley = null; canvas.classList.remove('on'); signs.replaceChildren(); });

// The boat follows the finger between the days; the words name the nearest one.
function showDay(n) {
  day = Math.max(0, Math.min(path.days, Math.round(n)));
  aim = held ? n : day;
  if (range.step === '1') range.value = day;
  setDots(held ? n : day);
  const left = path.balanceAt(day), date = short(path.dateAt(day)), out = $('day');
  const paid = path.bills.filter((b) => b.day === day), due = paid.map((b) => `${b.name} ${money(b.amount)}`).join(', ');
  const landed = day >= path.days && left >= 0;
  const main = landed ? `${date} · payday, +${money(path.payday.amount)}` : `${day ? date : 'Today'} · ${left < 0 ? `${money(-left)} short` : `${money(left)} left`}`;
  // One line, as in the app: what is left, and beside it what went out and what came in. A screen reader hears the whole sentence.
  const upcoming = path.bills.find((b) => b.day > day);
  const more = due ? `after ${due}` : landed ? 'Every bill is paid' : upcoming ? `next: ${upcoming.name} ${money(upcoming.amount)}, ${short(path.dateAt(upcoming.day))}` : `next: payday, ${short(path.dateAt(path.days))}`;
  const whole = (n) => money(Math.abs(n) < 1 ? n : Math.round(n)), gone = paid.length ? `−${whole(paid.reduce((s, b) => s + b.amount, 0))}` : '';
  out.replaceChildren(el('b', { textContent: landed ? `${date} · ${whole(left)}` : `${day ? date : 'Today'} · ${whole(Math.abs(left))} ${left < 0 ? 'short' : 'left'}` }), el('span', { textContent: landed ? '' : paid.map((b) => b.name).join(', ') }),
    ...(gone ? [el('i', { textContent: gone })] : []), ...(landed ? [el('i', { className: 'in', textContent: `+${whole(path.payday.amount)}` })] : []));
  out.classList.toggle('bad', left < 0);
  range.setAttribute('aria-valuetext', `${main}, ${more}`);
  next();
}

// ── the answer ──
let mine = false, spoken = 0;
function render() {
  today = new Date();
  const bills = state.bills.map((b) => ({ ...kind(b.kind), amount: typed(b.amount), date: b.date }));
  const own = startPlan({ balance: typed(state.balance), payDate: state.payDate, payAmount: typed(state.pay), bills, today });
  const plan = own || example(), until = short(dayOf(plan.cycleEnd)), low = plan.lowPoint.balance, due = plan.totals.P1, ok = plan.dailySafe > 0;
  if (!!own !== mine) { mine = !!own; day = 0; }
  $('sample').hidden = mine;
  $('eyebrow').textContent = low < 0 ? 'Tight stretch ahead' : !ok ? 'Everything is spoken for' : due > 0 ? 'Safe to spend' : 'Safe to spend if no bills are due';
  $('number').className = `number${ok ? '' : ' words'}${low < 0 ? ' short' : ''}`;
  $('amount').textContent = ok ? money(plan.dailySafe) : low < 0 ? `Short ${money(-low)} for bills before ${until}` : `No free money until ${until}`;
  $('until').textContent = ok ? `a day until ${until}` : '';
  const missing = [typed(state.balance) == null && 'your balance', !(daysUntil(state.payDate, today) >= 1) && 'the next payday', !(typed(state.pay) > 0) && 'your paycheck'].filter(Boolean);
  $('note').textContent = !mine ? (missing.length === 3 ? 'Fill in your three figures to see yours.' : `Still needed for yours: ${missing.join(' and ')}.`)
    : low < 0 ? 'Better to know now. See if one of the payments can be moved or split.'
    : !ok ? `Your bills and a ${money(CUSHION)} reserve take what’s in the account.`
    : plan.stays > 0 ? `No need to spend it all: ${money(plan.stays)} can stay in the account.` : '';

  const afterBills = Math.round((plan.balance - due) * 100) / 100;
  const rows = [['In your account now', money(plan.balance)], [`Bills until ${until}`, due > 0 ? `−${money(due)}` : 'none']];
  if (low < 0) rows.push(['Short before payday', money(-low), 1]);
  else if (!ok) rows.push([`Left, less than the ${money(CUSHION)} reserve`, money(afterBills), 1]);
  else {
    rows.push(['Reserve that stays put', `−${money(CUSHION)}`]);
    // What the rounding of a day's cents can't explain stays in the account.
    const spare = Math.round((afterBills - CUSHION) * 100) / 100, over = Math.round((spare - plan.dailySafe * plan.daysLeft) * 100) / 100;
    const stays = plan.stays || (over > .005 * plan.daysLeft + .001 ? over : 0);
    if (stays > 0) rows.push(['Can stay in the account', `−${money(stays)}`]);
    rows.push(['Left to spend', money(Math.round((spare - stays) * 100) / 100), 1], ['Days until payday', String(plan.daysLeft)], ['Safe to spend a day', money(plan.dailySafe), 1]);
  }
  $('rows').replaceChildren(...rows.map(([k, v, sum]) => el('div', { className: sum ? 'sum' : '' }, el('dt', { textContent: k }), el('dd', { textContent: v }))));

  path = paydayPath(plan, { today });
  range.max = path.days;
  showDay(Math.min(day, path.days));
  clearTimeout(typing);
  if (names.length || payday) typing = setTimeout(() => { setRiver(); fit(); }, TYPED_MS); else { setRiver(); fit(); }

  $('mini-number').textContent = ok ? money(plan.dailySafe) : $('amount').textContent;
  $('mini-text').textContent = ok ? `a day until ${until}` : '';
  $('mini').classList.toggle('warn', !ok);
  peek();
  clearTimeout(spoken);
  if (mine) spoken = setTimeout(() => { $('live').textContent = `${$('eyebrow').textContent}: ${$('amount').textContent} ${$('until').textContent}`; }, 900);
}

// ── the form ──
function amountError(text, { zero, minus }) {
  if (!text.trim()) return '';
  if (/[-−–(]/.test(text)) return minus;
  const n = typed(text);
  return n == null ? 'Enter an amount like 1,480.' : !zero && n === 0 ? 'Enter the paycheck you expect.' : '';
}
function say(id, text, field) { const p = $(id); p.textContent = text; p.hidden = !text; field?.setAttribute('aria-invalid', String(!!text)); }
const tidy = (input) => { const n = typed(input.value); if (n != null && n > 0) input.value = money(n).slice(1); };

for (const [id, opts] of [['balance', { zero: true, minus: 'Already below zero? Enter 0 and add what you owe the bank as a bill due today.' }], ['pay', { minus: 'Enter the paycheck you expect.' }]]) {
  const input = $(id);
  // An error waits until the field is left; it goes away as soon as it's fixed.
  input.addEventListener('input', () => { state[id] = input.value; if (!amountError(input.value, opts)) say(`${id}-error`, '', input); render(); });
  input.addEventListener('blur', () => { say(`${id}-error`, amountError(input.value, opts), input); tidy(input); });
}

function setPayday(date) {
  state.payDate = date;
  for (const b of state.bills) if (!b.dated) b.date = suggestedDate(b.kind);
  drawPaydays(); drawBills(); render();
}
function drawPaydays() {
  const picks = likelyPaydays(today), box = $('paydays'), focus = box.contains(document.activeElement) ? [...box.children].indexOf(document.activeElement) : -1;
  const chip = (text, on, click) => { const b = el('button', { type: 'button', className: 'chip', textContent: text, onclick: click }); b.setAttribute('aria-pressed', on); return b; };
  box.replaceChildren(
    ...picks.map((d) => chip(dayOf(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }), !state.other && state.payDate === d, () => { state.other = false; setPayday(d); })),
    chip('Other date', state.other, () => { state.other = true; setPayday($('other-date').value); $('other-date').focus(); }));
  if (focus >= 0) box.children[focus]?.focus();
  const input = $('other-date'), n = daysUntil(state.payDate, today);
  input.hidden = !state.other; input.min = ymd(plusDays(today, 1)); input.max = ymd(plusDays(today, MAX_PAYDAY_DAYS));
  say('date-error', state.other && state.payDate && !(n >= 1 && n <= MAX_PAYDAY_DAYS) ? 'Choose a date within the next two months.' : '', input);
}
$('other-date').addEventListener('input', (e) => setPayday(e.target.value));

function billNote(b) {
  const n = typed(b.amount), days = daysUntil(b.date, today), until = daysUntil(state.payDate, today);
  if (b.amount.trim() && n == null) return ['Enter an amount like 65.', 1];
  if (days == null || days < 0) return ['Enter a date from today on.', 1];
  if (until >= 1 && days > until) return [`Not counted: it’s due after ${short(dayOf(state.payDate))}.`];
  return n > 0 ? [''] : ['Not counted until you enter the amount.'];
}
function drawBills(focusId) {
  $('bills').replaceChildren(...state.bills.map((b) => {
    const name = kind(b.kind).name, note = el('p', { id: `bill-note-${b.id}` });
    const tell = () => { const [text, bad] = billNote(b); note.textContent = text; note.hidden = !text; note.className = bad ? 'error' : 'hint'; };
    const amount = el('input', { className: 'field', type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: '0', value: b.amount, id: `bill-${b.id}`, oninput: (e) => { b.amount = e.target.value; tell(); render(); }, onblur: (e) => { tidy(e.target); b.amount = e.target.value; } });
    const date = el('input', { className: 'field', type: 'date', min: ymd(today), value: b.date, oninput: (e) => { b.date = e.target.value; b.dated = true; tell(); render(); } });
    amount.setAttribute('aria-label', `${name}, amount`); date.setAttribute('aria-label', `${name}, due date`);
    amount.setAttribute('aria-describedby', note.id); date.setAttribute('aria-describedby', note.id);
    const remove = el('button', { type: 'button', textContent: '×', onclick: () => { state.bills = state.bills.filter((o) => o !== b); drawBills(); render(); $('add').querySelector(`[data-kind=${b.kind}]`)?.focus({ preventScroll: true }); } });
    remove.setAttribute('aria-label', `Remove ${name}`);
    tell();
    return el('div', { className: 'bill' }, el('div', { className: 'bill-top' }, el('span', { textContent: name }), remove), el('div', { className: 'bill-row' }, el('div', { className: 'money' }, amount), date), note);
  }));
  $('add').replaceChildren(...KINDS.filter((k) => k.id === 'other' || !state.bills.some((b) => b.kind === k.id)).map((k) => {
    const b = el('button', { type: 'button', className: 'chip', textContent: `+ ${k.name}`, onclick: () => { const id = nextId++; state.bills.push({ id, kind: k.id, amount: '', date: suggestedDate(k.id) }); drawBills(id); render(); } });
    b.dataset.kind = k.id; return b;
  }));
  if (focusId) $(`bill-${focusId}`)?.focus();
}
$('form').addEventListener('submit', (e) => { e.preventDefault(); if (mine) $('result').scrollIntoView({ block: 'nearest' }); document.activeElement?.blur(); });

// ── the days: the thumb comes to the finger; a touch that becomes a scroll gives the day back ──
function drag(box, dayAt) {
  let from = null;
  const move = (e) => { if (from && e.isPrimary) { const v = Math.max(0, Math.min(path.days, dayAt(e, from))); if (box === $('slide')) { range.step = 'any'; range.value = v; } showDay(v); } };
  const end = () => { from = null; held = false; range.step = '1'; showDay(day); wake(); };
  box.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button > 0) return; from = { x: e.clientX, day }; held = true; try { box.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } if (box === $('slide')) move(e); });
  box.addEventListener('pointermove', move);
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', () => { const back = from?.day; end(); if (back != null) showDay(back); });
}
drag($('slide'), (e) => { const b = $('slide').getBoundingClientRect(); return (e.clientX - b.left - THUMB) / (b.width - 2 * THUMB) * path.days; });
drag($('scene'), (e, from) => from.day + (e.clientX - from.x) / $('scene').clientWidth * path.days);
$('slide').addEventListener('click', () => range.focus({ preventScroll: true }));
range.addEventListener('input', () => { if (range.step === '1') { showDay(Number(range.value)); wake(); } });

// On a phone the number stays in sight while the bills are typed in.
function peek() { $('mini').classList.toggle('on', mine && !seen); }
if (window.IntersectionObserver) new IntersectionObserver(([e]) => { seen = e.isIntersecting; peek(); if (seen) next(); }, { rootMargin: '-120px 0px 0px' }).observe($('scene'));
if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (ymd(today) !== ymd(new Date())) { today = new Date(); drawPaydays(); drawBills(); render(); } else next(); });
document.fonts?.ready.then(fit);

drawPaydays(); drawBills(); render();
if (document.readyState === 'complete') load(); else addEventListener('load', load);
