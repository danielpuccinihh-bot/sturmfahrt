// Ablauf und Oberfläche: Spiel wählen, spielen, Highscore, Replay.
import { CFG, PLACES, COLORS, EMBLEMS, SEEDS, WORLDS } from './config.js';
import * as K from './core.js';
import { World, Ship } from './render.js';
import { Store, local, diceWeather, fillDemo } from './net.js';
import { audio } from './audio.js';
import { CarView } from './carview.js';
import { CarRace, CarIdle, CarPlayer } from './carmode.js';
import { KlingeView } from './klingeview.js';
import { Fight, FightIdle, FightPlayer } from './klingemode.js';
import { RULES } from './klinge.js';
import { GrabView } from './grabview.js';
import { Delve, GrabIdle, Camp } from './grabmode.js';
import { SaveStore } from './grabsave.js';
import { makeCamp } from './grabcamp.js';
import { WEAPONS, depthName, label } from './grabdata.js';
import { makeLobby } from './kooplobby.js';

const $ = s => document.querySelector(s), ui = $('#ui'), hud = $('#hud');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const params = new URLSearchParams(location.search), DEMO = params.has('demo');
const store = new Store(DEMO ? 'demo' : CFG.API ? 'api' : 'local');
const PK = DEMO ? 'sf-demo-' : 'sf-', GAMES = CFG.GAMES;
const pref = Object.assign({ steer: 'tilt', sens: 1, mute: false, taught: false, how: false, gold: true, mode: 'schiff', carTaught: false, klingeTaught: false, grabTaught: false }, local.get(PK + 'pref', {}));
if (!GAMES[pref.mode]) pref.mode = 'schiff';
const savePref = () => local.set(PK + 'pref', pref);
let me = DEMO ? 'Du' : local.get(PK + 'me', null);
let S, gfx, scene = null, view = 'home', board = pref.mode, busy = false;

const player = n => S.players[n] || { name: n, color: '#f0ece0', emblem: '⚓' };
const sail = n => { const p = player(n); return `<span class="sail" style="background:${esc(p.color)}">${esc(p.emblem)}</span>`; };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); };
const num = (v, d = 0) => Number(v).toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: d });
const refresh = () => { S = store.state; };
// Runengrab zählt Tiefen, die anderen Spiele Zeiten
const score = (game, v) => (game === 'grab' ? `Tiefe ${num(v)}` : game === 'zwilling' ? label(-v) : K.fmt(v)), rune = g => g === 'grab' || g === 'zwilling'; // rune: Ranglisten des Runengrabs
const myBest = game => K.ranking(S, game).find(r => r.user === me);
// Gegen wen es geht: der Nächstbessere, für den Ersten die eigene Bestleistung, für Neue der Letzte.
const goalOf = game => { const R = K.ranking(S, game), i = R.findIndex(r => r.user === me); return i > 0 ? R[i - 1] : i === 0 ? R[0] : R.at(-1) || null; };

/* ---------- Szenen ---------- */
class Idle {
  constructor(world) { this.idle = true; this.world = world; this.course = K.makeCourse(world, 'hafen'); gfx.setSky(world, Date.now()); gfx.setCourse(this.course, world, { empty: true }); gfx.ships.clear(); this.ship = new Ship(player(me), false); gfx.ships.add(this.ship.g); this.t = 0; this.s = 40; }
  frame(dt) { this.t += dt; this.s += dt * 3; const w = K.wave(this.course.waves, 0, this.s, this.t); const p = { s: this.s, x: 0, y: w.h, slope: w.hs, hx: w.hx, vx: 0, v: 3 }; this.ship.pose(p, dt, this.t); gfx.frame(p, this.t, dt, 'idle'); audio.amb(0, this.world.weather.wind / 90, false); }
}

const input = {
  isTouch: () => matchMedia('(pointer: coarse)').matches,
  steer: 0, press: false, nitro: false, tilt: 0, tiltOk: false, keys: {}, touches: new Map(), stick: null,
  thumb() { return pref.steer === 'touch' || !this.tiltOk; },
  read() {
    const k = this.keys; let s = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0), p = !!(k.Space || k.ArrowDown);
    const thumb = this.thumb(); this.stick = null;
    for (const t of this.touches.values()) { if (!thumb || t.x0 > innerWidth / 2) p = true; else { s += Math.max(-1, Math.min(1, (t.x - t.x0) / 48)); this.stick = t; } }
    if (!thumb) { const a = Math.abs(this.tilt) < 1.2 ? 0 : this.tilt - Math.sign(this.tilt) * 1.2; s += (a / 19) * pref.sens; }
    this.steer = Math.max(-1, Math.min(1, s)); this.press = p; return this;
  },
  async askTilt() {
    if (pref.steer !== 'tilt') return;
    try { if (window.DeviceOrientationEvent?.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') toast('Kippen ist nicht erlaubt. Du lenkst mit dem linken Daumen.'); } } catch { /* fällt auf Daumen zurück */ }
  },
};
addEventListener('deviceorientation', e => {
  if (e.beta == null || e.gamma == null) return;
  const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, o = screen.orientation?.angle ?? window.orientation ?? 0;
  const v = o === 90 ? Math.sin(b) : o === 270 || o === -90 ? -Math.sin(b) : o === 180 ? -Math.cos(b) * Math.sin(g) : Math.cos(b) * Math.sin(g);
  input.tilt = Math.asin(Math.max(-1, Math.min(1, v))) * 180 / Math.PI; input.tiltOk = true;
});
const cv = $('#c'), racing = () => !!scene?.drive;
cv.addEventListener('pointerdown', e => { if (!racing()) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* egal */ } if (scene.pointer) return scene.pointer('down', e); input.touches.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX }); });
cv.addEventListener('pointermove', e => { if (scene?.pointer) return scene.pointer('move', e); const t = input.touches.get(e.pointerId); if (t) t.x = e.clientX; });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, e => { input.touches.delete(e.pointerId); scene?.pointer?.('up', e); });
addEventListener('contextmenu', e => { if (e.target === cv) e.preventDefault(); });
addEventListener('keydown', e => { if (racing() && !scene.over) { if (e.code === 'ShiftLeft' || e.code === 'ArrowUp') input.nitro = true; input.keys[e.code] = true; if (['Space', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.code === 'Escape') scene.pause(); else scene.key?.(e); } });
addEventListener('keyup', e => { if (e.code === 'ShiftLeft' || e.code === 'ArrowUp') input.nitro = false; input.keys[e.code] = false; });
addEventListener('blur', () => { input.keys = {}; input.nitro = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (racing()) scene.pause(); } else if (store.mode === 'api' && view === 'home') reload(); });

