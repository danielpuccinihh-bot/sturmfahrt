// Ablauf eines Auto-Rennens: Countdown, Fahren, Anzeige, Ziel.
import * as C from './car.js';
import { Car, SPARK } from './carview.js';
import { DT, fmt } from './core.js';

const LV = ['', 'Turbo', 'Super-Turbo', 'Mega-Turbo'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class CarIdle {
  constructor(x, world, seed) { this.x = x; x.gfx.setSky(world, Date.now()); this.c = C.makeRoad(seed); x.view.setCourse(this.c, world); x.gfx.use(x.view); this.car = new Car(x.driver(), false); x.view.cars.add(this.car.g); this.t = 0; this.idle = true; }
  frame(dt) { this.t += dt; const p = { s: 60, x: 0, ang: -0.35, v: 0 }; this.car.pose(this.c, p, dt); this.x.view.frame(p, this.car, this.t, dt, 'idle'); this.x.audio.amb(0, 0.15, false); }
}

export class CarRace {
  // x: gfx, view, input, audio, hud, ui, pref, savePref, driver(name), num, record(race), onEnd(race); best: Lauf, der als Geist mitfährt ({ user, time, track }), oder null
  constructor(x, world, seed, best, ranked) {
    this.drive = true; this.game = 'auto'; this.ranked = ranked; this.x = x; if (best) best = { ...best, track: C.unpackGhost(best.track) }; this.seed = seed; this.world = world; this.best = best; this.c = C.makeRoad(seed); this.st = C.newCar(); this.rec = []; this.acc = 0; this.pre = -3.2; this.last = 9; this.teach = !x.pref.carTaught;
    x.gfx.setSky(world, Date.now()); x.view.setCourse(this.c, world); x.gfx.use(x.view);
    this.car = new Car(x.driver(), false); x.view.cars.add(this.car.g); if (best) { this.gh = new Car(x.driver(best.user), true); x.view.cars.add(this.gh.g); }
    x.input.touches.clear(); x.input.keys = {}; x.input.nitro = false; const thumb = x.input.thumb(); x.ui.innerHTML = ''; x.hud.hidden = false;
    x.hud.innerHTML = `<div class="prog">${best ? '<i style="background:#fff8"></i>' : ''}<i class="me" style="background:${/^#\w+$/.test(x.driver().color) ? x.driver().color : '#fff'}"></i></div><div class="time">0:00.0</div><div class="gap"></div><div class="spd"><b>0</b><small>km/h</small></div>
    <div class="gears"><b></b><div>${'<i><u></u></i>'.repeat(C.CAR.GEARS)}</div></div><div class="note"></div><div class="pop"></div><div class="teach car"></div><div class="count"></div>
    <div class="turbo"><i></i><i></i><i></i></div><div class="nitro ${thumb ? 'r' : 'l'}" role="button" aria-label="Nitro"><b>N₂O</b><span><i></i><i></i><i></i></span></div>
    ${thumb ? '<div class="zones"><span>Hier wischen: lenken</span><span>Hier halten: driften</span></div>' : '<div class="zones"><span>Kippen: lenken · Halten: driften</span></div>'}<div class="stick" hidden><i></i></div><button data-a="pause" aria-label="Pause">II</button>`;
    const q = s => x.hud.querySelector(s), all = s => [...x.hud.querySelectorAll(s)]; this.el = { time: q('.time'), gap: q('.gap'), spd: q('.spd b'), gear: q('.gears b'), bars: all('.gears u'), note: q('.note'), pop: q('.pop'), teach: q('.teach'), count: q('.count'), turbo: q('.turbo'), tb: all('.turbo i'), nitro: q('.nitro'), nb: all('.nitro i'), zones: q('.zones'), stick: q('.stick'), dots: all('.prog i') };
    const n = this.el.nitro; n.addEventListener('pointerdown', e => { e.preventDefault(); x.input.nitro = true; }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) n.addEventListener(k, () => { x.input.nitro = false; });
  }
  pause() { if (this.paused || this.over) return; this.paused = true; const { input, audio, ui } = this.x; input.touches.clear(); input.nitro = false; audio.amb(0, 0, false); audio.engine(0); ui.innerHTML = '<div class="pause"><h2>Pause</h2><button class="btn main" data-a="resume">Weiterfahren</button><button class="btn" data-a="again">Neu starten</button><button class="btn" data-a="quit">Rennen beenden</button></div>'; }
  pop(big, small, long) { const p = this.el.pop; p.textContent = big; if (small) { const s = document.createElement('small'); s.textContent = small; p.append(s); } p.classList.remove('go'); p.classList.toggle('long', !!long); void p.offsetWidth; p.classList.add('go'); }
  pose(dt) {
    const st = this.st, a = this.acc, boost = clamp(Math.max(st.kick / 20, st.burn > 0 ? 1 : 0), 0, 1);
    return { s: st.s + st.v * Math.cos(st.h) * a, x: st.x + st.v * Math.sin(st.h) * a, h: st.h, ang: st.h + st.slip, slip: st.slip, yaw: st.yaw, v: st.v, steer: this.x.input.steer, drift: st.drift, level: C.levelOf(st.charge), boost, nitro: st.burn > 0 };
  }
  frame(dt) {
    if (this.paused) dt = 0; const { input, audio, view } = this.x, st = this.st, el = this.el;
    if (this.pre < 0) { this.pre += dt; const n = Math.ceil(-this.pre); if (n !== this.last && n <= 3) { this.last = n; el.count.textContent = n > 0 ? n : ''; audio.tone(n > 0 ? 330 : 660, n > 0 ? 330 : 660, n > 0 ? 0.15 : 0.5, 0.2); } if (this.pre >= 0) { el.count.textContent = ''; this.pop('Los!'); st.v = 14; } input.read(); }
    else if (!this.over) { this.acc = Math.min(this.acc + dt, 0.25); input.read(); while (this.acc >= DT && !st.done) { this.acc -= DT; C.carStep(st, input, this.c); C.ghostPush(this.rec, st); } this.events(); }
    else { this.after += dt; st.v = Math.max(12, st.v - dt * 22); st.s = Math.min(st.s + st.v * dt, this.c.len + 450); st.x *= 1 - dt; st.h *= 1 - 4 * dt; st.slip *= 1 - 4 * dt; st.drift = 0; st.burn = 0; st.kick *= 1 - 3 * dt; this.acc = 0; }
    const p = this.pose(dt); this.car.pose(this.c, p, dt);
    if (this.gh) { const g = C.ghostAt(this.best.track, st.t + this.acc, (this.gp ||= {})); g.v = st.v; this.gh.pose(this.c, g, dt); this.gh.g.visible = Math.abs(g.s - p.s) > 3 && this.pre >= 0 && !this.over; el.dots[0].style.left = clamp(g.s / this.c.len * 100, 0, 100) + '%'; }
    el.dots.at(-1).style.left = Math.min(100, st.s / this.c.len * 100) + '%';
    view.frame(p, this.car, st.t, dt); audio.amb(this.paused ? 0 : st.v * 0.5, 0.1, false); audio.engine(this.paused ? 0 : this.pre < 0 ? 0.25 + (input.press ? 0.5 : 0) : this.rpm(), st.drift ? 1 : 0, st.burn > 0 || st.kick > 5);
    if (!this.over) this.hudTick();
  }
  // Drehzahl steigt innerhalb eines Tempobereichs und fällt beim Hochschalten.
  rpm() { const f = clamp(this.st.v / 17, 0, 6.99); return 0.4 + (f % 1) * 0.45 + f * 0.05; }
  hudTick() {
    const st = this.st, el = this.el, { input, num } = this.x, g = C.gearOf(st.heat), l = C.levelOf(st.charge), L = C.CAR.LEVELS;
    el.time.textContent = fmt(st.t).slice(0, -1); el.spd.textContent = Math.round(st.v * 3.6); el.gear.textContent = `Gang ${g}`;
    el.bars.forEach((u, i) => { u.style.transform = `scaleX(${i < g - 1 || g === C.CAR.GEARS ? 1 : i === g - 1 ? Math.max(0.06, st.heat - i) : 0})`; });
    el.turbo.classList.toggle('on', !!st.drift); el.turbo.style.setProperty('--c', SPARK[l]); el.tb.forEach((b, i) => { const a = i ? L[i - 1] : 0; b.style.setProperty('--f', clamp((st.charge - a) / (L[i] - a), 0, 1)); });
    el.nb.forEach((b, i) => b.classList.toggle('on', st.nitro >= i + 1)); el.nitro.classList.toggle('ready', st.nitro >= 1);
    if (this.best && this.pre >= 0) { const T = this.best.track, n = T.length / 3; this.gi ||= 0; while (this.gi < n - 1 && T[this.gi * 3] / 10 < st.s) this.gi++; const d = st.t - this.gi * C.GREC; el.gap.textContent = `${d > 0 ? '+' : '−'}${num(Math.abs(d), 1)} s auf ${this.best.user === this.x.driver().name ? 'deine Bestzeit' : this.best.user}`; el.gap.className = 'gap ' + (d > 0 ? 'plus' : 'minus'); }
    const c = st.drift ? null : C.nextCurve(this.c, st.s + 5, Math.max(60, st.v * 2.1)), key = c ? c.dir * c.hard : 0; if (key !== this.nk) { this.nk = key; el.note.className = 'note' + (c ? ' on h' + c.hard : ''); if (c) el.note.innerHTML = `<b>${c.dir > 0 ? '↱' : '↰'}</b>${['', 'leicht', 'mittel', 'scharf'][c.hard]}`; }
    if (st.t > 4) el.zones.hidden = true;
    if (input.stick) { const s = input.stick; el.stick.hidden = false; el.stick.style.left = s.x0 + 'px'; el.stick.style.top = s.y0 + 'px'; el.stick.firstChild.style.transform = `translateX(${input.steer * 40}px)`; } else el.stick.hidden = true;
    if (this.teach && st.t > 4) { const h = st.drift ? (l ? ['Loslassen!', 'zündet den ' + LV[l] + (l < 3 ? ', länger lädt mehr' : '')] : ['Halten …', 'der Turbo lädt sich auf']) : c && c.hard > 1 ? ['Einlenken und halten', 'so driftest du durch die Kurve'] : st.nitro >= 1 && st.t > 6 && !c ? ['Nitro antippen', 'am besten auf der Geraden'] : null, k = h ? h[0] + h[1] : ''; if (k !== this.tk) { this.tk = k; el.teach.innerHTML = h ? `<b>${h[0]}</b><small>${h[1]}</small>` : ''; } }
  }
  events() {
    const st = this.st, { audio, view } = this.x, buzz = v => { try { navigator.vibrate?.(v); } catch { /* egal */ } };
    for (const e of st.ev) {
      if (e.k === 'level') { audio.tone(300 + e.l * 160, 420 + e.l * 180, 0.16, 0.16, 'square'); buzz(12 * e.l); }
      else if (e.k === 'turbo') { view.kick = Math.max(view.kick, 0.35 + e.l * 0.3); view.burst(this.car, 14 * e.l, SPARK[e.l], 12); audio.turbo(e.l); this.pop(LV[e.l] + '!', e.chain > 1 ? `Kette ×${e.chain}` : ''); buzz(25 * e.l); }
      else if (e.k === 'pad') { view.kick = 1; view.burst(this.car, 18, '#4cc3ff', 10); audio.boost(); buzz(25); }
      else if (e.k === 'nitro') { view.kick = 1.4; audio.turbo(3); this.pop('Nitro!'); buzz([30, 20, 60]); }
      else if (e.k === 'gear') { if (e.up) { audio.tone(180 + e.n * 40, 420 + e.n * 60, 0.3, 0.2, 'sawtooth'); if (e.n === C.CAR.GEARS) this.pop('Höchster Gang!', 'Jetzt oben bleiben', true); } }
      else if (e.k === 'crash') { view.shake = 0.35 + e.hard; view.burst(this.car, 30, '#ffb347', 16); audio.crash(); this.pop('Leitplanke!'); buzz([70, 30, 90]); }
      else if (e.k === 'scrape') { view.shake = 0.15; view.burst(this.car, 8, '#ffb347', 9); audio.burst(0.3, 3000, 0.2, 'bandpass'); }
      else if (e.k === 'finish') this.finish();
    }
    st.ev.length = 0; if (st.done && !this.over) this.finish();
  }
  finish() {
    if (this.over) return; const st = this.st, { audio, pref, savePref, hud } = this.x; this.over = true; this.after = 0; this.time = +st.t.toFixed(2); pref.carTaught = true; savePref(); this.track = C.packGhost(this.rec); this.extra = { drifts: st.drifts, vmax: Math.round(st.vmax * 3.6), hits: st.hits }; this.x.record(this); audio.horn(true); this.el.teach.innerHTML = ''; this.el.note.className = 'note'; this.el.turbo.classList.remove('on');
    this.pop(this.newBest ? 'Bestzeit!' : 'Im Ziel!', fmt(this.time), true); setTimeout(() => { audio.engine(0); hud.hidden = true; this.x.onEnd(this); }, 2300);
  }
}

/* Replay: alle Läufe gleichzeitig auf der Straße, die Kamera folgt einem */
export class CarPlayer {
  constructor(x, world, seed, runs) {
    this.x = x; this.c = C.makeRoad(seed); x.gfx.setSky(world, Date.now()); x.view.setCourse(this.c, world); x.gfx.use(x.view); this.t = 0; this.f = 0;
    this.R = runs.map(r => { const car = new Car(x.driver(r.user), false); x.view.cars.add(car.g); return { a: C.unpackGhost(r.track), car, p: {} }; }); this.end = Math.max(...runs.map(r => r.time)) + 1; this.info = '';
  }
  seek(t) { this.t = t; this.x.view.fresh = true; }
  frame(d, dt) {
    this.t = Math.min(this.end, this.t + d); const { view, audio } = this.x, A = {}, B = {};
    for (const r of this.R) {
      const p = r.p; C.ghostAt(r.a, this.t - 0.1, A); C.ghostAt(r.a, this.t + 0.1, B); C.ghostAt(r.a, this.t, p); const ds = (B.s - A.s) / 0.2, dx = (B.x - A.x) / 0.2, k = 1 - Math.exp(-dt * 10);
      p.v = (p.v ?? ds) + (Math.hypot(ds, dx) - (p.v ?? ds)) * k; p.h = (p.h || 0) + (Math.atan2(dx, Math.max(ds, 5)) - (p.h || 0)) * k; p.slip = p.ang - p.h; p.drift = Math.abs(p.slip) > 0.17 ? Math.sign(p.slip) : 0; p.level = p.drift ? 1 : 0; r.car.pose(this.c, p, d);
    }
    const m = this.R[this.f], p = m.p; view.frame(p, m.car, this.t, dt); audio.amb(d ? p.v * 0.5 : 0, 0.1, false); const f = clamp(p.v / 17, 0, 6.99); audio.engine(d ? 0.4 + (f % 1) * 0.45 + f * 0.05 : 0, p.drift ? 0.7 : 0);
    this.info = `${Math.round(p.v * 3.6)} km/h` + (this.R.length > 1 ? ` · Platz ${this.R.filter(r => r.p.s > p.s).length + 1}` : '');
  }
}
