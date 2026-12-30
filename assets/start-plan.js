// Copied from the app repository: src/shared/startPlan.js, with paceOf from
// typedFigures.js, the bank holidays from expectedIncome.js and parseMoneyInput
// from categoryBudgets.js put in place of the imports. Change it there, then copy it here.
// src/shared/startPlan.js
//
// The first plan, from what a new user types in (owner 2026-12-23): the
// balance, the next payday and the bills due before it — no bank yet. Same
// formula and same shape as the brain's plan (supabase/functions/_shared/
// brain/plan.ts, buildPlan) for a user with no history: bills due through
// payday and the $100 cushion come off, the rest is spread over the days
// left. planLine() and paydayPath() read it like any other plan.
//
// Never faster than the paycheck itself (typedFigures.js, paceOf); what's
// over that pace stays in the account. The server computes the same from the
// saved figures (_test/typed-figures-parity.test.ts).
//
// A figure that wasn't given is null, never $0 — no balance, no plan.

const CUSHION = 100;
const FASTEST_PAY_DAYS = 7; // paid weekly
export { CUSHION };
const STARTER_BUFFER = 500;          // buildPlan's STARTER_BUFFER
export const MAX_PAYDAY_DAYS = 62;   // buildPlan looks this far for a paycheck
const MAX_AMOUNT = 10_000_000;

const DAY_MS = 86_400_000;
const pad = (n) => String(n).padStart(2, "0");
const cents = (n) => Math.round(n * 100) / 100;
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** What was typed as dollars, or null when it isn't an amount. */
export function typedAmount(v) {
  const n = typeof v === "number" ? cents(v) : parseMoneyInput(v); // a stored figure is a number already
  return n !== null && n >= 0 && n <= MAX_AMOUNT ? n : null;
}

/** Days from today to a YYYY-MM-DD, or null when it isn't a date. */
export function daysUntil(date, today = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ""));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return ymd(d) === date ? Math.round((d - dayStart(today)) / DAY_MS) : null;
}

/** The likely next paydays: Fridays, the 15th and month-end, each paid the
 *  business day before a weekend or a bank holiday. */
export function likelyPaydays(today = new Date(), count = 4) {
  const start = dayStart(today);
  const friday = (5 - start.getDay() + 7) % 7;
  const month = (n, day) => new Date(start.getFullYear(), start.getMonth() + n, day);
  const dates = [
    ...[0, 1, 2, 3].map((w) => addDays(start, friday + 7 * w)),
    month(0, 15), month(1, 15), month(1, 0), month(2, 0),
  ].map((d) => ymd(businessDayFrom(d, -1))).filter((d) => daysUntil(d, today) >= 1);
  return [...new Set(dates)].sort().slice(0, count);
}

// The pace rounds to cents, so a few cents over a month are no "stays".
const staysOf = (spare, daily, days) => (spare - daily * days >= 1 ? cents(spare - daily * days) : 0);

// ── What was typed (src/shared/categoryBudgets.js) ─────────────────────────
const BUDGET_MAX = 1_000_000_000;
/** The text of a typed amount with a decimal point and no grouping, or null when
 *  it can be read in two ways or isn't an amount. "1,250.50" → "1250.50"; a comma
 *  before the last one or two digits is a decimal one ("12,50" → "12.50"). A
 *  number still being typed counts ("7.", "7,", ".5"). */
function moneyDigits(raw) {
  let s = String(raw ?? "").replace(/[\s$]/g, "");
  if (/^(\d*|[1-9]\d{0,2}(\.\d{3})+),\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^[1-9]\d{0,2}(,\d{3})+(\.\d{0,2})?$/.test(s) || /^(\d+|[1-9]\d{0,2}(,\d{3})+),$/.test(s)) s = s.replace(/,/g, "");
  return /^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s) ? s : null;
}
function parseMoneyInput(raw) {
  const s = moneyDigits(raw);
  return s !== null && Number(s) <= BUDGET_MAX ? Number(s) : null;
}

