// Auto-Modus: Strecke und Fahrphysik. Kein DOM, kein Netz.
// Gerechnet wird entlang der Straße: s = Weg, x = Abstand zur Mitte (rechts positiv), h = Fahrtrichtung gegenüber der Straße.
import { rng, DT } from './core.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u;

// Alles zum Abstimmen an einer Stelle.
export const CAR = {
  LENGTH: 5600, STEP: 4,
  ROAD: 8, WALL: 11,                    // halbe Fahrbahn, Leitplanke
  TOP: 46, PER_GEAR: 9, GEARS: 6,      // Höchsttempo in m/s im 1. Gang und Zuwachs je Gang
  LEVELS: [0.65, 1.5, 2.6],             // Driftzeit bis Turbo 1, 2, 3 (Sekunden in einer Kurve)
  KICK: [9, 15, 23], HEAT: [0.24, 0.48, 0.75], KICK_MAX: 22,
  PAD_KICK: 13, PAD_HEAT: 0.14,
  NITRO: 16, NITRO_T: 1.3, NITRO_MAX: 3,
};

/* ---------- Strecke ---------- */
export function makeRoad(seed) {
  const r = rng(seed + '|strasse'), D = CAR.STEP, n = Math.ceil((CAR.LENGTH + 700) / D), raw = new Float32Array(n + 1);
  let a = 0, s = 170, last = 0;
  while (s < CAR.LENGTH - 60) {
    // Kurven werden im Lauf der Strecke weiter, weil man dort schneller ist.
    const u = s / CAR.LENGTH, kind = r(), R = (kind < 0.3 ? 62 + r() * 25 : kind < 0.72 ? 95 + r() * 55 : 165 + r() * 90) * (1 + u * 0.45);
    let ang = kind < 0.3 ? 1.2 + r() * 1.1 : kind < 0.72 ? 0.8 + r() * 0.9 : 0.5 + r() * 0.5, dir = r() < 0.72 && last ? -last : r() < 0.5 ? -1 : 1;
    // Die Richtung bleibt immer grob vorwärts, so kann sich die Straße nie selbst kreuzen.
    if (Math.abs(a + dir * ang) > 1.3) dir = -dir; ang = Math.min(ang, 1.3 - dir * a);
    const len = ang * R; for (let i = Math.round(s / D); i < (s + len) / D && i <= n; i++) raw[i] = dir / R;
    a += dir * ang; last = dir; s += len + (r() < 0.45 ? 18 + r() * 25 : 70 + r() * 150);
  }
  let k = raw; for (let p = 0; p < 2; p++) { const o = new Float32Array(n + 1); for (let i = 0; i <= n; i++) { let q = 0; for (let j = -4; j <= 4; j++) q += k[clamp(i + j, 0, n)]; o[i] = q / 9; } k = o; }
  const X = new Float32Array(n + 1), Y = new Float32Array(n + 1), Z = new Float32Array(n + 1), A = new Float32Array(n + 1), p1 = r() * 6, p2 = r() * 6;
  for (let i = 0; i <= n; i++) {
    const q = i * D; Y[i] = 17 + Math.sin(q / 150 + p1) * 7 + Math.sin(q / 47 + p2) * 1.6;
    if (i) { A[i] = A[i - 1] + (k[i] + k[i - 1]) / 2 * D; const m = (A[i] + A[i - 1]) / 2; X[i] = X[i - 1] + Math.sin(m) * D; Z[i] = Z[i - 1] - Math.cos(m) * D; }
  }
  const pads = []; for (let q = 230; q < CAR.LENGTH - 120; q += 210 + r() * 150) pads.push({ s: q, x: (r() * 2 - 1) * 5 });
  return { seed, len: CAR.LENGTH, n, D, k, X, Y, Z, A, pads };
}
export function roadAt(c, s, out = {}) {
  const f = clamp(s / c.D, 0, c.n - 0.001), i = Math.floor(f), u = f - i;
  out.x = lerp(c.X[i], c.X[i + 1], u); out.y = lerp(c.Y[i], c.Y[i + 1], u); out.z = lerp(c.Z[i], c.Z[i + 1], u); out.a = lerp(c.A[i], c.A[i + 1], u); out.k = lerp(c.k[i], c.k[i + 1], u); out.dy = (c.Y[i + 1] - c.Y[i]) / c.D;
  return out;
}
// Nächste deutliche Kurve voraus: { d Meter bis dorthin, dir, hard 1–3 }
export function nextCurve(c, s, range) {
  for (let i = Math.ceil(s / c.D); i < c.n && i * c.D < s + range; i++) if (Math.abs(c.k[i]) > 0.0025) {
    const dir = Math.sign(c.k[i]); let m = 0; for (let j = i; j < c.n && c.k[j] * dir > 0.0015; j++) m = Math.max(m, c.k[j] * dir);
    return { d: i * c.D - s, dir, hard: m > 0.0098 ? 3 : m > 0.006 ? 2 : 1 };
  }
  return null;
}

