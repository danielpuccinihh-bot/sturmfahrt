// Prototyp „Feder und Rausch“: Fahrphysik und Strecke der Übungsfahrt.
// Halten lädt die Feder durchs Tal, Loslassen am Kamm schießt das Schiff nach vorn.
// Kein DOM, kein Netz. Das Tagesrennen nutzt weiterhin core.js.
import { rng, wave, WIDTH, DT } from './core.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;

// Alles zum Abstimmen an einer Stelle.
export const TUNE = {
  LENGTH: 4000,
  CRUISE: [25, 36, 48, 64, 74],      // Tempo in m/s bei Rausch 0, 1, 2, 3, 4
  RUSH_MAX: 3.4,                     // etwas Reserve über Stufe 3
  PERFECT_S: 0.12, PERFECT_T: 0.035, // halbes Zeitfenster: Sekunden bzw. Anteil einer Welle, das größere gilt
  GOOD: 2.3,                         // „Gut“ ist so viel breiter als „Perfekt“
  LOAD: 0.6,                         // Anteil einer Welle, bis die Feder voll ist
  GAIN: [0, 0.08, 0.16], KICK: [0, 3.5, 6.5], KICK_MAX: 10,
  RING: 0.12, NEAR: 0.1, NEAR_GAP: 3.2,
  FLOP: 0.5, CRASH: 1.2,
};
export const STAGES = ['Ruderfahrt', 'Volle Segel', 'Sturmritt', 'Raserei'];

export const cruise = r => { const i = Math.min(Math.floor(r), TUNE.CRUISE.length - 2); return TUNE.CRUISE[i] + (TUNE.CRUISE[i + 1] - TUNE.CRUISE[i]) * (r - i); };
export const stageOf = r => Math.min(3, Math.floor(r + 1e-6));

export function makeFlowCourse(world, seed) {
  const r = rng(seed + '|rausch'), len = TUNE.LENGTH, w = world.weather;
  const hs = w.wave ?? w.wind * 0.045, A = clamp(2 + hs * 0.22 + w.wind * 0.004, 2.1, 3.2), L = clamp(82 + (w.period ?? 6) * 1.4, 86, 102);
  // Die Hauptwelle bestimmt den Takt, der Rest ist nur Unruhe auf dem Wasser.
  const waves = [[L, A, 0, 5.5], [L * 0.55, A * 0.1, 0.4, 4], [L * 0.3, A * 0.05, -0.6, 3], [L * 2.1, A * 0.12, 0.15, 7], [15, 0.14, 1.1, 2.2]].map(([l, amp, ang, speed]) => {
    const k = TAU / l; return { kx: k * Math.sin(ang), ks: k * Math.cos(ang), w: k * speed, A: amp, p: r() * TAU };
  });
  // Felsentore bilden eine Linie, die hin und her schwingt. Je weiter, desto mehr Abstand, weil man dort schneller ist.
  const obs = [], boosts = [], line = [{ s: 0, x: 0 }]; let x = 0, side = r() < 0.5 ? -1 : 1, i = 0;
  for (let s = 260; s < len - 110;) {
    const u = s / len, shift = 9 + r() * 13; if (Math.abs(x + side * shift) > WIDTH - 9) side = -side;
    x = clamp(x + side * shift, 9 - WIDTH, WIDTH - 9); if (r() < 0.65) side = -side;
    const half = 7.5 + r() * 2.5;
    for (const d of [-1, 1]) { const q = 3 + r() * 1.6, ox = x + d * (half + q); if (Math.abs(ox) < WIDTH + 1) obs.push({ id: 'n' + i++, type: 'riff', s: s + (r() - 0.5) * 8, x: ox, r: q, look: r() }); }
    if (r() < 0.3 + u * 0.3) { const ox = x + (x > 0 ? -1 : 1) * (half + 14 + r() * 8); if (Math.abs(ox) < WIDTH) obs.push({ id: 'n' + i++, type: 'riff', s: s + (r() - 0.5) * 14, x: ox, r: 3 + r() * 1.4, look: r() }); }
    const last = line[line.length - 1]; if (r() < 0.75) boosts.push({ s: (last.s + s) / 2, x: (last.x + x) / 2 });
    if (r() < 0.35) boosts.push({ s, x: x + (r() < 0.5 ? -1 : 1) * (half - 3) }); // Ring direkt am Felsen: riskant
    line.push({ s, x }); s += 125 + u * 95 + r() * 40;
  }
  boosts.sort((a, b) => a.s - b.s); obs.sort((a, b) => a.s - b.s);
  return { flow: true, seed, day: 1, len, obs, boosts, waves, line, rockTop: 1.9 + A * 0.75 };
}

