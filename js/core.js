// Spielkern: Zufall, Wellen, Strecke, Physik, Aufzeichnung, Punkte.
// Kein DOM, kein Netz. Alles hängt nur von den Eingaben ab.
import { CFG } from './config.js';

export const WIDTH = 30;           // halbe Fahrwasserbreite in Metern
export const DT = 1 / 60;
export const REC = 0.2;            // Abstand der Aufzeichnungspunkte in Sekunden

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function rng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Wetter → Meer ---------- */
// weather: { wind km/h, gust km/h, dir, code, temp, cloud %, wave m, period s }
export function makeWaves(weather, seed) {
  const r = rng(seed + '|wellen');
  const hs = weather.wave ?? weather.wind * 0.045;
  const A = clamp(1.45 + hs * 0.27 + weather.wind * 0.005, 1.5, 3.1);
  const L = clamp(46 + (weather.period ?? 6) * 1.9, 50, 74);
  const comps = [[L, A, 0, 5.5], [L * 0.61, A * 0.3, 0.35, 4], [L * 0.37, A * 0.12, -0.6, 3], [L * 1.7, A * 0.3, 0.12, 7], [15, 0.1 + A * 0.035, 1.1, 2.2]];
  return comps.map(([len, amp, ang, speed]) => {
    const k = (2 * Math.PI) / len;
    return { kx: k * Math.sin(ang), ks: k * Math.cos(ang), w: k * speed, A: amp, p: r() * 6.283 };
  });
}

const W = { h: 0, hs: 0, hx: 0, ht: 0 };
export function wave(waves, x, s, t, out = W) {
  let h = 0, hs = 0, hx = 0, ht = 0;
  for (const c of waves) {
    const a = c.kx * x + c.ks * s - c.w * t + c.p;
    const co = Math.cos(a) * c.A;
    h += Math.sin(a) * c.A; hs += co * c.ks; hx += co * c.kx; ht -= co * c.w;
  }
  out.h = h; out.hs = hs; out.hx = hx; out.ht = ht;
  return out;
}

/* ---------- Strecke ---------- */
export const TRAPS = {
  riff: { name: 'Riff', icon: '🪨', r: 4, text: 'Bremst hart. Mit einem hohen Sprung zu überfliegen.' },
  strudel: { name: 'Strudel', icon: '🌀', r: 10, text: 'Saugt Schiffe an und hält sie fest.' },
  fass: { name: 'Pulverfass', icon: '🛢️', r: 3, text: 'Klein und spät zu sehen. Fliegt in die Luft.' },
  kraken: { name: 'Kraken', icon: '🐙', r: 8.5, text: 'Wandert hin und her und ist nicht zu überspringen.' },
};

export const lengthOf = day => (day === CFG.DAYS ? CFG.LENGTH_FINAL : CFG.LENGTH);

// Natürliche Hindernisse und Schilde. Hängt nur vom Tag ab, damit man Fallen planen kann.
export function layout(seed, day) {
  const len = lengthOf(day), r = rng(`${CFG.SEED}|${seed}|strecke`);
  const obs = [], boosts = [];
  const gapBase = day === CFG.DAYS ? 125 : 92 - Math.min(day, 6) * 3;
  let i = 0;
  for (let s = 190; s < len - 90; s += gapBase * (0.65 + r() * 0.7)) {
    const x = (r() * 2 - 1) * (WIDTH - 5);
    obs.push({ id: 'n' + i, type: 'riff', s, x, r: 3 + r() * 1.8, look: r() });
    if (r() < 0.4) obs.push({ id: 'm' + i, type: 'riff', s: s + r() * 14 - 7, x: x + (x > 0 ? -1 : 1) * (19 + r() * 10), r: 2.8 + r() * 1.6, look: r() });
    i++;
  }
  for (let s = 120; s < len - 60; s += 95 + r() * 70) {
    let x = (r() * 2 - 1) * (WIDTH - 6);
    for (const o of obs) if (Math.abs(o.s - s) < 16 && Math.abs(o.x - x) < 9) x = o.x + (o.x > 0 ? -12 : 12);
    boosts.push({ s, x });
  }
  return { len, obs, boosts };
}

export const TRAP_MIN_S = 180, TRAP_END_GAP = 80;