/* ---------- Physik ---------- */
export const gripYaw = v => 30 / v + 0.12, driftYaw = v => 44 / v + 0.5;   // größte Drehrate ohne und mit Drift
export const topSpeed = heat => CAR.TOP + heat * CAR.PER_GEAR;
export const gearOf = heat => Math.min(CAR.GEARS, 1 + Math.floor(heat + 1e-6));
export const levelOf = ch => (ch >= CAR.LEVELS[2] ? 3 : ch >= CAR.LEVELS[1] ? 2 : ch >= CAR.LEVELS[0] ? 1 : 0);

export const newCar = () => ({ t: 0, s: 0, x: 0, h: 0, v: 0, yaw: 0, slip: 0, drift: 0, charge: 0, kick: 0, heat: 0, nitro: 1, burn: 0, chain: 0, chainT: 0, wall: 0, off: false, done: false, vmax: 0, drifts: 0, driftT: 0, hits: 0, got: new Set(), wasNitro: false, ev: [] });

function heatUp(st, d) { const a = gearOf(st.heat); st.heat = clamp(st.heat + d, 0, CAR.GEARS - 1); const b = gearOf(st.heat); if (a !== b) st.ev.push({ k: 'gear', n: b, up: b > a }); }

const R = {};
export function carStep(st, inp, c) {
  if (st.done) return;
  const dt = DT; st.t += dt; roadAt(c, st.s, R);
  const steer = clamp(inp.steer, -1, 1);

  /* Drift: mit eingeschlagenem Lenkrad drücken, loslassen zündet den Turbo. */
  if (!st.drift && inp.press && Math.abs(steer) > 0.2 && st.v > 20) { st.drift = Math.sign(steer); st.charge = 0; st.ev.push({ k: 'drift' }); }
  if (st.drift && (!inp.press || st.v < 16)) {
    const l = levelOf(st.charge);
    if (l) {
      st.chain = st.chainT > 0 ? st.chain + 1 : 1; st.chainT = 3.2; st.drifts++;
      const m = 1 + Math.min(st.chain - 1, 5) * 0.1; st.kick = Math.min(CAR.KICK_MAX, st.kick + CAR.KICK[l - 1] * m); heatUp(st, CAR.HEAT[l - 1] * m); st.nitro = Math.min(CAR.NITRO_MAX, st.nitro + 0.13 * l);
      st.ev.push({ k: 'turbo', l, chain: st.chain });
    }
    st.drift = 0; st.charge = 0;
  }
  let want;
  if (st.drift) {
    const f = 0.56 + 0.44 * steer * st.drift, inCurve = R.k * st.drift > 0.002; // zur Kurve lenken = enger, gegenlenken = weiter
    want = st.drift * f * driftYaw(st.v); const b = levelOf(st.charge); st.charge += dt * (inCurve ? 0.75 + 0.5 * f : 0.25); st.driftT += dt; const l = levelOf(st.charge); if (l > b) st.ev.push({ k: 'level', l });
  } else { want = steer * gripYaw(Math.max(st.v, 12)) + R.k * st.v * 0.22 - st.h * (Math.abs(steer) < 0.15 ? 1.1 : 0); if (st.chainT > 0 && (st.chainT -= dt) <= 0) st.chain = 0; }
  st.yaw += (want - st.yaw) * dt * (st.drift ? 7 : 9);
  st.slip += ((st.drift ? st.drift * (0.3 + 0.24 * steer * st.drift) : 0) - st.slip) * dt * (st.drift ? 6 : 7);

  /* Nitro: eine Ladung pro Druck */
  if (inp.nitro && !st.wasNitro && st.nitro >= 1 && st.burn <= 0) { st.nitro -= 1; st.burn = CAR.NITRO_T; heatUp(st, 0.12); st.ev.push({ k: 'nitro' }); }
  st.wasNitro = !!inp.nitro; if (st.burn > 0) st.burn -= dt;

  /* Tempo: Der Gang gibt das Höchsttempo vor, Turbo und Nitro kommen obendrauf. */
  st.kick *= Math.exp(-dt / 1.5); st.off = Math.abs(st.x) > CAR.ROAD;
  let goal = topSpeed(st.heat) + st.kick + (st.burn > 0 ? CAR.NITRO : 0) - R.dy * 25; if (st.drift) goal *= 0.95; if (st.off) goal *= 0.72;
  st.v += clamp((goal - st.v) * (st.v < goal ? 1.1 + (st.kick > 3 || st.burn > 0 ? 1.3 : 0) : 0.9), st.off ? -26 : -14, 34) * dt;

  /* Bewegung entlang der Straße */
  const ds = st.v * Math.cos(st.h) * dt / Math.max(0.3, 1 - R.k * st.x);
  st.s += ds; st.x += st.v * Math.sin(st.h) * dt; st.h = clamp(st.h + st.yaw * dt - R.k * ds, -1.1, 1.1);
  if (st.wall > 0) st.wall -= dt;
  if (Math.abs(st.x) > CAR.WALL) {
    const sd = Math.sign(st.x), hit = st.v * Math.sin(st.h) * sd; st.x = sd * CAR.WALL;
    if (hit > 0) {
      const hard = clamp((hit - 5) / 22, 0, 1);
      st.h = -st.h * 0.22 - sd * 0.02; st.yaw *= 0.3; st.v *= 1 - 0.02 - hard * 0.4; st.kick *= 1 - hard;
      if (hard > 0.12 && st.wall <= 0) { st.wall = 0.7; st.hits++; st.chain = 0; st.drift = 0; st.charge = 0; st.burn = 0; heatUp(st, -0.25 - hard * 0.9); st.ev.push({ k: 'crash', hard }); } else if (st.wall <= 0) { st.wall = 0.25; heatUp(st, -0.03); st.ev.push({ k: 'scrape' }); }
    }
  }
  for (let i = 0; i < c.pads.length; i++) { const p = c.pads[i]; if (Math.abs(p.s - st.s) < 4.5 && Math.abs(p.x - st.x) < 2.7 && !st.got.has(i)) { st.got.add(i); st.kick = Math.min(CAR.KICK_MAX, st.kick + CAR.PAD_KICK); heatUp(st, CAR.PAD_HEAT); st.ev.push({ k: 'pad' }); } }
  st.vmax = Math.max(st.vmax, st.v);
  if (st.s >= c.len) { st.t -= (st.s - c.len) / st.v; st.done = true; st.ev.push({ k: 'finish' }); }
  if (st.t > 400) st.done = true;
}