class Race {
  // ghosts: Läufe mit Spur, goal: Lauf, auf den der Abstand angezeigt wird
  constructor(world, seed, ghosts, goal, ranked) {
    this.drive = true; this.game = 'schiff'; this.world = world; this.ranked = ranked; this.seed = seed;
    this.course = K.makeCourse(world, seed); this.st = K.newState(this.course); this.rec = new K.Recorder(); this.acc = 0; this.pre = -3.2; this.lastCount = 9;
    gfx.setSky(world, Date.now()); gfx.setCourse(this.course, world); gfx.ships.clear(); gfx.camP.z = 1e5;
    this.ghosts = ghosts.map(g => { const ship = new Ship(player(g.user), true, true); gfx.ships.add(ship.g); return { ...g, tr: K.decodeTrack(g.track), ship, p: {} }; });
    this.ship = new Ship(player(me), false); gfx.ships.add(this.ship.g); input.touches.clear(); input.keys = {};
    this.lead = this.ghosts.find(g => g.id === goal?.id);
    const thumb = input.thumb(); this.teach = !pref.taught;
    ui.innerHTML = ''; hud.hidden = false;
    hud.innerHTML = `<div class="prog">${this.ghosts.map(g => `<i style="background:${esc(player(g.user).color)}"></i>`).join('')}<i class="me" style="background:${esc(player(me).color)}"></i></div><div class="time">0:00.0</div><div class="gap"></div><div class="spd"><b>0</b><small>km/h</small></div><div class="pop"></div><div class="teach" ${this.teach ? '' : 'hidden'}></div><div class="count"></div>${thumb ? '<div class="zones"><span>Hier wischen: lenken</span><span>Hier drücken</span></div>' : ''}<div class="stick" hidden><i></i></div><button data-a="pause" aria-label="Pause">II</button>`;
    this.el = Object.fromEntries(['time', 'gap', 'pop', 'teach', 'count', 'stick', 'zones'].map(c => [c, hud.querySelector('.' + c)])); this.el.spd = hud.querySelector('.spd b'); this.dots = [...hud.querySelectorAll('.prog i')];
    audio.horn(false);
  }
  pause() { if (this.paused || this.over) return; this.paused = true; input.touches.clear(); audio.amb(0, 0, false); ui.innerHTML = `<div class="pause"><h2>Pause</h2><button class="btn main" data-a="resume">Weiterfahren</button><button class="btn" data-a="again">Neu starten</button><button class="btn" data-a="quit">Rennen beenden</button></div>`; }
  pop(big, small, long) { const p = this.el.pop; p.innerHTML = esc(big) + (small ? `<small>${esc(small)}</small>` : ''); p.classList.remove('go'); p.classList.toggle('long', !!long); void p.offsetWidth; p.classList.add('go'); }
  frame(dt) {
    if (this.paused) dt = 0;
    if (this.teach && !this.ranked && this.pre >= 0 && !this.over && this.st.t < 25) dt *= 0.65; // erste Wellen in Zeitlupe
    const st = this.st;
    if (this.pre < 0) {
      this.pre += dt; const n = Math.ceil(-this.pre); if (n !== this.lastCount && n <= 3) { this.lastCount = n; this.el.count.textContent = n > 0 ? n : ''; n > 0 ? audio.tone(330, 330, 0.15, 0.2) : audio.horn(true); }
      const w = K.wave(this.course.waves, 0, 0, Math.min(0, this.pre)); const p = { s: 0, x: 0, y: w.h, slope: w.hs, hx: w.hx, v: 6, vx: input.read().steer * 6 }; st.y = w.h;
      this.draw(p, Math.min(0, this.pre), dt); if (this.pre >= 0) { this.el.count.textContent = ''; this.pop('Los!'); } return;
    }
    if (!this.over) { this.acc = Math.min(this.acc + dt, 0.25); input.read(); while (this.acc >= K.DT && !st.done) { this.acc -= K.DT; K.step(st, input, this.course); this.rec.tick(st); } this.events(); }
    else { this.after += dt; st.s += st.v * dt; st.v = Math.max(5, st.v - dt * 9); st.x *= 1 - dt; }
    let p; const vt = st.done ? st.t + this.after : st.t + this.acc;
    if (this.over) { const w = K.wave(this.course.waves, st.x, st.s, vt); p = { s: st.s, x: st.x, y: w.h, slope: w.hs, hx: w.hx, v: st.v, vx: 0 }; }
    else { const w = K.wave(this.course.waves, st.x + st.vx * this.acc, st.s + st.v * this.acc, vt); p = { s: st.s + st.v * this.acc, x: st.x + st.vx * this.acc, y: st.air ? Math.max(st.y + st.vy * this.acc, w.h) : w.h, slope: st.air ? st.vy / Math.max(st.v, 6) : w.hs, hx: w.hx, air: st.air, press: st.press, stun: st.stun > 0, spin: st.spin > 0, v: st.v, vx: st.vx }; }
    this.draw(p, vt, dt);
    if (this.over) return;
    this.el.time.textContent = K.fmt(st.t).slice(0, -1); this.el.spd.textContent = Math.round(st.v * 3.6);
    if (this.lead) { const g = st.t - K.timeAt(this.lead.tr, st.s); this.el.gap.textContent = `${g > 0 ? '+' : '−'}${num(Math.abs(g), 1)} s auf ${this.lead.user === me ? 'deine Bestzeit' : this.lead.user}`; this.el.gap.className = 'gap ' + (g > 0 ? 'plus' : 'minus'); }
    if (this.el.zones && st.t > 6) this.el.zones.hidden = true;
    if (input.stick) { const s = input.stick; this.el.stick.hidden = false; this.el.stick.style.left = s.x0 + 'px'; this.el.stick.style.top = s.y0 + 'px'; this.el.stick.firstChild.style.transform = `translateX(${input.steer * 40}px)`; } else this.el.stick.hidden = true;
    if (this.teach) {
      const w = K.wave(this.course.waves, st.x, st.s + st.v * 0.1, st.t + 0.1), dn = w.hs < -0.03, ok = dn === input.press, key = dn + '|' + ok;
      if (this.ranked && st.t > 40) { this.el.teach.hidden = true; this.teach = false; } else if (key !== this.tk) { this.tk = key; this.el.teach.className = 'teach ' + (dn ? 'dn' : 'up') + (ok ? ' ok' : ''); this.el.teach.innerHTML = `<i></i><b>${dn ? 'Finger drauf' : 'Finger weg'}</b><small>${ok ? 'Genau so' : dn ? 'Gold unterm Schiff: jetzt drücken' : 'Kein Gold: loslassen, sonst bremst du'}</small>`; }
    }
  }
  draw(p, t, dt) {
    this.ship.pose(p, dt, t);
    this.ghosts.forEach((g, i) => { K.sampleTrack(g.tr, Math.max(0, t), this.course.waves, g.p); g.ship.pose(g.p, dt, t); const near = Math.hypot(g.p.s - p.s, g.p.x - p.x); g.ship.mats.forEach(m => { m.opacity = Math.min(0.5, 0.06 + near * 0.03); }); g.ship.label.material.opacity = Math.max(0, Math.min(1, (near - 7) / 8)); this.dots[i].style.left = Math.min(100, g.p.s / this.course.len * 100) + '%'; });
    this.dots[this.dots.length - 1].style.left = Math.min(100, p.s / this.course.len * 100) + '%';
    if (dt && !p.air && p.v > 24 && Math.random() < dt * p.v) gfx.splash({ ...p, s: p.s + 3 }, 2.6, 2);
    gfx.guide = pref.gold ? 1 : 0; gfx.frame(p, t, dt); gfx.guide = 0; audio.amb(p.v, this.world.weather.wind / 90, p.air);
  }
  events() {
    const st = this.st, buzz = v => { try { navigator.vibrate?.(v); } catch { /* egal */ } };
    for (const e of st.ev) {
      if (e.k === 'land') { gfx.splash(st, 3 + Math.min(e.impact, 14) * 0.5, 12 + Math.min(e.impact, 14) * 2 | 0); if (e.air > 0.4) audio.land(e.q); if (e.q === 2) this.pop(e.combo > 1 ? `Perfekt ×${e.combo}` : 'Perfekt!', e.air > 1.4 ? num(e.air, 1) + ' s in der Luft' : ''); else if (e.q < 0) { gfx.shake = 1.1; this.pop('Bauchklatscher!'); buzz(60); } else if (e.air > 1.5) this.pop(num(e.air, 1) + ' s Flug'); }
      else if (e.k === 'boost') { this.course.boosts[e.i].gone = st.t; audio.boost(); this.pop('Rückenwind!'); buzz(20); }
      else if (e.k === 'crash') {
        gfx.shake = e.o.type === 'strudel' ? 0.7 : 2; if (e.o.type !== 'strudel') { audio.crash(); gfx.splash(st, 11, 60); buzz([80, 40, 120]); } else audio.tone(300, 70, 0.9, 0.25, 'sine');
        this.pop(e.o.type === 'riff' ? 'Rumms!' : K.TRAPS[e.o.type].name + '!');
      } else if (e.k === 'finish') this.finish();
    }
    st.ev.length = 0;
    if (st.done && !this.over) this.finish();
  }
  finish() {
    const st = this.st; this.over = true; this.after = 0; audio.horn(true); this.el.teach.hidden = true; pref.taught = true; savePref(); gfx.splash(st, 12, 80);
    this.time = +st.t.toFixed(2); this.track = this.rec.toString(); this.extra = { hits: st.hits.length, jumps: st.jumps, air: +st.bestAir.toFixed(1), vmax: Math.round(st.vmax * 3.6) }; record(this);
    this.pop(this.newBest ? 'Bestzeit!' : 'Im Ziel!', K.fmt(this.time), true);
    setTimeout(() => { ended(this); }, 2300);
  }
}

