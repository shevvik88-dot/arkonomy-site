// The river behind the page: a sample two weeks from today to payday. The
// hero's scroll sails the boat from tonight to the sunrise of payday, past one
// lantern per bill; the bottom card says what a day may cost and what is left. Without this
// file (or without WebGL) the page still reads normally over a still picture.
import { paydayPath } from './payday-path.js';
import { layNames, openValley } from './valley.js';

const DAYS = 14, DAILY = 63;
const today = new Date();
const dayOf = (n) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
const iso = (n) => { const d = dayOf(n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const usd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const short = (n) => dayOf(n).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const bill = (n, name, amount, kind = 'bill') => ({ kind, name, amount, date: iso(n) });
const obligations = [bill(2, 'Electric', 75), bill(4, 'Car payment', 389), bill(6, 'Rent', 1650), bill(8, 'Streaming', 15), bill(11, 'Credit card', 120, 'card_payment')];
const path = paydayPath({ state: 'thin', balance: 3240, dailySafe: DAILY, leftAfter: 891, cycleEnd: iso(DAYS), nextPaycheck: { date: iso(DAYS), amount: 2600 }, obligations },
  { today, categoryOf: (name) => (name === 'Streaming' ? 'Subscriptions' : null) });

const $ = (id) => document.getElementById(id);
const canvas = $('river'), hero = document.querySelector('.hero'), last = document.querySelector('.final-cta'), stage = document.querySelector('.hero-stage');
const text = $('hero-text'), trip = $('trip'), signs = $('signs');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v) => Math.max(0, Math.min(1, v));
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// The river lives while it is in sight, and rests a minute after the last touch:
// nothing runs for as long as the page is open.
const REST_AFTER_MS = 60000;
// Frames this far apart while scrolling → a smaller picture, for the rest of the visit.
const LATE_MS = 40;
// The boat and the camera glide after the scroll instead of copying its steps.
const GLIDE_MS = 140;
const AHEAD = 2; // names on the next lanterns; the rest are only lights

// A big bill is a big lantern: $15 and $1,650 should not look alike.
const lampSize = (amount) => .72 + .70 * clamp((Math.log10(Math.max(1, amount)) - 1) / 2.4);
const lamps = path.bills.map((b, i) => ({ day: b.day, p: b.day / DAYS, side: i % 2 ? 1 : -1, paid: false, size: lampSize(b.amount) }));
const sign = (cls, words) => { const s = document.createElement('span'); s.className = cls; s.textContent = words; signs.append(s); return s; };
const names = path.bills.map((b) => sign('sign', `${b.name} ${usd(b.amount)}`));
const payday = sign('sign sign-payday', `Payday +${usd(path.payday.amount)}`);

let valley = null, x = 0, raf = 0, painted = 0, late = 0, drawn = 0, small = false, awakeUntil = 0, shownDay = -1, speed = 0;

// Heights are read when the layout changes, not on every frame. The scroll
// length comes from the hero's own parts: innerHeight changes when a phone
// folds its address bar away, and the picture would jump with it.
let size, opening;
function measure() {
  size = { w: canvas.clientWidth, h: canvas.clientHeight, hero: hero.offsetHeight, screen: stage.offsetHeight, last: last.getBoundingClientRect().top + scrollY };
  // The house stands left of the river, about half a screen height from it: the
  // opening view moves right, then steps back, until the words do not cover it.
  const edge = Math.max(...[...text.querySelectorAll('h1,.hero-copy')].map((el) => { const q = document.createRange(); q.selectNodeContents(el); return q.getBoundingClientRect().right; })) + 18;
  opening = { focus: Math.max(.72, Math.min(.80, (edge + .51 * size.h) / size.w)), zoom: 1 };
  opening.zoom = Math.max(.72, Math.min(1, (opening.focus * size.w - edge) / (.51 * size.h)));
}
// 0 at the top of the page, 1 when the hero is scrolled through.
const progress = () => clamp(scrollY / Math.max(1, size.hero - size.screen));

function captions(p) {
  text.style.opacity = still ? 1 : clamp(1 - p * 9);
  text.style.visibility = !still && p > .11 ? 'hidden' : 'visible';
  trip.style.opacity = clamp(p * 9 - .9);
  $('trip-bar').style.transform = `scaleX(${p})`;
  const day = Math.min(DAYS, Math.round(p * DAYS));
  if (day === shownDay) return;
  shownDay = day;
  // One main figure: what a day may cost. The date and the rest stand under it.
  const over = day >= DAYS, unit = document.createElement('small'), upcoming = path.bills.find((b) => b.day > day);
  unit.textContent = over ? ' payday' : ' a day'; $('trip-day').replaceChildren(over ? `+${usd(path.payday.amount)}` : usd(DAILY), unit);
  $('trip-next').textContent = over ? `${short(day)} · every bill paid, a new stretch begins` : `${day ? short(day) : 'Today'} · ${usd(path.balanceAt(day))} left · next: ${upcoming ? `${upcoming.name} ${usd(upcoming.amount)}` : 'payday'}`;
}

const NAME_HIGH = 30;
const CARD = 150; // the caption card at the bottom: names do not go under it
function place(el, at, show) {
  el.style.opacity = at ? show : 0;
  if (at) el.style.transform = `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px)`;
}

function frame(now) {
  raf = 0;
  if (document.hidden || !valley) return;
  const p = progress(), wide = size.w / size.h > 1, target = still ? 0 : p, moving = Math.abs(target - x) > .0006;
  captions(p);
  // Every frame while sailing, 30 a second at rest.
  const gap = now - painted, due = gap > (moving ? 12 : 31);
  if (due) {
    painted = now;
    const before = x;
    x = moving ? x + (target - x) * (1 - Math.exp(-Math.min(60, gap) / GLIDE_MS)) : target;
    speed += (clamp(Math.abs(x - before) * 1400 / Math.max(8, Math.min(60, gap))) - speed) * .12;
    if (moving && gap < 200) late += (gap - late) * .1;
    if (++drawn > 14 && late > LATE_MS) small = true;
    const cam = ease(0, .22, x);
    lamps.forEach((l) => { l.paid = x * DAYS >= l.day - .12; });
    const seen = valley.draw({ w: size.w, h: size.h, ratio: small ? 1 : Math.min(1.75, devicePixelRatio || 1), p: x, dawn: ease(.1, .97, x), now: now / 1000, still,
      focusX: wide ? opening.focus + (.5 - opening.focus) * cam : .5, zoom: wide ? opening.zoom + (1 - opening.zoom) * cam : 1, speed, lamps });
    if (seen) {
      if (!canvas.classList.contains('on')) canvas.classList.add('on');
      const next = lamps.findIndex((l) => !l.paid), first = next < 0 ? lamps.length : next, open = clamp(1.25 - Math.max(0, scrollY - size.hero + size.screen) / 160);
      const floor = size.screen - (x > .09 ? CARD : 40), items = [], wanted = (i) => seen.lamps && i >= first - 1 && i < first + AHEAD && (i >= first || x * DAYS - lamps[i].day < 1.1);
      for (const i of [first, first + 1, first - 1]) if (names[i] && wanted(i)) items.push({ el: names[i], a: seen.lamps[i], high: NAME_HIGH, must: i === first });
      const laid = items.length ? layNames(items, seen.boat, size.w) : [];
      names.forEach((el, i) => { el.classList.toggle('paid', lamps[i].paid); const it = laid.find((o) => o.el === el); if (!it) el.spot = -1; place(el, it?.at && it.at[1] < floor ? it.at : null, open); });
      place(payday, [seen.payday.x - payday.offsetWidth / 2, seen.payday.y - 38], open);
    }
  }
  // Move while sailing and wherever the river is in plain sight; rest under the text.
  const inSight = scrollY < size.hero || size.last < scrollY + size.screen;
  if (!due || moving || (!still && inSight && now < awakeUntil)) next();
}
function next() { if (!raf) raf = requestAnimationFrame(frame); }
function wake() { awakeUntil = performance.now() + REST_AFTER_MS; next(); }

measure();
captions(progress());
openValley(canvas).then((v) => { valley = v; if (v) { v.changed = wake; wake(); } }).catch(() => {});
addEventListener('scroll', () => { if (!valley) captions(progress()); wake(); }, { passive: true });
addEventListener('resize', () => { measure(); wake(); });
if (window.ResizeObserver) new ResizeObserver(measure).observe(document.body);
document.addEventListener('visibilitychange', wake);
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); valley = null; canvas.classList.remove('on'); });
document.fonts?.ready.then(wake);
