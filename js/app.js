// Ablauf und Oberfläche.
import { CFG, PLACES, COLORS, EMBLEMS } from './config.js';
import * as K from './core.js';
import { World, Ship } from './render.js';
import { Store, local, forecast, findPlace, diceWeather, fillDemo } from './net.js';
import { audio } from './audio.js';
import * as F from './flow.js';

const $ = s => document.querySelector(s), ui = $('#ui'), hud = $('#hud');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const params = new URLSearchParams(location.search), DEMO = params.has('demo');
const store = new Store(DEMO ? 'demo' : CFG.API ? 'api' : 'local');
const PK = DEMO ? 'sf-demo-' : 'sf-';
const pref = Object.assign({ steer: 'tilt', sens: 1, mute: false, taught: false, how: false, gold: true }, local.get(PK + 'pref', {}));
const savePref = () => local.set(PK + 'pref', pref);
let me = DEMO ? 'Du' : local.get(PK + 'me', null);
let S, today = 0, gfx, scene = null, view = 'home', worldNote = '', busy = false;

const player = n => S.players[n] || { name: n, color: '#f0ece0', emblem: '⚓' };
const sail = n => { const p = player(n); return `<span class="sail" style="background:${esc(p.color)}">${esc(p.emblem)}</span>`; };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); };
const num = (v, d = 0) => Number(v).toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: d });
const wxText = w => { const c = w.code, n = c >= 95 ? 'Gewitter' : K && c >= 85 ? 'Schneeschauer' : c >= 80 ? 'Schauer' : c >= 71 && c <= 77 ? 'Schnee' : c >= 61 ? 'Regen' : c >= 51 ? 'Niesel' : c >= 45 ? 'Nebel' : c === 3 ? 'bedeckt' : c === 2 ? 'wolkig' : c === 1 ? 'heiter' : 'klar'; return n; };
const wxLine = w => `<span>Wind ${num(w.wind)} km/h</span>${w.wave != null ? `<span>Wellen ${num(w.wave, 1)} m</span>` : ''}<span>${num(w.temp)} °C</span><span>${wxText(w)}</span>`;
const isOver = () => today > CFG.DAYS, isOn = () => today >= 1 && today <= CFG.DAYS;
const attemptKey = () => PK + 'try-' + (S.start || '') + '-' + today + '-' + me;
const triesUsed = () => Math.max(S.runs.filter(r => r.day === today && r.user === me).length, DEMO ? 0 : local.get(attemptKey(), 0));
const myRun = d => K.dayRanking(S, d).find(e => e.user === me);
const dayName = d => (d === CFG.DAYS ? 'Finale' : 'Tag ' + d);

function refresh() {
  S = store.state;
  const start = S.start || CFG.START;
  S.start = start;
  today = start ? K.dayNumber(start) : 0;
}

/* ---------- Tag vorbereiten ---------- */
async function ensureWorld() {
  if (!isOn() || S.worlds[today] || busy) return;
  busy = true; const day = today;
  try {
    if (store.mode === 'api' && !store.fresh && !(await store.sync())) throw new Error('offline');
    refresh(); if (S.worlds[day]) return;
    const pl = K.placeFor(S, day, PLACES); let weather;
    try { [weather] = await forecast([pl.place], K.dateKey()); } catch { weather = diceWeather(day + pl.place.n); }
    await store.putWorld(day, me || 'Sturmfahrt', { place: pl.place, by: pl.by, rank: pl.rank, weather, traps: K.trapsFor(S, day), kraken: K.krakenOwner(S, day) });
    refresh();
  } catch { worldNote = 'Kein Netz. Das Tagesrennen lädt, sobald du wieder Empfang hast. Üben geht trotzdem.'; } finally { busy = false; }
}

let practice = null;
async function practiceWorld() {
  if (S.worlds[Math.min(today, CFG.DAYS)]) return S.worlds[Math.min(today, CFG.DAYS)];
  if (practice) return practice;
  let weather; try { [weather] = await forecast([CFG.FIRST_PLACE], K.dateKey()); } catch { weather = diceWeather('uebung'); }
  return (practice = { place: CFG.FIRST_PLACE, weather, traps: [] });
}

/* ---------- Szenen ---------- */
class Idle {
  constructor(world) { this.world = world; this.course = K.makeCourse({ ...world, traps: [] }, 'hafen', 1); gfx.setSky(world, Date.now()); gfx.setCourse(this.course, world, { empty: true }); gfx.ships.clear(); this.ship = new Ship(player(me), false); gfx.ships.add(this.ship.g); this.t = 0; this.s = 40; }
  frame(dt) { this.t += dt; this.s += dt * 3; const w = K.wave(this.course.waves, 0, this.s, this.t); const p = { s: this.s, x: 0, y: w.h, slope: w.hs, hx: w.hx, vx: 0, v: 3 }; this.ship.pose(p, dt, this.t); gfx.frame(p, this.t, dt, 'idle'); audio.amb(0, this.world.weather.wind / 90, false); }
}

const input = {
  steer: 0, press: false, tilt: 0, tiltOk: false, keys: {}, touches: new Map(), stick: null,
  read() {
    const k = this.keys; let s = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0), p = !!(k.Space || k.ArrowDown);
    const thumb = pref.steer === 'touch' || !this.tiltOk; this.stick = null;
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
const cv = $('#c');
cv.addEventListener('pointerdown', e => { if (!(scene instanceof Race)) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* egal */ } input.touches.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX }); });
cv.addEventListener('pointermove', e => { const t = input.touches.get(e.pointerId); if (t) t.x = e.clientX; });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, e => input.touches.delete(e.pointerId));
addEventListener('contextmenu', e => { if (e.target === cv) e.preventDefault(); });
addEventListener('keydown', e => { if (scene instanceof Race && !scene.over) { input.keys[e.code] = true; if (['Space', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.code === 'Escape') scene.pause(); } });
addEventListener('keyup', e => { input.keys[e.code] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (scene instanceof Race) scene.pause(); } else if (store.mode === 'api' && view === 'home') reload(); });