/* ---------- Replay ---------- */
class ShipPlayer {
  constructor(world, seed, runs) {
    this.course = K.makeCourse(world, seed); gfx.setSky(world, Date.now()); gfx.setCourse(this.course, world); gfx.ships.clear(); this.t = 0; this.f = 0; this.cam = 'chase'; this.info = '';
    this.R = runs.map(r => { const ship = new Ship(player(r.user), false, runs.length > 1); gfx.ships.add(ship.g); return { tr: K.decodeTrack(r.track), ship, p: {}, was: false }; }); this.end = Math.max(...this.R.map(r => r.tr.end)) + 1.5;
  }
  seek(t) { this.t = t; }
  frame(d, dt) {
    this.t = Math.min(this.end, this.t + d);
    this.R.forEach((r, i) => { if (r.ship.label) r.ship.label.visible = i !== this.f; K.sampleTrack(r.tr, this.t, this.course.waves, r.p); r.ship.pose(r.p, dt, this.t); if (r.was && !r.p.air) { gfx.splash(r.p, 5, 14); if (i === this.f) audio.land(1); } r.was = r.p.air; if (r.p.stun && !r.st) { gfx.splash(r.p, 11, 50); if (i === this.f) { audio.crash(); gfx.shake = 1.4; } } r.st = r.p.stun; });
    const p = this.R[this.f].p; gfx.frame(p, this.t, dt, this.cam); audio.amb(d ? p.v : 0, 0.4, p.air); this.info = `${Math.round(p.v * 3.6)} km/h` + (this.R.length > 1 ? ` · Platz ${this.R.filter(r => r.p.s > p.s).length + 1}` : '');
  }
}
// Bedienung für alle drei Spiele. pl: ShipPlayer, CarPlayer oder FightPlayer
class Replay {
  constructor(pl, game, runs, back) { this.pl = pl; this.game = game; this.runs = runs; this.back = back; this.f = 0; this.speed = 1; this.playing = true; hud.hidden = true; this.ui(); }
  ui() {
    const r = this.runs[this.f], many = this.runs.length > 1;
    ui.innerHTML = `<div class="rtop"><div><h2>${esc(r.user)}</h2><p>${GAMES[this.game].name} · ${K.fmt(r.time)}</p><p class="num rt"></p></div><button data-a="rclose">Schließen</button></div>
    <div class="rp"><input type="range" min="0" max="${this.pl.end}" step="0.1" value="${this.pl.t}" aria-label="Zeit"><div class="row"><button class="btn" data-a="rplay">${this.playing ? 'Pause' : 'Abspielen'}</button><button class="btn" data-a="rspeed">Tempo ${num(this.speed, this.speed < 1 ? 1 : 0)}×</button>${this.pl.cam ? '<button class="btn" data-a="rcam">Kamera</button>' : ''}</div>${many ? `<div class="chips">${this.runs.map((x, i) => `<button class="chip ${i === this.f ? 'on' : ''}" data-a="rfollow" data-v="${i}">${esc(x.user)}</button>`).join('')}</div>` : ''}</div>`;
    this.range = ui.querySelector('input'); this.rt = ui.querySelector('.rt'); this.range.addEventListener('input', () => { this.want = +this.range.value; });
  }
  frame(dt) {
    const p = this.pl; if (this.want != null) { p.seek(this.want); this.want = null; } p.frame(this.playing ? dt * this.speed : 0, dt);
    if (this.playing) { this.range.value = p.t; if (p.t >= p.end - 0.02) { this.playing = false; this.ui(); } } this.rt.textContent = `${K.fmt(Math.min(p.t, p.end))} · ${p.info}`;
  }
}
async function openReplay(game, runs, back, course) {
  if (busy) return; busy = true;
  try {
    audio.unlock(); if (game === 'klinge') { runs = runs.filter(r => r.v === RULES); if (!runs.length) return toast('Dieser Kampf stammt aus einer älteren Spielversion und lässt sich nicht mehr abspielen.'); }
    const miss = runs.filter(r => !r.track).map(r => r.id); if (miss.length) toast('Aufzeichnung wird geladen …'); const tr = miss.length ? await store.tracks(miss) : {}, ok = runs.map(r => ({ ...r, track: r.track || tr[r.id] })).filter(r => r.track);
    $('#toast').classList.remove('on'); if (!ok.length) return toast('Aufzeichnung nicht erreichbar. Probier es mit Empfang noch mal.');
    const { world, seed } = course || { world: WORLDS[game], seed: SEEDS[game] };
    view = 'replay'; scene = new Replay(game === 'schiff' ? new ShipPlayer(world, seed, ok) : game === 'auto' ? new CarPlayer(ctx('auto'), world, seed, ok) : new FightPlayer(ctx('klinge'), ok[0]), game, ok, back);
  } finally { busy = false; }
}