// world: { weather, traps: [{id,by,type,s,x,msg}] }
export function makeCourse(world, seed, day) {
  const base = layout(seed, day);
  const obs = base.obs.slice();
  const scale = base.len / CFG.LENGTH;
  const placed = [];
  const traps = (world.traps || []).map((t, i) => ({ ...t, s: day === CFG.DAYS ? t.s * scale : t.s, i })).sort((a, b) => a.s - b.s || a.i - b.i);
  const need = day === CFG.DAYS ? 17 : 24;
  for (const t of traps) {
    // Fallen stapeln sich nicht: überlappende rutschen ein Stück nach hinten.
    let s = clamp(t.s, TRAP_MIN_S, base.len - 40), guard = 0;
    while (guard++ < 60 && placed.some(p => Math.abs(p.s - s) < need && Math.abs(p.x - t.x) < 24)) s += 6;
    if (s > base.len - 30) continue;
    placed.push({ s, x: t.x });
    obs.push({ id: t.id, trap: true, by: t.by, msg: t.msg, type: t.type, s, x: t.x, r: (TRAPS[t.type] || TRAPS.riff).r, look: (i => i - Math.floor(i))(t.s * 0.37) });
  }
  // Von Spielern gelegte Fallen verdrängen Naturfelsen, sonst wird es unpassierbar.
  const list = obs.filter(o => o.trap || !placed.some(p => Math.abs(p.s - o.s) < 16 && Math.abs(p.x - o.x) < 30)).sort((a, b) => a.s - b.s);
  const waves = makeWaves(world.weather, seed);
  return {
    seed, day, len: base.len, obs: list, boosts: base.boosts, waves,
    vBase: 17 + clamp(world.weather.wind / 3.6, 0, 26) * 0.17,
    gust: clamp(world.weather.wind / 3.6, 0, 26) * 0.09,
    rockTop: 1.9 + waves[0].A * 0.75,
  };
}

export const obsX = (o, t) => (o.type === 'kraken' ? o.x + Math.sin(t * 0.55 + o.s) * 7 : o.x);

/* ---------- Physik ---------- */
export function newState(course) {
  const w = wave(course.waves, 0, 0, 0);
  return { t: 0, s: 0, x: 0, y: w.h, v: 13, vx: 0, vy: 0, air: false, airT: 0, stun: 0, safe: 0, combo: 0, press: false, done: false, slope: 0, got: new Set(), hit: new Set(), hits: [], jumps: 0, bestAir: 0, vmax: 0, spin: 0, ev: [] };
}

