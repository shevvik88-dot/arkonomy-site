// The river behind the page: a sample two weeks from today to payday, drawn by
// the app's own scene. The hero's scroll moves the ark; the bottom card says
// the day and what is left. Without this file the page still reads normally.
import { paydayPath } from './payday-path.js';
import { drawRiver, sceneOf } from './river-scene.js';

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
const scene = sceneOf(path);

const $ = (id) => document.getElementById(id);
const canvas = $('river'), g = canvas.getContext('2d'), hero = document.querySelector('.hero'), last = document.querySelector('.final-cta'), stage = document.querySelector('.hero-stage');
const text = $('hero-text'), trip = $('trip'), logo = new Image();
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v) => Math.max(0, Math.min(1, v));
const view = { font: 'Inter, sans-serif', still, logo, sign: { bg: '#0b1426d9', gold: '#e8c97d', ink: '#0b1426', text: '#ffffff' },
  label: (b) => `${b.name} ${usd(b.amount)}`, paydayLabel: `Payday +${usd(path.payday.amount)}` };
let x = 0, cam = 0, raf = 0, painted = 0, ticked = 0, shownDay = -1, cost = 0, late = 0, drawn = 0, small = false, awakeUntil = 0;
// The water moves while you scroll and a little after, then rests: no canvas
// running for as long as the page is open.
const REST_AFTER_MS = 6000;
// Drawing one frame takes longer than this → a slow device: the water moves only with the scroll.
const SLOW_MS = 9;
// Frames this far apart while scrolling → a smaller picture, for the rest of the visit.
const LATE_MS = 40;
// The boat and the camera glide after the scroll instead of copying its steps.
const GLIDE_MS = 110;

// Heights are read when the layout changes, not on every frame. The scroll
// length comes from the hero's own parts: innerHeight changes when a phone
// folds its address bar away, and the picture would jump with it.
let size;
function measure() {
  size = { w: canvas.clientWidth, h: canvas.clientHeight, hero: hero.offsetHeight, screen: stage.offsetHeight, last: last.getBoundingClientRect().top + scrollY };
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
  $('trip-day').textContent = day >= DAYS ? `${short(day)} · payday, +${usd(path.payday.amount)}` : `${day ? short(day) : 'Today'} · ${usd(path.balanceAt(day))} left`;
  const next = path.bills.find((b) => b.day > day);
  $('trip-next').textContent = day >= DAYS ? 'Every bill paid. A new stretch begins.' : `${usd(DAILY)} a day · next: ${next ? `${next.name} ${usd(next.amount)}, ${short(next.day)}` : `payday, ${short(DAYS)}`}`;
}

function frame(now) {
  raf = 0;
  if (document.hidden) return;
  const p = progress(), wide = size.w > 980;
  captions(p);
  // Past the hero the paycheck has landed: a full river behind the page.
  const after = clamp((scrollY - size.hero + size.screen) / size.screen);
  const target = still ? 0 : p * scene.end + after * 1.4, s = still ? 0 : clamp(p * 4), camTarget = s * s * (3 - 2 * s);
  const moving = Math.abs(target - x) > .004 || Math.abs(camTarget - cam) > .002;
  // Every frame while sailing, 30 a second at rest, fewer where drawing is slow.
  const due = now - painted > (moving ? Math.max(12, cost * 1.4) : 30);
  if (due) {
    const glide = 1 - Math.exp(-Math.min(50, now - painted) / GLIDE_MS);
    painted = now;
    x = moving ? x + (target - x) * glide : target;
    cam = moving ? cam + (camTarget - cam) * glide : camTarget;
    const { w, h } = size, r = small ? 1 : Math.min(1.5, devicePixelRatio || 1), t0 = performance.now();
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
    g.setTransform(r, 0, 0, r, 0, 0);
    drawRiver(g, w, h, scene, { ...view, x, now: now / 1000, centre: wide ? .7 - .2 * cam : .5, horizon: wide ? .47 : .64 - .2 * cam });
    cost += (performance.now() - t0 - cost) * .15;
    if (moving && now - ticked < 200) late += (now - ticked - late) * .1;
    ticked = now;
    if (++drawn > 12 && late > LATE_MS) small = true;
  }
  // Move while sailing and wherever the river is in plain sight; rest under the text.
  const open = scrollY < size.hero || size.last < scrollY + size.screen;
  if (!due || moving || (!still && open && cost <= SLOW_MS && now < awakeUntil)) next();
}
function next() { if (!raf) raf = requestAnimationFrame(frame); }
function wake() { awakeUntil = performance.now() + REST_AFTER_MS; next(); }

measure();
logo.onload = wake;
logo.src = 'brand-symbol.png';
addEventListener('scroll', wake, { passive: true });
addEventListener('resize', () => { measure(); wake(); });
if (window.ResizeObserver) new ResizeObserver(measure).observe(document.body);
document.addEventListener('visibilitychange', wake);
document.fonts?.ready.then(wake);
wake();