/* ---------- Spielen ---------- */
const ctx = game => ({ gfx, view: game === 'grab' ? (gfx.grabView ||= new GrabView(gfx)) : game === 'klinge' ? (gfx.klingeView ||= new KlingeView(gfx)) : (gfx.carView ||= new CarView(gfx)), input, audio, hud, ui, pref, savePref, num, driver: n => player(n || me), record, onEnd: ended });

// course: { world, seed, best } für Zufallsstrecken (zählt nicht), sonst die Highscore-Strecke
async function play(game, course) {
  if (game === 'grab') { audio.unlock(); return camp.act.gcamp(); }
  if (busy) return; busy = true;
  try {
    audio.unlock(); if (game !== 'klinge') await input.askTilt(); refresh();
    const goal = course ? course.best : goalOf(game), w = course || { world: WORLDS[game], seed: SEEDS[game] }; let G = [];
    if (game !== 'klinge') {
      const mine = myBest(game), list = course ? [goal].filter(Boolean) : game === 'auto' ? [goal].filter(Boolean) : [...new Set([goal, mine, ...K.ranking(S, game).slice(0, 5)])].filter(Boolean), need = list.filter(r => !r.track).map(r => r.id);
      if (need.length) toast('Geister machen sich bereit …'); const tr = need.length ? await store.tracks(need) : {}; G = list.map(r => ({ ...r, track: r.track || tr[r.id] })).filter(r => r.track); $('#toast').classList.remove('on');
    }
    pref.mode = game; view = 'race';
    scene = game === 'schiff' ? new Race(w.world, w.seed, G, goal, !course) : game === 'auto' ? new CarRace(ctx('auto'), w.world, w.seed, G[0] || null, !course) : new Fight(ctx('klinge'), goal); scene.course0 = course;
  } finally { busy = false; }
}
// Am Ende eines Laufs: r bekommt run (für das Replay), before (alte Bestleistung) und newBest. Gespeichert werden nur neue Bestleistungen.
function record(r) {
  const data = { game: r.game, time: r.time, ...r.extra }; r.before = r.ranked ? myBest(r.game) : r.course0?.best; r.newBest = !r.before || K.better(r.game, r.time, r.before.time);
  r.run = { ...data, id: 'letzter', user: me, ts: Date.now(), track: r.track };
  if (r.newBest) { if (r.ranked) { store.add('run', me, data, r.track); refresh(); } else if (r.course0) r.course0.best = r.run; }
}
// Runengrab: gespeichert wird in der Rangliste nur eine neue tiefste Tiefe
const grab = new SaveStore(store.mode, swap => { if (!view.startsWith('camp')) return; if (swap) act_dress(); if (!ui.querySelector('input, .gsheet')) show('camp'); }); // die Koop-Seite zeigt nur an, ob es einen Helden gibt
const act_dress = () => { if (scene instanceof Camp && grab.S) { scene.S = grab.S; scene.dress(); } };
const delve = (depth, koop) => { audio.unlock(); view = 'race'; pref.mode = 'grab'; scene = null; scene = new Delve({ ...ctx('grab'), save: grab, onEnd: r => { if (scene === r) show('grabend', r); }, score: r => { store.add('run', me, { game: r.depth < 0 ? 'zwilling' : 'grab', time: Math.abs(r.depth), lv: grab.S.lv, w: grab.S.eq.waffe.w, sec: Math.round(r.st.t), ...(r.with && { koop: r.with }) }); refresh(); } }, depth, koop); };
const lobby = makeLobby({ me: () => player(me), save: grab, toast, show: (v, a) => show(v, a), view: () => view, scene: () => scene, busy: () => view === 'race' || view === 'replay' || view === 'hello', enter: delve });
const camp = makeCamp({
  koop: () => lobby, save: grab, toast, show: (v, a) => show(v, a), view: () => view, scene: () => scene, isTouch: () => input.isTouch(), dress: act_dress,
  enter(depth) { if (lobby.mate) { audio.unlock(); lobby.start(depth); } else delve(depth); },
});
function ended(r) { if (scene !== r) return; hud.hidden = true; show('result', r); }
const randomCourse = () => ({ seed: 'z' + Math.floor(Math.random() * 1e6), world: { place: PLACES[Math.floor(Math.random() * PLACES.length)], weather: diceWeather() }, best: null });

