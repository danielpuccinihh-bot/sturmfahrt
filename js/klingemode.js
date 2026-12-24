// Ablauf von „Klingentanz“: Steuerung, Anzeige, Ende, Replay.
import * as F from './klinge.js';
import { RAGE } from './klingeview.js';
import { DT, fmt } from './core.js';

const NAMES = ['', 'In Fahrt', 'Kampfrausch', 'Raserei', 'Berserker', 'Zorn der Götter'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ISLE = { place: { n: 'Lofoten, Norwegen', lat: 62, lon: 7 }, weather: { wind: 18, code: 1, temp: 14, cloud: 25 } };

// Töne für Kampf und Replay
function sound(e, st, audio) {
  const up = 1 + F.tierOf(st.streak) * 0.09;
  if (e.k === 'swing') audio.burst(e.whirl ? 0.7 : 0.28, (e.whirl ? 1500 : 2600) * up, e.whirl ? 0.4 : 0.14, 'bandpass');
  else if (e.k === 'kill' || e.k === 'hit') { audio.burst(0.45, 900, 0.13); audio.tone((e.tip ? 520 : 230) * up, (e.tip ? 760 : 120) * up, 0.12, e.tip ? 0.13 : 0.16, e.tip ? 'triangle' : 'square'); if (e.foe === 'troll' && e.k === 'kill') audio.crash(); }
  else if (e.k === 'block' || e.k === 'parry') audio.tone(1250, 820, 0.12, 0.13, 'square');
  else if (e.k === 'miss') audio.tone(170, 110, 0.16, 0.09);
  else if (e.k === 'tier') [392, 494, 587, 784].forEach((f, i) => audio.tone(f * up, f * up, 0.2, 0.13, 'triangle', i * 0.06));
  else if (e.k === 'ready') audio.tone(600, 1200, 0.25, 0.12); else if (e.k === 'heart') audio.boost();
  else if (e.k === 'wave') audio.horn(false); else if (e.k === 'slam') audio.crash(); else if (e.k === 'shot') audio.burst(0.18, 3200, 0.12, 'highpass');
  else if (e.k === 'hurt') { audio.burst(0.9, 1200, 0.35); audio.tone(200, 60, 0.4, 0.35, 'sawtooth'); } else if (e.k === 'dead') audio.horn(true);
}

/* Hintergrund der Startseite: der Computer kämpft */
export class FightIdle {
  constructor(x) { this.x = x; this.idle = true; x.view.start(ISLE, x.driver()); this.reset(); }
  reset() { this.st = F.newFight(Math.floor(Math.random() * 1e9)); this.acc = 0; this.wait = 0; for (let i = 0; i < 1500 && !this.st.done; i++) F.fightStep(this.st, F.botInput(this.st, 0.7)); this.st.ev.length = 0; }
  frame(dt) {
    const st = this.st, v = this.x.view; this.acc = Math.min(this.acc + dt, 0.2); while (this.acc >= DT && !st.done) { this.acc -= DT; F.fightStep(st, F.botInput(st, 0.7)); }
    for (const e of st.ev) v.event(e, st); st.ev.length = 0; if (st.done && (this.wait += dt) > 2) this.reset(); v.frame(this.st, clamp(this.acc / DT, 0, 1), dt, { idle: true }); this.x.audio.amb(0, 0.12, false);
  }
}

export class Fight {
  // x: gfx, view, input, audio, hud, ui, pref, savePref, driver(), num, record(scene), onEnd(scene); goal: { user, time } oder null
  constructor(x, goal) {
    this.drive = true; this.game = 'klinge'; this.ranked = true; this.x = x; this.goal = goal; this.seed = Math.floor(Math.random() * 1e9); this.st = F.newFight(this.seed); this.rec = new F.FightRec(); this.acc = 0; this.pre = -1.6; this.want = -1; this.teach = !x.pref.klingeTaught; this.freeze = 0; this.touch = x.input.isTouch();
    x.view.start(ISLE, x.driver()); x.input.touches.clear(); x.input.keys = {}; x.ui.innerHTML = ''; x.hud.hidden = false;
    x.hud.innerHTML = `<div class="hurt"></div><div class="time">0:00.0</div><div class="gap"></div><div class="hearts"></div><div class="kills"></div><div class="rage"><b>0</b><span></span><i><u></u></i></div><div class="whirl">Wirbelschlag</div><div class="pop"></div><div class="teach car"></div>${this.touch ? '<div class="zones"><span>Hier ziehen: laufen</span><span>Hier tippen: zuschlagen</span></div>' : ''}<div class="stick" hidden><i></i></div><button data-a="pause" aria-label="Pause">II</button>`;
    this.el = Object.fromEntries(['hurt', 'time', 'gap', 'hearts', 'kills', 'rage', 'whirl', 'pop', 'teach', 'zones', 'stick'].map(c => [c, x.hud.querySelector('.' + c)])); this.el.n = x.hud.querySelector('.rage b'); this.el.name = x.hud.querySelector('.rage span'); this.el.bar = x.hud.querySelector('.rage u');
    x.audio.horn(false); this.pop('Überlebe!', this.goal ? `${this.goal.user}: ${fmt(this.goal.time)}` : '');
  }
  pause() { if (this.paused || this.over) return; this.paused = true; const { input, ui, audio } = this.x; input.touches.clear(); input.keys = {}; this.stick = null; audio.amb(0, 0, false); ui.innerHTML = '<div class="pause"><h2>Pause</h2><button class="btn main" data-a="resume">Weiterkämpfen</button><button class="btn" data-a="again">Neu starten</button><button class="btn" data-a="quit">Kampf abbrechen</button><p class="dim sm">Abgebrochene Kämpfe zählen nicht.</p></div>'; }
  pop(big, small, long) { const p = this.el.pop; p.textContent = big; if (small) { const s = document.createElement('small'); s.textContent = small; p.append(s); } p.classList.remove('go'); p.classList.toggle('long', !!long); void p.offsetWidth; p.classList.add('go'); }

  /* Eingabe: Maus zielt und schlägt. Touch: links laufen, rechts tippen; gezielt wird auf den nächsten Gegner. */
  pointer(k, e) {
    if (e.pointerType === 'mouse') { this.mouse = [e.clientX, e.clientY]; if (k === 'down' && e.button === 0) this.strike(); return; }
    this.mouse = null;
    if (k === 'down') { if (!this.stick && e.clientX < innerWidth / 2) this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; else this.strike(); }
    else if (this.stick?.id === e.pointerId) { if (k === 'up') this.stick = null; else { const s = this.stick; s.x = e.clientX; s.y = e.clientY; const dx = s.x - s.x0, dy = s.y - s.y0, d = Math.hypot(dx, dy); if (d > 60) { s.x0 = s.x - dx / d * 60; s.y0 = s.y - dy / d * 60; } } }
  }
  strike() {
    if (this.paused || this.over || this.pre < 0) return; const st = this.st, a = this.mouse && this.x.view.aim(...this.mouse); if (a) { this.want = F.aimOf(...a); return; }
    let best = null, bd = F.reachOf(st) + 1.6; for (const e of [...st.E, ...st.A]) { const d = Math.hypot(e.x - st.x, e.y - st.y) - (F.FOES[e.k]?.r || 0); if (d < bd) { bd = d; best = e; } } this.want = best ? F.aimOf(best.x - st.x, best.y - st.y) : st.face;
  }
  key(e) { if (e.code === 'Space' && !e.repeat) this.strike(); }
  move() {
    const k = this.x.input.keys; let dx = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0), dy = (k.ArrowDown || k.KeyS ? 1 : 0) - (k.ArrowUp || k.KeyW ? 1 : 0); const s = this.stick; if (s && Math.hypot(s.x - s.x0, s.y - s.y0) > 10) { dx = s.x - s.x0; dy = s.y - s.y0; }
    return dx || dy ? F.moveOf(dx, dy) : 0;
  }

  frame(dt) {
    const real = dt; if (this.paused) dt = 0; const st = this.st, { view, audio } = this.x;
    if (this.freeze > 0) { this.freeze -= dt; dt *= 0.12; } // winziger Aussetzer bei starken Treffern, die Spielzeit steht dabei mit
    if (this.pre < 0) this.pre += dt;
    else if (!this.over) { this.acc = Math.min(this.acc + dt, 0.25); while (this.acc >= DT && !st.done) { this.acc -= DT; const inp = { move: this.move(), swing: this.want }; this.want = -1; this.rec.tick(st.n, inp); F.fightStep(st, inp); } this.events(); }
    const a = this.mouse && !this.over && view.aim(...this.mouse); view.frame(st, this.over ? 1 : clamp(this.acc / DT, 0, 1), dt, { aim: a ? Math.atan2(a[1], a[0]) : undefined, guide: true }); audio.amb(0, 0.12, false); this.show(real);
  }
  events() {
    const st = this.st, { view, audio } = this.x, buzz = v => { try { navigator.vibrate?.(v); } catch { /* egal */ } };
    for (const e of st.ev) {
      view.event(e, st); sound(e, st, audio);
      if (e.k === 'kill') { if (e.tip) this.freeze = 0.045; if (e.foe === 'troll') { this.freeze = 0.14; this.pop('Troll gefällt!'); } buzz(e.tip ? 18 : 8); }
      else if (e.k === 'multi') this.pop(`${e.n} auf einen Streich!`); else if (e.k === 'tier') this.pop(NAMES[e.n] + '!', 'Schneller, weiter, wilder');
      else if (e.k === 'heart') this.pop('+1 Herz'); else if (e.k === 'wave') this.pop(`Welle ${e.n}`);
      else if (e.k === 'hurt') { this.freeze = 0.1; buzz([60, 30, 80]); const h = this.el.hurt; h.classList.remove('go'); void h.offsetWidth; h.classList.add('go'); }
    }
    st.ev.length = 0; if (st.done && !this.over) this.finish();
  }
  show() {
    const st = this.st, el = this.el, T = F.KL.TIERS, tier = F.tierOf(st.streak), t = F.timeOf(st); el.time.textContent = fmt(t).slice(0, -1); const hearts = '♥'.repeat(Math.max(0, st.hp)) + '♡'.repeat(Math.max(0, F.KL.HP - st.hp)); if (hearts !== this.hk) el.hearts.textContent = this.hk = hearts; el.kills.textContent = `${st.kills} besiegt`;
    if (this.goal) { const d = this.goal.time - t; el.gap.textContent = d > 0 ? `noch ${this.x.num(d, 0)} s bis ${this.goal.user}` : `${this.goal.user} überholt`; el.gap.className = 'gap ' + (d > 0 ? '' : 'minus'); }
    el.rage.classList.toggle('on', st.streak > 1); el.rage.style.setProperty('--c', RAGE[tier]); el.n.textContent = st.streak; el.name.textContent = NAMES[tier] || 'Serie'; const lo = tier ? T[tier - 1] : 0, hi = T[tier]; el.bar.style.transform = `scaleX(${hi ? clamp((st.streak - lo) / (hi - lo), 0, 1) : 1})`; el.rage.style.opacity = st.streak > 1 ? 0.45 + 0.55 * clamp(st.hold / 120, 0, 1) : 0;
    el.whirl.classList.toggle('on', st.whirl); if (el.zones && t > 5) el.zones.hidden = true;
    const s = this.stick; el.stick.hidden = !s; if (s) { el.stick.style.left = s.x0 + 'px'; el.stick.style.top = s.y0 + 'px'; const dx = s.x - s.x0, dy = s.y - s.y0; el.stick.firstChild.style.transform = `translate(${dx * 0.7}px,${dy * 0.7}px)`; }
    if (this.teach && !this.over) { const h = t < 7 ? (this.touch ? ['Links laufen, rechts zuschlagen', 'Der Hieb geht auf den nächsten Gegner'] : ['WASD laufen, Klick schlägt zu', 'Der Hieb geht zum Mauszeiger']) : t < 15 ? ['Triff mit der Klingenspitze', 'doppelter Schaden, doppelte Serie'] : t < 23 ? ['Nicht ins Leere schlagen', 'das halbiert deine Serie'] : null, k = h ? h[0] : ''; if (k !== this.tk) { this.tk = k; el.teach.innerHTML = h ? `<b>${h[0]}</b><small>${h[1]}</small>` : ''; } }
  }
  finish() {
    this.over = true; const st = this.st, { pref, savePref, hud } = this.x; this.stick = null; pref.klingeTaught = true; savePref(); this.time = +F.timeOf(st).toFixed(2); this.track = this.rec.toString(); this.extra = { kills: st.kills, streak: st.best, tips: st.tips, wave: st.wave, by: st.by, seed: this.seed, v: F.RULES }; this.x.record(this); this.el.teach.innerHTML = ''; this.pop(this.newBest ? 'Neuer Rekord!' : 'Gefallen', fmt(this.time), true);
    setTimeout(() => { hud.hidden = true; this.x.onEnd(this); }, 2300);
  }
}

/* Replay: rechnet den Kampf aus Startzahl und Eingaben nach */
export class FightPlayer {
  constructor(x, run) { this.x = x; this.tape = new F.FightTape(run.seed, run.track); this.end = run.time; this.acc = 0; x.view.start(ISLE, x.driver(run.user)); }
  get t() { return F.timeOf(this.tape.st) + this.acc; }
  seek(t) { this.tape.seek(t); this.acc = 0; this.x.view.fresh = true; this.x.view.corpses.length = 0; }
  frame(d, dt) {
    const T = this.tape, { view, audio } = this.x; this.acc += d; while (this.acc >= DT && !T.st.done) { this.acc -= DT; T.step(); for (const e of T.st.ev) { view.event(e, T.st); sound(e, T.st, audio); } T.st.ev.length = 0; } if (T.st.done) this.acc = 0;
    view.frame(T.st, clamp(this.acc / DT, 0, 1), dt); audio.amb(0, 0.12, false);
  }
  get info() { const s = this.tape.st; return `${'♥'.repeat(Math.max(0, s.hp))} · Serie ${s.streak} · ${s.kills} besiegt`; }
}
