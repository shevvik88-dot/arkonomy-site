// Copied from the app repository (src/shared/paydayPath.js). Change it there, then copy it here.
// src/shared/paydayPath.js
//
// The way to payday, day by day — what the river on the Home card and in
// its sheet draws (owner 2026-12-22). Not a forecast of its own: it only
// lays the brain's plan (balance, obligations, dailySafe, next paycheck) out
// over the days, so the picture, the captions and the Coach say one thing.
//
//   balanceAt(day) = balance − (dailySafe + large) × day − obligations due by that day
//                    (+ the paycheck, on payday)
//
// large = the plan's forLarge spread over the days: large and irregular
// spending isn't in the per-day line, but it does leave the account.
//
// Like the plan, a bill due on payday leaves BEFORE the paycheck lands: a
// shortage that day is shown as a shortage, never covered by the paycheck.
//
// null when the plan can't say it (unknown state, balance or payday) — the
// caller keeps the plain balance card then.

const DAY_MS = 86_400_000;
const cents = (n) => Math.round(n * 100) / 100;
const iso = (s) => String(s).slice(0, 10);
const at = (s) => new Date(`${iso(s)}T00:00:00`);
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// What stands on the bank for a payment. By name first (the plan has no
// category), then the category the bills list knows, else a plain jetty.
const PLACE_RULES = [
  ["home", /\b(rent|apartments?|mortgage|landlord|realty|property|hoa|lodging|homes?)\b/i],
  ["car", /\b(auto|car|toyota|honda|ford|nissan|hyundai|kia|tesla|bmw|subaru|mazda|lexus|chevrolet|gm financial|ally|geico|progressive|vehicle|parking)\b/i],
  ["tower", /\b(verizon|at&t|att|t-?mobile|mint mobile|cricket|comcast|xfinity|spectrum|cox|wireless|internet|phone|telecom)\b/i],
  ["turbine", /\b(electric|energy|power|utility|utilities|water|gas|pg&e|pge|edison|sdge|sewer|solar)\b/i],
  ["cinema", /\b(netflix|hulu|spotify|disney|youtube|hbo|max|paramount|peacock|prime video|apple|icloud|audible|twitch)\b/i],
];
const PLACE_BY_CATEGORY = { Housing: "home", Transport: "car", Transportation: "car", Utilities: "turbine", Subscriptions: "cinema", Entertainment: "cinema" };

export function placeOf({ kind, name, category }) {
  if (kind === "card_payment") return "bank";
  const hit = PLACE_RULES.find(([, re]) => re.test(name || ""));
  return hit ? hit[0] : PLACE_BY_CATEGORY[category] || "jetty";
}

export function paydayPath(plan, { today = new Date(), categoryOf = null } = {}) {
  if (!plan || plan.state === "unknown" || !plan.cycleEnd || plan.balance == null || plan.dailySafe == null || plan.leftAfter == null) return null;
  const start = dayStart(today);
  const dayNo = (s) => Math.round((at(s) - start) / DAY_MS);
  const days = dayNo(plan.cycleEnd);
  if (!(days >= 1)) return null; // a plan from before payday, opened after it
  const balance = Number(plan.balance);
  const daily = Math.max(0, Number(plan.dailySafe));
  const pace = daily + Math.max(0, Number(plan.forLarge) || 0) / Math.max(1, plan.daysLeft || days);
  const bills = (plan.obligations || []).map((o, i) => ({
    key: `${iso(o.date)}-${i}`,
    // Overdue or expected today counts today, never in the past.
    day: Math.min(days, Math.max(0, dayNo(o.date))),
    date: iso(o.date), name: o.name || null, amount: Number(o.amount) || 0,
    approx: !!o.approx, late: !!o.late,
    // A bill picked from a list (shared/startPlan.js) says its place itself.
    place: o.place || placeOf({ kind: o.kind, name: o.name, category: categoryOf?.(o.name) }),
  })).filter((b) => b.amount > 0).sort((a, b) => a.day - b.day);
  // What's left right after each bill, in the plan's order, no paycheck in it.
  let out = 0;
  for (const b of bills) { out += b.amount; b.after = cents(balance - pace * b.day - out); }
  const payday = plan.nextPaycheck ? { day: days, date: iso(plan.nextPaycheck.date), amount: Number(plan.nextPaycheck.amount) || 0 } : null;

  // Just before the paycheck lands: everything due through payday is out.
  const beforePayday = cents(balance - pace * days - out);
  const balanceAt = (day) => {
    const d = Math.max(0, Math.min(days, Math.round(day)));
    if (payday && d >= days) return beforePayday < 0 ? beforePayday : cents(beforePayday + payday.amount);
    return cents(balance - pace * d - bills.reduce((s, b) => (b.day <= d ? s + b.amount : s), 0));
  };
  return {
    days, daily, balance, bills, payday, balanceAt, beforePayday,
    // A full river = the larger of today's money and one paycheck, so $130
    // before payday never looks like plenty.
    full: Math.max(1, balance, payday?.amount || 0),
    dateAt: (day) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + Math.round(day)),
  };
}