export function step(st, inp, c) {
  if (st.done) return;
  const dt = DT;
  st.t += dt;
  const stunned = st.stun > 0;
  if (stunned) st.stun -= dt;
  if (st.safe > 0) st.safe -= dt;
  const press = inp.press && !stunned;
  st.press = press;
  const steer = clamp(inp.steer, -1, 1);
  if (!stunned) {
    const gust = c.gust * Math.sin(st.t * 0.7 + 1.3) * Math.sin(st.t * 0.23);
    st.vx += (steer * (13 + st.v * 0.16) + gust - st.vx) * dt * (st.air ? 1.5 : 5.5);
  } else st.vx *= 1 - 1.6 * dt;
  st.x += st.vx * dt;
  if (Math.abs(st.x) > WIDTH) {
    st.x = clamp(st.x, -WIDTH, WIDTH); st.vx *= 0.8;
    st.v -= st.v * 0.35 * dt;
  }
  st.s += st.v * dt;
  const w = wave(c.waves, st.x, st.s, st.t);
  const surfV = st.v * w.hs + w.ht + st.vx * w.hx;
  const gAir = press ? 32 : 7.6;

  if (!st.air) {
    const G = press ? 38 : 9;
    let a = (-G * w.hs) / (1 + w.hs * w.hs);
    a += (c.vBase - st.v) * (st.v > c.vBase ? 0.17 : 0.55);
    if (press) a -= 1.2;
    if (stunned) a = (3 - st.v) * 3;
    st.v = stunned ? Math.max(2, st.v + a * dt) : clamp(st.v + a * dt, Math.min(st.v + 9 * dt, 10), 48);
    // Fällt die Welle schneller weg als das Schiff fallen kann, hebt es ab.
    if (st.vy - gAir * dt > surfV && st.v > 14 && !stunned) {
      st.air = true; st.airT = 0; st.vy *= 1.08;
      st.y += st.vy * dt;
      st.ev.push({ k: 'jump' });
    } else { st.y = w.h; st.vy = surfV; }
  } else {
    st.airT += dt;
    st.vy -= gAir * dt;
    st.y += st.vy * dt;
    if (st.y <= w.h) {
      const impact = surfV - st.vy;
      const long = st.airT > 0.4;
      let q = 0;
      if (long) {
        st.jumps++; st.bestAir = Math.max(st.bestAir, st.airT);
        if (w.hs < 0.02 && impact < 11) { q = 2; st.combo++; st.v += Math.min(2 + st.combo * 0.7, 5); }
        else if (impact < 13) { q = 1; st.combo = 0; st.v *= 0.965; }
        else { q = -1; st.combo = 0; st.v *= clamp(1 - (impact - 9) * 0.035, 0.6, 0.86); }
      }
      if (long || impact > 5) st.ev.push({ k: 'land', q, impact, air: st.airT, combo: st.combo });
      st.air = false; st.y = w.h; st.vy = surfV;
    }
  }
  st.slope = w.hs;
  st.vmax = Math.max(st.vmax, st.v);

  for (let i = 0; i < c.boosts.length; i++) {
    const b = c.boosts[i];
    if (Math.abs(b.s - st.s) < 3 && Math.abs(b.x - st.x) < 4 && st.y - w.h < 4.5 && !st.got.has(i)) {
      st.got.add(i); st.v = Math.min(st.v + 7, 48); st.ev.push({ k: 'boost', i });
    }
  }
  for (const o of c.obs) {
    const ds = o.s - st.s;
    if (ds > 14) break;
    if (ds < -14) continue;
    const ox = obsX(o, st.t), dx = ox - st.x, d = Math.hypot(dx, ds);
    if (o.type === 'strudel') {
      const water = st.y - w.h < 1.2;
      if (d < o.r * 1.25 && water) { st.vx += dx * 1.6 * dt; }
      if (d < o.r * 0.8 && water) { st.v += (8 - st.v) * 2.6 * dt; st.spin = 1; hit(st, o, 0); }
      continue;
    }
    if (st.safe > 0) continue;
    const top = o.type === 'kraken' ? 99 : o.type === 'fass' ? w.h + 2.4 : c.rockTop + o.r * 0.12;
    if (d < o.r + 0.9 && st.y < top) {
      const side = dx > 0 ? -1 : 1;
      if (o.type === 'fass') {
        st.air = true; st.airT = 0; st.vy = 13; st.v *= 0.42; st.safe = 1.6; st.combo = 0;
      } else if (o.type === 'kraken') {
        st.v = 2; st.vx = 0; st.stun = 2; st.safe = 4; st.combo = 0; st.air = false;
      } else {
        st.v = 3; st.vx = side * 9; st.stun = 0.95; st.safe = 2.6; st.combo = 0; st.air = false;
      }
      hit(st, o, 1);
    }
  }
  st.spin = Math.max(0, st.spin - dt * 1.5);
  if (st.s >= c.len) { st.t -= (st.s - c.len) / st.v; st.done = true; st.ev.push({ k: 'finish' }); }
  if (st.t > 400) st.done = true;
}

function hit(st, o, hard) {
  if (st.hit.has(o.id)) { if (hard) st.ev.push({ k: 'crash', o }); return; }
  st.hit.add(o.id);
  st.hits.push([o.id, Math.round(st.t * 10) / 10]);
  st.ev.push({ k: 'crash', o, first: true });
}

/* ---------- Aufzeichnung ---------- */
export class Recorder {
  constructor() { this.a = []; this.p = [0, 0, 0]; this.n = 0; }
  tick(st) { if (st.t >= this.n * REC || st.done) this.push(st); }
  push(st) {
    const c = [Math.round(st.s * 10), Math.round(st.x * 10), Math.round(st.y * 10)];
    this.a.push(c[0] - this.p[0], c[1] - this.p[1], c[2] - this.p[2], (st.air ? 1 : 0) | (st.press ? 2 : 0) | (st.stun > 0 ? 4 : 0) | (st.spin > 0 ? 8 : 0));
    this.p = c; this.n++;
  }
  toString() { return this.a.join(','); }
}

export function decodeTrack(str) {
  const a = str.split(',').map(Number), n = Math.floor(a.length / 4), S = new Float32Array(n), X = new Float32Array(n), Y = new Float32Array(n), F = new Uint8Array(n);
  let s = 0, x = 0, y = 0;
  for (let i = 0; i < n; i++) { s += a[i * 4]; x += a[i * 4 + 1]; y += a[i * 4 + 2]; S[i] = s / 10; X[i] = x / 10; Y[i] = y / 10; F[i] = a[i * 4 + 3]; }
  return { n, S, X, Y, F, end: (n - 1) * REC };
}

