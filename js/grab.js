// Runengrab: Dungeon-Generator, Kampf, Gegner, Computerspieler. Kein DOM, kein Netz. Werte stehen in grabdata.js.
import * as D from './grabdata.js';
const { FOES, RUNES } = D, R = Math.random, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = a => a[Math.floor(R() * a.length)];
export const DT = 1 / 60, TILE = 2;
const WALL = 0, FLOOR = 1, PILLAR = 2, GATE = 3, CELL = 15;
const turn = (a, b) => { const d = a - b; return Math.abs(d - Math.round(d / TAU) * TAU); };

/* ---------- Dungeon ---------- */
// Räume liegen auf einem groben Raster, der Weg führt vom Eingang zum Boss, dazu ein bis zwei Seitenräume mit Truhe.
function layout(depth) {
  const main = depth < 0 ? 7 : 6 + Math.min(3, Math.floor(depth / 3)), dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (;;) {
    const cells = [[0, 0]], has = (x, y) => cells.some(c => c[0] === x && c[1] === y); let ok = true;
    for (let i = 1; i <= main; i++) { const [x, y] = cells[i - 1], o = dirs.filter(d => !has(x + d[0], y + d[1])); if (!o.length) { ok = false; break; } const d = pick(o); cells.push([x + d[0], y + d[1]]); }
    if (!ok) continue; const rooms = cells.map(([cx, cy], i) => ({ i, cx, cy, from: i - 1, type: i === 0 ? 'start' : i === main ? 'boss' : 'kampf', step: i / main }));
    let side = 0; for (let i = 1; i < main && side < 2; i++) for (const d of dirs) { const x = cells[i][0] + d[0], y = cells[i][1] + d[1]; if (side < 2 && !has(x, y) && R() < 0.4) { cells.push([x, y]); rooms.push({ i: rooms.length, cx: x, cy: y, from: i, type: 'schatz', step: i / main }); side++; break; } }
    if (!side) continue; rooms[Math.ceil(main / 2)].shrine = true; if (depth < 0) for (const i of [2, 5]) rooms[i].rune = true; return rooms;
  }
}
function carve(rooms) {
  const x0 = Math.min(...rooms.map(r => r.cx)), y0 = Math.min(...rooms.map(r => r.cy)), W = (Math.max(...rooms.map(r => r.cx)) - x0 + 1) * CELL + 2, H = (Math.max(...rooms.map(r => r.cy)) - y0 + 1) * CELL + 2, map = new Uint8Array(W * H);
  const set = (x, y, v) => { map[y * W + x] = v; };
  for (const r of rooms) {
    r.tx = (r.cx - x0) * CELL + 8; r.ty = (r.cy - y0) * CELL + 8; const big = r.type === 'boss'; let hw = big ? 6 : r.type === 'start' ? 3 : r.type === 'schatz' ? 3 : 3 + Math.floor(R() * 3), hh = big ? 6 : r.type === 'start' ? 3 : r.type === 'schatz' ? 3 : 3 + Math.floor(R() * 3); r.hw = r.rune ? 5 : hw; r.hh = r.rune ? 5 : hh; if (r.rune) { hw = hh = 5; } const cut = big ? 2 : Math.floor(R() * 3);
    for (let y = -hh; y < hh; y++) for (let x = -hw; x < hw; x++) { const ex = Math.min(x + hw, hw - 1 - x), ey = Math.min(y + hh, hh - 1 - y); if (ex + ey >= cut) set(r.tx + x, r.ty + y, FLOOR); }
    r.x = r.tx * TILE; r.y = r.ty * TILE;
  }
  const gates = [];
  for (const r of rooms) if (r.from >= 0) {
    const p = rooms[r.from], dx = Math.sign(r.tx - p.tx), dy = Math.sign(r.ty - p.ty), n = CELL;
    for (let k = 0; k <= n; k++) for (const s of [-1, 0]) { const x = p.tx + dx * k + (dx ? (dx < 0 ? -1 : 0) : s), y = p.ty + dy * k + (dy ? (dy < 0 ? -1 : 0) : s); if (map[y * W + x] !== FLOOR) set(x, y, FLOOR); }
    if (r.type === 'boss') { const k = n - (dx ? r.hw : r.hh) - 1; for (const s of [-1, 0]) gates.push((p.ty + dy * k + (dy ? (dy < 0 ? -1 : 0) : s)) * W + p.tx + dx * k + (dx ? (dx < 0 ? -1 : 0) : s)); }
  }
  // Zwillingsgrab: Ein Runentor versperrt den Weg aus dem Raum, bis beide auf ihrer Rune standen
  const runes = rooms.filter(r => r.rune).map(r => { const n = rooms[r.i + 1], dx = Math.sign(n.tx - r.tx), dy = Math.sign(n.ty - r.ty), k = dx ? r.hw : r.hh, tiles = [-1, 0].map(s => (r.ty + dy * k + (dy ? (dy < 0 ? -1 : 0) : s)) * W + r.tx + dx * k + (dx ? (dx < 0 ? -1 : 0) : s)); for (const t of tiles) map[t] = GATE; return { i: r.i, tiles, pads: [[r.x - 5.2, r.y], [r.x + 5.2, r.y]], p: 0, open: false, on: [false, false], clear: false, wave: 0 }; });
  for (const r of rooms) if (r.type === 'kampf' && !r.rune && r.hw > 3 && r.hh > 3) { const q = Math.floor(R() * 4), a = r.hw - 2, b = r.hh - 2; const P = q === 0 ? [] : q === 1 ? [[-a, -b], [a - 1, -b], [-a, b - 1], [a - 1, b - 1]] : q === 2 ? [[-a, -b], [a - 1, b - 1]] : [[-a, b - 1], [a - 1, -b]]; for (const [x, y] of P) set(r.tx + x, r.ty + y, PILLAR); }
  return { map, W, H, gates, runes };
}

/* ---------- Plätze: ein oder zwei Spieler ---------- */
// Alles, was einem Spieler gehört, liegt in st.U[Platz]. st.h, st.P, st.S usw. zeigen immer auf den Platz st.u, der gerade dran ist.
// Deshalb gilt: vor allem, was einen bestimmten Helden betrifft, use(st, Platz) aufrufen. st.home ist der Held an diesem Gerät.
const SEAT = ['h', 'P', 'S', 'wolf', 'found', 'iron', 'dust', 'xp', 'ups', 'won', 'bot', 'field'];
export const MATE_HP = 2.2, REVIVE = 2.5; // Leben der Gegner mit zwei gleich starken Helden; Sekunden, bis ein Gefallener wieder steht
// Ist einer viel schwächer, halten die Gegner weniger mehr aus, sonst müsste der Stärkere fast alles allein ausgleichen
const force = P => P.dmg * (1 + P.crit * (P.critD - 1)) * (1 + P.as);
const tough = U => { if (U.length < 2) return 1; const [a, b] = U.map(q => force(q.P)); return 1 + (MATE_HP - 1) * (Math.min(a, b) / Math.max(a, b)) ** 2; };
export const seat = (S, P, h) => ({ h, P, S, wolf: null, found: [], iron: 0, dust: 0, xp: 0, ups: 0, won: '', bot: null, field: null });
export function seats(st, U, home = 0) {
  st.U = U; st.u = st.home = home; for (const k of SEAT) Object.defineProperty(st, k, { get() { return this.U[this.u][k]; }, set(v) { this.U[this.u][k] = v; } });
  const ev = (st.ev = []); ev.push = function (...e) { for (const x of e) x.u ??= st.u; return Array.prototype.push.apply(this, e); }; return st; // jedes Ereignis merkt sich seinen Helden
}
export const use = (st, u) => { st.u = u; return st; };
// Für jeden stehenden Helden (all: auch Gefallene), danach ist wieder der vorige Platz dran
function each(st, fn, all) { const was = st.u; for (let i = 0; i < st.U.length; i++) { if (!all && st.U[i].h.down) continue; st.u = i; fn(st.U[i].h, i); } st.u = was; }
// Auf wen hat es ein Gegner abgesehen? Beim Ausholen bleibt er beim Ziel, sonst wechselt er zum deutlich Näheren.
function quarry(st, e) {
  if (st.U.length < 2) return 0; const hunt = FOES[e.k]?.hunt; if (hunt && st.mark >= 0) { const i = hunt === 1 ? st.mark : 1 - st.mark; return st.U[i].h.down ? 1 - i : i; }
  const free = e.s === 'sleep' || e.s === 'go' || e.s === 'rest'; let b = st.U[e.tg]?.h.down === false ? e.tg : -1, bd = b < 0 ? 1e9 : Math.hypot(st.U[b].h.x - e.x, st.U[b].h.y - e.y) * 0.7; if (b >= 0 && !free) return b;
  st.U.forEach(({ h }, i) => { if (h.down || i === b) return; const d = Math.hypot(h.x - e.x, h.y - e.y); if (d < bd) { bd = d; b = i; } }); return (e.tg = Math.max(0, b));
}
// Der zweite Spieler ist weg: Seine Sachen verschwinden, die Gegner werden wieder schwächer, ein Gefallener steht auf
export function leave(st) { if (st.U.length < 2 || st.done) return; st.U.length = 1; st.u = 0; for (const k of ['A', 'Z', 'G', 'L']) st[k] = st[k].filter(o => !o.u); for (const e of st.E) { e.tg = e.bu = 0; e.hp /= st.tough; e.max /= st.tough; } st.tough = 1; if (st.twin) { st.lone = st.boss.s === 'sleep'; st.E = st.E.filter(e => !e.bro); st.bro = null; st.mark = -1; for (const e of st.E) { e.col = -1; e.bond = 0; } for (const q of st.runes) unlock(st, q, true); } if (st.h.down) rise(st); }
function rise(st) { const h = st.h; h.down = false; h.res = 0; h.hp = h.max * 0.4; h.inv = 1.6; st.ev.push({ k: 'revive', mate: 1 }); }