/* ---------- Seiten ---------- */
const nav = on => `<nav class="nav">${[['home', 'Spielen'], ['scores', 'Highscores'], ['more', 'Mehr']].map(([k, n]) => `<button data-a="go" data-v="${k}" class="${on === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
const tabs = (on, a) => `<div class="modes" role="group" aria-label="Spiel">${Object.entries(GAMES).filter(([, g]) => !g.in).map(([k, g]) => `<button data-a="${a}" data-v="${k}" class="${on === k ? 'on' : ''}"><i>${g.icon}</i>${g.name}</button>`).join('')}</div>`;
const one = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const detail = r => (r.game === 'schiff' ? `${one(r.jumps, 'Sprung', 'Sprünge')} · ${r.vmax} km/h` : r.game === 'auto' ? `${one(r.drifts, 'Turbo', 'Turbos')} · ${r.vmax} km/h` : rune(r.game) ? `${depthName(r.game === 'grab' ? r.time : -r.time)} · Level ${num(r.lv || 1)} · ${WEAPONS[r.w]?.short || ''}${r.koop ? ` · mit ${esc(r.koop)}` : ''}` : `${r.kills} besiegt · Serie ${r.streak}`);
const howPage = { schiff: 'how', auto: 'carhow', klinge: 'klingehow', grab: 'grabhow' };
let draft = null;