/* Lage im Takt: rel 0 = Kamm, ±π = Tal. negativ = Kamm liegt noch vor uns. */
export function beat(c, s, t, v) {
  const m = c.waves[0]; let a = (m.ks * s - m.w * t + m.p - Math.PI / 2) % TAU; if (a > Math.PI) a -= TAU; if (a <= -Math.PI) a += TAU;
  const rate = Math.max(0.3, m.ks * v - m.w), T = TAU / rate;
  return { rel: a, rate, err: a / rate, win: Math.max(TUNE.PERFECT_S, T * TUNE.PERFECT_T) };
}

export function newFlowState(c) {
  const w = wave(c.waves, 0, 0, 0);
  return { t: 0, s: 0, x: 0, y: w.h, v: 20, vx: 0, vy: 0, air: false, airT: 0, u: 0, span: 0.4, high: 0, stun: 0, safe: 0, combo: 0, press: false, done: false, slope: 0, got: new Set(), hit: new Set(), near: new Set(), hits: [], jumps: 0, bestAir: 0, vmax: 0, spin: 0, ev: [], rush: 0, kick: 0, charge: 0, over: false, rel: 0, perfect: 0, topT: 0 };
}

function addRush(st, d) {
  const a = stageOf(st.rush); st.rush = clamp(st.rush + d, 0, TUNE.RUSH_MAX); const b = stageOf(st.rush);
  if (a !== b) st.ev.push({ k: 'stage', n: b, up: b > a });
}