export const heroAt = (x, y, P) => ({ down: false, res: 0, x, y, px: x, py: y, vx: 0, vy: 0, hp: P.hp, max: P.hp, face: -Math.PI / 2, cd: 0, combo: 0, n: 0, sw: null, roll: 0, rcd: 0, rx: 0, ry: 0, s1: 0, s2: 0, inv: 0, dash: null, whirl: 0, wtick: 0, wall: 0, slow: 0, fast: 0, shield: 0, scd: 0, rage: 0, rageT: 0, pots: 3, pcd: 0, hurtT: 0, trotz: !!P.trotz, phoenix: P.ab.phoenix || 0 });

// mate: Spielstand des zweiten Helden, wenn zu zweit gespielt wird
export function newRun(S, depth, mate) {
  const tier = D.tierOf(depth), theme = D.themeOf(depth), base = D.depthLevel(depth), rooms = layout(depth), { map, W, H, gates, runes } = carve(rooms), st = { twin: depth < 0, runes, rev: depth < 0 ? 3 : Infinity, mark: -1, markT: 0, bro: null, depth, base, theme, rooms, map, W, H, gates, t: 0, id: 0, E: [], A: [], Z: [], G: [], L: [], C: [], seen: new Set([0]), kills: 0, boss: null, done: '', portal: null, shrine: null, ft: 0 };
  seats(st, (mate ? [S, mate] : [S]).map((s, i) => { const P = D.calc(s); return seat(s, P, heroAt(rooms[0].x + (mate ? i * 2 - 1 : 0), rooms[0].y, P)); })); st.tough = tough(st.U);
  for (const r of rooms) {
    if (r.type === 'start') continue; const lv = base + Math.round(r.step * 2);
    if (r.type === 'boss') { st.boss = spawn(st, theme.boss, r.x, r.y - 3, base + 3, r); continue; }
    if (r.shrine) st.shrine = { x: r.x, y: r.y, used: false };
    if (r.type === 'schatz') st.C.push({ x: r.x, y: r.y - 1, open: false, lv: lv + 1 });
    let left = (r.type === 'schatz' ? 5 : 6 + r.step * 4) + Math.min(5, tier * 0.4) + (st.twin ? 2 : 0); const kinds = Object.entries(theme.foes).filter(([k]) => FOES[k].cost <= 1.6 || r.step > 0.35 || tier > 6);
    const at = () => { for (let i = 0; i < 30; i++) { const x = r.x + (R() * 2 - 1) * (r.hw * 2 - 1.4), y = r.y + (R() * 2 - 1) * (r.hh * 2 - 1.4); if (!box(st, x, y, 0.9) && Math.hypot(x - st.h.x, y - st.h.y) > 9) return [x, y]; } return [r.x, r.y]; };
    // Seelenband: zwei Elitegegner, die nur gemeinsam sterben. Im hinteren Raum trägt jeder dazu eine Farbe.
    if (st.twin && (r.i === 3 || r.i === 6) && r.type === 'kampf') { const k = roll(kinds.filter(([k]) => FOES[k].cost >= 1)), a = spawn(st, k, r.x - 2, r.y, lv + 1, r), b = spawn(st, k, r.x + 2, r.y, lv + 1, r); a.bond = b.id; b.bond = a.id; for (const [i, e] of [a, b].entries()) { makeElite(e, [pick(['rasend', 'brand', 'eis'])], 2.3); if (r.i === 6) e.col = i; } left -= 3; }
    else if (r.type === 'schatz' || R() < 0.3 + r.step * 0.25) { const k = roll(kinds.filter(([k]) => FOES[k].cost >= 1)), e = spawn(st, k, ...at(), lv + 1, r), n = tier > 6 ? 2 : 1, a = Object.keys(D.AFFIXES).sort(() => R() - 0.5).slice(0, n); makeElite(e, a); left -= 2; }
    while (left > 0) { const k = roll(kinds), e = spawn(st, k, ...at(), lv, r); left -= FOES[k].cost; if (st.twin && R() < 0.4) e.col = R() < 0.5 ? 0 : 1; if (k === 'spinne') spawn(st, k, ...at(), lv, r); }
  }
  each(st, h => { if (st.P.ab.wolf) st.wolf = { x: h.x, y: h.y + 1, px: 0, py: 0, cd: 0, a: 0 }; });
  return st;
}
const roll = o => { let q = R() * o.reduce((n, x) => n + x[1], 0); for (const [k, w] of o) if ((q -= w) < 0) return k; return o[0][0]; };
function spawn(st, k, x, y, lv, room, up) { const f = FOES[k], hp = D.foeHp(lv) * f.hp * st.tough, e = { tg: 0, bu: 0, col: -1, bond: 0, id: ++st.id, k, lv, x, y, px: x, py: y, kx: 0, ky: 0, hp, max: hp, s: up ? 'rise' : 'sleep', tm: up ? 0.7 : 0, tw: 0.7, dx: 0, dy: 1, fl: 0, stun: 0, slow: 0, burn: 0, bd: 0, bt: 0, at: null, cds: {}, room, ph: 0, aff: [], sp: 0.92 + R() * 0.16, rh: 0, sum: !!up }; st.E.push(e); return e; }
function makeElite(e, aff, q = 3.2) { e.elite = true; e.aff = aff; e.max = e.hp *= q; }

/* ---------- Karte ---------- */
const tile = (st, x, y) => st.map[Math.floor(y / TILE) * st.W + Math.floor(x / TILE)];
const box = (st, x, y, r) => tile(st, x - r, y - r) !== FLOOR || tile(st, x + r, y - r) !== FLOOR || tile(st, x - r, y + r) !== FLOOR || tile(st, x + r, y + r) !== FLOOR;
function move(st, o, dx, dy, r) { r = Math.min(r, 0.95); let ok = true; if (!box(st, o.x + dx, o.y, r)) o.x += dx; else ok = false; if (!box(st, o.x, o.y + dy, r)) o.y += dy; else ok = false; return ok; }
export function sight(st, x, y, X, Y) { const d = Math.hypot(X - x, Y - y), n = Math.ceil(d / 0.6); for (let i = 1; i < n; i++) if (tile(st, x + (X - x) * i / n, y + (Y - y) * i / n) !== FLOOR) return false; return true; }
// Entfernungen aller Felder zu einem Ziel, daran laufen Gegner um Ecken
export function flow(st, x, y, out) { const { W, map } = st, f = out || new Int16Array(map.length); f.fill(-1); const q = [Math.floor(y / TILE) * W + Math.floor(x / TILE)]; f[q[0]] = 0; for (let i = 0; i < q.length; i++) { const c = q[i]; for (const d of [1, -1, W, -W]) { const n = c + d; if (map[n] === FLOOR && f[n] < 0) { f[n] = f[c] + 1; q.push(n); } } } return f; }
export function along(st, f, x, y) { const { W } = st, tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), c = ty * W + tx; let best = f[c] < 0 ? 1e9 : f[c], bx = 0, by = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const n = c + j * W + i, v = f[n]; if (v < 0 || v == null) continue; if (i && j && (f[c + i] < 0 || f[c + j * W] < 0)) continue; if (v < best) { best = v; bx = i; by = j; } } if (!bx && !by) return [0, 0]; const X = (tx + bx + 0.5) * TILE - x, Y = (ty + by + 0.5) * TILE - y, d = Math.hypot(X, Y) || 1; return [X / d, Y / d]; }
export const roomAt = (st, x, y) => st.rooms.find(r => Math.abs(x - r.x) < r.hw * TILE && Math.abs(y - r.y) < r.hh * TILE);