class Race {
  constructor(world, seed, day, ghosts, ranked, flow) {
    this.flow = flow; this.world = world; this.day = day; this.ranked = ranked; this.seed = seed;
    this.course = flow ? F.makeFlowCourse(world, seed) : K.makeCourse(world, seed, day); this.st = flow ? F.newFlowState(this.course) : K.newState(this.course); this.rec = new K.Recorder(); this.acc = 0; this.pre = -3.2; this.lastCount = 9;
    gfx.setSky(world, Date.now()); gfx.setCourse(this.course, world); gfx.ships.clear(); gfx.camP.z = 1e5;
    this.ghosts = ghosts.map(g => { const ship = new Ship(player(g.user), true, true); gfx.ships.add(ship.g); return { ...g, tr: K.decodeTrack(g.track), ship, p: {} }; });
    this.ship = new Ship(player(me), false); gfx.ships.add(this.ship.g); input.touches.clear(); input.keys = {};
    this.lead = this.ghosts.slice().sort((a, b) => a.time - b.time)[0]; this.best = K.dayRanking(S, day)[0]?.run.time;
    const thumb = pref.steer === 'touch' || !input.tiltOk; this.teach = flow ? !pref.flowTaught : !pref.taught;
    ui.innerHTML = ''; hud.hidden = false;
    hud.innerHTML = `<div class="prog">${this.ghosts.map(g => `<i style="background:${esc(player(g.user).color)}"></i>`).join('')}<i class="me" style="background:${esc(player(me).color)}"></i></div><div class="time">0:00.0</div><div class="gap"></div><div class="spd"><b>0</b><small>km/h</small></div><div class="pop"></div>${flow ? '<div class="rush"><b></b><div>' + '<i><u></u></i>'.repeat(4) + '</div></div><div class="load"><i></i></div>' : ''}<div class="teach" ${this.teach ? '' : 'hidden'}></div><div class="count"></div>${thumb ? '<div class="zones"><span>Hier wischen: lenken</span><span>Hier drücken</span></div>' : ''}<div class="stick" hidden><i></i></div><button data-a="pause" aria-label="Pause">II</button>`;
    this.el = Object.fromEntries(['time', 'gap', 'pop', 'teach', 'count', 'stick', 'zones'].map(c => [c, hud.querySelector('.' + c)])); this.el.spd = hud.querySelector('.spd b'); this.dots = [...hud.querySelectorAll('.prog i')];
    if (flow) { this.el.rush = hud.querySelector('.rush b'); this.el.bars = [...hud.querySelectorAll('.rush u')]; this.el.load = hud.querySelector('.load'); this.el.loadI = hud.querySelector('.load i'); }
    audio.horn(false);
  }
  pause() { if (this.paused || this.over) return; this.paused = true; input.touches.clear(); audio.amb(0, 0, false); audio.load(0); ui.innerHTML = `<div class="pause"><h2>Pause</h2><button class="btn main" data-a="resume">Weiterfahren</button><button class="btn" data-a="quit">Rennen aufgeben</button>${this.ranked ? '<p class="dim sm">Aufgeben kostet den Versuch.</p>' : ''}</div>`; }
  pop(big, small, long) { const p = this.el.pop; p.innerHTML = esc(big) + (small ? `<small>${esc(small)}</small>` : ''); p.classList.remove('go'); p.classList.toggle('long', !!long); void p.offsetWidth; p.classList.add('go'); }
  frame(dt) {
    if (this.paused) dt = 0;
    if (this.teach && !this.ranked && this.pre >= 0 && !this.over && this.st.t < (this.flow ? 18 : 25)) dt *= 0.65; // erste Wellen in Zeitlupe
    const st = this.st;
    if (this.pre < 0) {
      this.pre += dt; const n = Math.ceil(-this.pre); if (n !== this.lastCount && n <= 3) { this.lastCount = n; this.el.count.textContent = n > 0 ? n : ''; n > 0 ? audio.tone(330, 330, 0.15, 0.2) : audio.horn(true); }
      const w = K.wave(this.course.waves, 0, 0, Math.min(0, this.pre)); const p = { s: 0, x: 0, y: w.h, slope: w.hs, hx: w.hx, v: 6, vx: input.read().steer * 6 }; st.y = w.h;
      this.draw(p, Math.min(0, this.pre), dt); if (this.pre >= 0) { this.el.count.textContent = ''; this.pop('Los!'); } return;
    }
    if (!this.over) { this.acc = Math.min(this.acc + dt, 0.25); input.read(); while (this.acc >= K.DT && !st.done) { this.acc -= K.DT; this.flow ? F.flowStep(st, input, this.course) : K.step(st, input, this.course); this.rec.tick(st); } this.events(); }
    else { this.after += dt; st.s += st.v * dt; st.v = Math.max(5, st.v - dt * 9); st.x *= 1 - dt; }
    let p; const vt = st.done ? st.t + this.after : st.t + this.acc;
    if (this.over) { const w = K.wave(this.course.waves, st.x, st.s, vt); p = { s: st.s, x: st.x, y: w.h, slope: w.hs, hx: w.hx, v: st.v, vx: 0 }; }
    else { const w = K.wave(this.course.waves, st.x + st.vx * this.acc, st.s + st.v * this.acc, vt); p = { s: st.s + st.v * this.acc, x: st.x + st.vx * this.acc, y: st.air ? Math.max(st.y + st.vy * this.acc, w.h) : w.h, slope: st.air ? st.vy / Math.max(st.v, 6) : w.hs, hx: w.hx, air: st.air, press: st.press, stun: st.stun > 0, spin: st.spin > 0, v: st.v, vx: st.vx }; }
    this.draw(p, vt, dt);
    if (this.over) return;
    this.el.time.textContent = K.fmt(st.t).slice(0, -1); this.el.spd.textContent = Math.round(st.v * 3.6);
    if (this.lead) { const g = st.t - K.timeAt(this.lead.tr, st.s); this.el.gap.textContent = `${g > 0 ? '+' : '−'}${num(Math.abs(g), 1)} s auf ${this.lead.user}`; this.el.gap.className = 'gap ' + (g > 0 ? 'plus' : 'minus'); }
    if (this.el.zones && st.t > 6) this.el.zones.hidden = true;
    if (input.stick) { const s = input.stick; this.el.stick.hidden = false; this.el.stick.style.left = s.x0 + 'px'; this.el.stick.style.top = s.y0 + 'px'; this.el.stick.firstChild.style.transform = `translateX(${input.steer * 40}px)`; } else this.el.stick.hidden = true;
    if (this.flow) this.flowHud();
    else if (this.teach) {
      const w = K.wave(this.course.waves, st.x, st.s + st.v * 0.1, st.t + 0.1), dn = w.hs < -0.03, ok = dn === input.press, key = dn + '|' + ok;
      if (this.ranked && st.t > 40) { this.el.teach.hidden = true; this.teach = false; } else if (key !== this.tk) { this.tk = key; this.el.teach.className = 'teach ' + (dn ? 'dn' : 'up') + (ok ? ' ok' : ''); this.el.teach.innerHTML = `<i></i><b>${dn ? 'Finger drauf' : 'Finger weg'}</b><small>${ok ? 'Genau so' : dn ? 'Gold unterm Schiff: jetzt drücken' : 'Kein Gold: loslassen, sonst bremst du'}</small>`; }
    }
  }
  flowHud() {
    const st = this.st, n = F.stageOf(st.rush), b = F.beat(this.course, st.s, st.t, st.v);
    if (n !== this.hn) { this.hn = n; this.el.rush.textContent = F.STAGES[n]; this.el.rush.parentNode.dataset.n = n; }
    this.el.bars.forEach((u, i) => { u.style.transform = `scaleX(${Math.max(0, Math.min(1, i === 3 ? (n === 3 ? 1 : 0) : st.rush - i))})`; });
    this.el.loadI.style.transform = `scaleX(${Math.min(1, st.charge / 1.4)})`; this.el.load.className = 'load' + (st.charge > 0.99 ? ' full' : '') + (st.press && Math.abs(b.err) <= b.win ? ' now' : '');
    // Trommeln im Takt der Wellen: Kamm = schwerer Schlag. Je höher die Stufe, desto dichter.
    const div = [1, 2, 4, 8][n], beatN = Math.floor((b.rel / 6.28319 + 1) * div + 1e-6) % div; if (beatN !== this.beatN) { this.beatN = beatN; audio.drum(beatN === 0 ? 1 : 0.4); }
    audio.load(st.press && !st.air ? st.charge : 0);
    if (!this.teach) return;
    if (st.perfect >= 5 && st.t > 18 || st.t > 60) { this.teach = false; this.el.teach.hidden = true; return; }
    const now = Math.abs(b.err) <= b.win * F.TUNE.GOOD, up = st.air || (now && (st.charge > 0.15 || !st.press)), ok = st.air || up !== st.press, key = up + '|' + ok + st.air;
    if (key !== this.tk) { this.tk = key; this.el.teach.className = 'teach ' + (up ? 'up' : 'dn') + (ok ? ' ok' : ''); this.el.teach.innerHTML = `<i></i><b>${st.air ? 'Flug!' : up ? 'Loslassen!' : 'Halten'}</b><small>${st.air ? 'Gleich wieder drücken und eintauchen' : up ? 'Roter Streifen am Kamm: jetzt los' : 'Durchs Tal bis zum roten Streifen'}</small>`; }
  }
  draw(p, t, dt) {
    if (this.flow) { p.rush = this.st.rush; p.beat = F.beat(this.course, p.s, t, Math.max(p.v, 12)); }
    this.ship.pose(p, dt, t);
    this.ghosts.forEach((g, i) => { K.sampleTrack(g.tr, Math.max(0, t), this.course.waves, g.p); g.ship.pose(g.p, dt, t); const near = Math.hypot(g.p.s - p.s, g.p.x - p.x); g.ship.mats.forEach(m => { m.opacity = Math.min(0.5, 0.06 + near * 0.03); }); g.ship.label.material.opacity = Math.max(0, Math.min(1, (near - 7) / 8)); this.dots[i].style.left = Math.min(100, g.p.s / this.course.len * 100) + '%'; });
    this.dots[this.dots.length - 1].style.left = Math.min(100, p.s / this.course.len * 100) + '%';
    if (dt && !p.air && p.v > 24 && Math.random() < dt * p.v) gfx.splash({ ...p, s: p.s + 3 }, 2.6, 2);
    gfx.guide = this.flow || pref.gold ? 1 : 0; gfx.frame(p, t, dt); gfx.guide = 0; audio.amb(p.v, this.world.weather.wind / 90, p.air);
  }
  events() {
    const st = this.st, buzz = v => { try { navigator.vibrate?.(v); } catch { /* egal */ } };
    for (const e of st.ev) {
      if (e.k === 'land') { gfx.splash(st, 3 + Math.min(e.impact, 14) * 0.5, 12 + Math.min(e.impact, 14) * 2 | 0); if (e.air > 0.4) audio.land(e.q); if (e.q === 2) this.pop(e.combo > 1 ? `Perfekt ×${e.combo}` : 'Perfekt!', e.air > 1.4 ? num(e.air, 1) + ' s in der Luft' : ''); else if (e.q < 0) { gfx.shake = 1.1; this.pop('Bauchklatscher!'); buzz(60); } else if (e.air > 1.5) this.pop(num(e.air, 1) + ' s Flug'); }
      else if (e.k === 'fire') { gfx.splash(st, 5 + e.q * 2, 14 + e.q * 10); audio.fire(e.q, e.combo); if (e.q === 2) { gfx.kick = 1; this.pop(e.combo > 1 ? `Perfekt ×${e.combo}` : 'Perfekt!', e.power > 1.2 ? 'Kurvenschwung' : ''); buzz(25); } else this.pop('Gut'); }
      else if (e.k === 'miss') this.pop(e.late ? 'Zu spät' : 'Zu früh');
      else if (e.k === 'touch') { gfx.splash(st, 6, 18); audio.land(1); }
      else if (e.k === 'flop') { gfx.splash(st, 10, 45); gfx.shake = 1.2; audio.land(-1); this.pop('Bauchklatscher!', 'Im Flug wieder drücken'); buzz(60); }
      else if (e.k === 'near') { audio.near(); this.pop('Haarscharf!'); buzz(15); }
      else if (e.k === 'stage') { if (e.up) { gfx.kick = 1.6; audio.horn(true); audio.boost(); this.pop(F.STAGES[e.n] + '!', e.n === 3 ? 'Höchste Rauschstufe' : `Rauschstufe ${e.n + 1}`, true); buzz([30, 30, 60]); } }
      else if (e.k === 'boost') { this.course.boosts[e.i].gone = st.t; audio.boost(); this.pop('Rückenwind!'); buzz(20); }
      else if (e.k === 'crash') {
        gfx.shake = e.o.type === 'strudel' ? 0.7 : 2; if (e.o.type !== 'strudel') { audio.crash(); gfx.splash(st, 11, 60); buzz([80, 40, 120]); } else audio.tone(300, 70, 0.9, 0.25, 'sine');
        const n = (K.TRAPS[e.o.type] || K.TRAPS.riff).name;
        if (e.o.trap) this.pop(e.o.by === me ? 'Eigene Falle!' : `${e.o.by}: ${n}!`, e.o.msg ? `„${e.o.msg}“` : '', true); else this.pop('Rumms!');
      } else if (e.k === 'finish') this.finish();
    }
    st.ev.length = 0;
    if (st.done && !this.over) this.finish();
  }
  finish() {
    const st = this.st; this.over = true; this.after = 0; audio.horn(true); this.el.teach.hidden = true; pref[this.flow ? 'flowTaught' : 'taught'] = true; savePref(); audio.load(0); gfx.splash(st, 12, 80);
    const before = K.dayRanking(S, this.day)[0], time = +st.t.toFixed(2);
    if (this.ranked) { this.row = store.add('run', this.day, me, { time, hits: st.hits, jumps: st.jumps, air: +st.bestAir.toFixed(1), vmax: Math.round(st.vmax * 3.6) }, this.rec.toString()); refresh(); }
    else this.practiceRun = { id: 'uebung', user: me, day: this.day, time, hits: st.hits, ts: Date.now(), track: this.rec.toString() };
    this.newBest = this.ranked && (!before || time < before.run.time);
    this.pop(this.newBest ? 'Tagesbestzeit!' : 'Im Ziel!', K.fmt(time), true);
    setTimeout(() => { if (scene === this) { hud.hidden = true; show('result', this); } }, 2300);
  }
}