const pages = {
  ...camp.pages, ...lobby.pages,
  hello() {
    const d = (draft ||= { name: me || params.get('ich') || '', color: me ? player(me).color : COLORS[Math.floor(Math.random() * 11)], emblem: me ? player(me).emblem : EMBLEMS[Math.floor(Math.random() * EMBLEMS.length)] });
    return `<main class="page"><h2>${me ? 'Dein Aussehen' : 'Wer spielt?'}</h2><p class="dim">${me ? 'Farbe und Wappen gelten in allen Spielen.' : 'Vier Spiele, ein Ziel: der Highscore.'}</p>
    <label class="l" for="nm">Dein Name</label><input class="field" id="nm" maxlength="14" autocomplete="off" value="${esc(d.name)}" ${me ? 'disabled' : ''} placeholder="z. B. Smilla">
    <label class="l">Farbe</label><div class="pick">${COLORS.map(c => `<button data-a="color" data-v="${c}" class="${c === d.color ? 'on' : ''}" style="background:${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
    <label class="l">Wappen</label><div class="pick">${EMBLEMS.map(c => `<button data-a="emblem" data-v="${c}" class="${c === d.emblem ? 'on' : ''}">${c}</button>`).join('')}</div>
    <div class="stack"><button class="btn main" data-a="saveme">${me ? 'Speichern' : 'Los geht’s'}</button>${me ? '<button class="btn" data-a="go" data-v="more">Abbrechen</button>' : ''}</div></main>`;
  },
  home() {
    const g = pref.mode, R = K.ranking(S, g), i = R.findIndex(r => r.user === me), top = R[0];
    return `<header class="top"><h1>${GAMES[g].name}</h1><p class="lead">${GAMES[g].text}</p>${top ? `<div class="wx"><span>Highscore: ${esc(top.user)}, ${score(g, top.time)}</span></div>` : ''}</header><div class="grow"></div>
    <section class="dock">${tabs(g, 'mode')}<button class="btn main" data-a="play">${g === 'grab' ? 'Ins Lager' : 'Spielen'}<small>${g === 'grab' && grab.S ? `Level ${grab.S.lv} · als Nächstes Tiefe ${grab.S.max + 1}` : i < 0 ? 'noch keine eigene Bestleistung' : `deine Bestleistung: ${score(g, R[i].time)} · Platz ${i + 1}`}</small></button>
    <div class="row">${g === 'grab' ? '<button class="btn" data-a="koop">🤝 Zu zweit</button>' : ''}${g === 'klinge' || g === 'grab' ? '' : '<button class="btn" data-a="random">Zufallsstrecke</button>'}<button class="btn" data-a="go" data-v="${howPage[g]}">So geht’s</button></div>${store.pending ? `<p class="sm dim">Kein Netz: ${one(store.pending, 'Eintrag wird', 'Einträge werden')} später übertragen.</p>` : ''}</section>${nav('home')}`;
  },
  scores() {
    const R = K.ranking(S, board);
    return `<main class="page"><h2>Highscores</h2>${tabs(GAMES[board].in || board, 'board')}${rune(board) ? `<div class="gtabs" style="margin-bottom:14px">${[['grab', 'Allein und zu zweit'], ['zwilling', '♊ Zwillingsgräber']].map(([k, n]) => `<button data-a="board" data-v="${k}" class="${board === k ? 'on' : ''}">${n}</button>`).join('')}</div>` : ''}${R.length ? `<div class="list">${R.map((r, i) => `<${rune(board) ? 'div' : 'button'} class="li ${r.user === me ? 'me' : ''}" ${rune(board) ? '' : `data-a="run" data-v="${esc(r.id)}" aria-label="Replay von ${esc(r.user)} ansehen"`}><span class="pl">${i + 1}</span>${sail(r.user)}<div><b>${esc(r.user)}</b><span class="dim sm">${detail(r)}</span></div><span class="pts num">${score(board, r.time)}</span>${rune(board) ? '</div>' : '<span class="see">▶</span></button>'}`).join('')}</div><p class="dim sm" style="margin-top:12px">${board === 'zwilling' ? 'Es zählt die höchste geschaffte Stufe. Zwillingsgräber gibt es nur zu zweit.' : board === 'grab' ? 'Es zählt die tiefste geschaffte Tiefe, bei Gleichstand, wer sie zuerst erreicht hat.' : 'Antippen zeigt das Replay.'}</p>${board !== 'klinge' && !rune(board) && R.length > 1 ? '<div class="stack"><button class="btn" data-a="all">Alle gleichzeitig ansehen</button></div>' : ''}` : '<p class="dim" style="margin-top:14px">Noch kein Eintrag. Der erste Lauf ist automatisch der Highscore.</p>'}</main>${nav('scores')}`;
  },
  result(r) {
    const R = K.ranking(S, r.game), pl = R.findIndex(x => x.user === me) + 1, x = r.extra, b = r.before, d = b ? Math.abs(r.time - b.time) : 0, long = GAMES[r.game].longer;
    const head = !r.ranked ? 'Zufallsstrecke' : r.newBest ? (pl === 1 ? 'Neuer Highscore!' : `Neue Bestleistung, Platz ${pl}`) : `Du bleibst auf Platz ${pl}`;
    const stats = r.game === 'schiff' ? [[x.jumps, 'Sprünge'], [num(x.air, 1) + ' s', 'längster Flug'], [x.vmax, 'km/h Spitze'], [x.hits, 'Crashs']] : r.game === 'auto' ? [[x.vmax, 'km/h Spitze'], [x.drifts, 'Turbos'], [x.hits, 'Crashs']] : [[x.kills, 'besiegt'], [x.streak, 'beste Serie'], [x.tips, 'Klingenspitze'], [x.wave, 'Wellen']];
    const next = r.ranked && pl > 1 ? R[pl - 2] : null;
    return `<main class="page"><p class="day" style="color:var(--gold);font-weight:700">${head}</p><p class="big">${K.fmt(r.time)}</p>${b ? `<p class="dim">${num(d, 2)} s ${long ? (r.newBest ? 'länger' : 'kürzer') : r.newBest ? 'schneller' : 'langsamer'} als deine ${r.newBest ? 'alte ' : ''}Bestleistung</p>` : ''}${x.by ? `<p class="dim">Zuletzt getroffen von: ${esc(x.by)}</p>` : ''}
    <div class="stats">${stats.map(([n, t]) => `<div><b>${n}</b>${t}</div>`).join('')}</div>${next ? `<p>Als Nächstes: <b>${esc(next.user)}</b> mit ${K.fmt(next.time)}</p>` : ''}
    <div class="stack"><button class="btn main" data-a="again">Noch mal</button><button class="btn" data-a="myreplay">Replay ansehen</button>${r.ranked ? '<button class="btn" data-a="scores">Highscores</button>' : '<button class="btn" data-a="random">Andere Zufallsstrecke</button>'}<button class="btn" data-a="go" data-v="home">Zur Spielauswahl</button></div></main>`;
  },
  how() {
    return `<main class="page"><h2>Gold: drücken. Sonst: loslassen.</h2><div class="how"><canvas></canvas></div>
    <p>Dein Finger macht das Schiff schwer. Schwer saust es den Wellenberg <b>hinunter</b>, kommt aber kaum wieder <b>hinauf</b>. Deshalb nur drücken, wo das Wasser golden ist.</p>
    <p>${pref.steer === 'tilt' ? 'Zum Lenken kippst du das Handy nach links oder rechts.' : 'Zum Lenken wischst du mit dem linken Daumen, gedrückt wird mit dem rechten.'} Goldene Ringe geben Rückenwind, um Felsen fährst du herum oder springst darüber.</p>
    <p class="dim sm">Am Computer: Pfeiltasten lenken, Leertaste drückt.</p>
    <div class="stack"><button class="btn main" data-a="howgo" data-v="play">Ins Rennen</button><button class="btn" data-a="howgo" data-v="random">Erst üben<small>Zufallsstrecke, die ersten Wellen in Zeitlupe</small></button><button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;
  },
  carhow() {
    return `<main class="page"><h2>Driften macht schnell</h2><p>Das Auto gibt von selbst Gas. Tempo baust du über die Kurven auf.</p>
    <h3>Drift</h3><p>Lenk in die Kurve und halte dabei ${pref.steer === 'tilt' ? 'den Finger aufs Display' : 'den rechten Daumen'}. Stärker einlenken macht den Drift enger, gegenlenken weiter.</p>
    <h3>Turbo</h3><p>Die Funken zeigen die Ladung: <b style="color:#4cc3ff">Blau</b>, <b style="color:#ff9a2e">Orange</b>, <b style="color:#d65bff">Lila</b>. Loslassen zündet den Turbo. Folgt gleich der nächste Drift, zählt es als Kette und bringt mehr.</p>
    <h3>Gänge</h3><p>Jeder Turbo und jedes blaue Feld füllt die Ganganzeige. Jeder Gang hebt dein Höchsttempo dauerhaft an. Wer in die Leitplanke kracht, fällt zurück.</p>
    <h3>Nitro</h3><p>Driften füllt die Nitroflasche. Zünde sie auf der Geraden.</p>
    <p class="dim sm" style="margin-top:18px">Am Computer: Pfeiltasten lenken, Leertaste driftet, Pfeil hoch zündet Nitro.</p>
    <div class="stack"><button class="btn main" data-a="play">Losfahren</button><button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;
  },
  klingehow() {
    return `<main class="page"><h2>Triff sauber, werde schneller</h2><p>Von allen Seiten steigen Gegner aus dem Meer. Halte so lange durch, wie du kannst.</p>
    <h3>Steuerung</h3><p>${input.isTouch() ? 'Links ziehen zum Laufen, rechts tippen zum Zuschlagen. Der Hieb geht automatisch auf den nächsten Gegner, auf den richtigen Moment kommt es an.' : 'WASD oder Pfeiltasten zum Laufen, Mausklick oder Leertaste zum Zuschlagen. Der Hieb geht zum Mauszeiger.'} Er deckt ein Drittel des Kreises um dich ab und trifft alle Gegner darin.</p>
    <h3>Klingenspitze</h3><p>Triffst du mit der äußeren Spitze des Schwerts, zählt es doppelt: für den Schaden und für die Serie.</p>
    <h3>Serie</h3><p>Jeder Treffer erhöht sie. Mit jeder Rauschstufe läufst und schlägst du schneller und weiter. Ein Schlag ins Leere halbiert die Serie, ein Treffer gegen dich beendet sie.</p>
    <h3>Boni</h3><p>Leuchtet <b>Wirbelschlag</b>, trifft dein nächster Hieb rundherum. Lange Serien bringen außerdem Herzen zurück.</p>
    <h3>Gegner</h3><p>Wer rot aufleuchtet, greift gleich an. Wölfe springen, Schilde brauchen einen Schlag extra, Pfeile kannst du aus der Luft schlagen, und vor dem Troll läufst du besser aus dem roten Kreis.</p>
    <div class="stack"><button class="btn main" data-a="play">Kämpfen</button><button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;
  },
  more() {
    return `<main class="page"><h2>Mehr</h2>${store.mode === 'local' ? '<p class="warn">Noch keine Google-Tabelle verbunden. Ergebnisse bleiben auf diesem Handy.</p>' : store.mode === 'demo' ? '<p class="warn">Das ist die Demo mit erfundener Crew. Nichts wird gespeichert.</p>' : ''}
    <div class="list"><button class="li" data-a="ship">${sail(me)}<div><b>${esc(me)}</b><span class="dim sm">Farbe und Wappen ändern</span></div></button></div>
    <h3>Lenken bei Schiff und Auto</h3><div class="row"><button class="chip ${pref.steer === 'tilt' ? 'on' : ''}" data-a="steer" data-v="tilt">Handy kippen</button><button class="chip ${pref.steer === 'touch' ? 'on' : ''}" data-a="steer" data-v="touch">Linker Daumen</button></div>
    ${pref.steer === 'tilt' ? `<label class="l">Empfindlichkeit</label><div class="row">${[[0.7, 'ruhig'], [1, 'normal'], [1.5, 'flott']].map(([v, n]) => `<button class="chip ${pref.sens === v ? 'on' : ''}" data-a="sens" data-v="${v}">${n}</button>`).join('')}</div>` : ''}
    <div class="stack"><button class="btn" data-a="mute">Ton ${pref.mute ? 'einschalten' : 'ausschalten'}</button><button class="btn" data-a="gold">Goldene Wellen ${pref.gold ? 'ausschalten' : 'einschalten'}</button></div>
    <h3>Highscores</h3><p>Es zählt dein bester Lauf je Spiel, du kannst beliebig oft antreten. Schiff und Auto fahren dafür immer dieselbe Strecke bei gleichem Wetter. Zufallsstrecken sind nur zum Spaß. Im Runengrab zählt die tiefste geschaffte Tiefe.</p>
    <p class="dim sm" style="margin-top:20px">3D: three.js</p><div class="stack">${store.mode !== 'demo' ? '<button class="btn" data-a="demo">Demo mit erfundener Crew ansehen</button>' : '<button class="btn" data-a="undemo">Demo verlassen</button>'}</div></main>${nav('more')}`;
  },
};