/* ---------- Zwillingsgrab ---------- */
export const SOUL = 6, PAD = 1.9, CHARGE = 9; // Sekunden bis zur Rückkehr am Seelenband; Radius einer Rune; Sekunden bis das Runentor aufgeht
// Gelten die Paar-Regeln? Nicht mehr, wenn einer weg ist oder endgültig liegt: Dann muss der andere allein durchkommen können.
export const pair = st => st.twin && st.U.length > 1 && (st.rev > 0 || !st.U.some(q => q.h.down));
const blind = (st, e) => e.col >= 0 && e.col !== st.u && pair(st); // falsche Farbe
function deny(st, e) { if (st.t - (e.im || -9) < 0.45) return; e.im = st.t; st.ev.push({ k: 'immun', x: e.x, y: e.y, rear: FOES[e.k].rear ? 1 : 0 }); }
function unlock(st, q, quiet) { if (q.open) return; q.open = true; q.p = 1; for (const t of q.tiles) st.map[t] = FLOOR; if (!quiet) st.ev.push({ k: 'rune', x: st.rooms[q.i].x, y: st.rooms[q.i].y }); }
function wave(st, r, n) { // Wächter steigen auf, solange die Runen laden
  const lv = st.base + Math.round(r.step * 2), kinds = Object.entries(st.theme.foes).filter(([k]) => FOES[k].cost <= 1.6); st.ev.push({ k: 'ruf', x: r.x, y: r.y });
  for (let i = 0; i < n; i++) for (let j = 0; j < 12; j++) { const x = r.x + (R() * 2 - 1) * 7.5, y = r.y + (R() * 2 - 1) * 7.5; if (box(st, x, y, 0.9) || st.U.some(q => Math.hypot(q.h.x - x, q.h.y - y) < 3)) continue; const e = spawn(st, roll(kinds), x, y, lv, r, true); if (R() < 0.5) e.col = i % 2; break; }
}
function twins(st, dt) {
  const both = pair(st), on = ([x, y], h) => !h.down && Math.hypot(h.x - x, h.y - y) < PAD;
  for (const q of st.runes) {
    if (q.open) continue; const r = st.rooms[q.i]; q.on = q.pads.map((p, i) => !!st.U[i] && on(p, st.U[i].h)); q.clear = st.seen.has(q.i) && !st.E.some(e => e.room === r && !e.sum);
    if (q.clear && (both ? q.on.every(Boolean) : st.U.some(({ h }) => q.pads.some(p => on(p, h))))) { if (q.wave < 3 && q.p >= q.wave / 3) { q.wave++; wave(st, r, 3); } q.p += dt / CHARGE; if (q.p >= 1) unlock(st, q); } else q.p = Math.max(0, q.p - dt / CHARGE / 2);
  }
  const b = st.boss; if (st.U.length < 2 || !b || b.hp <= 0 || b.s === 'sleep') return;
  if ((st.markT -= dt) <= 0) { st.mark = st.mark < 0 ? (R() < 0.5 ? 0 : 1) : 1 - st.mark; st.markT = b.ph > 1 ? 8 : 10; st.ev.push({ k: 'mark', i: st.mark }); }
  if (b.ph > 0 && !st.bro) { const e = (st.bro = spawn(st, 'jaeger', b.room.x, b.room.y - 4, b.lv, b.room, true)); e.sum = false; e.bro = true; e.hp = b.hp; e.max = b.max; st.ev.push({ k: 'bruder', x: e.x, y: e.y }); } if (st.bro) st.bro.col = st.mark;
}

/* ---------- Schaden am Gegner ---------- */
function wake(st, e) { if (e.s !== 'sleep') return; for (const o of st.E) if (o.room === e.room && o.s === 'sleep') { o.s = 'go'; o.tm = 0.15 + R() * 0.5; } if (e.k !== st.boss?.k) st.ev.push({ k: 'alarm', x: e.x, y: e.y }); }
const fight = st => st.E.some(e => e.hp > 0 && e.s !== 'sleep' && Math.hypot(e.x - st.h.x, e.y - st.h.y) < 14);
const bless = (st, v) => { const h = st.h; if (!v || h.down || h.hp >= h.max) return; heal(st, h.max * v / 100); st.ev.push({ k: 'heal', x: h.x, y: h.y }); }; // Heilrunen: Anteil am eigenen Leben
// Nornenrune: höchstens einmal je Ausweichen
const dodge = st => { const h = st.h; if (h.roll > 0 && !h.dodged && st.P.ab.norne) { h.dodged = true; bless(st, st.P.ab.norne); } };
function heal(st, v) { const h = st.h; if (st.done || h.down) return; h.hp = Math.min(h.max, h.hp + v); }
function raw(st, e, d, o = {}) {
  if (e.hp <= 0 || st.done || e.s === 'seele') return; if (blind(st, e)) return deny(st, e); if (e.aff.includes('stein')) d *= 0.65; if (e.s === 'blinkout') return;
  if (e.bro) { e.hp = st.boss.hp -= d; } else { e.hp -= d; if (st.bro && e === st.boss) st.bro.hp = e.hp; } e.fl = 0.1; st.ev.push({ k: 'dmg', x: e.x, y: e.y, v: d, crit: o.crit, dot: o.dot, big: FOES[e.k].big }); if (st.P.ab.blut) heal(st, Math.min(st.h.max * 0.04, d * st.P.ab.blut / 100 * (o.dot ? 0.5 : 1)));
  if (e.hp > 0) return; if (e.bro) return kill(st, st.boss);
  const o2 = e.bond && pair(st) && st.E.find(x => x.id === e.bond && x.hp > 0); if (!o2) return kill(st, e); if (o2.s === 'seele') { kill(st, o2); return kill(st, e); }
  e.hp = 1; e.s = 'seele'; e.tm = e.tw = SOUL; e.stun = e.burn = e.bd = 0; st.Z = st.Z.filter(z => z.own !== e.id); st.ev.push({ k: 'seele', x: e.x, y: e.y });
}
// m = Vielfaches des Grundschadens. o: crit, skill, proc (Runen auslösen), push, stun, x/y = woher der Treffer kommt
function hit(st, e, m, o = {}) {
  if (e.hp <= 0) return; const { P, h } = st, f = FOES[e.k], crit = o.crit || R() < P.crit, dx = e.x - (o.x ?? h.x), dy = e.y - (o.y ?? h.y), q = Math.hypot(dx, dy) || 1; wake(st, e); if (e.s === 'seele') return; if (blind(st, e) || (f.rear && pair(st) && (e.dx * dx + e.dy * dy) / q < 0.1)) return deny(st, e);
  let d = P.dmg * m * (0.92 + R() * 0.16) * (1 + h.rage * 0.04); if (crit) d *= P.critD; if (o.skill) d *= P.skill; if (P.ab.wut && h.hp < h.max * 0.4) d *= 1 + P.ab.wut / 100; if (P.ab.henker && e.hp < e.max * 0.35) d *= 1 + P.ab.henker / 100;
  if (f.block && !o.skill && e.stun <= 0 && e.s !== 'rest' && (e.dx * dx + e.dy * dy) / q < -0.35) { d *= 0.2; st.ev.push({ k: 'block', x: e.x, y: e.y }); }
  const push = (o.push ?? 4) * (f.boss ? 0 : f.big ? 0.25 : e.elite ? 0.5 : 1); e.kx += dx / q * push; e.ky += dy / q * push; if (o.stun) stun(st, e, o.stun); if (o.slow) e.slow = Math.max(e.slow, o.slow);
  st.ev.push({ k: 'hit', x: e.x, y: e.y, dx: dx / q, dy: dy / q, crit });
  if (o.proc) {
    const a = P.ab; if (a.brand) { e.burn = 3; e.bu = st.u; e.bd = Math.max(e.bd, P.dmg * a.brand / 300); } if (a.frost) { e.slow = Math.max(e.slow, 1.5); if (R() * 100 < a.frost) stun(st, e, 1.3, true); }
    if (a.kette && R() * 100 < a.kette) chain(st, e, 3, 0.7); if (crit && a.zeit) { h.s1 = Math.max(0, h.s1 - a.zeit / 10); h.s2 = Math.max(0, h.s2 - a.zeit / 10); }
  }
  raw(st, e, d, { crit });
}
function stun(st, e, t, ice) { const f = FOES[e.k]; if (f.boss) { e.slow = Math.max(e.slow, t); return; } if (e.elite) t *= 0.5; e.stun = Math.max(e.stun, t); e.ice = !!ice; if (e.s === 'wind') { e.s = 'rest'; e.tm = 0.3; st.Z = st.Z.filter(z => z.own !== e.id); } }
function chain(st, from, n, m, o = {}) { const done = new Set(o.first ? [] : [from.id]); let x = from.x, y = from.y; const pts = [[x, y]]; for (let i = 0; i < n; i++) { let b = null, bd = 7; for (const e of st.E) { if (e.hp <= 0 || done.has(e.id)) continue; const d = Math.hypot(e.x - x, e.y - y); if (d < bd) { bd = d; b = e; } } if (!b) break; done.add(b.id); x = b.x; y = b.y; pts.push([x, y]); hit(st, b, m, { skill: o.skill, push: 1 }); } if (pts.length > 1) st.ev.push({ k: 'chain', pts }); }
const boom = (st, x, y, r, m, col, tm = 0.12) => st.Z.push({ mine: true, u: st.u, s: 'kreis', x, y, r: r * st.P.size, t: tm, T: tm, m, col });
function area(st, x, y, r, m, o) { for (const e of st.E) if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) < r + FOES[e.k].r) hit(st, e, m, { x, y, ...o }); }