class Replay {
  // runs: [{id,user,time,hits,ts,track}], opts: { follow, at, clips, back }
  constructor(world, seed, day, runs, opts = {}) {
    this.world = world; this.day = day; this.opts = opts; this.speed = 1; this.playing = true; this.cam = 'chase'; this.t = opts.at ?? 0;
    this.course = opts.flow ? F.makeFlowCourse(world, seed) : K.makeCourse(world, seed, day); gfx.setSky(world, runs[0].ts || Date.now()); gfx.setCourse(this.course, world); gfx.ships.clear();
    this.R = runs.map(r => { const ship = new Ship(player(r.user), false, runs.length > 1); gfx.ships.add(ship.g); return { ...r, tr: K.decodeTrack(r.track), ship, p: {}, was: false }; });
    this.end = Math.max(...this.R.map(r => r.tr.end)) + 1.5; this.f = Math.max(0, this.R.findIndex(r => r.user === opts.follow)); this.clips = opts.clips; this.ci = 0;
    this.obs = Object.fromEntries(this.course.obs.map(o => [o.id, o])); hud.hidden = true; if (this.clips) this.clip(0); this.ui();
  }
  clip(i) { this.ci = i; const c = this.clips[i]; this.f = Math.max(0, this.R.findIndex(r => r.id === c.id)); this.t = Math.max(0, c.t - 2.6); this.stop = c.t + 2.6; this.cam = i % 2 ? 'side' : 'chase'; this.ui(); }
  caption() { if (!this.clips) return ''; const c = this.clips[this.ci], o = this.obs[c.o]; if (!o) return ''; return `${o.by === this.R[this.f].user ? 'Erwischt die eigene Falle' : K.TRAPS[o.type].name + ' von ' + o.by}${o.msg ? ` · „${o.msg}“` : ''}`; }
  ui() {
    const r = this.R[this.f];
    ui.innerHTML = `<div class="rtop"><div><h2>${esc(r.user)}</h2><p>${this.clips ? esc(this.caption()) : `${dayName(this.day)} · ${esc(this.world.place.n)}`}</p><p class="num rt"></p></div><button data-a="rclose">Schließen</button></div>
    <div class="rp">${this.clips ? `<p class="sm">Crash ${this.ci + 1} von ${this.clips.length}</p><div class="row"><button class="btn" data-a="rclip" data-v="-1">Zurück</button><button class="btn" data-a="rclip" data-v="0">Nochmal</button><button class="btn" data-a="rclip" data-v="1">Weiter</button></div>`
      : `<input type="range" min="0" max="${this.end}" step="0.1" value="${this.t}" aria-label="Zeit"><div class="row"><button class="btn" data-a="rplay">${this.playing ? 'Pause' : 'Abspielen'}</button><button class="btn" data-a="rspeed">Tempo ${num(this.speed, this.speed < 1 ? 1 : 0)}×</button><button class="btn" data-a="rcam">Kamera</button></div>${this.R.length > 1 ? `<div class="chips">${this.R.map((x, i) => `<button class="chip ${i === this.f ? 'on' : ''}" data-a="rfollow" data-v="${i}">${esc(x.user)}</button>`).join('')}</div>` : ''}`}</div>`;
    this.range = ui.querySelector('input'); this.rt = ui.querySelector('.rt');
    this.range?.addEventListener('input', () => { this.t = +this.range.value; });
  }
  frame(dt) {
    const slow = this.clips && Math.abs(this.t - (this.stop - 2.6)) < 0.8 ? 0.35 : 1, d = this.playing ? dt * this.speed * slow : 0;
    this.t += d; if (this.t > this.end) { this.t = this.end; this.playing = false; this.ui(); }
    if (this.clips && this.t > this.stop) { if (this.ci < this.clips.length - 1) this.clip(this.ci + 1); else this.clip(0); }
    this.R.forEach((r, i) => { if (r.ship.label) r.ship.label.visible = i !== this.f; K.sampleTrack(r.tr, this.t, this.course.waves, r.p); r.ship.pose(r.p, dt, this.t); if (r.was && !r.p.air) { gfx.splash(r.p, 5, 14); if (i === this.f) audio.land(1); } r.was = r.p.air; if (r.p.stun && !r.st) { gfx.splash(r.p, 11, 50); if (i === this.f) { audio.crash(); gfx.shake = 1.4; } } r.st = r.p.stun; });
    const p = this.R[this.f].p; gfx.frame(p, this.t, dt, this.cam); audio.amb(this.playing ? p.v : 0, 0.4, p.air);
    if (this.range && this.playing) this.range.value = this.t;
    const pos = this.R.filter(r => r.p.s > p.s).length + 1; if (this.rt) this.rt.textContent = `${K.fmt(Math.min(this.t, this.end))} · ${Math.round(p.v * 3.6)} km/h${this.R.length > 1 ? ` · Platz ${pos}` : ''}`;
  }
}