// ── US bank holidays (Federal Reserve schedule) ────────────────────────────
// A holiday on Sunday is observed Monday; one on Saturday is not observed
// (the Fed stays open the Friday before).
function nthWeekday(y, m, weekday, n) {
  if (n > 0) return 1 + ((weekday - new Date(y, m, 1).getDay() + 7) % 7) + (n - 1) * 7;
  const last = new Date(y, m + 1, 0);
  return last.getDate() - ((last.getDay() - weekday + 7) % 7);
}
const FIXED_HOLIDAYS = [[0, 1], [5, 19], [6, 4], [10, 11], [11, 25]];
// [month, weekday, nth] — nth -1 = last.
const FLOATING_HOLIDAYS = [[0, 1, 3], [1, 1, 3], [4, 1, -1], [8, 1, 1], [9, 1, 2], [10, 4, 4]];
const holidayCache = new Map();
function bankHolidays(y) {
  let set = holidayCache.get(y);
  if (set) return set;
  set = new Set();
  for (const [m, d] of FIXED_HOLIDAYS) {
    const day = new Date(y, m, d);
    if (day.getDay() === 0) set.add(ymd(addDays(day, 1)));
    else if (day.getDay() !== 6) set.add(ymd(day));
  }
  for (const [m, wd, n] of FLOATING_HOLIDAYS) set.add(ymd(new Date(y, m, nthWeekday(y, m, wd, n))));
  holidayCache.set(y, set);
  return set;
}
function isBusinessDay(d) {
  const wd = d.getDay();
  return wd !== 0 && wd !== 6 && !bankHolidays(d.getFullYear()).has(ymd(d));
}
// The business day a date is paid on: the one before (dir -1, the usual
// rule) or after (dir 1).
function businessDayFrom(d, dir) {
  let x = d;
  while (!isBusinessDay(x)) x = addDays(x, dir);
  return x;
}

/** Dollars a day until payday, unrounded. Never faster than the paycheck
 *  itself: $5,000 the day before a $2,600 payday is not "$4,900 a day".
 *  periodDays: how often they're paid; unknown → weekly, the fastest. */
function paceOf(spare, daysLeft, pay, periodDays = FASTEST_PAY_DAYS) {
  const even = Math.max(0, spare) / daysLeft;
  return pay > 0 ? Math.min(even, pay / periodDays) : even;
}

export function startPlan({ balance, payDate, payAmount, bills = [], today = new Date() }) {
  const cash = typedAmount(balance), pay = typedAmount(payAmount), daysLeft = daysUntil(payDate, today);
  if (cash == null || !(pay > 0) || !(daysLeft >= 1) || daysLeft > MAX_PAYDAY_DAYS) return null;
  const obligations = bills
    .map((b) => ({ ...b, amount: typedAmount(b.amount), in: daysUntil(b.date, today) }))
    // A bill due on payday itself is paid before the paycheck lands.
    .filter((b) => b.amount > 0 && b.in != null && b.in >= 0 && b.in <= daysLeft)
    .sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount)
    .map((b) => ({ kind: "scheduled", name: b.name || null, amount: b.amount, date: b.date, place: b.place, priority: "P1", approx: false, late: false }));
  const totals = { P1: 0, P2: 0, P3: 0 };
  let run = cash, low = { date: ymd(today), balance: cash };
  for (const o of obligations) {
    totals.P1 = cents(totals.P1 + o.amount);
    run = cents(run - o.amount);
    if (run < low.balance) low = { date: o.date, balance: run };
  }
  const leftAfter = cents(run - CUSHION);
  const spare = Math.max(0, leftAfter);
  const pace = paceOf(spare, daysLeft, pay);
  const dailySafe = cents(pace);
  return {
    state: low.balance < 0 ? "crisis" : low.balance < CUSHION ? "tight" : "thin",
    balance: cash, cycleEnd: payDate, nextPaycheck: { date: payDate, amount: pay }, daysLeft,
    obligations, totals, leftAfter, reserveForNext: 0, dailySafe, pace,
    // What the pace leaves in the account at payday, over the cushion.
    stays: staysOf(spare, dailySafe, daysLeft),
    lowPoint: low, free: 0, buffer: STARTER_BUFFER,
  };
}