function drop(st, x, y, o) { const a = R() * TAU, d = 0.6 + R() * 1.3; let X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d; if (box(st, X, Y, 0.3)) { X = x; Y = y; } st.L.push({ id: ++st.id, u: st.u, x: X, y: Y, t: 0, ...o }); } // Beute gehört dem Platz, der gerade dran ist
function dropItem(st, x, y, lv, min = 0, boost = 1) { const r = D.rollRarity(st.P.luck, min, boost), slot = R() < 0.3 ? 'waffe' : undefined, it = D.makeItem(lv, r, slot, slot && R() < 0.5 ? st.P.w : undefined); drop(st, x, y, { item: it }); st.ev.push({ k: 'drop', r, x, y }); }
function kill(st, e) {
  const { P, h } = st, f = FOES[e.k]; e.hp = 0; st.kills++; st.Z = st.Z.filter(z => z.own !== e.id); st.ev.push({ k: 'kill', x: e.x, y: e.y, foe: e.k, dx: e.kx, dy: e.ky, elite: e.elite, boss: f.boss });
  each(st, q => { const S = st.S; S.kills++; const xp = D.foeXp(e.lv) * D.xpFactor(e.lv, S.lv) * (f.boss ? 14 : f.cost * (e.elite ? 3 : 1)) * (e.sum ? 0.3 : 1); st.xp += Math.round(xp); const up = D.addXp(S, xp);
    if (up) { st.ups += up; st.P = D.calc(S); q.max = st.P.hp; if (!q.down) q.hp = q.max; st.ev.push({ k: 'level', n: S.lv }); } }, true);
  if (P.raserei) { h.rage = Math.min(10, h.rage + 1); h.rageT = 5; } if (P.ab.eile) h.fast = 3; bless(st, P.ab.segen); if (P.ab.knall) boom(st, e.x, e.y, 2.6, P.ab.knall / 100, '#ffb25a'); if (P.ab.seuche) st.G.push({ mine: true, u: st.u, x: e.x, y: e.y, r: 2.1 * P.size, t: 3.5, tick: 0, m: P.ab.seuche / 200, kind: 'gift' }); if (P.ab.m_dolche) h.s1 = 0;
  if (e.aff.includes('split')) for (let i = 0; i < 10; i++) shoot(st, e, i / 10 * TAU, 8, 0.8, 'feuer');
  if (f.boss) {
    // Freigeschaltet wird immer nur die nächste Tiefe: Wer mitgenommen wird, überspringt keine
    each(st, q => { const S = st.S, first = st.twin ? !st.lone && -st.depth === S.twin + 1 : /* lone: schon vor dem Endboss allein, dann zählt es nicht */ st.depth === S.max + 1; for (let i = 0; i < 3; i++) dropItem(st, e.x, e.y, e.lv, i ? 1 : first ? 3 : 2, 4); drop(st, e.x, e.y, { iron: Math.round(12 + e.lv * 1.5) }); drop(st, e.x, e.y, { dust: 1 }); if (first) { if (st.twin) S.twin = -st.depth; else S.max = st.depth; } S.runs++; st.won = first ? 'neu' : 'ja'; if (q.down) rise(st); }, true);
    for (const o of st.E) if (o !== e && o.hp > 0 && o.room === e.room) { o.hp = 0; st.ev.push({ k: 'kill', x: o.x, y: o.y, foe: o.k, dx: 0, dy: 0 }); } st.Z = st.Z.filter(z => z.mine); st.G = st.G.filter(g => g.mine); st.A = st.A.filter(a => a.mine); for (const g of st.gates) st.map[g] = FLOOR; st.locked = false; st.portal = { x: e.room.x, y: e.room.y - 6 }; st.ev.push({ k: 'boss' });
  } else if (!e.sum) each(st, () => { if (e.elite) { dropItem(st, e.x, e.y, e.lv, 1, 2.2); if (R() < 0.3) dropItem(st, e.x, e.y, e.lv); drop(st, e.x, e.y, { iron: Math.round(4 + e.lv * 0.5) }); } else if (R() < 0.07 + f.cost * 0.02) dropItem(st, e.x, e.y, e.lv); else if (R() < 0.18) drop(st, e.x, e.y, { iron: 1 + Math.floor(R() * (1 + e.lv / 5)) }); if (R() < (e.elite ? 0.6 : 0.055)) drop(st, e.x, e.y, { orb: 1 }); }, true);
}

/* ---------- Schaden am Helden ---------- */
function hurt(st, d, by, o = {}) {
  const { h, P } = st; if (h.inv > 0 && !o.dot) dodge(st); if (h.inv > 0 || h.down || st.done) return; d *= D.foeDmg(by.lv) * (1 + (P.frail || 0)) * (1 - P.guard) * (1 - D.armor(P.ar, by.lv)) * (0.92 + R() * 0.16);
  if (h.wall > 0) { d *= 0.25; if (o.e) hit(st, o.e, 0.5, { push: 5 }); st.ev.push({ k: 'block', x: h.x, y: h.y }); }
  else if (h.shield) { h.shield = 0; h.scd = P.ab.schild; h.inv = 0.4; st.ev.push({ k: 'absorb', x: h.x, y: h.y }); return; }
  if (o.slow || by.aff?.includes('eis')) h.slow = 1.6; h.hp -= d; h.inv = o.dot ? 0 : 0.14; h.hurtT = 0.3; if (by.aff?.includes('blut') && by.hp > 0) by.hp = Math.min(by.max, by.hp + by.max * 0.08); if (P.ab.dorn && o.e?.hp > 0) hit(st, o.e, P.ab.dorn / 100, { push: 2 }); st.ev.push({ k: 'hurt', v: d, dot: o.dot, x: h.x, y: h.y });
  if (h.hp <= 0) { if (h.trotz || h.phoenix) { h.hp = h.max * (h.phoenix || 30) / 100; if (h.phoenix) h.phoenix = 0; else h.trotz = false; h.inv = 1.6; boom(st, h.x, h.y, 5, 2, '#ffd23d'); st.ev.push({ k: 'revive' }); } else { h.hp = 0; st.by = FOES[by.k]?.name || 'Falle'; if (st.U.some(q => q.h !== h && !q.h.down)) { Object.assign(h, { down: true, res: 0, whirl: 0, wall: 0, dash: null, roll: 0, sw: null, vx: 0, vy: 0 }); st.ev.push({ k: 'down', x: h.x, y: h.y }); } else { st.done = 'tot'; each(st, () => { st.S.deaths++; }, true); st.ev.push({ k: 'dead' }); } } }
}
function shoot(st, e, a, v, d, kind = 'pfeil', home = 0) { st.A.push({ id: ++st.id, x: e.x + Math.cos(a) * 0.6, y: e.y + Math.sin(a) * 0.6, px: e.x, py: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: kind === 'pfeil' ? 0.3 : 0.42, d, by: e, kind, home, t: 22 / v }); }
function mine(st, a, o) { const h = st.h; st.A.push({ id: ++st.id, mine: true, u: st.u, x: h.x + Math.cos(a) * 0.5, y: h.y + Math.sin(a) * 0.5, px: h.x, py: h.y, vx: Math.cos(a) * o.v, vy: Math.sin(a) * o.v, r: 0.4, hit: [], t: 0.9, ...o }); }