export function sampleTrack(tr, t, waves, out = {}) {
  const f = clamp(t / REC, 0, tr.n - 1), i = Math.min(Math.floor(f), tr.n - 2), u = f - i;
  const s = tr.S[i] + (tr.S[i + 1] - tr.S[i]) * u, x = tr.X[i] + (tr.X[i + 1] - tr.X[i]) * u;
  const w = wave(waves, x, s, t);
  const fl = tr.F[i] | (tr.F[i + 1] & 1);
  const yi = tr.Y[i] + (tr.Y[i + 1] - tr.Y[i]) * u;
  out.s = s; out.x = x; out.y = fl & 1 ? Math.max(yi, w.h) : w.h;
  out.slope = fl & 1 && yi > w.h ? clamp((tr.Y[i + 1] - tr.Y[i]) / Math.max(1, tr.S[i + 1] - tr.S[i]), -0.8, 0.8) : w.hs;
  out.hx = w.hx; out.air = !!(fl & 1); out.press = !!(fl & 2); out.stun = !!(fl & 4); out.spin = !!(fl & 8);
  out.v = (tr.S[i + 1] - tr.S[i]) / REC; out.vx = (tr.X[i + 1] - tr.X[i]) / REC;
  return out;
}

// Zeitpunkt, zu dem eine Aufzeichnung Position s erreicht (für den Abstand im Rennen).
export function timeAt(tr, s) {
  let a = 0, b = tr.n - 1;
  while (a < b) { const m = (a + b) >> 1; if (tr.S[m] < s) a = m + 1; else b = m; }
  if (!a) return 0;
  const d = tr.S[a] - tr.S[a - 1];
  return (a - 1 + (d ? (s - tr.S[a - 1]) / d : 0)) * REC;
}

/* ---------- Autopilot (für die Demo und zum Testen) ---------- */
export function autopilot(course, skill, seed) {
  const r = rng(seed), st = newState(course), rec = new Recorder(), inp = { steer: 0, press: false };
  let tx = 0, look = 0, asleep = 0;
  while (!st.done) {
    look -= DT; asleep -= DT;
    if (look <= 0) {
      look = 0.12 + (1 - skill) * 0.35;
      if (r() < (1 - skill) * 0.035) asleep = 1.6;
      let best = 1e9; const cur = st.x;
      for (let x = -26; x <= 26; x += 4) {
        let cost = Math.abs(x - cur) * 0.12 + Math.abs(x) * 0.02;
        for (const o of course.obs) {
          const d = o.s - st.s; if (d < -4) continue; if (d > 75) break;
          const gap = Math.abs(obsX(o, st.t + d / st.v) - x) - o.r - 2.5;
          if (gap < 0) cost += 50 + (75 - d); else if (gap < 3) cost += 4;
        }
        for (const b of course.boosts) { const d = b.s - st.s; if (d > 5 && d < 70) cost -= Math.max(0, 4 - Math.abs(b.x - x)) * 1.6 * skill; }
        if (cost < best) { best = cost; tx = x; }
      }
      const w = wave(course.waves, st.x, st.s + st.v * 0.12, st.t + 0.12);
      inp.press = st.air ? wave(course.waves, st.x, st.s + st.v * 0.3, st.t + 0.3).hs < -0.03 && r() < skill : w.hs < -0.03 && r() < 0.35 + skill * 0.65;
    }
    inp.steer = asleep > 0 ? 0 : clamp((tx - st.x) * 0.25, -1, 1);
    step(st, inp, course); st.ev.length = 0; rec.tick(st);
  }
  return { st, track: rec.toString() };
}

/* ---------- Spielstand aus den gespeicherten Zeilen ---------- */
// Zeile: { id, type, day, user, ts, data }
export function buildState(rows) {
  const S = { players: {}, runs: [], worlds: {}, traps: {}, wishes: {}, start: null };
  for (const r of rows) {
    const d = r.data, key = r.day + '|' + r.user;
    if (r.type === 'player') S.players[r.user] = { name: r.user, color: d.color, emblem: d.emblem };
    else if (r.type === 'run') S.runs.push({ id: r.id, day: r.day, user: r.user, ts: r.ts, time: d.time, hits: d.hits || [], jumps: d.jumps || 0, air: d.air || 0, vmax: d.vmax || 0 });
    else if (r.type === 'world') { if (!S.worlds[r.day]) S.worlds[r.day] = d; }
    else if (r.type === 'trap') S.traps[key] = { id: 't' + r.day + '-' + r.user, by: r.user, day: r.day, ...d };
    else if (r.type === 'wish') S.wishes[key] = d;
    else if (r.type === 'start') S.start = d.date;
  }
  for (const r of S.runs) if (!S.players[r.user]) S.players[r.user] = { name: r.user, color: '#f0ece0', emblem: '⚓' };
  return S;
}

