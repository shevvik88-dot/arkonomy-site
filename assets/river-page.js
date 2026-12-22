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
const obligations = [bill(2, 'Phone', 75), bill(4, 'Car payment', 389), bill(5, 'Rent', 1650), bill(8, 'Streaming', 15), bill(11, 'Credit card', 120, 'card_payment')];
const path = paydayPath({ state: 'thin', balance: 3240, dailySafe: DAILY, leftAfter: 891, cycleEnd: iso(DAYS), nextPaycheck: { date: iso(DAYS), amount: 2600 }, obligations },
  { today, categoryOf: (name) => (name === 'Streaming' ? 'Subscriptions' : null) });
const scene = sceneOf(path);

const $ = (id) => document.getElementById(id);
const canvas = $('river'), g = canvas.getContext('2d'), hero = document.querySelector('.hero'), last = document.querySelector('.final-cta');
const text = $('hero-text'), trip = $('trip'), logo = new Image();
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v) => Math.max(0, Math.min(1, v));
const view = { font: 'Inter, sans-serif', still, logo, sign: { bg: '#0b1426d9', gold: '#e8c97d', ink: '#0b1426', text: '#ffffff' },
  label: (b) => `${b.name} ${usd(b.amount)}`, paydayLabel: `Payday +${usd(path.payday.amount)}` };
let x = 0, raf = 0, painted = 0, shownDay = -1;

// 0 at the top of the page, 1 when the hero is scrolled through.
const progress = () => clamp(scrollY / Math.max(1, hero.offsetHeight - innerHeight));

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
  const p = progress();
  captions(p);
  // Past the hero the paycheck has landed: a full river behind the page.
  const after = clamp((scrollY - hero.offsetHeight + innerHeight) / innerHeight);
  const target = still ? 0 : p * scene.end + after * 1.4;
  const moving = Math.abs(target - x) > .004;
  if (now - painted > 30) {
    painted = now;
    x = moving ? x + (target - x) * .2 : target;
    const w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(1.5, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
    g.setTransform(r, 0, 0, r, 0, 0);
    const wide = w > 980, s = still ? 0 : clamp(p * 6), e = s * s * (3 - 2 * s);
    drawRiver(g, w, h, scene, { ...view, x, now: now / 1000, centre: wide ? .7 - .2 * e : .5, horizon: wide ? .47 : .64 - .2 * e });
  }
  // Move while sailing and wherever the river is in plain sight; rest under the text.
  const open = scrollY < hero.offsetHeight || last.getBoundingClientRect().top < innerHeight;
  if (moving || (!still && open)) wake();
}
function wake() { if (!raf) raf = requestAnimationFrame(frame); }

logo.onload = wake;
logo.src = 'brand-symbol.png';
addEventListener('scroll', wake, { passive: true });
addEventListener('resize', wake);
document.addEventListener('visibilitychange', wake);
document.fonts?.ready.then(wake);
wake();