/* ---------- Angriffe der Gegner ---------- */
// Liegt ein Punkt in einer Gefahrenfläche? pad: Radius des Getroffenen
export function inZone(z, x, y, pad = 0) {
  const dx = x - z.x, dy = y - z.y, d = Math.hypot(dx, dy);
  if (z.s === 'kreis') return d < z.r + pad; if (z.s === 'ring') return d < z.r + pad && d > z.r0 - pad; if (z.s === 'kegel') return d < z.r + pad && (d < 0.8 || turn(Math.atan2(dy, dx), z.a) < z.w + pad / Math.max(d, 1));
  const c = Math.cos(z.a), s = Math.sin(z.a), u = dx * c + dy * s; return u > -pad && u < z.len + pad && Math.abs(dy * c - dx * s) < z.w + pad;
}
const zone = (st, e, k, z) => st.Z.push({ x: e.x, y: e.y, a: 0, t: e.tm, T: e.tm, d: k.d, by: e, own: e.id, slow: k.slow, pool: k.pool, ...z });
const pool = (st, x, y, r, by, kind) => st.G.push({ x, y, r, t: 4.5, tick: 0.35, d: 0.32, by, kind });
function begin(st, e, k, chain = 0) {
  const h = st.h, f = FOES[e.k], q = (1 + e.ph * 0.13) * (e.aff.includes('rasend') ? 1.2 : 1); let a = Math.atan2(h.y - e.y, h.x - e.x); if (k.t === 'sprung' && f.boss) a += (R() - 0.5) * 0.15;
  e.s = 'wind'; e.at = k; e.tm = e.tw = k.wind / q * (chain ? 0.75 : 1); e.dx = Math.cos(a); e.dy = Math.sin(a); e.a = a; e.chain = chain; if (k.cd) e.cds[k.t + k.k] = k.cd; const g = f.boss ? 1 : e.elite ? 1.15 : 1;
  if (k.t === 'kegel') zone(st, e, k, { s: 'kegel', r: k.r * g, a, w: k.a }); else if (k.t === 'kreis') zone(st, e, k, { s: 'kreis', x: e.x + e.dx * k.off, y: e.y + e.dy * k.off, r: k.r * g }); else if (k.t === 'ring') zone(st, e, k, { s: 'ring', r: k.r, r0: k.r0 });
  else if (k.t === 'linie') zone(st, e, k, { s: 'linie', a, len: k.len, w: k.w }); else if (k.t === 'stern') { const o = R() * TAU; for (let i = 0; i < k.n; i++) zone(st, e, k, { s: 'linie', a: o + i / k.n * TAU, len: k.len, w: k.w }); }
  else if (k.t === 'regen') { for (let i = 0; i < k.n; i++) { let x = h.x, y = h.y; if (i) for (let j = 0; j < 8; j++) { x = h.x + (R() * 2 - 1) * k.spread; y = h.y + (R() * 2 - 1) * k.spread; if (tile(st, x, y) === FLOOR) break; } zone(st, e, k, { s: 'kreis', x, y, r: k.r, t: e.tm + i * 0.06, T: e.tm + i * 0.06, own: 0 }); } }
  else if (k.t === 'sprung') zone(st, e, k, { s: 'linie', a, len: k.len, w: k.w || 0.6, d: 0 }); else if (k.t === 'knall') zone(st, e, k, { s: 'kreis', r: k.r, d: 0 });
  st.ev.push({ k: 'wind', foe: e.k, boss: f.boss });
}
function strike(st, e) {
  const k = e.at, h = st.h, f = FOES[e.k]; e.s = 'rest'; e.tm = k.rest / (1 + e.ph * 0.15) * (0.85 + R() * 0.3);
  if (k.t === 'sprung') { e.s = 'leap'; e.tm = k.len / k.v; e.got = false; st.ev.push({ k: 'leap' }); }
  else if (k.t === 'schuss') { const n = k.n || 1, a = Math.atan2(h.y - e.y, h.x - e.x), full = k.spread > 6; for (let i = 0; i < n; i++) shoot(st, e, a + (n > 1 ? (full ? i / n * TAU : (i / (n - 1) - 0.5) * k.spread) : 0), k.v, k.d, k.kind, k.home); st.ev.push({ k: 'shot', x: e.x, y: e.y }); }
  else if (k.t === 'ruf') { const n = st.E.filter(o => o.hp > 0 && o.sum).length; for (let i = 0; i < k.n && n + i < 10; i++) for (let j = 0; j < 8; j++) { const a = R() * TAU, x = e.x + Math.cos(a) * 3, y = e.y + Math.sin(a) * 3; if (!box(st, x, y, 0.9)) { spawn(st, k.k, x, y, Math.max(1, e.lv - 1), e.room, true); break; } } st.ev.push({ k: 'ruf', x: e.x, y: e.y }); }
  else if (k.t === 'heil') { for (const o of st.E) if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) < 9) { o.hp = Math.min(o.max, o.hp + o.max * 0.3); st.ev.push({ k: 'heal', x: o.x, y: o.y }); } }
  else if (k.t === 'knall') { each(st, q => { if (Math.hypot(q.x - e.x, q.y - e.y) < k.r + 0.35) hurt(st, k.d, e); }); st.ev.push({ k: 'boom', x: e.x, y: e.y, r: k.r, col: '#9dff6a' }); kill(st, e); }
  else if (k.t === 'blink') { st.ev.push({ k: 'blink', x: e.x, y: e.y }); const far = f.keep ? 6 : 1.9; for (let j = 0; j < 12; j++) { const a = R() * TAU, x = h.x + Math.cos(a) * far, y = h.y + Math.sin(a) * far; if (!box(st, x, y, 0.8) && sight(st, x, y, h.x, h.y)) { e.x = e.px = x; e.y = e.py = y; break; } } st.ev.push({ k: 'blink', x: e.x, y: e.y }); }
  else if (k.t !== 'regen') st.ev.push({ k: f.big ? 'slam' : 'slash', x: e.x, y: e.y });
}
function foe(st, e) {
  const h = st.h, f = FOES[e.k], dt = DT; e.px = e.x; e.py = e.y; if (e.fl > 0) e.fl -= dt; if (e.s === 'sleep') { const d = Math.hypot(h.x - e.x, h.y - e.y); if (!f.boss && d < 9.5 && sight(st, e.x, e.y, h.x, h.y)) wake(st, e); return; }
  if (e.s === 'seele') { if ((e.tm -= dt) <= 0) { e.s = 'go'; e.tm = 0.5; e.hp = e.max * 0.5; st.ev.push({ k: 'zurueck', x: e.x, y: e.y }); } return; }
  if (e.burn > 0) { e.burn -= dt; if ((e.bt -= dt) <= 0) { e.bt = 0.5; const was = st.u; raw(use(st, st.U[e.bu] ? e.bu : 0), e, e.bd * 0.5, { dot: 1 }); st.u = was; if (e.hp <= 0) return; } if (e.burn <= 0) e.bd = 0; }
  if (e.slow > 0) e.slow -= dt; for (const k in e.cds) if (e.cds[k] > 0) e.cds[k] -= dt; e.x0 = e.x; if (Math.abs(e.kx) + Math.abs(e.ky) > 0.05) { move(st, e, e.kx * dt, e.ky * dt, f.r); e.kx *= 0.88; e.ky *= 0.88; }
  if (e.stun > 0) { e.stun -= dt; return; } e.tm -= dt * (e.slow > 0 && e.s !== 'leap' && e.s !== 'wind' ? 0.7 : 1);
  const dx = h.x - e.x, dy = h.y - e.y, d = Math.hypot(dx, dy) || 1; if (f.boss) { const ph = e.hp < e.max * 0.33 ? 2 : e.hp < e.max * 0.66 ? 1 : 0; if (ph > e.ph) { e.ph = ph; if (e === st.boss) st.ev.push({ k: 'phase', n: ph }); e.cds = {}; } }
  if (e.s === 'rise') { if (e.tm <= 0) e.s = 'go'; return; }
  if (e.s === 'wind') { if (e.tm <= 0) strike(st, e); return; }
  if (e.s === 'leap') { const k = e.at, ok = move(st, e, e.dx * k.v * dt, e.dy * k.v * dt, Math.min(f.r, 0.8)); if (!e.got) each(st, q => { if (Math.hypot(q.x - e.x, q.y - e.y) < f.r + 0.75) { e.got = true; hurt(st, k.d, e, { e }); } }); if (e.tm <= 0 || !ok) { if (e.aff.includes('brand')) pool(st, e.x, e.y, 1.7, e, 'feuer'); if (k.chain > e.chain + 1) begin(st, e, k, e.chain + 1); else { e.s = 'rest'; e.tm = k.rest / (1 + e.ph * 0.15); } } return; }
  if (e.s === 'rest') { if (e.tm <= 0) e.s = 'go'; if (!f.boss || f.keep) return walk(st, e, f, dx, dy, d, 0.35); return; }
  if (e.tm <= 0) { const see = d < 14 && sight(st, e.x, e.y, h.x, h.y), o = see ? f.atk.filter(k => d < k.at + (e.elite ? 0.3 : 0) && d > (k.min || 0) && !(e.cds[k.t + k.k] > 0) && (k.ph || 0) <= e.ph && (k.t !== 'heil' || st.E.some(q => q !== e && q.hp > 0 && q.hp < q.max * 0.75 && q.s !== 'sleep' && Math.hypot(q.x - e.x, q.y - e.y) < 9))) : []; if (o.length) { let k = f.boss || R() < 0.5 ? pick(o) : o[0]; if (f.boss && o.length > 1 && k === e.at) k = pick(o); return begin(st, e, k); } }
  walk(st, e, f, dx, dy, d, 1);
}
function walk(st, e, f, dx, dy, d, q) {
  const h = st.h; let mx = dx / d, my = dy / d, v = f.v * e.sp * q * (e.aff.includes('rasend') ? 1.35 : 1) * (e.slow > 0 ? 0.55 : 1) * (1 + e.ph * 0.12); e.dx += (mx - e.dx) * 0.2; e.dy += (my - e.dy) * 0.2; const see = d < 16 && sight(st, e.x, e.y, h.x, h.y);
  if (!see) { const [a, b] = along(st, st.field, e.x, e.y); mx = a; my = b; } else if (f.keep) { if (d < f.keep - 2) { mx = -mx; my = -my; v *= 0.85; } else if (d < f.keep + 1.5) { const s = e.id % 2 ? 1 : -1; [mx, my] = [-my * s, mx * s]; v *= 0.5; } } else if (d < f.r + 0.9) return;
  move(st, e, mx * v * DT, my * v * DT, f.r);
}