async function openReplay(day, runs, opts) {
  audio.unlock(); toast('Aufzeichnung wird geladen …');
  const tr = await store.tracks(runs.map(r => r.id)), ok = runs.map(r => ({ ...r, track: r.track || tr[r.id] })).filter(r => r.track);
  $('#toast').classList.remove('on'); if (!ok.length) return toast('Aufzeichnung nicht erreichbar. Probier es mit Empfang noch mal.');
  if (opts?.clips) { const ids = new Set(ok.map(r => r.id)); opts.clips = opts.clips.filter(c => ids.has(c.id)); if (!opts.clips.length) return toast('Noch keine Crashs in Fallen.'); }
  view = 'replay'; scene = new Replay(S.worlds[day], String(day), day, ok, { back: 'replays', ...opts });
}
const clipsOf = (day, filter = () => true) => { const own = new Map((S.worlds[day]?.traps || []).map(t => [t.id, t])); return S.runs.filter(r => r.day === day).flatMap(r => r.hits.filter(([id]) => own.has(id)).map(([o, t]) => ({ id: r.id, user: r.user, o, t, by: own.get(o).by }))).filter(filter); };
const openClips = (day, filter, back) => { const clips = clipsOf(day, filter); if (!clips.length) return toast('Noch keine Crashs in Fallen.'); const ids = new Set(clips.map(c => c.id)); openReplay(day, S.runs.filter(r => ids.has(r.id)), { clips, back }); };

async function startRace(ranked, flow, seed) {
  audio.unlock(); await input.askTilt();
  if (ranked) {
    if (triesUsed() >= CFG.TRIES) return;
    const w = S.worlds[today]; if (!w) return;
    const rank = K.dayRanking(S, today); toast('Geisterschiffe legen ab …');
    const tr = await store.tracks(rank.map(e => e.run.id)); $('#toast').classList.remove('on');
    if (!DEMO) local.set(attemptKey(), triesUsed() + 1);
    view = 'race'; scene = new Race(w, String(today), today, rank.filter(e => tr[e.run.id]).map(e => ({ user: e.user, time: e.run.time, track: tr[e.run.id] })), true);
  } else { const w = await practiceWorld(); view = 'race'; scene = new Race({ ...w, traps: [] }, seed || 'uebung' + Math.floor(Math.random() * 1e6), 1, [], false, flow); }
}

/* ---------- Seiten ---------- */
const nav = on => `<nav class="nav">${[['home', 'Hafen'], ['table', 'Wertung'], ['replays', 'Replays'], ['more', 'Mehr']].map(([k, n]) => `<button data-a="go" data-v="${k}" class="${on === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
const runLi = (e, i) => `<button class="li ${e.user === me ? 'me' : ''}" data-a="run" data-v="${esc(e.run.id)}"><span class="pl">${e.place}</span>${sail(e.user)}<div><b>${esc(e.user)}</b><span class="dim sm num">${K.fmt(e.run.time)} · ${e.run.jumps} Sprünge${e.trap ? ` · Falle +${e.trap}` : ''}</span></div><span class="pts">${e.race + e.trap}</span></button>`;
let sel = { day: 0, trap: null, places: null, found: null };