export function dayRanking(S, day) {
  const best = {};
  for (const r of S.runs) if (r.day === day) { const b = best[r.user]; if (!b || r.time < b.time || (r.time === b.time && r.ts < b.ts)) best[r.user] = r; }
  const list = Object.values(best).sort((a, b) => a.time - b.time || a.ts - b.ts);
  const f = day === CFG.DAYS ? CFG.FINAL_FACTOR : 1;
  const victims = trapVictims(S, day);
  return list.map((run, i) => ({ run, user: run.user, place: i + 1, race: (CFG.POINTS[i] ?? 1) * f, trap: 0 }))
    .map(e => ({ ...e, trap: Math.min(CFG.TRAP_MAX, (victims[e.user]?.size || 0) * CFG.TRAP_POINT) * f }));
}

// Wer ist an diesem Tag in wessen Falle geraten? → { Fallensteller: Set(Opfer) }
export function trapVictims(S, day) {
  const owner = {}, out = {};
  for (const t of S.worlds[day]?.traps || []) owner[t.id] = t.by;
  for (const r of S.runs) if (r.day === day) for (const [id] of r.hits) {
    const by = owner[id];
    if (by && by !== r.user) (out[by] ||= new Set()).add(r.user);
  }
  return out;
}

export function standings(S, upto) {
  const T = {};
  for (const n in S.players) T[n] = { user: n, days: {}, race: 0, trap: 0, sum: 0, wins: 0, starts: 0 };
  for (let d = 1; d <= Math.min(upto, CFG.DAYS); d++) {
    for (const e of dayRanking(S, d)) {
      const t = T[e.user]; if (!t) continue;
      t.days[d] = e.race + e.trap; t.race += e.race; t.trap += e.trap; t.sum += e.race + e.trap; t.starts++;
      if (e.place === 1) t.wins++;
    }
  }
  return Object.values(T).filter(t => t.starts).sort((a, b) => b.sum - a.sum || b.wins - a.wins || a.user.localeCompare(b.user));
}

// Ort des Tages: Wunsch des besten Vortagesfahrers, der einen Wunsch abgegeben hat.
export function placeFor(S, day, places) {
  if (day <= 1) return { place: CFG.FIRST_PLACE, by: null };
  for (const e of dayRanking(S, day - 1)) { const w = S.wishes[day - 1 + '|' + e.user]; if (w) return { place: w, by: e.user, rank: e.place }; }
  const r = rng(CFG.SEED + '|ort|' + day);
  return { place: places[Math.floor(r() * places.length)], by: null };
}

export function trapsFor(S, day) {
  const all = Object.values(S.traps).filter(t => (day === CFG.DAYS ? t.day < day : t.day === day - 1));
  return all.sort((a, b) => a.id.localeCompare(b.id)).map(({ id, by, type, s, x, msg }) => ({ id, by, type, s, x, msg }));
}

// Den Kraken darf legen, wer gestern Letzter war (ab 3 Mitfahrern).
export function krakenOwner(S, day) {
  if (day <= 1) return null;
  const r = dayRanking(S, day - 1);
  return r.length >= 3 ? r[r.length - 1].user : null;
}

export const fmt = t => { const m = Math.floor(t / 60), s = (t - m * 60).toFixed(2).padStart(5, '0'); return `${m}:${s}`; };

/* ---------- Tag ---------- */
export function dateKey(ms = Date.now()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
  return p.format(new Date(ms - CFG.DAY_STARTS_AT * 3600e3));
}
export const dayNumber = (start, today = dateKey()) => Math.round((Date.parse(today) - Date.parse(start)) / 864e5) + 1;

/* ---------- Sonne ---------- */
export function sun(lat, lon, ms) {
  const d = ms / 864e5 + 2440587.5 - 2451545, rad = Math.PI / 180;
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = 23.439 * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const lst = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * rad;
  const H = lst - ra;
  return Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(H)) / rad;
}