/* ---------- Held ---------- */
function target(st, reach, wide) { const h = st.h; let b = null, bd = 1e9; for (const e of st.E) { if (e.hp <= 0 || e.s === 'rise' || e.s === 'seele') continue; const d = Math.hypot(e.x - h.x, e.y - h.y) - FOES[e.k].r; if (d > reach || (e.s === 'sleep' && d > reach * 0.9) || !sight(st, h.x, h.y, e.x, e.y)) continue; const w = d + (wide ? 0 : turn(Math.atan2(e.y - h.y, e.x - h.x), h.face) * 0.5) + (e.s === 'sleep' ? 6 : 0) + (blind(st, e) ? 6 : 0); if (w < bd) { bd = w; b = e; } } return b; }
const aimed = (st, inp, reach) => { const h = st.h; if (inp.aim != null) return inp.aim; const e = target(st, reach); return e ? Math.atan2(e.y - h.y, e.x - h.x) : h.face; };
function attack(st, inp) {
  const { h, P } = st, W = P.W, k = P.size, reach = W.shot ? W.reach : W.reach * k, a = (h.face = aimed(st, inp, reach + (W.shot ? 1 : 1.6))); h.combo = h.comboT > 0 ? (h.combo + 1) % 3 : 0; const third = h.combo === 2, m = W.dmg * (third ? 1.35 : 1); h.n++; h.cd = W.cd / (1 + P.as) * (third ? 1.15 : 1); h.comboT = h.cd + 0.5; h.sw = { a, t: 0, T: Math.min(0.2, h.cd * 0.6), side: h.combo % 2 ? -1 : 1, big: third, reach }; st.ev.push({ k: 'swing', w: P.w, big: third });
  if (W.shot) mine(st, a, { v: W.shot.v, r: W.shot.r * (W.shot.splash ? k : 1), kind: W.shot.kind, m, home: W.shot.home, splash: W.shot.splash && W.shot.splash * k, proc: 1, t: reach / W.shot.v, pierce: third && W.shot.kind === 'pfeil' ? 2 : 0 });
  else for (const e of st.E) { if (e.hp <= 0 || e.s === 'rise') continue; const dx = e.x - h.x, dy = e.y - h.y, d = Math.hypot(dx, dy), r = FOES[e.k].r; if (d - r > reach) continue; const ang = turn(Math.atan2(dy, dx), a); if (W.line ? Math.cos(ang) * d < -0.2 || Math.abs(Math.sin(ang)) * d > W.line * k + r : d > r + 0.6 && ang > W.arc + r / d * 0.7) continue; if (!sight(st, h.x, h.y, e.x, e.y)) continue; hit(st, e, m, { proc: 1, push: third ? 9 : 5 }); }
  if (P.ab.welle && h.n % 4 === 0) mine(st, a, { v: 15, r: 1.1 * k, kind: 'welle', m: P.ab.welle / 100, pierce: 99, t: 0.7 });
}
const dash = (st, a, len, v, o) => { st.h.dash = { x: Math.cos(a), y: Math.sin(a), v, t: len / v, hit: [], ...o }; };
function cast(st, i, inp) {
  const { h, P } = st, s = P.W.sk[i], key = i ? 's2' : 's1', k = P.size, ab = P.ab; if (h[key] > 0 || h.dash) return; const a = aimed(st, inp, 12); h.face = a; h[key] = P.echo && R() < 0.2 ? 0.4 : s.cd * P.cdr; h.sw = null; st.ev.push({ k: 'skill', id: s.id, x: h.x, y: h.y, a });
  if (s.id === 'stoss') { dash(st, a, 5.5, 22, { m: 1.7, stun: 1.5, w: 1.3 * k, end: ab.m_schwert }); h.inv = Math.max(h.inv, 0.25); } else if (s.id === 'wall') h.wall = 3;
  else if (s.id === 'wirbel') { h.whirl = ab.m_axt ? 3.6 : 1.8; h.wtick = 0; } else if (s.id === 'spalter') { st.Z.push({ mine: true, u: st.u, s: 'linie', x: h.x, y: h.y, a, len: 10 * k, w: 1.4 * k, t: 0.22, T: 0.22, m: 3.1, stun: 1.2, col: '#ffb25a' }); h.cd = 0.4; }
  else if (s.id === 'sturm') { dash(st, a, 7.5, 26, { m: 2.3, w: 1.2 * k }); h.inv = Math.max(h.inv, 0.4); } else if (s.id === 'wurf') for (const o of ab.m_speer ? [-0.3, 0, 0.3] : [0]) mine(st, a + o, { v: 26, r: 0.7 * k, kind: 'speer', m: 2.8, pierce: 99, skill: 1, proc: 1, t: 0.7 });
  else if (s.id === 'faecher') for (let j = -3; j <= 3; j++) mine(st, a + j * 0.13, { v: 24, r: 0.35, kind: 'pfeil', m: 0.8, skill: 1, proc: 1, t: 0.55, pierce: 1 }); else if (s.id === 'regen') { const e = inp.aim == null && target(st, 13, 1), d = inp.dist ? Math.min(inp.dist, 13) : 7, x = e ? e.x : h.x + Math.cos(a) * d, y = e ? e.y : h.y + Math.sin(a) * d; st.G.push({ mine: true, u: st.u, x, y, r: 3.4 * k, t: ab.m_bogen ? 6 : 3, tick: 0.2, m: 0.38, kind: ab.m_bogen ? 'feuer' : 'regen', slow: 0.6, burn: ab.m_bogen, skill: 1 }); }
  else if (s.id === 'schatten') { const e = target(st, 10, inp.aim == null) || null; if (e) { const q = Math.atan2(e.y - h.y, e.x - h.x), r = FOES[e.k].r + 0.8; for (const o of [0, 1, -1, 2, 3.14]) { const x = e.x + Math.cos(q + o) * r, y = e.y + Math.sin(q + o) * r; if (!box(st, x, y, 0.4)) { h.x = h.px = x; h.y = h.py = y; break; } } h.face = Math.atan2(e.y - h.y, e.x - h.x); h.inv = Math.max(h.inv, 0.35); st.ev.push({ k: 'blink', x: h.x, y: h.y }); hit(st, e, 2.7, { crit: true, skill: 1, proc: 1 }); } else { dash(st, a, 5, 26, { m: 1.5, w: 1 }); h.inv = Math.max(h.inv, 0.3); } }
  else if (s.id === 'klingen') for (let j = 0; j < 12; j++) mine(st, a + j / 12 * TAU, { v: 18, r: 0.4 * k, kind: 'messer', m: 1.15, skill: 1, proc: 1, t: 0.45, pierce: 2 }); else if (s.id === 'blitz') { const e = target(st, 13, 1); if (e) { chain(st, { id: 0, x: h.x, y: h.y, hp: 1 }, 0, 0); const n = ab.m_stab ? 12 : 6; chain(st, { id: 0, x: (h.x + e.x * 3) / 4, y: (h.y + e.y * 3) / 4 }, n, 1.75, { skill: 1, first: 1 }); st.ev.push({ k: 'chain', pts: [[h.x, h.y], [e.x, e.y]] }); } else h.s1 = 0.3; }
  else if (s.id === 'nova') { area(st, h.x, h.y, 5.5 * k, 1.6, { skill: 1, push: 6 }); for (const e of st.E) if (e.hp > 0 && Math.hypot(e.x - h.x, e.y - h.y) < 5.5 * k + 1) stun(st, e, 2.2, true); st.ev.push({ k: 'boom', x: h.x, y: h.y, r: 5.5 * k, col: '#9fe0ff' }); }
  if (h[key] !== 0.3 && fight(st)) bless(st, ab.mond); // 0,3 s: Kettenblitz ohne Ziel
}
// inp: { mx, my: Laufen −1…1, atk, aim: Winkel oder null (sucht das Ziel selbst), dist, roll, s1, s2, pot }
function hero(st, inp) {
  const { h, P } = st, dt = DT; h.px = h.x; h.py = h.y; for (const k of ['cd', 'rcd', 's1', 's2', 'inv', 'slow', 'fast', 'pcd', 'hurtT', 'comboT', 'wall', 'gcd']) if (h[k] > 0) h[k] -= dt; if (h.rageT > 0 && (h.rageT -= dt) <= 0) h.rage = 0;
  if (P.ab.schild && !h.shield && (h.scd -= dt) <= 0) h.shield = 1; if (h.sw && (h.sw.t += dt) > h.sw.T) h.sw = null; const ml = Math.hypot(inp.mx, inp.my), f = Math.max(1, ml), mx = inp.mx / f, my = inp.my / f;
  if (inp.pot && h.pots > 0 && h.pcd <= 0 && h.hp < h.max) { h.pots--; h.pcd = 1.5; if (P.ab.kraut) h.brew = 6; heal(st, h.max * 0.45 * P.heal); st.ev.push({ k: 'pot' }); }
  if (h.brew > 0) { h.brew -= dt; heal(st, h.max * (P.ab.kraut || 0) / 100 * dt / 6); }
  if (P.ab.hain && h.hp < h.max * 0.5 && !(h.gcd > 0) && fight(st)) { h.gcd = 25; st.G.push({ mine: true, u: st.u, x: h.x, y: h.y, r: 2.8, t: 4, tick: 0.25, kind: 'hain', heal: P.ab.hain / 100 / 15 }); }
  if (inp.roll && h.rcd <= 0 && !h.dash) { const a = ml > 0.15 ? Math.atan2(my, mx) : h.face; h.whirl = 0; h.roll = 0.3; h.dodged = false; h.rcd = P.roll; h.rx = Math.cos(a); h.ry = Math.sin(a); h.inv = Math.max(h.inv, 0.36); h.sw = null; if (P.ab.spur) boom(st, h.x, h.y, 3, P.ab.spur / 100, '#b06bff', 0.3); st.ev.push({ k: 'roll', x: h.x, y: h.y }); }
  if (h.dash) { const d = h.dash; if (!move(st, h, d.x * d.v * dt, d.y * d.v * dt, 0.45)) d.t = Math.min(d.t, 0.02); for (const e of st.E) if (e.hp > 0 && !d.hit.includes(e.id) && Math.hypot(e.x - h.x, e.y - h.y) < d.w + FOES[e.k].r) { d.hit.push(e.id); hit(st, e, d.m, { skill: 1, proc: 1, stun: d.stun, push: 9 }); } if ((d.t -= dt) <= 0) { if (d.end) boom(st, h.x, h.y, 4.5, 2.2, '#ffe07a'); h.dash = null; } h.vx = h.vy = 0; return; }
  if (h.roll > 0) { h.roll -= dt; move(st, h, h.rx * 14.5 * dt, h.ry * 14.5 * dt, 0.45); h.vx = h.rx * 5; h.vy = h.ry * 5; return; }
  if (inp.s1) cast(st, 0, inp); if (inp.s2) cast(st, 1, inp); if (h.dash) return;
  if (h.whirl > 0) { h.whirl -= dt; const r = 3.4 * P.size; if ((h.wtick -= dt) <= 0) { h.wtick = 0.2; area(st, h.x, h.y, r, 0.85, { skill: 1, proc: 1, push: P.ab.m_axt ? -3 : 1 }); st.ev.push({ k: 'spin' }); } if (P.ab.m_axt) for (const e of st.E) if (e.hp > 0 && !FOES[e.k].big) { const x = h.x - e.x, y = h.y - e.y, d = Math.hypot(x, y); if (d < 7 && d > 1.5) move(st, e, x / d * 5 * dt, y / d * 5 * dt, 0.4); } } else if (inp.atk && h.cd <= 0) attack(st, inp);
  walkHero(st, h, P, mx, my);
}
// Nur das Laufen. Der Gast rechnet damit seinen eigenen Helden voraus, bis der Gastgeber antwortet.
export function walkHero(st, h, P, mx, my) {
  const dt = DT, v = P.speed * (h.sw ? 0.5 : h.wall > 0 ? 0.75 : 1) * (h.slow > 0 ? 0.6 : 1) * (h.fast > 0 ? 1 + (P.ab.eile || 0) / 100 : 1); h.vx += (mx * v - h.vx) * 0.28; h.vy += (my * v - h.vy) * 0.28; move(st, h, h.vx * dt, h.vy * dt, 0.45); if (Math.hypot(mx, my) > 0.15 && !h.sw && h.cd < 0.1 && h.whirl <= 0) h.face = Math.atan2(my, mx);
}