export function flowStep(st, inp, c) {
  if (st.done) return;
  const dt = DT; st.t += dt;
  const stunned = st.stun > 0; if (stunned) st.stun -= dt; if (st.safe > 0) st.safe -= dt;
  const was = st.press, press = !!inp.press && !stunned; st.press = press;
  const steer = clamp(inp.steer, -1, 1), grip = press && !st.air;

  /* Lenken: ohne Finger gleitet das Schiff, mit Finger greift der Kiel. */
  if (!stunned) {
    const want = steer * (grip ? 11 + st.v * 0.26 : 9 + st.v * 0.16);
    st.vx += (want - st.vx) * dt * (st.air ? 0.8 : grip ? 3.6 : 1.5);
  } else st.vx *= 1 - 1.6 * dt;
  st.x += st.vx * dt;
  if (Math.abs(st.x) > WIDTH) { st.x = clamp(st.x, -WIDTH, WIDTH); st.vx *= 0.8; st.kick *= 1 - 3 * dt; addRush(st, -0.25 * dt); }

  /* Tempo: Der Rausch gibt das Grundtempo vor, der Schub kommt obendrauf. Täler bremsen nie. */
  st.kick *= Math.exp(-dt / 1.3);
  const goal = stunned ? 8 : cruise(st.rush) + st.kick + Math.max(0, -st.slope) * 10;
  st.v += (goal - st.v) * dt * (stunned ? 3 : st.v < goal ? 1.8 : 1.1);
  const old = st.s; st.s += st.v * dt;

  const w = wave(c.waves, st.x, st.s, st.t), b = beat(c, st.s, st.t, st.v), turn = b.rate * dt / TAU, good = b.win * TUNE.GOOD, y0 = st.y;
  if (st.air) {
    // Drücken im Flug lässt das Schiff früher eintauchen.
    st.airT += dt; st.u += turn / st.span * (press ? 2.6 : 1);
    if (st.u >= 1) {
      st.air = false; st.y = w.h; st.bestAir = Math.max(st.bestAir, st.airT); st.charge = 0; st.over = false;
      if (b.rel < -Math.PI * 0.1 && b.rel > -Math.PI * 0.94 && st.airT > 0.3) { st.combo = 0; st.kick = 0; st.v *= 0.85; addRush(st, -TUNE.FLOP); st.ev.push({ k: 'flop' }); } else st.ev.push({ k: 'touch', air: st.airT });
    } else st.y = w.h + st.high * 4 * st.u * (1 - st.u);
  } else {
    st.y = w.h;
    if (press) {
      if (!was) { st.charge = 0; st.over = false; }
      const edge = Math.abs(steer) > 0.45 ? 0.75 * Math.abs(steer) : 0; // enge Kurven laden zusätzlich
      st.charge = Math.min(edge ? 1.4 : Math.max(1, st.charge), st.charge + turn / TUNE.LOAD * (1 + edge));
      if (st.rel < 0 && b.rel >= 0 && b.rel < 1 && st.charge > 0.15) st.over = true;
      if (st.over && b.err > good) { st.over = false; st.charge = 0; st.combo = 0; st.ev.push({ k: 'miss', late: true }); }
    } else if (was && !stunned) {
      const e = Math.abs(b.err), q = st.charge < 0.15 ? 0 : e <= b.win ? 2 : e <= good ? 1 : 0;
      if (q) {
        st.combo = q === 2 ? st.combo + 1 : 0; if (q === 2) st.perfect++;
        st.kick = Math.min(TUNE.KICK_MAX, st.kick + TUNE.KICK[q] * st.charge); addRush(st, TUNE.GAIN[q] * st.charge * (1 + Math.min(st.combo, 6) * 0.06));
        // Je höher der Rausch, desto weiter der Flug. Ab Sturmritt muss man rechtzeitig wieder eintauchen.
        st.air = true; st.airT = 0; st.u = 0; st.span = 0.36 + st.rush * 0.07; st.high = (q === 2 ? 2.6 : 1.6) + st.rush * 0.5; st.jumps++;
        st.ev.push({ k: 'fire', q, combo: st.combo, power: st.charge });
      } else if (st.charge > 0.4) { st.combo = 0; st.ev.push({ k: 'miss', late: b.err > 0 }); }
      st.charge = 0; st.over = false;
    }
  }
  if (stunned) { st.charge = 0; st.over = false; }
  st.vy = (st.y - y0) / dt; st.rel = b.rel; st.slope = w.hs; st.vmax = Math.max(st.vmax, st.v); if (stageOf(st.rush) === 3) st.topT += dt;

  for (let i = 0; i < c.boosts.length; i++) {
    const o = c.boosts[i];
    if (Math.abs(o.s - st.s) < 3 && Math.abs(o.x - st.x) < 4 && st.y - w.h < 5 && !st.got.has(i)) { st.got.add(i); st.kick = Math.min(TUNE.KICK_MAX, st.kick + 5); addRush(st, TUNE.RING); st.ev.push({ k: 'boost', i }); }
  }
  for (const o of c.obs) {
    const ds = o.s - st.s; if (ds > 14) break; if (ds < -14) continue;
    const dx = o.x - st.x, d = Math.hypot(dx, ds);
    if (st.safe <= 0 && d < o.r + 0.9 && st.y < c.rockTop + o.r * 0.12) {
      addRush(st, -TUNE.CRASH); st.v = 8; st.vx = (dx > 0 ? -1 : 1) * 10; st.kick = 0; st.stun = 0.6; st.safe = 2.2; st.combo = 0; st.air = false; st.charge = 0; st.y = w.h;
      if (!st.hit.has(o.id)) st.hits.push([o.id, Math.round(st.t * 10) / 10]); st.hit.add(o.id); st.ev.push({ k: 'crash', o });
    } else if (old <= o.s && st.s > o.s && st.safe <= 0 && !st.near.has(o.id) && Math.abs(dx) < o.r + 0.9 + TUNE.NEAR_GAP) {
      st.near.add(o.id); st.kick = Math.min(TUNE.KICK_MAX, st.kick + 3); addRush(st, TUNE.NEAR); st.ev.push({ k: 'near' });
    }
  }
  if (st.s >= c.len) { st.t -= (st.s - c.len) / st.v; st.done = true; st.ev.push({ k: 'finish' }); }
  if (st.t > 400) st.done = true;
}
