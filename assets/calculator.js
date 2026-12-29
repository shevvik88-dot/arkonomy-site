// The "safe to spend" calculator. The math is the app's own first plan
// (start-plan.js) and the river is the app's scene, both copied from the app
// repository; nothing is calculated about money here. Figures stay in this
// page: nothing is sent or saved.
import { CUSHION, MAX_PAYDAY_DAYS, daysUntil, likelyPaydays, startPlan, typedAmount, ymd } from './start-plan.js';
import { paydayPath } from './payday-path.js';
import { drawRiver, sceneOf } from './river-scene.js';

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

// ── the river ──
const canvas = $('river'), g = canvas.getContext('2d'), logo = new Image(), range = $('range');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const REST_AFTER_MS = 6000; // the water rests a little after the last touch
let path, scene, horizon = .54, day = 0, x = 0, raf = 0, awake = 0, seen = true;
function frame(now) {
  raf = 0;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!g || !scene || !w || !h || document.hidden) return;
  const r = Math.min(2, devicePixelRatio || 1), W = Math.round(w * r), H = Math.round(h * r);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const target = scene.stop(day), gap = target - x;
  x = still || Math.abs(gap) < .01 ? target : x + gap * .16;
  g.setTransform(r, 0, 0, r, 0, 0);
  drawRiver(g, w, h, scene, { x, now: now / 1000, still, logo, font: 'Inter, sans-serif', horizon, sign: { bg: '#0b1426d9', gold: '#e8c97d', ink: '#0b1426', text: '#ffffff' },
    label: (b) => `${b.name} ${money(b.amount)}`, paydayLabel: `Payday +${money(path.payday.amount)}` });
  if (x !== target || (!still && seen && now < awake)) next();
}
// The banks and their signs start under the words, however many lines those take.
function fit() { const a = $('answer'); horizon = Math.max(.54, Math.min(.72, (a.offsetTop + a.offsetHeight + 40) / Math.max(1, canvas.clientHeight))); next(); }
function next() { if (!raf) raf = requestAnimationFrame(frame); }
function wake() { awake = performance.now() + REST_AFTER_MS; next(); }

function showDay(n) {
  day = Math.max(0, Math.min(path.days, Math.round(n)));
  if (range.step === '1') range.value = day;
  const left = path.balanceAt(day), date = short(path.dateAt(day)), out = $('day');
  const due = path.bills.filter((b) => b.day === day).map((b) => `${b.name} ${money(b.amount)}`).join(', ');
  const landed = day >= path.days && left >= 0;
  const main = landed ? `${date} · payday, +${money(path.payday.amount)}` : `${day ? date : 'Today'} · ${left < 0 ? `${money(-left)} short` : `${money(left)} left`}`;
  out.replaceChildren(main, ...(due ? [el('span', { textContent: ` after ${due}` })] : []));
  out.classList.toggle('bad', left < 0);
  range.setAttribute('aria-valuetext', main + (due ? ` after ${due}` : ''));
  wake();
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
  scene = sceneOf(path);
  range.max = path.days;
  showDay(Math.min(day, path.days));
  fit();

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
  const end = () => { from = null; range.step = '1'; range.value = day; };
  box.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button > 0) return; from = { x: e.clientX, day }; try { box.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } if (box === $('slide')) move(e); });
  box.addEventListener('pointermove', move);
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', () => { const back = from?.day; end(); if (back != null) showDay(back); });
}
const THUMB = 12;
drag($('slide'), (e) => { const b = $('slide').getBoundingClientRect(); return (e.clientX - b.left - THUMB) / (b.width - 2 * THUMB) * path.days; });
drag($('scene'), (e, from) => from.day + (e.clientX - from.x) / $('scene').clientWidth * path.days);
$('slide').addEventListener('click', () => range.focus({ preventScroll: true }));
range.addEventListener('input', () => { if (range.step === '1') showDay(Number(range.value)); });

// On a phone the number stays in sight while the bills are typed in.
function peek() { $('mini').classList.toggle('on', mine && !seen); }
if (window.IntersectionObserver) new IntersectionObserver(([e]) => { seen = e.isIntersecting; peek(); if (seen) wake(); }, { rootMargin: '-120px 0px 0px' }).observe($('scene'));
if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (ymd(today) !== ymd(new Date())) { today = new Date(); drawPaydays(); drawBills(); render(); } else wake(); });
document.fonts?.ready.then(fit);
logo.onload = next;
logo.src = 'brand-symbol.png';

drawPaydays(); drawBills(); render();
