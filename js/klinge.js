// Klingentanz: Spielregeln. Kein DOM, kein Netz.
// Aufgezeichnet werden nur Startzahl und Eingaben, das Replay rechnet den Kampf neu aus. Deshalb gilt hier:
//  - im Ablauf nur + - * / und Math.sqrt (sin, cos, hypot usw. rechnen je nach Handy minimal anders),
//  - Zufall nur über rnd(st),
//  - bei jeder Änderung an Werten oder Regeln RULES hochzählen, sonst laufen alte Replays falsch.
export const RULES = 1;

// Alles zum Abstimmen an einer Stelle. Zeiten in Ticks (60 = 1 Sekunde), Längen in Metern.
export const KL = {
  R: 19,                                    // Radius der Insel
  SPEED: 5.2, HP: 3, HP_MAX: 5, INV: 75,    // Lauftempo, Herzen, Schonzeit nach einem Treffer
  REACH: 2.9, TIP: 0.95,                    // Reichweite, davon die äußeren x Meter sind die Klingenspitze
  ACT: 7, CD: 27, MISS: 11,                 // Dauer des Hiebs, Abstand zwischen Hieben, Strafe beim Danebenschlagen
  TIERS: [6, 15, 28, 45, 70],               // Serie, ab der die nächste Rauschstufe beginnt
  T_SPEED: 0.075, T_SWING: 0.14, T_REACH: 0.13, // Zuwachs je Stufe
  HOLD: 240,                                // so lange hält eine Serie ohne Treffer
  WHIRL: 14, HEART: 25,                     // Serientreffer bis zum Wirbelschlag (je Hieb zählen höchstens 3 Gegner); Serienschritt fürs Herz
  WAVE: 1500, MAX: 100,
};
// hp, Tempo, Radius, Angriffsreichweite, Ausholen, Pause danach, erscheint ab Sekunde, Häufigkeit
export const FOES = {
  draugr: { name: 'Draugr', hp: 1, v: 2.7, r: 0.5, reach: 1.45, wind: 26, rest: 40, from: 0, w: 10 },
  wolf: { name: 'Wolf', hp: 1, v: 4.3, r: 0.5, reach: 4.6, wind: 24, rest: 45, from: 18, w: 5 },
  schild: { name: 'Schildträger', hp: 2, v: 2.4, r: 0.6, reach: 1.6, wind: 30, rest: 45, from: 40, w: 5 },
  bogen: { name: 'Bogenschütze', hp: 1, v: 2.8, r: 0.5, reach: 10, wind: 40, rest: 110, from: 60, w: 3 },
  troll: { name: 'Troll', hp: 9, v: 1.9, r: 1.15, reach: 2.7, wind: 52, rest: 60, from: 85, w: 0.7 },
};
const KINDS = Object.keys(FOES);

const TAU = Math.PI * 2, rd = v => Math.round(v * 1e6) / 1e6;
// 256 Richtungen als feste Tabelle: 0 = rechts, 64 = unten, 128 = links, 192 = oben
export const DIR = Array.from({ length: 256 }, (_, i) => [rd(Math.cos(i / 256 * TAU)), rd(Math.sin(i / 256 * TAU))]);
export const aimOf = (dx, dy) => (Math.round(Math.atan2(dy, dx) / TAU * 256) + 256) % 256;
export const moveOf = (dx, dy) => 1 + (Math.round(Math.atan2(dy, dx) / TAU * 16) + 16) % 16;

