// Koop im Runengrab: Der Gastgeber rechnet, der Gast bekommt etwa 20-mal je Sekunde den Stand rund um seinen Helden.
// Kein DOM. Was vom anderen Gerät kommt, wird hier geprüft und in die Form gebracht, die Anzeige und Karte erwarten.
import * as G from './grab.js';
import * as D from './grabdata.js';

export const VERSION = 2, HOST = 0, GUEST = 1, SEND = 0.05; // VERSION hochzählen, wenn sich Nachrichten oder Regeln ändern
const r2 = v => Math.round(v * 100) / 100, lerp = (a, b, u) => a + (b - a) * u, num = v => (Number.isFinite(+v) ? +v : 0), FAR = 32;

/* ---------- Spieler ---------- */
const KEEP = ['v', 'lv', 'xp', 'tp', 'eq', 'kills', 'deaths', 'max', 'twin', 'runs'], PROG = ['lv', 'xp', 'kills', 'deaths', 'max', 'twin', 'runs'];
export const strip = S => Object.fromEntries(KEEP.map(k => [k, S[k]])); // Beutel und Eisen gehen den anderen nichts an
export const cleanPlayer = p => ({ name: String(p?.name ?? 'Gast').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Gast', color: /^#[0-9a-f]{6}$/i.test(p?.color) ? p.color : '#f0ece0', emblem: String(p?.emblem ?? '⚓').slice(0, 4) });
const cleanItems = (S, list) => D.sane({ ...strip(S), bag: list })?.bag || [];

/* ---------- Dungeon, einmal zum Start ---------- */
export const packWorld = st => ({ depth: st.depth, W: st.W, H: st.H, map: Array.from(st.map).join(''), gates: st.gates, rooms: st.rooms.map(r => ({ i: r.i, x: r.x, y: r.y, hw: r.hw, hh: r.hh, type: r.type, from: r.from, shrine: r.shrine })), runes: st.runes.map(({ i, tiles, pads }) => ({ i, tiles, pads })), C: st.C.map(c => [c.x, c.y]), shrine: st.shrine && [st.shrine.x, st.shrine.y] });
export function makeWorld(w, S, mate) {
  const depth = Math.round(num(w.depth)) || 1, st = { twin: depth < 0, runes: w.runes.map(q => ({ ...q, p: 0, open: false, on: [false, false], clear: false })), rev: depth < 0 ? 3 : Infinity, mark: -1, depth, base: D.depthLevel(depth), theme: D.themeOf(depth), W: w.W, H: w.H, map: Uint8Array.from(w.map, Number), gates: w.gates, rooms: w.rooms, t: 0, E: [], A: [], Z: [], G: [], L: [], C: w.C.map(([x, y]) => ({ x, y, open: false })), seen: new Set([0]), kills: 0, boss: null, done: '', by: '', portal: null, locked: false, wait: -1, shrine: w.shrine && { x: w.shrine[0], y: w.shrine[1], used: false } };
  if (st.map.length !== st.W * st.H) throw new Error('Karte unvollständig'); return G.seats(st, [mate, S].map((s, i) => { const P = D.calc(s); return G.seat(s, P, G.heroAt(w.rooms[0].x + i * 2 - 1, w.rooms[0].y, P)); }), GUEST);
}

/* ---------- Laufender Stand ---------- */
const HERO = ['x', 'y', 'vx', 'vy', 'hp', 'max', 'face', 'roll', 'rx', 'ry', 'whirl', 'wall', 'slow', 'fast', 'shield', 's1', 's2', 'rcd', 'pcd', 'cd', 'pots', 'hurtT', 'res'];
const packHero = ({ h, wolf }) => ({ n: HERO.map(k => r2(h[k] || 0)), sw: h.sw && [r2(h.sw.a), r2(h.sw.t), r2(h.sw.T), h.sw.side, h.sw.big ? 1 : 0, r2(h.sw.reach)], d: h.dash && [r2(h.dash.x), r2(h.dash.y)], o: h.down ? 1 : 0, w: wolf && [r2(wolf.x), r2(wolf.y), r2(wolf.a), wolf.bite > 0 ? 1 : 0] });
export function packState(st, ack) {
  const { h } = st.U[GUEST], S = st.U[GUEST].S, q = st.U[GUEST], near = o => Math.abs(o.x - h.x) < FAR && Math.abs(o.y - h.y) < FAR, b = st.boss;
  return {
    a: ack, t: r2(st.t), k: st.kills, l: st.locked ? 1 : 0, s: [...st.seen], p: st.portal && [st.portal.x, st.portal.y], q: st.shrine?.used ? 1 : 0, c: st.C.map(c => (c.open ? 1 : 0)), w: st.wait ?? -1, b: b && b.hp > 0 ? b.id : 0, U: st.U.map(packHero), T: st.twin ? [st.rev, st.mark, st.runes.map(q => [r2(q.p), (q.open ? 1 : 0) | (q.on[0] ? 2 : 0) | (q.on[1] ? 4 : 0) | (q.clear ? 8 : 0)])] : 0, S: PROG.map(k => S[k]), i: [q.iron, q.dust, q.xp],
    E: st.E.filter(e => e.hp > 0 && (e === b || near(e))).map(e => [e.id, e.k, r2(e.x), r2(e.y), Math.ceil(e.hp), Math.ceil(e.max), e.s, r2(e.tm), r2(e.tw), r2(e.dx), r2(e.dy), (e.fl > 0 ? 1 : 0) | (e.stun > 0 ? 2 : 0) | (e.ice ? 4 : 0) | (e.slow > 0 ? 8 : 0) | (e.burn > 0 ? 16 : 0) | (e.elite ? 32 : 0), e.col, e.bond]),
    A: st.A.filter(near).map(a => [a.id, r2(a.x), r2(a.y), r2(a.vx), r2(a.vy), a.kind, r2(a.r), a.mine ? 1 : 0]), Z: st.Z.filter(near).map(z => [r2(z.x), r2(z.y), z.s, r2(z.a || 0), r2(z.r || 0), r2(z.r0 || 0), r2(z.w || 0), r2(z.len || 0), r2(z.t), r2(z.T), z.mine ? 1 : 0, z.col || '', z.slow ? 1 : 0]),
    G: st.G.filter(near).map(g => [r2(g.x), r2(g.y), r2(g.r), r2(g.t), g.kind, g.mine ? 1 : 0]), L: st.L.filter(l => l.u === GUEST && near(l)).map(l => [l.id, r2(l.x), r2(l.y), r2(l.t), l.item ? l.item.r : l.orb ? -1 : l.dust ? -2 : -3]),
  };
}
// Ereignisse für Effekte und Töne. Schaden, Hiebe und Beute des Gastgebers braucht der Gast nicht.
const MINE = new Set(['dmg', 'swing', 'loot', 'drop', 'immun']);
export const packEvents = (st, ev) => ev.filter(e => e.u === GUEST || !MINE.has(e.k)).map(e => (e.k === 'zone' ? { k: 'zone', u: e.u, z: { s: e.z.s, x: r2(e.z.x), y: r2(e.z.y), r: e.z.r, by: { k: e.z.by.k } } } : e.k === 'boss' ? { ...e, won: st.U[GUEST].won } : e));
export const packEnd = (st, done) => { const q = st.U[GUEST]; return { t: 'end', done, won: q.won, by: st.by || '', S: PROG.map(k => q.S[k]), i: [q.iron, q.dust, q.xp], L: st.L.filter(l => l.u === GUEST).map(({ item, iron, dust }) => ({ item, iron, dust })), kills: st.kills, T: r2(st.t) }; };

/* ---------- Eingaben des Gastes ---------- */
export const packInput = (n, i) => [n, r2(i.mx), r2(i.my), i.aim == null ? null : r2(i.aim), i.dist == null ? null : r2(i.dist), (i.atk ? 1 : 0) | (i.roll ? 2 : 0) | (i.s1 ? 4 : 0) | (i.s2 ? 8 : 0) | (i.pot ? 16 : 0)];
const IDLE = { mx: 0, my: 0, aim: null, atk: false, roll: false, s1: false, s2: false, pot: false };
export class Remote { // beim Gastgeber: die zuletzt gehörte Eingabe
  constructor() { this.n = 0; this.age = 0; this.inp = IDLE; }
  take(m) { if (!Array.isArray(m) || !(m[0] > this.n)) return; const f = num(m[5]), one = v => Math.max(-1, Math.min(1, num(v))); this.n = m[0]; this.age = 0; this.inp = { mx: one(m[1]), my: one(m[2]), aim: m[3] == null ? null : num(m[3]), dist: m[4] == null ? undefined : num(m[4]), atk: !!(f & 1), roll: !!(f & 2), s1: !!(f & 4), s2: !!(f & 8), pot: !!(f & 16) }; }
  next() { this.age++; return this.age > 30 ? IDLE : this.inp; } // eine halbe Sekunde nichts gehört: stehen bleiben
  get ack() { return this.n + this.age; }
}

/* ---------- Welt beim Gast ---------- */
// Alles gleitet vom vorigen zum neuesten Stand. Der eigene Held läuft sofort los und wird danach sanft auf den Stand des Gastgebers gezogen.
export class Guest {
  constructor(w, S, mate) { this.st = makeWorld(w, S, mate); this.age = 0; this.gap = SEND; this.n = 0; this.from = 0; this.hist = []; this.ox = this.oy = 0; this.time = -1; const { x, y, face } = this.st.h; this.me = { x, y, px: x, py: y, vx: 0, vy: 0, face }; this.srv = { x, y, px: x, py: y }; this.lv = S.lv; }
  get alpha() { return Math.min(1, this.age / this.gap); }
  get ride() { const h = this.st.h; return h.roll > 0 || !!h.dash || h.down; } // hier gibt der Gastgeber die Bewegung vor
  tick(inp) { // ein Rechenschritt des eigenen Helden
    const h = this.st.h, me = this.me; this.n++; if (!this.ride) { for (const k of ['sw', 'wall', 'slow', 'fast', 'cd', 'whirl']) me[k] = h[k]; const q = Math.max(1, Math.hypot(inp.mx, inp.my)); me.px = me.x; me.py = me.y; G.walkHero(this.st, me, this.st.P, inp.mx / q, inp.my / q); }
    this.hist[this.n % 256] = [this.n, me.x - this.ox, me.y - this.oy];
  }
  frame(dt, u) { // u: Anteil des angefangenen Rechenschritts
    const { st, me, srv } = this, h = st.h; this.age += dt; for (const z of st.Z) z.t = Math.max(0, z.t - dt); for (const l of st.L) l.t += dt; for (const g of st.G) g.t -= dt; for (const q of st.U) if (q.h.sw && (q.h.sw.t += dt) > q.h.sw.T) q.h.sw = null;
    if (this.ride) { me.x = me.px = lerp(srv.px, srv.x, this.alpha); me.y = me.py = lerp(srv.py, srv.y, this.alpha); me.face = h.face; this.from = this.n; } else if (h.sw) me.face = h.sw.a;
    h.x = h.px = lerp(me.px, me.x, u); h.y = h.py = lerp(me.py, me.y, u); if (!this.ride) { h.vx = me.vx; h.vy = me.vy; h.face = me.face; }
  }
  take(m) {
    if (!(m.t >= this.time)) return; const st = this.st, u = this.alpha; this.time = m.t; this.gap = Math.max(0.03, Math.min(0.15, lerp(this.gap, this.age, 0.15))); this.age = 0;
    const slide = (o, x, y) => { if (Math.hypot(x - o.x, y - o.y) > 5) { o.px = x; o.py = y; } else { o.px = lerp(o.px, o.x, u); o.py = lerp(o.py, o.y, u); } o.x = x; o.y = y; };
    st.t = m.t; st.kills = m.k; st.seen = new Set(m.s); st.portal = m.p && { x: m.p[0], y: m.p[1] }; if (st.shrine) st.shrine.used = !!m.q; m.c.forEach((v, i) => { if (st.C[i]) st.C[i].open = !!v; }); st.wait = m.w; if (st.locked !== !!m.l) { st.locked = !!m.l; for (const g of st.gates) st.map[g] = st.locked ? 3 : 1; }
    if (m.T && st.twin) { [st.rev, st.mark] = m.T; m.T[2].forEach(([p, f], i) => { const q = st.runes[i]; if (!q) return; q.p = p; q.on = [!!(f & 2), !!(f & 4)]; q.clear = !!(f & 8); if (f & 1 && !q.open) { q.open = true; for (const t of q.tiles) st.map[t] = 1; } }); }
    m.U.forEach((q, i) => {
      const U = st.U[i], h = U.h, own = i === GUEST, at = own ? this.srv : h, v = Object.fromEntries(HERO.map((k, j) => [k, q.n[j]])); slide(at, v.x, v.y); delete v.x; delete v.y; if (own && !this.ride) { delete v.vx; delete v.vy; delete v.face; }
      const t = h.sw?.t; Object.assign(h, v); h.sw = q.sw && { a: q.sw[0], t: t != null && Math.abs(t - q.sw[1]) < 0.12 ? t : q.sw[1], T: q.sw[2], side: q.sw[3], big: !!q.sw[4], reach: q.sw[5] }; h.dash = q.d && { x: q.d[0], y: q.d[1] }; h.down = !!q.o;
      if (q.w) { U.wolf ||= { x: q.w[0], y: q.w[1], px: q.w[0], py: q.w[1] }; slide(U.wolf, q.w[0], q.w[1]); U.wolf.a = q.w[2]; U.wolf.bite = q.w[3]; } else U.wolf = null;
    });
    this.progress(m.S, m.i); const old = new Map(st.E.map(e => [e.id, e])), shots = new Map(st.A.map(a => [a.id, a]));
    st.E = m.E.filter(e => D.FOES[e[1]]).map(([id, k, x, y, hp, max, s, tm, tw, dx, dy, f, col, bond]) => { const e = old.get(id) || { id, k, x, y, px: x, py: y }; slide(e, x, y); return Object.assign(e, { hp, max, s, tm, tw, dx, dy, fl: f & 1, stun: f & 2, ice: f & 4, slow: f & 8, burn: f & 16, elite: !!(f & 32), col, bond }); }); st.boss = st.E.find(e => e.id === m.b) || null;
    st.A = m.A.map(([id, x, y, vx, vy, kind, r, mine]) => { const a = shots.get(id) || { id, x, y, px: x - vx * this.gap, py: y - vy * this.gap }; slide(a, x, y); return Object.assign(a, { vx, vy, kind, r, mine: !!mine }); });
    st.Z = m.Z.map(([x, y, s, a, r, r0, w, len, t, T, mine, col, slow]) => ({ x, y, s, a, r, r0, w, len, t, T, mine: !!mine, col, slow })); st.G = m.G.map(([x, y, r, t, kind, mine]) => ({ x, y, r, t, kind, mine: !!mine }));
    st.L = m.L.map(([id, x, y, t, r]) => ({ id, x, y, t, u: GUEST, ...(r >= 0 ? { item: { r: Math.min(4, r) } } : r === -1 ? { orb: 1 } : r === -2 ? { dust: 1 } : { iron: 1 }) }));
    this.settle(m.a);
  }
  // Wo waren wir, als der Gastgeber diesen Stand gerechnet hat? Den Unterschied nach und nach ausgleichen.
  settle(ack) {
    const q = this.hist[ack % 256], { me, srv } = this; if (this.ride || !q || q[0] !== ack || ack <= this.from) return; const ex = srv.x - q[1] - this.ox, ey = srv.y - q[2] - this.oy, k = Math.hypot(ex, ey) > 2.5 ? 1 : 0.2;
    me.x += ex * k; me.y += ey * k; me.px += ex * k; me.py += ey * k; this.ox += ex * k; this.oy += ey * k;
  }
  progress(p, i) { const st = this.st, S = st.S; PROG.forEach((k, j) => { S[k] = num(p[j]); }); [st.iron, st.dust, st.xp] = i.map(num); if (S.lv !== this.lv) { this.lv = S.lv; st.P = D.calc(S); } }
  // Ereignisse prüfen: Gegenstände landen im Spielstand, deshalb nur gültige durchlassen
  events(list) { const st = this.st; for (const e of list) { if (e.k === 'loot' && e.item) { [e.item] = cleanItems(st.S, [e.item]); if (!e.item) continue; st.found.push(e.item); } if (e.k === 'boss') st.won = e.won; if (e.k === 'zone' && !D.FOES[e.z?.by?.k]) continue; if (e.k === 'kill' && !D.FOES[e.foe]) continue; st.ev.push(e); } }
  end(m) { const st = this.st; this.progress(m.S, m.i); st.kills = num(m.kills); st.t = num(m.T); st.won = m.won === 'neu' || m.won === 'ja' ? m.won : ''; st.by = String(m.by).slice(0, 40); st.L = []; for (const l of m.L) { const [item] = l.item ? cleanItems(st.S, [l.item]) : []; st.L.push({ u: GUEST, item, iron: num(l.iron), dust: num(l.dust) }); } st.done = m.done === 'tot' ? 'tot' : 'raus'; }
}