const pages = {
  hello() {
    const d = (sel.me ||= { name: me || params.get('ich') || '', color: me ? player(me).color : COLORS[Math.floor(Math.random() * 11)], emblem: me ? player(me).emblem : EMBLEMS[Math.floor(Math.random() * EMBLEMS.length)] });
    return `<main class="page"><h2>${me ? 'Dein Schiff' : 'Wer sticht in See?'}</h2><p class="dim">${me ? 'Neues Segel für dein Langschiff.' : 'Sieben Tage, jeden Tag eine neue Strecke im echten Wetter. Gegen die Geister der anderen.'}</p>
    <label class="l" for="nm">Dein Name</label><input class="field" id="nm" maxlength="14" autocomplete="off" value="${esc(d.name)}" ${me ? 'disabled' : ''} placeholder="z. B. Smilla">
    <label class="l">Segelfarbe</label><div class="pick">${COLORS.map(c => `<button data-a="color" data-v="${c}" class="${c === d.color ? 'on' : ''}" style="background:${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
    <label class="l">Wappen</label><div class="pick">${EMBLEMS.map(c => `<button data-a="emblem" data-v="${c}" class="${c === d.emblem ? 'on' : ''}">${c}</button>`).join('')}</div>
    <div class="stack"><button class="btn main" data-a="saveme">${me ? 'Speichern' : 'An Bord gehen'}</button>${me ? '<button class="btn" data-a="go" data-v="more">Abbrechen</button>' : ''}</div></main>`;
  },
  home() {
    const w = S.worlds[today], tab = nav('home');
    if (isOver()) return pages.champion();
    if (!isOn()) {
      const left = S.start ? 1 - today : 0;
      return `<header class="top"><p class="day">${S.start ? (left === 1 ? 'Morgen geht es los' : `Noch ${left} Tage`) : 'Vor der Reise'}</p><h1>Sturmfahrt</h1><div class="wx">${practice ? `<span>${esc(practice.place.n)}</span>` + wxLine(practice.weather) : ''}</div></header><div class="grow"></div>
      <section class="dock"><button class="btn main" data-a="practice">Übungsfahrt<small>Prototyp mit neuer Steuerung</small></button>${S.start ? '' : '<button class="btn" data-a="go" data-v="more">Ersten Urlaubstag festlegen</button>'}</section>${tab}`;
    }
    if (!w) return `<header class="top"><p class="day">${dayName(today)} von ${CFG.DAYS}</p><h1>${worldNote ? 'Kein Empfang' : 'Wetter wird geholt …'}</h1></header><div class="grow"></div><section class="dock">${worldNote ? `<p class="warn">${worldNote}</p><button class="btn" data-a="retry">Noch mal versuchen</button>` : ''}<button class="btn" data-a="practice">Übungsfahrt</button></section>${tab}`;
    const rank = K.dayRanking(S, today), left = CFG.TRIES - triesUsed(), mine = rank.find(e => e.user === me), sailed = new Set(rank.map(e => e.user));
    const trap = S.traps[today + '|' + me], wish = S.wishes[today + '|' + me], fin = today === CFG.DAYS;
    const others = Object.keys(S.players).filter(n => !sailed.has(n));
    return `<header class="top"><p class="day">${fin ? 'Finale · doppelte Punkte' : `Tag ${today} von ${CFG.DAYS}`}</p><h1>${esc(w.place.n)}</h1><div class="wx">${wxLine(w.weather)}</div>${w.by ? `<p class="sm">Ausgesucht von ${esc(w.by)}</p>` : ''}${w.weather.dice ? '<p class="sm">Wetterdienst nicht erreichbar, Wetter ausgewürfelt</p>' : ''}</header><div class="grow"></div>
    <section class="dock"><div class="crew">${rank.map(e => `<button data-a="run" data-v="${esc(e.run.id)}">${sail(e.user)}<span>${e.place}. ${esc(e.user)}</span><span class="dim num">${K.fmt(e.run.time)}</span></button>`).join('')}${others.map(n => `<button class="off" data-a="noop">${sail(n)}<span>${esc(n)}</span><span class="dim">noch nicht</span></button>`).join('')}</div>
    <button class="btn main" data-a="race" ${left > 0 ? '' : 'disabled'}>${left > 0 ? (mine ? 'Noch mal ablegen' : 'Ablegen') : 'Für heute gefahren'}<small>${left > 0 ? `${left} ${left === 1 ? 'Versuch' : 'Versuche'} übrig` : 'Morgen gibt es eine neue Strecke'}</small></button>
    ${mine && !fin ? `<button class="task ${trap ? 'done' : ''}" data-a="go" data-v="trap"><i>${trap ? K.TRAPS[trap.type].icon : '🪤'}</i><div><b>${trap ? 'Falle liegt bereit' : 'Falle für morgen legen'}</b><span class="dim sm">${trap ? 'Bis zum Tagesende änderbar' : 'Wer hineinfährt, bringt dir einen Punkt'}</span></div></button>
    <button class="task ${wish ? 'done' : ''}" data-a="go" data-v="wish"><i>🧭</i><div><b>${wish ? 'Wunschziel: ' + esc(wish.n) : 'Wunschziel für morgen'}</b><span class="dim sm">Gilt, wenn du heute gewinnst</span></div></button>` : ''}<button class="btn" data-a="practice">Übungsfahrt<small>Prototyp mit neuer Steuerung</small></button>
    ${store.pending ? `<p class="sm dim">Kein Netz: ${store.pending} ${store.pending === 1 ? 'Eintrag wird' : 'Einträge werden'} später übertragen.</p>` : ''}</section>${tab}`;
  },
  champion() {
    const T = K.standings(S, CFG.DAYS), t = T[0], P = [T[1], T[0], T[2]];
    return `<header class="top"><p class="day">Die Fahrt ist zu Ende</p><h1>${t ? esc(t.user) + ' ist Jarl der Nordsee' : 'Sturmfahrt'}</h1></header><div class="grow"></div><section class="dock"><div class="podium">${P.map((e, i) => (e ? `<div class="p${[2, 1, 3][i]}">${sail(e.user)}<b>${esc(e.user)}</b><span class="num">${e.sum} Punkte</span><div class="bar">${[2, 1, 3][i]}</div></div>` : '')).join('')}</div><button class="btn main" data-a="regatta" data-v="${CFG.DAYS}">Finale ansehen</button><button class="btn" data-a="practice">Übungsfahrt</button></section>${nav('home')}`;
  },
  brief() {
    const y = today - 1, R = K.dayRanking(S, y), P = [R[1], R[0], R[2]], mine = R.find(e => e.user === me), hits = clipsOf(y, c => c.by === me && c.user !== me), vic = [...new Set(hits.map(h => h.user))], w = S.worlds[today];
    return `<main class="page"><h2>${esc(R[0].user)} gewinnt ${dayName(y)}</h2><p class="dim">${mine ? `Du bist ${mine.place}. geworden: ${mine.race + mine.trap} Punkte.` : 'Du warst nicht dabei. Heute gibt es neue Punkte.'}</p>
    <div class="podium">${P.map((e, i) => (e ? `<div class="p${[2, 1, 3][i]}">${sail(e.user)}<b>${esc(e.user)}</b><span class="num sm">${K.fmt(e.run.time)}</span><div class="bar">${[2, 1, 3][i]}</div></div>` : '')).join('')}</div>
    ${vic.length ? `<h3>Deine Falle hat zugeschlagen</h3><p>${esc(vic.join(', '))} ${vic.length > 1 ? 'sind' : 'ist'} hineingefahren.</p><div class="stack"><button class="btn" data-a="mytrap" data-v="${y}">Crashs ansehen</button></div>` : ''}
    <h3>Heute: ${w ? esc(w.place.n) : 'wird geladen'}</h3>${w ? `<div class="wx">${wxLine(w.weather)}</div><p class="dim" style="margin-top:8px">${w.by ? `Wunschziel von ${esc(w.by)}. ` : ''}${w.traps.length === 1 ? "Eine Falle wartet" : w.traps.length ? w.traps.length + " Fallen warten" : "Keine Fallen warten"} auf der Strecke.${w.kraken === me ? ' Du warst gestern Letzter und darfst heute den Kraken legen.' : ''}</p>` : ''}
    <div class="stack"><button class="btn main" data-a="briefok">In den Hafen</button><button class="btn" data-a="regatta" data-v="${y}">Regatta von gestern ansehen</button></div></main>`;
  },
  result(r) {
    const st = r.st, left = CFG.TRIES - triesUsed(), mine = r.ranked && myRun(today), traps = st.hits.map(([id]) => r.course.obs.find(o => o.id === id)).filter(o => o?.trap && o.by !== me);
    return `<main class="page"><p class="day" style="color:var(--gold);font-weight:700">${r.ranked ? (r.newBest ? 'Neue Tagesbestzeit' : mine ? `Heute auf Platz ${mine.place}` : '') : 'Übungsfahrt'}</p><p class="big">${K.fmt(st.t)}</p>${r.ranked && mine && mine.run.time < +st.t.toFixed(2) ? `<p class="dim">Deine beste Zeit heute: ${K.fmt(mine.run.time)}</p>` : ''}
    <div class="stats">${r.flow ? `<div><b>${st.perfect}</b>perfekte Sprünge</div><div><b>${num(st.topT)} s</b>in Raserei</div>` : `<div><b>${st.jumps}</b>Sprünge</div><div><b>${num(st.bestAir, 1)} s</b>längster Flug</div>`}<div><b>${Math.round(st.vmax * 3.6)}</b>km/h Spitze</div></div>
    ${traps.map(o => `<div class="msg">Flaschenpost von ${esc(o.by)} (${K.TRAPS[o.type].name})<q>${esc(o.msg || 'Gluck, gluck.')}</q></div>`).join('')}
    <div class="stack">${r.ranked ? (left > 0 ? `<button class="btn main" data-a="race">Noch mal<small>${left} ${left === 1 ? 'Versuch' : 'Versuche'} übrig</small></button>` : '') : r.flow ? '<button class="btn main" data-a="again">Noch mal<small>gleiche Strecke</small></button><button class="btn" data-a="practice">Neue Strecke</button>' : '<button class="btn main" data-a="oldpractice">Noch mal üben</button>'}
    ${r.ranked && today < CFG.DAYS ? '<button class="btn" data-a="go" data-v="trap">Falle für morgen legen</button><button class="btn" data-a="go" data-v="wish">Wunschziel für morgen</button>' : ''}
    <button class="btn" data-a="myreplay">Meine Fahrt ansehen</button><button class="btn" data-a="go" data-v="home">In den Hafen</button></div></main>`;
  },
  table() {
    const T = K.standings(S, Math.min(today, CFG.DAYS)), d = sel.day || Math.max(1, Math.min(today, CFG.DAYS)), R = K.dayRanking(S, d), n = Math.max(0, Math.min(today, CFG.DAYS));
    if (!T.length) return `<main class="page"><h2>Wertung</h2><p class="dim">Hier steht die Rangliste, sobald der Erste ein Tagesrennen gefahren ist.</p></main>${nav('table')}`;
    return `<main class="page"><h2>Gesamtwertung</h2><p class="dim sm">${isOn() ? 'Heute ist noch vorläufig.' : ''}</p><div class="list">${T.map((t, i) => `<div class="li ${t.user === me ? 'me' : ''}"><span class="pl">${i + 1}</span>${sail(t.user)}<div><b>${esc(t.user)}</b><div class="days num">${Array.from({ length: CFG.DAYS }, (_, k) => { const v = t.days[k + 1]; return `<span class="${v == null ? 'z' : K.dayRanking(S, k + 1)[0]?.user === t.user ? 'w' : ''}">${v ?? (k < n ? '–' : '·')}</span>`; }).join('')}</div></div><span class="pts">${t.sum}</span></div>`).join('')}</div>
    <h3>Tageswertung</h3><div class="chips">${Array.from({ length: n }, (_, i) => `<button class="chip ${i + 1 === d ? 'on' : ''}" data-a="day" data-v="${i + 1}">${dayName(i + 1)}</button>`).join('')}</div>
    <p class="dim sm" style="margin-top:10px">${S.worlds[d] ? esc(S.worlds[d].place.n) + ' · Wind ' + S.worlds[d].weather.wind + ' km/h' : ''}</p><div class="list">${R.map(runLi).join('') || '<p class="dim">Niemand gefahren.</p>'}</div></main>${nav('table')}`;
  },
  replays() {
    const n = Math.max(0, Math.min(today, CFG.DAYS)), d = sel.day || Math.max(1, n), runs = S.runs.filter(r => r.day === d).sort((a, b) => a.time - b.time), c = clipsOf(d).length;
    return `<main class="page"><h2>Replays</h2>${n ? `<div class="chips">${Array.from({ length: n }, (_, i) => `<button class="chip ${i + 1 === d ? 'on' : ''}" data-a="day" data-v="${i + 1}">${dayName(i + 1)}</button>`).join('')}</div>` : ''}
    ${runs.length ? `<div class="stack"><button class="btn main" data-a="regatta" data-v="${d}">Regatta<small>alle Bestfahrten gleichzeitig</small></button><button class="btn" data-a="clips" data-v="${d}" ${c ? '' : 'disabled'}>Crash-Film (${c})</button></div><h3>Einzelne Fahrten</h3><div class="list">${runs.map(r => `<button class="li ${r.user === me ? 'me' : ''}" data-a="run" data-v="${esc(r.id)}">${sail(r.user)}<div><b>${esc(r.user)}</b><span class="dim sm">${r.jumps} Sprünge, ${r.hits.length} ${r.hits.length === 1 ? 'Crash' : 'Crashs'}</span></div><span class="pts num">${K.fmt(r.time)}</span></button>`).join('')}</div>` : '<p class="dim" style="margin-top:14px">Noch keine Fahrten. Jede gewertete Fahrt landet automatisch hier.</p>'}</main>${nav('replays')}`;
  },
  trap() {
    const cur = S.traps[today + '|' + me], t = (sel.trap ||= cur ? { ...cur } : { type: 'riff', s: 0, x: 0, msg: '' }), kr = S.worlds[today]?.kraken === me;
    return `<main class="page"><h2>Falle für morgen</h2><p class="dim">Tippe auf die Karte. Es fahren alle daran vorbei, auch du. Im Finale kommt sie noch einmal.</p>
    <div class="types">${Object.entries(K.TRAPS).map(([k, v]) => `<button data-a="ttype" data-v="${k}" class="${t.type === k ? 'on' : ''}" ${k === 'kraken' && !kr ? 'disabled' : ''}><i>${v.icon}</i>${v.name}</button>`).join('')}</div>
    <p class="sm" style="margin-top:8px">${K.TRAPS[t.type].text}${kr ? '' : ' <span class="dim">Den Kraken bekommt, wer am Vortag Letzter war.</span>'}</p>
    <div class="map"><canvas></canvas></div><label class="l" for="mg">Flaschenpost für dein Opfer</label><input class="field" id="mg" maxlength="80" autocomplete="off" value="${esc(t.msg)}" placeholder="z. B. Grüße vom Meeresgrund!">
    <div class="stack"><button class="btn main" data-a="savetrap" ${t.s ? '' : 'disabled'}>${t.s ? 'Falle legen' : 'Erst auf die Karte tippen'}</button><button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;
  },
  wish() {
    const cur = S.wishes[today + '|' + me], li = (p, i, w, k) => `<button class="li ${cur?.n === p.n ? 'me' : ''}" data-a="${k}" data-v="${i}"><div><b>${esc(p.n)}</b><span class="dim sm">${w ? `${wxText(w)}, ${num(w.temp)} °C${w.wave != null ? `, Wellen ${num(w.wave, 1)} m` : ''}` : sel.wxFail ? 'Vorhersage nicht erreichbar' : 'Vorhersage lädt …'}</span></div>${w ? `<span class="pts">${num(w.wind)}<small class="sm dim"> km/h</small></span>` : ''}</button>`;
    return `<main class="page"><h2>Wohin morgen?</h2><p class="dim">Gewinnst du heute, fahren morgen alle hier, mit dem echten Wetter dieses Ortes. Du siehst die Vorhersage für morgen Mittag.</p>
    <label class="l" for="qs">Beliebigen Ort suchen</label><div class="row"><input class="field" id="qs" autocomplete="off" placeholder="z. B. Buxtehude" value="${esc(sel.q || '')}" enterkeyhint="search"><button class="btn" data-a="search" style="flex:0 0 100px">Suchen</button></div>
    ${sel.found ? `<div class="list">${sel.found.map((p, i) => li(p, i, sel.foundW?.[i], 'found')).join('') || '<p class="dim">Nichts gefunden.</p>'}</div>` : ''}
    <h3>Seegebiete nach Wind</h3><div class="list">${PLACES.map((p, i) => [p, i, sel.places?.[i]]).sort((a, b) => (b[2]?.wind ?? 0) - (a[2]?.wind ?? 0)).map(([p, i, w]) => li(p, i, w, 'place')).join('')}</div><div class="stack"><button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;
  },
  how() {
    const n = sel.next;
    return `<main class="page"><h2>Gold: drücken. Sonst: loslassen.</h2><div class="how"><canvas></canvas></div>
    <p>Dein Finger macht das Schiff schwer. Schwer saust es den Wellenberg <b>hinunter</b>, kommt aber kaum wieder <b>hinauf</b>. Deshalb nur drücken, wo das Wasser golden ist.</p>
    <p>${pref.steer === 'tilt' ? 'Zum Lenken kippst du das Handy nach links oder rechts.' : 'Zum Lenken wischst du mit dem linken Daumen, gedrückt wird mit dem rechten.'}</p>
    <div class="stack">${n === 'race' ? '<button class="btn main" data-a="howgo" data-v="oldpractice">Erst mal üben<small>kostet keinen Versuch</small></button><button class="btn" data-a="howgo" data-v="race">Direkt ins Tagesrennen</button>' : '<button class="btn main" data-a="howgo" data-v="oldpractice">Ausprobieren<small>die ersten Wellen in Zeitlupe</small></button>'}<button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;
  },
  flowhow() {
    return `<main class="page"><h2>Halten, am Kamm loslassen</h2><p class="dim">Prototyp: Diese Steuerung gibt es nur in der Übungsfahrt. Das Tagesrennen fährt wie bisher.</p><div class="how"><canvas></canvas></div>
    <p><b>Halten</b> lädt die Feder: bergab, durchs Tal und wieder hinauf. <b>Loslassen</b> auf dem roten Streifen am Kamm schießt dich nach vorn. Im Flug gleich wieder drücken.</p>
    <p><b>Lenken:</b> Mit Finger greift der Kiel und du fährst enge Kurven, die zusätzlich laden. Ohne Finger gleitest du weit hinaus.</p>
    <p><b>Rausch:</b> Gutes Timing, Ringe und knappe Vorbeifahrten heben dein Tempo dauerhaft. Felsen werfen dich zurück.</p>
    <div class="stack"><button class="btn main" data-a="flowgo">Losfahren<small>die ersten Wellen in Zeitlupe</small></button><button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;
  },
  more() {
    return `<main class="page"><h2>Mehr</h2>${store.mode === 'local' ? '<p class="warn">Noch keine Google-Tabelle verbunden. Ergebnisse bleiben auf diesem Handy.</p>' : store.mode === 'demo' ? '<p class="warn">Das ist die Demo mit erfundener Crew. Nichts wird gespeichert.</p>' : ''}
    <div class="list"><button class="li" data-a="ship">${sail(me)}<div><b>${esc(me)}</b><span class="dim sm">Segel ändern</span></div></button></div>
    <h3>Steuerung</h3><div class="row"><button class="chip ${pref.steer === 'tilt' ? 'on' : ''}" data-a="steer" data-v="tilt">Handy kippen</button><button class="chip ${pref.steer === 'touch' ? 'on' : ''}" data-a="steer" data-v="touch">Linker Daumen</button></div>
    ${pref.steer === 'tilt' ? `<label class="l">Empfindlichkeit</label><div class="row">${[[0.7, 'ruhig'], [1, 'normal'], [1.5, 'flott']].map(([v, n]) => `<button class="chip ${pref.sens === v ? 'on' : ''}" data-a="sens" data-v="${v}">${n}</button>`).join('')}</div>` : ''}
    <div class="stack"><button class="btn" data-a="mute">Ton ${pref.mute ? 'einschalten' : 'ausschalten'}</button><button class="btn" data-a="practice">Übungsfahrt</button></div>
    <h3>Erster Urlaubstag</h3><p class="dim sm">Gilt für alle. Das Spiel läuft ab dann ${CFG.DAYS} Tage, ein neuer Tag beginnt um ${CFG.DAY_STARTS_AT} Uhr.</p>${CFG.START && !DEMO ? `<p>${CFG.START.split('-').reverse().join('.')}</p>` : today >= 1 && S.runs.length ? `<p style="margin-top:6px">${S.start.split('-').reverse().join('.')} (steht fest, das Rennen läuft)</p>` : `<div class="row" style="margin-top:10px"><input type="date" class="field" id="sd" value="${esc(S.start || '')}"><button class="btn" data-a="savestart" style="flex:0 0 120px">Festlegen</button></div>`}
    <h3>So geht es</h3><p>Ist das Wasser unter deinem Schiff golden, drück mit dem Finger aufs Display. Ist es nicht golden, nimm ihn weg. Mehr musst du für den Anfang nicht wissen.</p><p>Warum das hilft: Drücken macht dein Schiff schwer. Schwer rollt es schneller den Wellenberg hinunter, kommt aber schlechter den nächsten hinauf. Mit genug Schwung springst du oben ab.</p><div class="stack"><button class="btn" data-a="go" data-v="how">Animation ansehen</button><button class="btn" data-a="go" data-v="flowhow">Neue Steuerung (Prototyp)</button><button class="btn" data-a="gold">Goldene Wellen ${pref.gold ? 'ausschalten' : 'einschalten'}</button></div><p style="margin-top:14px">Goldene Ringe geben Rückenwind, um Felsen fährst du herum oder springst darüber.</p><p>Wind und Wellen sind für alle den ganzen Tag gleich. Himmel und Licht zeigen, wie es am Ort gerade wirklich aussieht.</p>
    <p>Punkte nach Tagesplatz: ${CFG.POINTS.join(', ')}. Jedes Opfer deiner Falle bringt ${CFG.TRAP_POINT} Punkt, höchstens ${CFG.TRAP_MAX} am Tag. Im Finale zählt alles doppelt. Wer nicht fährt, bekommt keine Punkte.</p>
    <p class="dim sm" style="margin-top:20px">Wetterdaten: Open-Meteo.com (CC BY 4.0) · 3D: three.js</p>${store.mode !== 'demo' ? '<div class="stack"><button class="btn" data-a="demo">Demo mit erfundener Crew ansehen</button></div>' : '<div class="stack"><button class="btn" data-a="undemo">Demo verlassen</button></div>'}</main>${nav('more')}`;
  },
};

const syncMute = () => { audio.mute(pref.mute); const b = $('#snd'); b.textContent = pref.mute ? '🔇' : '🔊'; b.setAttribute('aria-label', pref.mute ? 'Ton einschalten' : 'Ton ausschalten'); };
let lastArg;
function show(v, arg) {
  view = v; if (arg !== undefined) lastArg = arg; const y = ui.querySelector('.page')?.scrollTop, same = show.last === v; show.last = v;
  ui.innerHTML = pages[v](arg ?? lastArg); hud.hidden = true;
  if (same && y) ui.querySelector('.page').scrollTop = y;
  if (v === 'trap') drawMap(); if (v === 'how') howAnim(); if (v === 'flowhow') howAnim(true); if (v === 'wish' && !sel.places) loadWish();
  if (v !== 'result' && !(scene instanceof Idle)) toHarbor(); else if (v === 'home') toHarbor();
}
let harborKey;
async function toHarbor() {
  const w = isOn() ? S.worlds[today] : null, world = w || practice || { place: CFG.FIRST_PLACE, weather: { wind: 25, code: 2, temp: 9, cloud: 40, wave: 1.2, period: 6 } };
  const p = player(me), key = [world.place.n, world.weather.wind, me, p.color, p.emblem].join(); if (scene instanceof Idle && key === harborKey) return; harborKey = key; scene = new Idle(world);
}
async function reload() { await store.sync(); await afterSync(); }
async function afterSync() {
  refresh(); await ensureWorld(); refresh(); if (!isOn() && !practice) await practiceWorld();
  if (view === 'home') { if (me && isOn() && today > 1 && S.worlds[today] && K.dayRanking(S, today - 1).length && local.get(PK + 'brief', '') !== S.start + today) show('brief'); else show('home'); } else if (['table', 'replays'].includes(view)) show(view);
}
async function loadWish() {
  const date = new Date(Date.parse(K.dateKey()) + 864e5).toISOString().slice(0, 10);
  try { sel.places = await forecast(PLACES, date); } catch { sel.wxFail = true; }
  if (view === 'wish') show('wish');
}

/* Erklärung: Seitenansicht mit derselben Physik wie im Rennen */
function howAnim(flow) {
  const c = ui.querySelector('.how canvas'), W = c.parentNode.clientWidth, H = 300, D = Math.min(devicePixelRatio || 1, 2), g = c.getContext('2d'); c.width = W * D; c.height = H * D; c.style.height = H + 'px';
  const course = { ...K.makeCourse({ weather: { wind: 25, wave: 1.6, period: 7 }, traps: [] }, 'lehre', 1), obs: [], boosts: [], len: 1e9 }; course.waves = course.waves.slice(0, 1);
  if (flow) { Object.assign(course, F.makeFlowCourse({ weather: { wind: 25, wave: 1.6, period: 7 } }, 'lehre'), { obs: [], boosts: [], len: 1e9 }); course.waves = course.waves.slice(0, 1); }
  const st = flow ? F.newFlowState(course) : K.newState(course), red = s => { const b = F.beat(course, s, st.t, st.v); return Math.abs(b.err) <= b.win * 1.5; }; let sx = W / 95, sy = 9; if (flow) { sx = W / 150; st.rush = 1; st.v = 36; } const Y = h => 150 - h * sy, S0 = flow ? 45 : 30; let last = performance.now(), acc = 0, down = false;
  const hs = s => K.wave(course.waves, 0, s, st.t).hs;
  const loop = now => {
    if (!c.isConnected) return; requestAnimationFrame(loop);
    acc += Math.min(0.1, (now - last) / 1000) * 0.6; last = now;
    while (acc > K.DT) { acc -= K.DT; if (flow) { const b = F.beat(course, st.s, st.t, st.v); down = st.air ? st.airT > 0.45 : !(b.err >= 0 && b.err < 0.3); st.rush = 1; F.flowStep(st, { steer: 0, press: down }, course); } else { down = hs(st.s) < -0.03; K.step(st, { steer: 0, press: down }, course); } st.ev.length = 0; }
    g.setTransform(D, 0, 0, D, 0, 0); const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#2b6a94'); sky.addColorStop(1, '#a9d3e2'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const s0 = st.s - S0, P = []; for (let x = 0; x <= W + 4; x += 4) { const s = s0 + x / sx, w = K.wave(course.waves, 0, s, st.t); P.push([x, Y(w.h), flow ? red(s) : w.hs < -0.03]); }
    g.fillStyle = '#0f5f73'; g.beginPath(); g.moveTo(0, H); for (const p of P) g.lineTo(p[0], p[1]); g.lineTo(W, H); g.fill();
    for (let i = 1; i < P.length; i++) { g.strokeStyle = P[i][2] ? (flow ? '#ff3b2e' : '#ffc83d') : '#d9f1f5'; g.lineWidth = P[i][2] ? 11 : 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(P[i - 1][0], P[i - 1][1]); g.lineTo(P[i][0], P[i][1]); g.stroke(); }
    const w = K.wave(course.waves, 0, st.s, st.t), a = Math.atan((st.air ? st.vy / st.v : w.hs) * -sy / sx);
    g.save(); g.translate(S0 * sx, Y(st.y) - 6); g.rotate(a); g.fillStyle = '#6b4122'; g.beginPath(); g.moveTo(-28, -10); g.quadraticCurveTo(-20, 9, 0, 9); g.quadraticCurveTo(20, 9, 30, -22); g.quadraticCurveTo(20, -5, 0, -5); g.quadraticCurveTo(-18, -5, -28, -10); g.fill(); g.fillStyle = '#3c2412'; g.fillRect(-1.5, -48, 3, 44); g.fillStyle = player(me).color; g.beginPath(); g.moveTo(-15, -46); g.lineTo(13, -46); g.quadraticCurveTo(22, -28, 13, -12); g.lineTo(-15, -12); g.quadraticCurveTo(-6, -28, -15, -46); g.fill(); g.restore();
    const fx = W - 58, fy = H - 46; g.fillStyle = down ? '#ffc83d' : 'rgba(5,22,33,.55)'; g.strokeStyle = down ? '#fff' : 'rgba(255,255,255,.6)'; g.lineWidth = 3; g.beginPath(); g.arc(fx, fy, down ? 27 : 32, 0, 7); g.fill(); g.stroke(); g.font = '30px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('👆', fx, fy + (down ? 3 : -5));
    g.font = '800 27px "Avenir Next Condensed","Roboto Condensed","Arial Narrow",system-ui,sans-serif'; g.textAlign = 'right'; g.fillStyle = down ? '#ffc83d' : '#fff'; g.fillText(flow ? (down ? 'Halten' : 'Loslassen') : down ? 'Finger drauf' : 'Finger weg', fx - 44, fy);
  }; requestAnimationFrame(loop);
}

/* Karte der morgigen Strecke zum Fallenlegen */
function drawMap() {
  const box = ui.querySelector('.map'), c = box.querySelector('canvas'), day = Math.min(today + 1, CFG.DAYS), lay = K.layout(String(day), day), sc = lay.len / CFG.LENGTH;
  const Wd = box.clientWidth, H = 1900, D = Math.min(devicePixelRatio || 1, 2), g = c.getContext('2d'); c.width = Wd * D; c.height = H * D; c.style.height = H + 'px'; g.scale(D, D);
  const X = x => Wd / 2 + (x / (K.WIDTH + 5)) * Wd / 2, Y = s => H - 30 - (s / CFG.LENGTH) * (H - 60), kx = Wd / 2 / (K.WIDTH + 5);
  const t = sel.trap;
  const draw = () => {
    g.fillStyle = '#0f465c'; g.fillRect(0, 0, Wd, H); g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2;
    for (let y = 0; y < H; y += 26) { g.beginPath(); for (let x = 0; x <= Wd; x += 8) g.lineTo(x, y + Math.sin(x / 26 + y) * 4); g.stroke(); }
    g.fillStyle = 'rgba(5,22,33,.5)'; g.fillRect(0, Y(K.TRAP_MIN_S), Wd, H); g.fillRect(0, 0, Wd, Y(CFG.LENGTH - K.TRAP_END_GAP));
    g.fillStyle = '#eef7fa'; g.font = '700 17px system-ui'; g.textAlign = 'center'; g.fillText('Start', Wd / 2, H - 12); g.fillText('Ziel', Wd / 2, 26); g.font = '600 13px system-ui'; g.textAlign = 'left';
    for (let m = 250; m < CFG.LENGTH; m += 250) { g.fillStyle = 'rgba(238,247,250,.6)'; g.fillText(Math.round(m * sc) + ' m', 8, Y(m) - 4); g.fillRect(0, Y(m), 40, 1); }
    for (const b of lay.boosts) { g.strokeStyle = '#ffc83d'; g.lineWidth = 3; g.beginPath(); g.arc(X(b.x), Y(b.s / sc), 7, 0, 7); g.stroke(); }
    for (const o of lay.obs) { g.fillStyle = '#8d979c'; g.beginPath(); g.arc(X(o.x), Y(o.s / sc), o.r * kx, 0, 7); g.fill(); g.fillStyle = '#c3cbce'; g.beginPath(); g.arc(X(o.x) - 2, Y(o.s / sc) - 3, o.r * kx * 0.5, 0, 7); g.fill(); }
    if (t.s) { const r = K.TRAPS[t.type].r * kx; g.fillStyle = 'rgba(229,64,47,.45)'; g.strokeStyle = '#fff'; g.beginPath(); g.arc(X(t.x), Y(t.s), Math.max(r, 14), 0, 7); g.fill(); g.stroke(); g.font = '28px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(K.TRAPS[t.type].icon, X(t.x), Y(t.s) + 1); g.textBaseline = 'alphabetic'; }
  };
  draw(); box.scrollTop = sel.mapY ?? (t.s ? Y(t.s) - box.clientHeight / 2 : H - box.clientHeight - 190); box.onscroll = () => { sel.mapY = box.scrollTop; };
  c.onclick = e => {
    const r = c.getBoundingClientRect(), s = ((H - 30 - (e.clientY - r.top)) / (H - 60)) * CFG.LENGTH, x = ((e.clientX - r.left - Wd / 2) / (Wd / 2)) * (K.WIDTH + 5);
    if (s < K.TRAP_MIN_S || s > CFG.LENGTH - K.TRAP_END_GAP) return toast('Direkt an Start und Ziel sind Fallen verboten.');
    t.s = Math.round(s); t.x = Math.round(Math.max(-24, Math.min(24, x)) * 10) / 10; draw(); const b = ui.querySelector('[data-a=savetrap]'); b.disabled = false; b.textContent = 'Falle legen';
  };
}

/* ---------- Aktionen ---------- */
const act = {
  noop() {},
  howgo(v) { pref.how = true; savePref(); act[v](); },
  gold() { pref.gold = !pref.gold; savePref(); show('more'); },
  go(v) { sel.day = 0; sel.trap = null; sel.mapY = undefined; show(v); if (v === 'home' && store.mode === 'api') reload(); },
  async race() { if (act.lock) return; act.lock = true; try { refresh(); if (!S.worlds[today]) return afterSync(); if (!pref.how) { sel.next = 'race'; return show('how'); } await startRace(true); } finally { act.lock = false; } },
  async practice(v, seed) { if (act.lock) return; act.lock = true; try { if (!pref.flowHow) return show('flowhow'); await startRace(false, true, seed); } finally { act.lock = false; } },
  async oldpractice() { if (act.lock) return; act.lock = true; try { await startRace(false); } finally { act.lock = false; } },
  again() { return act.practice(0, lastArg.seed); },
  flowgo() { pref.flowHow = true; savePref(); return act.practice(); },
  pause() { scene.pause?.(); },
  resume() { ui.innerHTML = ''; scene.paused = false; },
  quit() { audio.load(0); hud.hidden = true; scene = null; harborKey = ''; show('home'); },
  retry() { worldNote = ''; show('home'); reload(); },
  briefok() { local.set(PK + 'brief', S.start + today); show('home'); },
  day(v) { sel.day = +v; show(view); },
  run(v) { const r = S.runs.find(x => x.id === v); if (r) openReplay(r.day, [r], { back: view }); },
  regatta(v) { const R = K.dayRanking(S, +v); if (R.length) openReplay(+v, R.map(e => e.run), { follow: R.some(e => e.user === me) ? me : R[0].user, back: view }); },
  clips(v) { openClips(+v, undefined, view); },
  mytrap(v) { openClips(+v, c => c.by === me && c.user !== me, view); },
  myreplay() { const r = scene; if (r.ranked) openReplay(r.day, [S.runs.find(x => x.id === r.row.id)], { back: 'home' }); else { view = 'replay'; scene = new Replay(r.world, r.seed, r.day, [r.practiceRun], { back: 'home', flow: r.flow }); } },
  rclose() { const b = scene.opts.back || 'replays'; scene = null; harborKey = ''; show(b === 'result' ? 'home' : b); },
  rplay() { if (!scene.playing && scene.t >= scene.end) scene.t = 0; scene.playing = !scene.playing; scene.ui(); },
  rspeed() { scene.speed = { 0.5: 1, 1: 2, 2: 4, 4: 0.5 }[scene.speed]; scene.ui(); },
  rcam() { scene.cam = scene.cam === 'chase' ? 'side' : 'chase'; },
  rfollow(v) { scene.f = +v; scene.ui(); },
  rclip(v) { const n = scene.clips.length; scene.clip((scene.ci + +v + n) % n); },
  ttype(v) { sel.trap.type = v; show('trap'); },
  savetrap() { const { type, s, x, msg } = sel.trap; store.add('trap', today, me, { type, s, x, msg: (msg || '').trim().slice(0, 80) }); refresh(); sel.trap = null; toast('Falle liegt. Morgen wird es lustig.'); show('home'); },
  place(v) { act.wishSet(PLACES[+v]); }, found(v) { act.wishSet(sel.found[+v]); },
  wishSet(p) { store.add('wish', today, me, p); refresh(); toast(`Gewinnst du, geht es morgen nach ${p.n}.`); show('home'); },
  async search() { const q = $('#qs').value.trim(); if (!q) return; sel.q = q; try { sel.found = await findPlace(q); sel.foundW = null; show('wish'); const date = new Date(Date.parse(K.dateKey()) + 864e5).toISOString().slice(0, 10); if (sel.found.length) { sel.foundW = await forecast(sel.found, date).catch(() => null); if (view === 'wish') show('wish'); } } catch { toast('Suche gerade nicht erreichbar.'); } },
  ship() { sel.me = null; show('hello'); },
  color(v) { sel.me.name = $('#nm').value; sel.me.color = v; show('hello'); }, emblem(v) { sel.me.name = $('#nm').value; sel.me.emblem = v; show('hello'); },
  saveme() {
    const n = me || $('#nm').value.trim().replace(/\s+/g, ' ').replace(/^[=+\-@']+/, '').slice(0, 14); if (!n) return toast('Dein Schiff braucht einen Kapitän. Wie heißt du?');
    const known = Object.keys(S.players).find(p => p.toLowerCase() === n.toLowerCase());
    if (!me && known && !confirm(`${known} ist schon an Bord. Bist du das?`)) return;
    me = me || known || n; if (!DEMO) local.set(PK + 'me', me); store.add('player', 0, me, { color: sel.me.color, emblem: sel.me.emblem }); sel.me = null; refresh(); harborKey = ''; show('home'); afterSync();
  },
  steer(v) { pref.steer = v; savePref(); show('more'); if (v === 'tilt') input.askTilt(); }, sens(v) { pref.sens = +v; savePref(); show('more'); },
  mute() { pref.mute = !pref.mute; savePref(); audio.unlock(); syncMute(); $('#snd').blur(); if (view === 'more') show('more'); },
  savestart() { const d = $('#sd').value; if (!d) return toast('Bitte ein Datum wählen.'); store.add('start', 0, me, { date: d }); refresh(); toast('Festgelegt. Leinen los!'); show('home'); afterSync(); },
  demo() { location.search = '?demo'; }, undemo() { location.search = ''; },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; act[b.dataset.a]?.(b.dataset.v); });
document.addEventListener('input', e => { if (e.target.id === 'mg' && sel.trap) sel.trap.msg = e.target.value; });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'qs') act.search(); });

/* ---------- Start ---------- */
async function boot() {
  try { gfx = new World($('#c')); } catch (e) { console.error(e); ui.innerHTML = '<p class="boot">Dieser Browser kann leider kein 3D anzeigen.</p>'; return; }
  gfx.onThunder = () => audio.thunder(); syncMute();
  if (DEMO) { fillDemo(store, Math.max(1, Math.min(8, +params.get('demo') || 4)), me); }
  refresh(); store.onchange = () => { refresh(); if (view === 'home') show('home'); };
  if (!me) { show('hello'); store.sync().then(refresh); } else { show('home'); reload(); }
  let last = performance.now();
  const loop = now => { const dt = Math.min(0.1, (now - last) / 1000); last = now; try { scene?.frame(dt); } catch (e) { if (!loop.err) console.error(e); loop.err = 1; } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  addEventListener('online', () => reload());
  let lastDay = today; setInterval(() => { const o = today; refresh(); if (today !== lastDay) { lastDay = today; sel = { day: 0 }; if (view === 'home') reload(); } }, 60000);
  if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
}
if (params.has('debug')) window.SF = { get scene() { return scene; }, get gfx() { return gfx; }, store, K, act, input, pref };
boot();