function rnd(st) { st.r = (st.r + 0x6d2b79f5) | 0; let t = Math.imul(st.r ^ (st.r >>> 15), 1 | st.r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

export const newFight = seed => ({ n: 0, r: seed | 0, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, hp: KL.HP, inv: 0, cd: 0, act: 0, sw: null, buf: 0, bufT: 0, face: 192, streak: 0, best: 0, hold: 0, charge: 0, whirl: false, heartAt: KL.HEART, heartK: 0, heartN: 20, kills: 0, tips: 0, wave: 0, due: 3, id: 0, E: [], A: [], by: '', done: false, ev: [] });

export const tierOf = streak => { let t = 0; while (t < KL.TIERS.length && streak >= KL.TIERS[t]) t++; return t; };
export const reachOf = st => KL.REACH + tierOf(st.streak) * KL.T_REACH;
export const timeOf = st => st.n / 60;

function spawn(st, kind, a) {
  if (kind === 'bogen' && st.E.filter(e => e.k === 'bogen').length >= 3 + Math.floor(st.n / 3600)) kind = 'draugr'; // sie halten Abstand und würden sich sonst sammeln
  const f = FOES[kind], t = st.n / 60, d = DIR[a & 255], hp = f.hp + (kind === 'troll' ? Math.floor(t / 60) : t > 110 ? Math.floor((t - 20) / 90) : 0);
  const x = d[0] * (KL.R + 1.2), y = d[1] * (KL.R + 1.2);
  st.E.push({ id: ++st.id, k: kind, x, y, px: x, py: y, kx: 0, ky: 0, hp, max: hp, s: 'rise', tm: 34, sh: kind === 'schild', dx: 0, dy: 0, fl: 0, v: 0.9 + rnd(st) * 0.2 });
}
function farSide(st) { let a = 0; for (let i = 0; i < 5; i++) { a = Math.floor(rnd(st) * 256); const dx = DIR[a][0] * KL.R - st.x, dy = DIR[a][1] * KL.R - st.y; if (dx * dx + dy * dy > 81) break; } return a; }
function pick(st) {
  const t = st.n / 60; let sum = 0; const w = KINDS.map(k => { const f = FOES[k], v = t < f.from ? 0 : f.w * (k === 'draugr' ? 1 : Math.min(1.6, 0.5 + (t - f.from) / 70)); sum += v; return v; });
  let q = rnd(st) * sum; for (let i = 0; i < w.length; i++) if ((q -= w[i]) < 0) return KINDS[i]; return KINDS[0];
}

function drop(st, to) { st.streak = to; st.charge = Math.min(st.charge, to); st.heartAt = (Math.floor(to / KL.HEART) + 1) * KL.HEART; }
function gain(st, n, load) {
  const a = tierOf(st.streak); st.streak += n; st.best = Math.max(st.best, st.streak); st.hold = KL.HOLD; const b = tierOf(st.streak); if (b > a) st.ev.push({ k: 'tier', n: b });
  if (load && !st.whirl && (st.charge += n) >= KL.WHIRL) { st.whirl = true; st.charge = 0; st.ev.push({ k: 'ready' }); }
  if (st.streak >= st.heartAt) { st.heartAt += KL.HEART; if (st.kills - st.heartK >= st.heartN && st.hp < KL.HP_MAX) { st.heartK = st.kills; st.heartN += 25; st.hp++; st.ev.push({ k: 'heart' }); } }
}
function hurt(st, by, x, y) {
  if (st.inv > 0 || st.done) return;
  st.hp--; st.inv = KL.INV; st.by = by; drop(st, 0); st.ev.push({ k: 'hurt', x, y });
  for (const e of st.E) { const dx = e.x - st.x, dy = e.y - st.y, d = Math.sqrt(dx * dx + dy * dy) || 1; if (d < 4.5 && e.k !== 'troll') { e.kx = dx / d * 13; e.ky = dy / d * 13; e.s = 'rest'; e.tm = 30; } }
  if (st.hp <= 0) { st.done = true; st.ev.push({ k: 'dead' }); }
}
// Liegt ein Punkt mit Radius r im Hieb? Der normale Hieb deckt ein Drittel des Kreises ab.
function inSwing(st, x, y, r, reach) {
  const dx = x - st.x, dy = y - st.y, d = Math.sqrt(dx * dx + dy * dy); if (d - r > reach) return -1;
  if (!st.sw.whirl && d > r + 0.3) { const f = DIR[st.sw.a], along = dx * f[0] + dy * f[1], side = Math.abs(dy * f[0] - dx * f[1]); if (side * 0.5 - along * 0.8660254 > r * 0.8) return -1; }
  return d;
}

// inp: { move: 0 oder 1–16, swing: -1 oder Richtung 0–255 }
export function fightStep(st, inp) {
  if (st.done) return;
  const dt = 1 / 60, tier = tierOf(st.streak), t = ++st.n / 60; st.px = st.x; st.py = st.y; if (st.inv > 0) st.inv--;

  /* Laufen */
  const m = inp.move ? DIR[(inp.move - 1) * 16] : null, sp = KL.SPEED * (1 + tier * KL.T_SPEED) * (st.act > 0 ? 0.8 : 1);
  st.vx += ((m ? m[0] * sp : 0) - st.vx) * 0.25; st.vy += ((m ? m[1] * sp : 0) - st.vy) * 0.25; st.x += st.vx * dt; st.y += st.vy * dt;
  { const d = Math.sqrt(st.x * st.x + st.y * st.y); if (d > KL.R) { st.x *= KL.R / d; st.y *= KL.R / d; } }
  if (m && st.act <= 0 && st.cd < 8) st.face = (inp.move - 1) * 16;

  /* Schwert. Ein etwas zu früher Klick wird kurz gemerkt. */
  if (inp.swing >= 0) { st.buf = inp.swing; st.bufT = 11; } if (st.cd > 0) st.cd--;
  if (st.bufT > 0) { st.bufT--; if (st.cd <= 0) { st.bufT = 0; st.cd = Math.round(KL.CD / (1 + tier * KL.T_SWING)); st.act = KL.ACT; st.face = st.buf; st.sw = { a: st.buf, whirl: st.whirl, hit: [], n: 0, tip: 0, side: st.sw ? -st.sw.side : 1 }; st.whirl = false; st.ev.push({ k: 'swing', whirl: st.sw.whirl }); } }
  if (st.act > 0) {
    const s = st.sw, reach = KL.REACH + tier * KL.T_REACH + (s.whirl ? 1.3 : 0);
    for (const e of st.E) {
      if (s.hit.includes(e.id)) continue; const r = FOES[e.k].r, d = inSwing(st, e.x, e.y, r, reach); if (d < 0) continue;
      const tip = s.whirl || d - r > reach - KL.TIP, dx = (e.x - st.x) / (d || 1), dy = (e.y - st.y) / (d || 1), push = e.k === 'troll' ? 2 : 9; s.hit.push(e.id); s.n++; if (tip) { s.tip++; st.tips++; }
      let dmg = s.whirl ? 3 : tip ? 2 : 1; const block = e.sh; if (e.sh) { e.sh = false; dmg = tip ? 1 : 0; }
      e.hp -= dmg; e.fl = 8; e.kx = dx * push; e.ky = dy * push; if (e.k !== 'troll') { e.s = 'rest'; e.tm = 16; }
      if (e.hp <= 0) st.kills++; st.ev.push({ k: e.hp <= 0 ? 'kill' : block ? 'block' : 'hit', foe: e.k, x: e.x, y: e.y, dx, dy, tip: tip && !s.whirl }); gain(st, tip ? 2 : 1, !s.whirl && s.n < 4);
    }
    st.E = st.E.filter(e => e.hp > 0);
    st.A = st.A.filter(a => { if (inSwing(st, a.x, a.y, 0.45, reach) < 0) return true; s.n++; st.ev.push({ k: 'parry', x: a.x, y: a.y }); gain(st, 1, !s.whirl && s.n < 4); return false; });
    if (--st.act === 0) { if (!s.n) { st.cd += KL.MISS; drop(st, Math.floor(st.streak / 2)); st.ev.push({ k: 'miss' }); } else if (s.n > 2) st.ev.push({ k: 'multi', n: s.n }); }
  }
  if (st.streak && --st.hold <= 0) { drop(st, tier ? Math.max(0, KL.TIERS[tier - 1] - 1) : 0); st.hold = 90; }

  /* Gegner */
  const quick = 1 + Math.min(t / 380, 1);
  for (const e of st.E) {
    const f = FOES[e.k], dx = st.x - e.x, dy = st.y - e.y, d = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / d, uy = dy / d; e.px = e.x; e.py = e.y; if (e.fl > 0) e.fl--; if (e.tm > 0) e.tm--;
    let v = 0, mx = ux, my = uy;
    if (e.s === 'rise') { const q = Math.sqrt(e.x * e.x + e.y * e.y) || 1; mx = -e.x / q; my = -e.y / q; v = 2.2; if (!e.tm) e.s = 'go'; }
    else if (e.s === 'go') {
      e.dx = ux; e.dy = uy; v = f.v * quick * e.v;
      if (e.k === 'bogen') { if (d < 6) { mx = -ux; my = -uy; v *= 0.8; } else if (d < 9.5) { mx = -uy; my = ux; v *= 0.5; } }
      if (d < f.reach && e.tm <= 0) { e.s = 'wind'; e.tm = Math.round(f.wind / (1 + Math.min(t / 400, 0.8))); st.ev.push({ k: 'wind', foe: e.k }); }
    } else if (e.s === 'wind') {
      if (e.k !== 'troll' && e.tm > 8) { e.dx = ux; e.dy = uy; } if (e.k === 'draugr' || e.k === 'schild') v = 0.8;
      if (!e.tm) {
        e.s = 'rest'; e.tm = f.rest;
        if (e.k === 'wolf') { e.s = 'leap'; e.tm = 24; st.ev.push({ k: 'leap' }); }
        else if (e.k === 'bogen') { st.A.push({ x: e.x + e.dx, y: e.y + e.dy, px: e.x, py: e.y, vx: e.dx * 11, vy: e.dy * 11, tm: 170 }); st.ev.push({ k: 'shot' }); }
        else if (e.k === 'troll') { const cx = e.x + e.dx * 1.9 - st.x, cy = e.y + e.dy * 1.9 - st.y; st.ev.push({ k: 'slam', x: e.x + e.dx * 1.9, y: e.y + e.dy * 1.9 }); if (cx * cx + cy * cy < 7.3) hurt(st, f.name, e.x, e.y); }
        else if (d < f.reach + 0.2) hurt(st, f.name, e.x, e.y);
      }
    } else if (e.s === 'leap') { mx = e.dx; my = e.dy; v = 12.5; if (d < 1.05) { hurt(st, f.name, e.x, e.y); if (e.s === 'leap') e.tm = 0; } if (!e.tm && e.s === 'leap') { e.s = 'rest'; e.tm = f.rest; } }
    else if (!e.tm) e.s = 'go';
    e.x += (mx * v + e.kx) * dt; e.y += (my * v + e.ky) * dt; e.kx *= 0.86; e.ky *= 0.86;
  }
  for (let i = 0; i < st.E.length; i++) { // nicht ineinander stehen
    const a = st.E[i], ra = FOES[a.k].r; for (let j = i + 1; j < st.E.length; j++) { const b = st.E[j], rr = ra + FOES[b.k].r, dx = b.x - a.x, dy = b.y - a.y, q = dx * dx + dy * dy; if (q < rr * rr && q > 1e-6) { const d = Math.sqrt(q), p = (rr - d) / d * 0.25, wa = a.k === 'troll' ? 0.2 : 1, wb = b.k === 'troll' ? 0.2 : 1; a.x -= dx * p * wa; a.y -= dy * p * wa; b.x += dx * p * wb; b.y += dy * p * wb; } }
    const q = a.x * a.x + a.y * a.y, L = KL.R + 1.5; if (q > L * L) { const d = L / Math.sqrt(q); a.x *= d; a.y *= d; }
  }
  st.A = st.A.filter(a => { a.px = a.x; a.py = a.y; a.x += a.vx * dt; a.y += a.vy * dt; const dx = a.x - st.x, dy = a.y - st.y; if (dx * dx + dy * dy < 0.36) { hurt(st, FOES.bogen.name, a.x, a.y); return false; } return --a.tm > 0; });

  /* Nachschub: stetig mehr, dazu alle 25 Sekunden eine Welle aus einer Richtung */
  st.due += (0.75 + t * 0.0155 + t * t * 0.00004) * dt;
  while (st.due >= 1) { st.due -= 1; if (st.E.length < KL.MAX) spawn(st, pick(st), farSide(st)); }
  if (st.n % KL.WAVE === 0) { st.wave++; st.ev.push({ k: 'wave', n: st.wave }); const a = farSide(st); for (let i = 0; i < 3 + st.wave * 2 && st.E.length < KL.MAX; i++) spawn(st, pick(st), a + Math.floor(rnd(st) * 44) - 22 + 256); if (st.wave % 4 === 0) spawn(st, 'troll', a); }
}

/* ---------- Aufzeichnung: Paare aus „Ticks seit dem letzten Eintrag“ und Eingabe (0–16 Laufen, ab 100 Hieb) ---------- */
export class FightRec {
  constructor() { this.a = []; this.last = 0; this.move = 0; }
  tick(n, inp) { if (inp.move !== this.move) { this.a.push(n - this.last, (this.move = inp.move)); this.last = n; } if (inp.swing >= 0) { this.a.push(n - this.last, 100 + inp.swing); this.last = n; } }
  toString() { return this.a.join(',') || '0,0'; }
}
// Spielt eine Aufzeichnung ab. Zwischenstände alle 5 Sekunden machen auch Zurückspulen schnell.
export class FightTape {
  constructor(seed, str) { let n = 0; this.a = []; const q = str.split(',').map(Number); for (let i = 0; i + 1 < q.length; i += 2) this.a.push([(n += q[i]), q[i + 1]]); this.st = newFight(seed); this.i = 0; this.inp = { move: 0, swing: -1 }; this.snaps = []; }
  step() {
    const st = this.st; if (st.n % 300 === 0 && !this.snaps[st.n / 300]) { st.ev.length = 0; this.snaps[st.n / 300] = structuredClone([st, this.i, this.inp.move]); }
    this.inp.swing = -1; while (this.i < this.a.length && this.a[this.i][0] <= st.n) { const c = this.a[this.i++][1]; if (c >= 100) this.inp.swing = c - 100; else this.inp.move = c; }
    fightStep(st, this.inp);
  }
  seek(t) {
    const n = Math.max(0, Math.round(t * 60)); let k = Math.min(Math.floor(n / 300), this.snaps.length - 1);
    if (k >= 0 && (n < this.st.n || k * 300 > this.st.n)) { const [s, i, m] = structuredClone(this.snaps[k]); this.st = s; this.i = i; this.inp.move = m; }
    while (this.st.n < n && !this.st.done) this.step(); this.st.ev.length = 0;
  }
}

/* ---------- Computerspieler (Hintergrund der Startseite, Demo, Testen) ---------- */
export function botInput(st, skill, r = Math.random) {
  let near = null, nd = 1e9, fx = -st.x * 0.012 * KL.R / 4, fy = -st.y * 0.012 * KL.R / 4; const reach = reachOf(st);
  for (const e of st.E) { const dx = e.x - st.x, dy = e.y - st.y, d = Math.sqrt(dx * dx + dy * dy) || 1, q = d - FOES[e.k].r, danger = e.s === 'wind' || e.s === 'leap' ? 2.4 : 1; if (q < nd) { nd = q; near = e; } const w = danger * Math.max(0, (e.k === 'troll' ? 4.4 : 3.2) - q); fx -= dx / d * w; fy -= dy / d * w; }
  for (const a of st.A) { const dx = a.x - st.x, dy = a.y - st.y, d = Math.sqrt(dx * dx + dy * dy) || 1; if (d < nd && d < 3) { nd = d; near = a; } }
  if (near && nd > reach) { const d = Math.max(nd, 1); fx += (near.x - st.x) / d * 0.8; fy += (near.y - st.y) / d * 0.8; }
  const hit = near && nd < reach - 0.15 && st.cd <= 0 && r() < 0.1 + skill * 0.6; if (r() > 0.25) return { move: st.botM || 0, swing: hit ? aimOf(near.x - st.x, near.y - st.y) : -1 };
  st.botM = fx * fx + fy * fy > 0.12 ? moveOf(fx, fy) : 0; return { move: st.botM, swing: hit ? aimOf(near.x - st.x, near.y - st.y) : -1 };
}
export function botFight(seed, skill, r) { const st = newFight(seed), rec = new FightRec(); while (!st.done && st.n < 36000) { const i = botInput(st, skill, r); rec.tick(st.n, i); fightStep(st, i); st.ev.length = 0; } return { st, track: rec.toString() }; }