/* ---------- Ein Rechenschritt ---------- */
// inp: Eingabe des Helden, zu zweit eine Liste mit beiden
export function step(st, inp) { if (st.done) return; tick(st, Array.isArray(inp) ? inp : [inp]); st.u = st.home; }
function tick(st, inps) {
  const dt = DT, U = st.U, near = (x, y, r) => U.find(q => !q.h.down && Math.hypot(q.h.x - x, q.h.y - y) < r); st.t += dt; each(st, (h, i) => hero(st, inps[i])); if (st.done) return;
  /* Gefallene: Der andere stellt sich daneben */
  if (U.length > 1) each(st, h => { h.px = h.x; h.py = h.y; if (!h.down) return; if (h.hurtT > 0) h.hurtT -= dt; h.res = clamp(h.res + (st.rev > 0 && near(h.x, h.y, 2) ? dt / REVIVE : -dt / 4), 0, 1); if (h.res >= 1) { st.rev--; rise(st); } }, true); if (st.twin) twins(st, dt);
  const flows = (st.ft -= dt) <= 0; if (flows) st.ft = 0.2; each(st, h => { if (flows || !st.field) st.field = flow(st, h.x, h.y, st.field); enter(st, h); });
  for (const e of [...st.E]) if (e.hp > 0) foe(use(st, quarry(st, e)), e); if (st.done) return;
  rest(st, dt, near);
}
function enter(st, h) {
  const rm = roomAt(st, h.x, h.y); if (rm && !st.seen.has(rm.i)) { st.seen.add(rm.i); st.ev.push({ k: 'room', type: rm.type }); }
  if (st.boss?.s === 'sleep' && rm?.type === 'boss' && Math.max(Math.abs(h.x - rm.x) - rm.hw * TILE, Math.abs(h.y - rm.y) - rm.hh * TILE) < -1.6) { wake(st, st.boss); st.boss.tm = 1.4; st.locked = true; for (const g of st.gates) st.map[g] = GATE; st.E = st.E.filter(e => e.room === rm || e.s === 'sleep' || !st.gates.includes(Math.floor(e.y / TILE) * st.W + Math.floor(e.x / TILE))); st.ev.push({ k: 'fight' });
    for (const q of st.U) if (q.h !== h && roomAt(st, q.h.x, q.h.y) !== rm) { q.h.x = q.h.px = h.x; q.h.y = q.h.py = h.y; q.h.dash = null; st.ev.push({ k: 'blink', x: h.x, y: h.y }); } } // niemand bleibt vor dem Tor stehen
}
function rest(st, dt, near) {
  const act = st.E.filter(e => e.hp > 0 && e.s !== 'sleep' && e.s !== 'seele'); for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) { const a = act[i], b = act[j], rr = FOES[a.k].r + FOES[b.k].r, dx = b.x - a.x, dy = b.y - a.y, q = dx * dx + dy * dy; if (q < rr * rr && q > 1e-6) { const d = Math.sqrt(q), p = (rr - d) / d * 0.25, wa = FOES[a.k].big ? 0.15 : 1, wb = FOES[b.k].big ? 0.15 : 1; move(st, a, -dx * p * wa, -dy * p * wa, FOES[a.k].r); move(st, b, dx * p * wb, dy * p * wb, FOES[b.k].r); } }

  /* Flächen: rote Warnungen der Gegner und eigene Explosionen */
  const Z = st.Z; st.Z = []; for (const z of Z) { if ((z.t -= dt) > 0) { st.Z.push(z); continue; } use(st, z.u || 0); if (z.mine) { for (const e of st.E) if (e.hp > 0 && inZone(z, e.x, e.y, FOES[e.k].r)) hit(st, e, z.m, { x: z.x, y: z.y, skill: 1, stun: z.stun, push: 5 }); st.ev.push({ k: 'boom', x: z.x, y: z.y, r: z.r || 2, col: z.col, line: z.s === 'linie' ? [z.a, z.len] : null }); continue; }
    if (z.d) each(st, h => { if (inZone(z, h.x, h.y, 0.3)) hurt(st, z.d, z.by, { e: z.by, slow: z.slow }); }); if (z.d) st.ev.push({ k: 'zone', z }); const pk = z.pool || (z.by.aff.includes('brand') && z.d ? 'feuer' : ''); if (pk) { if (z.s === 'kreis') pool(st, z.x, z.y, z.r * 0.85, z.by, pk); else for (let q = 2; q < (z.len || z.r); q += 2.6) { const x = z.x + Math.cos(z.a) * q, y = z.y + Math.sin(z.a) * q; if (tile(st, x, y) === FLOOR) pool(st, x, y, 1.4, z.by, pk); } } }
  /* Pfützen: Gift, Feuer, Pfeilregen */
  const burnt = []; st.G = st.G.filter(g => { g.t -= dt; use(st, g.u || 0); if ((g.tick -= dt) <= 0) { g.tick = g.mine ? 0.25 : 0.4; if (g.heal) each(st, h => { if (Math.hypot(h.x - g.x, h.y - g.y) < g.r) heal(st, h.max * g.heal); }); else if (g.mine) for (const e of st.E) { if (e.hp > 0 && e.s !== 'sleep' && Math.hypot(e.x - g.x, e.y - g.y) < g.r + FOES[e.k].r) { hit(st, e, g.m * (g.kind === 'gift' ? 0.5 : 1), { push: 0, skill: g.skill, slow: g.slow }); if (g.burn) { e.burn = 2; e.bu = st.u; e.bd = Math.max(e.bd, st.P.dmg * 0.3); } } } else each(st, (h, i) => { if (!burnt[i] && Math.hypot(h.x - g.x, h.y - g.y) < g.r) { burnt[i] = true; hurt(st, g.d, g.by, { dot: 1 }); } }); } return g.t > 0; });
  /* Geschosse */
  const A = st.A; st.A = []; for (const a of A) {
    use(st, a.mine ? a.u : quarry(st, (a.q ||= { s: 'go', x: 0, y: 0 }, a.q.x = a.x, a.q.y = a.y, a.q))); const h = st.h; a.px = a.x; a.py = a.y; a.t -= dt; if (a.home) { let X = h.x, Y = h.y, ok = !a.mine; if (a.mine) { let bd = 7; for (const e of st.E) { if (e.hp <= 0 || e.s === 'sleep') continue; const d = Math.hypot(e.x - a.x, e.y - a.y); if (d < bd) { bd = d; X = e.x; Y = e.y; ok = true; } } } if (ok) { const v = Math.hypot(a.vx, a.vy), w = Math.atan2(a.vy, a.vx); let q = Math.atan2(Y - a.y, X - a.x) - w; q -= Math.round(q / TAU) * TAU; const n = w + clamp(q, -a.home * dt, a.home * dt); a.vx = Math.cos(n) * v; a.vy = Math.sin(n) * v; } }
    a.x += a.vx * dt; a.y += a.vy * dt; let dead = a.t <= 0 || tile(st, a.x, a.y) !== FLOOR;
    if (a.mine) { for (const e of st.E) { if (e.hp <= 0 || e.s === 'rise' || e.s === 'seele' || a.hit.includes(e.id) || Math.hypot(e.x - a.x, e.y - a.y) > a.r + FOES[e.k].r) continue; a.hit.push(e.id); if (a.splash) { area(st, a.x, a.y, a.splash, a.m, { proc: a.proc, push: 2 }); dead = true; } else { hit(st, e, a.m, { proc: a.proc, skill: a.skill, x: a.x - a.vx * 0.05, y: a.y - a.vy * 0.05 }); if (!(a.pierce-- > 0)) dead = true; } if (dead) break; } if (dead && a.splash) st.ev.push({ k: 'boom', x: a.x, y: a.y, r: a.splash, col: '#8fd0ff', small: 1 }); }
    else each(st, h => { if (dead || a.mine || Math.hypot(h.x - a.x, h.y - a.y) >= a.r + 0.4) return; if (h.wall > 0) { a.mine = true; a.u = st.u; a.hit = []; a.m = 1; a.vx *= -1.3; a.vy *= -1.3; a.home = 0; a.t = 1; } else if (h.inv <= 0) { hurt(st, a.d, a.by); dead = true; } else dodge(st); });
    if (!dead) st.A.push(a);
  }
  st.E = st.E.filter(e => e.hp > 0);

  /* Begleiter */
  each(st, h => pets(st, h, dt));

  /* Truhen, Schrein, Beute, Ausgang. Aus Truhen und von Gegnern bekommt jeder seine eigene Beute. */
  for (const c of st.C) if (!c.open && near(c.x, c.y, 1.8) && !st.E.some(e => e.room === roomAt(st, c.x, c.y))) { c.open = true; each(st, () => { dropItem(st, c.x, c.y + 1, c.lv, 1, 2.5); dropItem(st, c.x, c.y + 1, c.lv, 0, 1.5); drop(st, c.x, c.y + 1, { iron: Math.round(5 + c.lv) }); }, true); st.ev.push({ k: 'chest', x: c.x, y: c.y }); }
  const s = st.shrine; if (s && !s.used && !st.E.some(e => e.s !== 'sleep') && near(s.x, s.y, 1.7) && st.U.some(q => q.h.hp < q.h.max * 0.98 || q.h.pots < 3)) { s.used = true; each(st, h => { if (h.down) rise(st); h.hp = h.max; h.pots = Math.min(3, h.pots + 1); st.ev.push({ k: 'shrine', x: s.x, y: s.y }); }, true); }
  st.L = st.L.filter(l => { l.t += dt; const h = use(st, l.u).h, d = Math.hypot(l.x - h.x, l.y - h.y); if (l.t < 0.45 || h.down) return true; if (l.orb && h.hp >= h.max) return true; if (d < 3.6) { l.x += (h.x - l.x) / d * 9 * dt; l.y += (h.y - l.y) / d * 9 * dt; } if (d > 0.8) return true; if (l.item) st.found.push(l.item); else if (l.iron) st.iron += l.iron; else if (l.dust) st.dust += l.dust; else heal(st, h.max * 0.14 * st.P.heal); st.ev.push({ k: 'loot', ...l }); return false; });
  // Durch den Ausgang geht es nur gemeinsam. st.wait: Platz, auf den der andere wartet
  st.wait = -1; if (st.portal) { const at = st.U.map(({ h }) => h.down || Math.hypot(st.portal.x - h.x, st.portal.y - h.y) < (st.U.length > 1 ? 2.2 : 1.2)); if (at.every(Boolean)) { st.done = 'raus'; st.ev.push({ k: 'raus' }); } else if (at.some((v, i) => v && !st.U[i].h.down)) st.wait = at.indexOf(false); }
}
function pets(st, h, dt) {
  const P0 = st.P, rh = 'rh' + st.u; if (P0.ab.raben) for (const s of [0, Math.PI]) { const a = st.t * 3.6 + s, x = h.x + Math.cos(a) * 2.4, y = h.y + Math.sin(a) * 2.4; for (const e of st.E) if (st.t - (e[rh] || 0) > 0.55 && e.s !== 'sleep' && Math.hypot(e.x - x, e.y - y) < 0.8 + FOES[e.k].r) { e[rh] = st.t; hit(st, e, P0.ab.raben / 100, { push: 1 }); } }
  const w = st.wolf; if (w) { w.px = w.x; w.py = w.y; w.cd -= dt; let b = null, bd = 9; for (const e of st.E) { if (e.hp <= 0 || e.s === 'sleep') continue; const d = Math.hypot(e.x - w.x, e.y - w.y) - FOES[e.k].r; if (d < bd) { bd = d; b = e; } } const far = Math.hypot(h.x - w.x, h.y - w.y); if (far > 14) { w.x = w.px = h.x; w.y = w.py = h.y; } const X = (b ? b.x : h.x - Math.cos(h.face) * 1.6) - w.x, Y = (b ? b.y : h.y - Math.sin(h.face) * 1.6) - w.y, d = Math.hypot(X, Y); if (d > (b ? 0.9 + FOES[b.k].r : 0.6)) { move(st, w, X / d * 7.5 * dt, Y / d * 7.5 * dt, 0.35); w.a = Math.atan2(Y, X); } else if (b && w.cd <= 0) { w.cd = 0.8; w.bite = 0.2; hit(st, b, P0.ab.wolf / 100, { push: 1 }); } if (w.bite > 0) w.bite -= dt; }
}
export const calm = st => !st.locked && !st.E.some(e => e.s !== 'sleep');