const syncMute = () => { audio.mute(pref.mute); const b = $('#snd'); b.textContent = pref.mute ? '🔇' : '🔊'; b.setAttribute('aria-label', pref.mute ? 'Ton einschalten' : 'Ton ausschalten'); };
let fresh = false; // eine neue Fassung ist geladen: beim nächsten ruhigen Moment neu starten
function show(v, arg) {
  if (me && (pref.mode === 'grab' || v === 'camp' || v === 'koop')) grab.open(me); if (v === 'koop') { pref.mode = 'grab'; camp.rescue(); } if (fresh && v === 'home' && !lobby.busy) return location.reload();
  view = v; const y = ui.querySelector('.page')?.scrollTop, same = show.last === v; show.last = v;
  ui.innerHTML = pages[v](arg); hud.hidden = true;
  if (same && y) ui.querySelector('.page').scrollTop = y;
  if (v === 'how') howAnim(); if (v !== 'result' && v !== 'grabend') backdrop();
}
let backKey;
function backdrop() {
  const p = player(me), g = pref.mode, c = g === 'grab' && ['camp', 'grabpin', 'koop'].includes(view) && grab.S, key = [g, me, p.color, p.emblem, !!c].join(); if (scene?.idle && key === backKey) return; backKey = key; audio.engine(0);
  scene = null; scene = g === 'schiff' ? new Idle(WORLDS.schiff) : g === 'auto' ? new CarIdle(ctx('auto'), WORLDS.auto, SEEDS.auto) : g === 'grab' ? (c ? new Camp(ctx('grab'), grab.S) : new GrabIdle(ctx('grab'))) : new FightIdle(ctx('klinge'));
}
async function reload() { if (pref.mode === 'grab' && grab.S) grab.sync(); await store.sync(); refresh(); if (view === 'home' || view === 'scores') show(view); }

/* Erklärung: Seitenansicht mit derselben Physik wie im Rennen */
function howAnim() {
  const c = ui.querySelector('.how canvas'), W = c.parentNode.clientWidth, H = 300, D = Math.min(devicePixelRatio || 1, 2), g = c.getContext('2d'); c.width = W * D; c.height = H * D; c.style.height = H + 'px';
  const course = { ...K.makeCourse({ weather: { wind: 25, wave: 1.6, period: 7 } }, 'lehre'), obs: [], boosts: [], len: 1e9 }; course.waves = course.waves.slice(0, 1);
  const st = K.newState(course), sx = W / 95, sy = 9, Y = h => 150 - h * sy, S0 = 30; let last = performance.now(), acc = 0, down = false;
  const hs = s => K.wave(course.waves, 0, s, st.t).hs;
  const loop = now => {
    if (!c.isConnected) return; requestAnimationFrame(loop);
    acc += Math.min(0.1, (now - last) / 1000) * 0.6; last = now;
    while (acc > K.DT) { acc -= K.DT; down = hs(st.s) < -0.03; K.step(st, { steer: 0, press: down }, course); st.ev.length = 0; }
    g.setTransform(D, 0, 0, D, 0, 0); const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#2b6a94'); sky.addColorStop(1, '#a9d3e2'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const s0 = st.s - S0, P = []; for (let x = 0; x <= W + 4; x += 4) { const s = s0 + x / sx, w = K.wave(course.waves, 0, s, st.t); P.push([x, Y(w.h), w.hs < -0.03]); }
    g.fillStyle = '#0f5f73'; g.beginPath(); g.moveTo(0, H); for (const p of P) g.lineTo(p[0], p[1]); g.lineTo(W, H); g.fill();
    for (let i = 1; i < P.length; i++) { g.strokeStyle = P[i][2] ? '#ffc83d' : '#d9f1f5'; g.lineWidth = P[i][2] ? 11 : 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(P[i - 1][0], P[i - 1][1]); g.lineTo(P[i][0], P[i][1]); g.stroke(); }
    const w = K.wave(course.waves, 0, st.s, st.t), a = Math.atan((st.air ? st.vy / st.v : w.hs) * -sy / sx);
    g.save(); g.translate(S0 * sx, Y(st.y) - 6); g.rotate(a); g.fillStyle = '#6b4122'; g.beginPath(); g.moveTo(-28, -10); g.quadraticCurveTo(-20, 9, 0, 9); g.quadraticCurveTo(20, 9, 30, -22); g.quadraticCurveTo(20, -5, 0, -5); g.quadraticCurveTo(-18, -5, -28, -10); g.fill(); g.fillStyle = '#3c2412'; g.fillRect(-1.5, -48, 3, 44); g.fillStyle = player(me).color; g.beginPath(); g.moveTo(-15, -46); g.lineTo(13, -46); g.quadraticCurveTo(22, -28, 13, -12); g.lineTo(-15, -12); g.quadraticCurveTo(-6, -28, -15, -46); g.fill(); g.restore();
    const fx = W - 58, fy = H - 46; g.fillStyle = down ? '#ffc83d' : 'rgba(5,22,33,.55)'; g.strokeStyle = down ? '#fff' : 'rgba(255,255,255,.6)'; g.lineWidth = 3; g.beginPath(); g.arc(fx, fy, down ? 27 : 32, 0, 7); g.fill(); g.stroke(); g.font = '30px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('👆', fx, fy + (down ? 3 : -5));
    g.font = '800 27px "Avenir Next Condensed","Roboto Condensed","Arial Narrow",system-ui,sans-serif'; g.textAlign = 'right'; g.fillStyle = down ? '#ffc83d' : '#fff'; g.fillText(down ? 'Finger drauf' : 'Finger weg', fx - 44, fy);
  }; requestAnimationFrame(loop);
}