/* ---------- Geist: alle 0,1 s Weg, Seite, Winkel ---------- */
export const GREC = 0.1;
export const packGhost = a => a.map((v, i) => (i % 3 || !i ? v : v - a[i - 3])).join(','); // Weg als Zuwachs, das spart Platz
export const unpackGhost = s => { const a = s.split(',').map(Number); for (let i = 3; i < a.length; i += 3) a[i] += a[i - 3]; return a; };
export const ghostPush = (a, st) => { if (st.t >= a.length / 3 * GREC) a.push(Math.round(st.s * 10), Math.round(st.x * 20), Math.round((st.h + st.slip) * 100)); };
export function ghostAt(a, t, out) { const n = a.length / 3, f = clamp(t / GREC, 0, n - 1.001), i = Math.floor(f), u = f - i, g = (j, q) => lerp(a[i * 3 + j], a[i * 3 + 3 + j], u) / q; out.s = g(0, 10); out.x = g(1, 20); out.ang = g(2, 100); return out; }

/* ---------- Computerfahrer (für die Demo und zum Testen) ---------- */
export function autoDrive(c, skill) {
  const st = newCar(), rec = [], inp = { steer: 0, press: false, nitro: false }, o = {};
  while (!st.done) {
    roadAt(c, st.s + st.v * 0.22, o); const need = o.k * st.v - st.h * 2.2 - st.x * 0.09, hard = Math.abs(o.k) > 0.0042 + (1 - skill) * 0.004;
    if (!st.drift) { inp.steer = clamp(need / gripYaw(st.v), -1, 1); inp.press = hard && need * o.k > 0 && Math.abs(inp.steer) > 0.25; }
    else { inp.steer = clamp((need * st.drift / driftYaw(st.v) - 0.56) / 0.44, -1, 1) * st.drift; inp.press = o.k * st.drift > 0.0025 && need * st.drift > -0.15; }
    inp.nitro = st.nitro >= 1 && !hard && Math.abs(st.h) < 0.1; carStep(st, inp, c); st.ev.length = 0; ghostPush(rec, st);
  }
  return { st, track: packGhost(rec) };
}