/* ---------- Computerspieler: Hintergrund der Startseite und Balancetest ---------- */
export function bot(st, skill = 0.7) {
  const h = st.h, P = st.P, W = P.W, b = (st.bot ||= { mx: 0, my: 0, tick: 0, t: 0 }), out = { mx: b.mx, my: b.my, atk: false, aim: null, roll: false, s1: false, s2: false, pot: false }; if ((b.tick -= DT) > 0) { out.atk = b.atk; return out; } b.tick = 0.08 + (1 - skill) * 0.16;
  const near = st.E.filter(e => e.s !== 'sleep' && e.s !== 'rise').map(e => [Math.hypot(e.x - h.x, e.y - h.y) - FOES[e.k].r, e]).sort((x, y) => x[0] - y[0]), foe0 = near[0]?.[1], d0 = near[0]?.[0] ?? 99; if (h.hp < h.max * 0.4) out.pot = true;
  let mx = 0, my = 0; const danger = st.Z.filter(z => !z.mine && z.t < 0.75 && inZone(z, h.x, h.y, 0.6)), pools = st.G.filter(g => !g.mine && Math.hypot(g.x - h.x, g.y - h.y) < g.r + 0.4), shots = st.A.filter(a => !a.mine && Math.hypot(a.x - h.x, a.y - h.y) < 4 && (a.vx * (h.x - a.x) + a.vy * (h.y - a.y)) > 0);
  if ((danger.length || pools.length || shots.length) && R() < 0.35 + skill * 0.65) { let best = -1e9; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = h.x + Math.cos(a) * 2.6, y = h.y + Math.sin(a) * 2.6; let s = 0; if (box(st, x, y, 0.45)) s -= 5; for (const z of st.Z) if (!z.mine && inZone(z, x, y, 0.5)) s -= 4; for (const g of st.G) if (!g.mine && Math.hypot(g.x - x, g.y - y) < g.r + 0.3) s -= 2; for (const q of shots) { const l = Math.hypot(q.vx, q.vy); s += Math.min(2, Math.abs((x - q.x) * q.vy - (y - q.y) * q.vx) / l); } if (foe0) s -= Math.abs(Math.hypot(foe0.x - x, foe0.y - y) - (W.shot ? 7 : 2)) * 0.2; if (s > best) { best = s; mx = Math.cos(a); my = Math.sin(a); } } if ((danger.some(z => z.t < 0.32) || shots.some(a => Math.hypot(a.x - h.x, a.y - h.y) < 2)) && R() < skill) out.roll = true; }
  else if (foe0 && d0 < 16) { const see = sight(st, h.x, h.y, foe0.x, foe0.y), X = foe0.x - h.x, Y = foe0.y - h.y, d = Math.hypot(X, Y) || 1, want = W.shot ? 7 : W.reach * 0.75; if (!see) { const f = flow(st, foe0.x, foe0.y); [mx, my] = along(st, f, h.x, h.y); } else if (d0 > want) { mx = X / d; my = Y / d; } else if (d0 < want * 0.55 && W.shot) { mx = -X / d; my = -Y / d; } else if (R() < 0.3) { mx = -Y / d * 0.6; my = X / d * 0.6; } if (see) { const elite = foe0.elite || FOES[foe0.k].boss, n = near.filter(q => q[0] < 4).length; if (d0 < (W.shot ? 11 : 5) && (elite || n > 1 || near.length > 3)) { out.s1 = R() < 0.4; out.s2 = R() < 0.3; } } }
  else { let goal = st.portal || null; const l = st.L.find(l => l.item || l.iron); if (l) goal = l; else if (st.shrine && !st.shrine.used && h.hp < h.max * 0.55 && st.seen.has(st.rooms.find(r => r.shrine).i)) goal = st.shrine; else if (!goal) { const c = st.C.find(c => !c.open && st.seen.has(roomAt(st, c.x, c.y).i)), r = st.rooms.filter(r => r.type !== 'boss').find(r => !st.seen.has(r.i) || st.E.some(e => e.room === r)) || st.rooms.find(r => r.type === 'boss'), s = st.E.filter(e => e.room === r)[0]; goal = c || (st.seen.has(r.i) && s ? s : r); } const f = flow(st, goal.x, goal.y); [mx, my] = along(st, f, h.x, h.y); if (!mx && !my) { const d = Math.hypot(goal.x - h.x, goal.y - h.y) || 1; mx = (goal.x - h.x) / d; my = (goal.y - h.y) / d; } }
  b.atk = d0 < (W.shot ? W.reach : W.reach * P.size) - 0.2; b.mx = mx; b.my = my; out.mx = mx; out.my = my; out.atk = b.atk; return out;
}
// Verwaltet Beutel und Talente so, wie es ein vernünftiger Spieler täte
export const worth = S => { const P = D.calc(S); return Math.log(P.dmg * (1 + P.crit * (P.critD - 1)) * (1 + P.as)) + Math.log(P.hp / (1 - D.armor(P.ar, S.lv))) + Object.keys(P.ab).length * 0.06; };
export function botGear(S, items) { for (const it of items) { const old = S.eq[it.s]; if (it.s === 'waffe' && it.w !== S.eq.waffe.w) { const p = D.scrap(it); S.iron += p.iron; S.dust += p.dust; continue; } const a = worth(S); S.eq[it.s] = it; let out = old; if (worth(S) <= a) { S.eq[it.s] = old; out = it; } if (out) { const p = D.scrap(out); S.iron += p.iron; S.dust += p.dust; } } for (let g = 0; g < 200; g++) { const o = Object.keys(D.TALENTS).filter(k => D.canLearn(S, k)); if (!o.length) break; const k = pick(o); S.tp[k] = (S.tp[k] || 0) + 1; } for (let g = 0; g < 60; g++) { const o = Object.values(S.eq).filter(i => i && i.up < D.MAX_UP && D.upCost(i) <= S.iron).sort((a, b) => D.upCost(a) - D.upCost(b)); if (!o.length) break; S.iron -= D.upCost(o[0]); o[0].up++; } }
export function botRun(S, depth, skill) { const st = newRun(S, depth); while (!st.done && st.t < 1500) { step(st, bot(st, skill)); st.ev.length = 0; } S.iron += st.iron; S.dust += st.dust; const keep = st.done === 'raus' ? st.found : st.found.filter(() => R() < 0.5); botGear(S, keep); return { how: st.done || 'zeit', won: !!st.won, t: Math.round(st.t), kills: st.kills, xp: st.xp, lv: S.lv, items: st.found.length, by: st.by, boss: st.boss.hp > 0 ? Math.round(st.boss.hp / st.boss.max * 100) : 0, left: st.E.length }; }