/* ---------- Aktionen ---------- */
const act = {
  ...camp.act, ...lobby.act,
  go(v) { draft = null; show(v); if ((v === 'home' || v === 'scores') && store.mode === 'api') reload(); },
  mode(v) { pref.mode = board = v; savePref(); show('home'); },
  board(v) { board = v; show('scores'); },
  scores() { board = pref.mode; act.go('scores'); },
  play() { if (pref.mode === 'schiff' && !pref.how) return show('how'); return play(pref.mode); },
  random() { return play(pref.mode, randomCourse()); },
  howgo(v) { pref.how = true; savePref(); act[v](); },
  again() { return play(scene.game, scene.course0); },
  pause() { scene.pause?.(); },
  resume() { ui.innerHTML = ''; scene.paused = false; scene.resumed?.(); },
  quit() { show('home'); },
  run(v) { const r = S.runs.find(x => x.id === v); if (r) return openReplay(r.game, [r], 'scores'); },
  all() { return openReplay(board, K.ranking(S, board).slice(0, 8), 'scores'); },
  myreplay() { const r = scene; return openReplay(r.game, [r.run], r, r.course0); },
  rclose() { const b = scene.back; audio.engine(0); if (b === 'scores') return show(b); show('result', (scene = b)); },
  rplay() { const p = scene.pl; if (!scene.playing && p.t >= p.end - 0.02) p.seek(0); scene.playing = !scene.playing; scene.ui(); },
  rspeed() { scene.speed = { 0.5: 1, 1: 2, 2: 4, 4: 0.5 }[scene.speed]; scene.ui(); },
  rcam() { scene.pl.cam = scene.pl.cam === 'chase' ? 'side' : 'chase'; },
  rfollow(v) { scene.f = scene.pl.f = +v; scene.ui(); },
  gold() { pref.gold = !pref.gold; savePref(); show('more'); },
  ship() { draft = null; show('hello'); },
  color(v) { draft.name = $('#nm').value; draft.color = v; show('hello'); }, emblem(v) { draft.name = $('#nm').value; draft.emblem = v; show('hello'); },
  saveme() {
    const n = me || $('#nm').value.trim().replace(/\s+/g, ' ').replace(/^[=+\-@']+/, '').slice(0, 14); if (!n) return toast('Wie heißt du?');
    const known = Object.keys(S.players).find(p => p.toLowerCase() === n.toLowerCase());
    if (!me && known && !confirm(`${known} spielt schon mit. Bist du das?`)) return;
    me = me || known || n; if (!DEMO) local.set(PK + 'me', me); store.add('player', me, { color: draft.color, emblem: draft.emblem }); draft = null; refresh(); show(lobby.invited ? 'koop' : 'home');
  },
  steer(v) { pref.steer = v; savePref(); show('more'); if (v === 'tilt') input.askTilt(); }, sens(v) { pref.sens = +v; savePref(); show('more'); },
  mute() { pref.mute = !pref.mute; savePref(); audio.unlock(); syncMute(); $('#snd').blur(); if (view === 'more') show('more'); },
  demo() { location.search = '?demo'; }, undemo() { location.search = ''; },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; act[b.dataset.a]?.(b.dataset.v); });

/* ---------- Start ---------- */
async function boot() {
  try { gfx = new World($('#c')); } catch (e) { console.error(e); ui.innerHTML = '<p class="boot">Dieser Browser kann leider kein 3D anzeigen.</p>'; return; }
  gfx.onThunder = () => audio.thunder(); syncMute();
  if (params.has('koop')) { lobby.invite(params.get('koop')); const u = new URL(location.href); u.searchParams.delete('koop'); history.replaceState(null, '', u); } // Einladungslink
  if (DEMO) fillDemo(store, WORLDS, me);
  refresh(); store.onchange = () => { refresh(); if (view === 'home') show('home'); };
  if (!me) { show('hello'); store.sync().then(refresh); } else { show(lobby.invited ? 'koop' : 'home'); reload(); }
  let last = performance.now();
  const loop = now => { const dt = Math.min(0.1, (now - last) / 1000); last = now; try { scene?.frame(dt); } catch (e) { if (!loop.err) console.error(e); loop.err = 1; } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  addEventListener('online', () => reload());
  if ('serviceWorker' in navigator && location.hostname !== 'localhost') {
    const sw = navigator.serviceWorker; let had = !!sw.controller; sw.addEventListener('controllerchange', () => { if (had) { fresh = true; if (view === 'home') show('home'); } had = true; });
    sw.register('sw.js', { updateViaCache: 'none' }).then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
  }
}
if (params.has('debug')) window.SF = { get scene() { return scene; }, get gfx() { return gfx; }, grab, store, K, act, input, pref, lobby };
boot();
