// Ablauf von „Runengrab“: Steuerung und Anzeige im Dungeon, Lager und Hintergrund der Startseite.
import * as G from './grab.js';
import * as D from './grabdata.js';
import { campState } from './grabview.js';
import { Guest, Remote, SEND, strip, packWorld, packState, packEvents, packEnd, packInput } from './koopsync.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const short = v => (v >= 1e6 ? (v / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Mio.' : v >= 1e4 ? Math.round(v / 1e3) + 'k' : String(Math.round(v)));

function sound(e, audio, now) {
  const once = (k, gap) => { const o = (sound.t ||= {}); if (now - (o[k] || 0) < gap) return false; o[k] = now; return true; };
  if (e.k === 'swing') audio.burst(e.big ? 0.34 : 0.22, { axt: 1100, bogen: 3200, stab: 1800, speer: 2200, dolche: 3400, schwert: 2500 }[e.w], e.w === 'axt' ? 0.24 : 0.12, 'bandpass'); else if (e.k === 'hit') { if (once('hit', 0.05)) { audio.burst(0.34, 900, 0.1); audio.tone(e.crit ? 520 : 220, e.crit ? 780 : 110, 0.1, e.crit ? 0.12 : 0.1, e.crit ? 'triangle' : 'square'); } }
  else if (e.k === 'block') { if (once('block', 0.08)) audio.tone(1250, 820, 0.12, 0.1, 'square'); } else if (e.k === 'kill') { if (e.boss) { audio.crash(); audio.horn(true); } else if (once('kill', 0.06)) audio.tone(170, 60, 0.22, 0.16, 'sawtooth'); } else if (e.k === 'hurt') { if (!e.dot) { audio.burst(0.7, 1100, 0.28); audio.tone(200, 70, 0.3, 0.26, 'sawtooth'); } }
  else if (e.k === 'boom') { if (once('boom', 0.07)) audio.burst(e.small ? 0.2 : 0.6, e.small ? 1200 : 600, e.small ? 0.18 : 0.45); } else if (e.k === 'slam') audio.burst(0.7, 420, 0.5); else if (e.k === 'shot') { if (once('shot', 0.05)) audio.burst(0.16, 3200, 0.12, 'highpass'); } else if (e.k === 'leap') audio.burst(0.3, 1500, 0.2, 'bandpass'); else if (e.k === 'roll') audio.burst(0.25, 800, 0.2, 'bandpass');
  else if (e.k === 'chain') { if (once('chain', 0.08)) { audio.burst(0.4, 4200, 0.16, 'highpass'); audio.tone(900, 180, 0.14, 0.09, 'sawtooth'); } } else if (e.k === 'skill') audio.tone(260, 620, 0.2, 0.13, 'triangle'); else if (e.k === 'pot' || e.k === 'shrine') [440, 554, 659].forEach((f, i) => audio.tone(f, f * 1.02, 0.2, 0.12, 'sine', i * 0.07));
  else if (e.k === 'level') [392, 494, 587, 784, 988].forEach((f, i) => audio.tone(f, f, 0.28, 0.15, 'triangle', i * 0.08)); else if (e.k === 'drop') { if (e.r > 1) [660, 880, 1100, 1320].slice(0, e.r).forEach((f, i) => audio.tone(f, f, 0.3, 0.1, 'sine', i * 0.09)); } else if (e.k === 'loot') { if (once('loot', 0.06)) audio.tone(e.item ? 780 : 1100, e.item ? 1040 : 1300, 0.08, 0.08, 'triangle'); }
  else if (e.k === 'chest') { audio.burst(0.4, 700, 0.3); audio.boost(); } else if (e.k === 'fight') audio.horn(true); else if (e.k === 'phase') { audio.horn(false); audio.crash(); } else if (e.k === 'wind') { if (e.boss) audio.tone(130, 90, 0.3, 0.12, 'sawtooth'); } else if (e.k === 'dead') audio.horn(true); else if (e.k === 'revive') audio.boost(); else if (e.k === 'blink') audio.tone(900, 300, 0.18, 0.08, 'sine');
  else if (e.k === 'immun') { if (once('immun', 0.15)) audio.tone(420, 380, 0.1, 0.08, 'square'); } else if (e.k === 'seele') audio.tone(700, 180, 0.5, 0.14, 'sine'); else if (e.k === 'zurueck') audio.tone(120, 420, 0.4, 0.16, 'sawtooth'); else if (e.k === 'rune') [330, 440, 554, 660, 880].forEach((f, i) => audio.tone(f, f, 0.35, 0.13, 'triangle', i * 0.09)); else if (e.k === 'mark') audio.tone(330, 250, 0.35, 0.16, 'sawtooth'); else if (e.k === 'bruder') { audio.horn(true); audio.crash(); }
}

/* Hintergrund der Startseite: der Computer kämpft sich durch */
export class GrabIdle {
  constructor(x) { this.x = x; this.idle = true; this.reset(); }
  reset() { const d = 1 + Math.floor(Math.random() * 6), S = D.newSave(Object.keys(D.WEAPONS)[Math.floor(Math.random() * 6)]); S.lv = D.depthLevel(d) + 4; for (const s in D.SLOTS) S.eq[s] = D.makeItem(S.lv, 2 + Math.floor(Math.random() * 3), s, S.eq.waffe.w); this.st = G.newRun(S, d); this.acc = 0; this.wait = 0; for (let i = 0; i < 700 && !this.st.done; i++) { G.step(this.st, G.bot(this.st, 0.85)); this.st.ev.length = 0; } this.x.view.start(this.st, this.x.driver(), S); }
  frame(dt) { const st = this.st, v = this.x.view; this.acc = Math.min(this.acc + dt, 0.2); while (this.acc >= G.DT && !st.done) { this.acc -= G.DT; G.step(st, G.bot(st, 0.85)); } for (const e of st.ev) v.event(e, st); st.ev.length = 0; if (st.done && (this.wait += dt) > 1.5) this.reset(); v.frame(this.st, clamp(this.acc / G.DT, 0, 1), dt, { cam: 'idle' }); this.x.audio.amb(0, 0.05, false); }
}
/* Lager: der Held am Feuer, davor liegt die Oberfläche */
export class Camp {
  constructor(x, S) { this.x = x; this.idle = true; this.S = S; this.st = campState(S, D.calc(S)); x.view.start(this.st, x.driver(), S); }
  dress() { this.st.P = D.calc(this.S); this.x.view.dress(this.x.driver(), this.S); }
  frame(dt) { const wide = innerWidth > 860; this.st.t += dt; this.x.view.frame(this.st, 1, dt, { turn: true, shift: wide ? [0.24, 0.02] : [0, 0.31] }); this.x.audio.amb(0, 0.05, false); }
}

const HINTS = touch => [
  [() => true, touch ? 'Links ziehen: laufen' : 'WASD: laufen, Maus: zielen', touch ? 'Rechts den großen Knopf halten: angreifen' : 'Linke Maustaste halten: angreifen'],
  [st => st.E.some(e => e.s !== 'sleep'), 'Rot heißt: gleich schlägt es ein', `Raus aus der Fläche oder ausweichen (${touch ? 'Knopf 💨' : 'Leertaste'})`],
  [st => st.kills > 3, 'Nutze die Fähigkeiten deiner Waffe', touch ? 'Antippen zielt selbst, ziehen zielt genau' : 'Tasten Q und E'],
  [st => st.h.hp < st.h.max * 0.55, 'Trink einen Trank', touch ? 'Knopf 🧪, drei Stück je Dungeon' : 'Taste R, drei Stück je Dungeon'],
];
const QUIET = new Set(['swing', 'dmg', 'hurt', 'loot', 'drop', 'level', 'skill', 'pot', 'roll', 'shot']); // Töne, die nur der eigene Held macht
export class Delve {
  // x: gfx, view, input, audio, hud, ui, pref, savePref, driver(), save (SaveStore), onEnd(scene)
  // koop: { host, link, mate: { player, S }, world } oder nichts. Der Gastgeber rechnet, der Gast zeigt an (siehe koopsync.js)
  constructor(x, depth, koop) {
    this.drive = true; this.game = 'grab'; this.x = x; this.S = x.save.S; this.depth = depth; this.koop = koop || null; this.with = koop?.mate.player.name || ''; this.guest = koop && !koop.host ? new Guest(koop.world, this.S, koop.mate.S) : null; this.st = this.guest ? this.guest.st : G.newRun(this.S, depth, koop?.mate.S);
    if (koop?.host) { this.remote = new Remote(); this.out = []; this.sendT = 0; koop.link.send({ t: 'los', w: packWorld(this.st), S: strip(this.S) }); } x.save.lock = true; this.S.run = []; this.acc = 0; this.freeze = 0; this.touch = x.input.isTouch(); this.was = { lv: this.S.lv }; this.want = {}; this.btn = {}; this.hint = x.pref.grabTaught ? 99 : 0; this.hintT = 0; this.nums = []; this.saveT = 0;
    x.view.start(this.st, x.driver(), this.S, koop?.mate); x.input.touches.clear(); x.input.keys = {}; x.ui.innerHTML = ''; x.hud.hidden = false; x.hud.classList.toggle('duo', this.st.twin); const W = this.st.P.W, pad = (k, i, l) => `<div class="gb ${k}" data-b="${k}"><u></u><i>${i}</i>${l ? `<b>${l}</b>` : ''}</div>`, key = k => (this.touch ? '' : k);
    x.hud.innerHTML = `<div class="hurt"></div><div class="gn"></div><div class="glife"><div class="hp"><u></u><b></b></div><div class="xp"><u></u></div><span></span></div><canvas class="gmap" width="132" height="132"></canvas><div class="gboss" hidden><b></b><div><u></u></div></div><div class="gfeed"></div>${koop ? `<div class="gmate"><b>${esc(this.with)}</b><div><u></u></div></div><div class="gwait" hidden></div>` : ''}<div class="pop"></div><div class="teach car"></div><div class="gpad">${pad('atk', W.icon, '')}${pad('roll', '💨', key('Leer'))}${pad('s1', W.sk[0].icon, key('Q'))}${pad('s2', W.sk[1].icon, key('E'))}${pad('pot', '🧪', '3')}</div><div class="stick" hidden><i></i></div><button data-a="pause" aria-label="Pause">II</button>`;
    const q = s => x.hud.querySelector(s); this.el = { hurt: q('.hurt'), hp: q('.hp u'), hpt: q('.hp b'), xp: q('.xp u'), lv: q('.glife span'), map: q('.gmap'), boss: q('.gboss'), bn: q('.gboss b'), bb: q('.gboss u'), feed: q('.gfeed'), pop: q('.pop'), teach: q('.teach'), stick: q('.stick'), nums: q('.gn'), mate: q('.gmate'), mb: q('.gmate u'), wait: q('.gwait') }; for (const b of x.hud.querySelectorAll('.gb')) { this.btn[b.dataset.b] = { el: b, cd: b.querySelector('u') }; this.bind(b, b.dataset.b); }
    this.pool = Array.from({ length: 26 }, () => { const s = document.createElement('span'); this.el.nums.append(s); return s; }); this.pi = 0; x.audio.horn(false); this.pop(D.depthName(depth), this.st.twin ? `Du bist ${D.SIDES[this.st.home].n}. Eure Farben entscheiden.` : `Tiefe ${depth} · Gegner ab Level ${this.st.base}`, true); this.tips = {}; if (this.st.twin) this.el.lv.style.color = D.SIDES[this.st.home].c;
  }
  // Knöpfe: tippen sucht das Ziel selbst, ziehen zielt
  bind(el, k) {
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { el.setPointerCapture(e.pointerId); } catch { /* egal */ } const b = this.btn[k]; b.id = e.pointerId; b.x0 = e.clientX; b.y0 = e.clientY; b.aim = null; b.down = true; if (k === 'roll' || k === 'pot') this.want[k] = 0.2; });
    el.addEventListener('pointermove', e => { const b = this.btn[k]; if (b.id !== e.pointerId || !b.down) return; const dx = e.clientX - b.x0, dy = e.clientY - b.y0, d = Math.hypot(dx, dy); b.aim = d > 22 ? Math.atan2(dy, dx) : null; b.dist = clamp(d / 9, 2, 13); });
    const up = e => { const b = this.btn[k]; if (b.id !== e.pointerId || !b.down) return; b.down = false; b.id = null; if ((k === 's1' || k === 's2') && e.type === 'pointerup') { this.want[k] = 0.25; this.aim1 = b.aim; this.dist1 = b.dist; } }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
  }
  pointer(k, e) {
    if (e.pointerType === 'mouse') { this.mouse = [e.clientX, e.clientY]; if (e.button === 0 && k === 'down') this.hold = true; if (k === 'up') this.hold = false; if (k === 'down' && e.button === 2) this.want.s1 = 0.25; return; } this.mouse = null;
    if (k === 'down') { if (!this.stick) this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; } else if (this.stick?.id === e.pointerId) { if (k === 'up') this.stick = null; else { const s = this.stick; s.x = e.clientX; s.y = e.clientY; const dx = s.x - s.x0, dy = s.y - s.y0, d = Math.hypot(dx, dy); if (d > 56) { s.x0 = s.x - dx / d * 56; s.y0 = s.y - dy / d * 56; } } }
  }
  key(e) { if (e.repeat) return; const k = { Space: 'roll', KeyQ: 's1', KeyE: 's2', Digit1: 's1', Digit2: 's2', KeyR: 'pot' }[e.code]; if (k) this.want[k] = 0.2; }
  read(dt) {
    const k = this.x.input.keys, w = this.want, out = { mx: (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0), my: (k.ArrowDown || k.KeyS ? 1 : 0) - (k.ArrowUp || k.KeyW ? 1 : 0), aim: null }, s = this.stick; if (s) { const dx = s.x - s.x0, dy = s.y - s.y0, d = Math.hypot(dx, dy); if (d > 8) { const q = Math.min(1, d / 40); out.mx = dx / d * q; out.my = dy / d * q; } }
    const m = this.mouse && this.x.view.aim(...this.mouse); if (m) { out.aim = m[0]; out.dist = m[1]; } const a = this.btn.atk; out.atk = this.hold || !!a.down; if (a.down) { out.aim = a.aim; out.dist = a.dist; } for (const n of ['roll', 's1', 's2', 'pot']) { out[n] = w[n] > 0; if (w[n] > 0) w[n] -= dt; } if ((out.s1 || out.s2) && !m) { out.aim = this.aim1 ?? null; out.dist = this.dist1; } return out;
  }
  pause() {
    if (this.paused || this.over) return; this.paused = true; const { input, ui, audio } = this.x; input.touches.clear(); input.keys = {}; this.stick = null; this.hold = false; for (const b of Object.values(this.btn)) b.down = false; audio.amb(0, 0, false); this.x.save.put(true); const c = G.calm(this.st); this.koop?.link.send({ t: 'halt', on: 1 });
    if (this.koop) ui.innerHTML = `<div class="pause"><h2>Pause</h2><p>Das Spiel steht für euch beide.</p><button class="btn main" data-a="resume">Weiterkämpfen</button><button class="btn" data-a="gflee">${c ? 'Heimkehren' : 'Fliehen'}<small>${c ? 'Du behältst alles' : 'Mitten im Kampf: die Hälfte deiner Beute geht verloren'}</small></button><p class="dim sm">${this.koop.host ? `Gehst du, endet die Runde auch für ${esc(this.with)}, ohne Verlust.` : `${esc(this.with)} kämpft dann allein weiter.`}</p></div>`;
    else ui.innerHTML =`<div class="pause"><h2>Pause</h2><button class="btn main" data-a="resume">Weiterkämpfen</button><button class="btn" data-a="gflee">${c ? 'Heimkehren' : 'Fliehen'}<small>${c ? 'Kein Gegner in der Nähe: du behältst alles' : 'Mitten im Kampf: die Hälfte der Beute geht verloren'}</small></button><p class="dim sm">Erfahrung bleibt dir immer.</p></div>`;
  }
  resumed() { this.koop?.link.send({ t: 'halt', on: 0 }); }
  flee() {
    if (this.over) return; const st = this.st, how = G.calm(st) ? 'raus' : 'flucht'; this.paused = false; this.x.ui.innerHTML = ''; const { link, host } = this.koop || {};
    if (host) { this.post(); link.send({ ...packEnd(st, 'raus'), geht: 1 }); } else if (link) { link.send({ t: 'weg' }); st.L = []; } st.done = how; if (this.koop) { this.koop = null; this.finish(); }
  }

  /* Koop */
  hear(m) { // Nachrichten des anderen, vollständig und in Reihenfolge
    if (!this.koop || this.over) return;
    if (m.t === 'halt') this.halt = !!m.on; else if (m.t === 'weg' && this.koop.host) this.alone(`${this.with} ist heimgekehrt`);
    else if (m.t === 'ev' && this.guest) { this.guest.events(m.e); this.events(); }
    else if (m.t === 'end' && this.guest) { this.guest.end(m); this.koop = null; this.paused = false; this.x.ui.innerHTML = ''; if (m.geht) this.pop('Heimkehr', `${this.with} hat die Runde beendet`, true); this.finish(); }
  }
  fast(m) { if (!this.koop || this.over) return; if (this.guest) { if (m.t >= 0) this.guest.take(m); } else this.remote.take(m); }
  lost(why) { if (!this.koop || this.over) return; if (!this.guest) return this.alone(why === 'bye' ? `${this.with} ist gegangen` : `Verbindung zu ${this.with} verloren`); this.koop = null; this.paused = false; this.x.ui.innerHTML = ''; this.st.L = []; this.st.done = 'raus'; this.pop(why === 'bye' ? 'Runde beendet' : 'Verbindung verloren', 'Du behältst deine Beute', true); this.finish(); }
  alone(text) { this.koop = null; this.halt = false; G.leave(this.st); this.x.view.undress(1); this.el.mate.hidden = this.el.wait.hidden = true; this.pop(text, this.st.lone ? 'Du kämpfst allein weiter. Beute zählt, die Stufe nicht.' : 'Du kämpfst allein weiter', true); }
  post() { if (this.out.length) this.koop.link.send({ t: 'ev', e: this.out }); this.out = []; } // Ereignisse an den Gast
  frame2(dt) {
    const st = this.st, { view, audio } = this.x, g = this.guest, halt = this.paused || this.halt, real = dt; if (halt) dt = 0;
    if (!this.over) {
      this.acc = Math.min(this.acc + dt, 0.2); const inp = this.read(dt); if (st.h.down) this.want = {};
      while (this.acc >= G.DT && !st.done) { this.acc -= G.DT; if (g) { g.tick(inp); if (g.n % 2 === 0) this.koop.link.fast(packInput(g.n, inp)); } else { G.step(st, [inp, this.remote.next()]); if (inp.roll) this.want.roll = 0; if (inp.pot) this.want.pot = 0; inp.roll = inp.pot = false; } }
      if (!g) { if (st.ev.length) this.out.push(...packEvents(st, st.ev)); this.events(); if ((this.sendT -= real) <= 0 || st.done) { this.sendT = Math.max(0, this.sendT + SEND); this.post(); this.koop.link.fast(packState(st, this.remote.ack)); } if (st.done) { this.koop.link.send(packEnd(st, st.done)); this.koop = null; this.finish(); } }
    }
    const u = this.over ? 1 : clamp(this.acc / G.DT, 0, 1); if (g && !this.over) g.frame(dt, u); const m = this.mouse && !this.over && view.aim(...this.mouse); view.frame(st, g ? g.alpha : u, dt, { cam: 'run', aim: m && this.hold ? m[0] : undefined }); audio.amb(0, 0.05, false); if (!this.over) { this.show(real); if (this.koop) this.showMate(); }
  }
  showMate() {
    const st = this.st, { h } = st.U[1 - st.home], el = this.el, n = this.with, [x, y] = this.x.view.screen(h.x, h.y, 2.9), X = clamp(x, 50, innerWidth - 50), Y = clamp(y, 90, innerHeight - 60); el.mate.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`; el.mate.classList.toggle('far', X !== x || Y !== y); el.mate.classList.toggle('down', h.down); el.mb.style.transform = `scaleX(${clamp(h.down ? h.res : h.hp / h.max, 0, 1).toFixed(2)})`;
    const s = this.koop.link.silent, none = st.rev <= 0, t = s > 2.5 ? 'Verbindung hängt …' : this.halt ? `${n} macht Pause` : none && st.h.down ? `Keine Aufhilfe mehr. ${n} kämpft allein weiter.` : none && h.down ? `Keine Aufhilfe mehr für ${n}: Bring es zu Ende!` : st.h.down ? (st.h.res > 0 ? `${n} hilft dir auf …` : `Du liegst am Boden. ${n} kann dir aufhelfen.`) : h.down ? `${n} liegt am Boden: Stell dich daneben!` : st.wait === 1 - st.home ? `Warte am Ausgang auf ${n}` : st.wait === st.home ? `${n} wartet am Ausgang` : st.twin ? this.twinText(st, n) : ''; if (t !== this.waitText) { this.waitText = t; el.wait.textContent = t; el.wait.hidden = !t; }
  }
  // Zwillingsgrab: Was ist gerade gemeinsam zu tun?
  twinText(st, n) {
    const me = st.home, b = st.boss, near = q => { const r = st.rooms[q.i]; return Math.abs(st.h.x - r.x) < r.hw * G.TILE + 1 && Math.abs(st.h.y - r.y) < r.hh * G.TILE + 1; }, own = D.SIDES[me].n;
    if (st.locked && b?.hp > 0 && st.mark >= 0) { const two = st.E.some(e => e.k === 'jaeger'); return st.mark === me ? (two ? 'Hrodmar jagt dich: Lauf vor ihm weg und triff Hrodulf!' : 'Hrodmar jagt dich: Lock ihn, damit er den Rücken zeigt!') : two ? 'Hrodulf jagt dich: Triff Hrodmar von hinten!' : 'Schlag Hrodmar von hinten!'; }
    const ghost = st.E.find(e => e.s === 'seele'); if (ghost) return `Seelenband: Besiegt schnell auch den anderen! ${Math.max(0, Math.ceil(ghost.tm))}`;
    const q = st.runes.find(q => !q.open && near(q)); if (!q) return ''; if (!q.clear) return 'Besiegt erst alle Gegner im Raum'; return q.on[me] && q.on[1 - me] ? `Haltet die Runen! ${Math.round(q.p * 100)} %` : q.on[me] ? `Bleib stehen, ${n} fehlt noch` : `Stell dich auf die Rune in ${own}`;
  }
  pop(big, small, long) { const p = this.el.pop; p.textContent = big; if (small) { const s = document.createElement('small'); s.textContent = small; p.append(s); } p.classList.remove('go'); p.classList.toggle('long', !!long); void p.offsetWidth; p.classList.add('go'); }
  feed(html, c) { const d = document.createElement('div'); d.innerHTML = html; if (c) d.style.color = c; this.el.feed.append(d); while (this.el.feed.children.length > 4) this.el.feed.firstChild.remove(); setTimeout(() => d.remove(), 3600); }
  num(x, y, t, cls) { const s = this.pool[this.pi++ % this.pool.length], [a, b] = this.x.view.screen(x + (Math.random() - 0.5), y, 2); s.textContent = t; s.style.left = a + 'px'; s.style.top = b + 'px'; s.className = ''; void s.offsetWidth; s.className = 'go ' + cls; }
  frame(dt) {
    if (this.koop || this.guest) return this.frame2(dt);
    const real = dt; if (this.paused) dt = 0; const st = this.st, { view, audio } = this.x; if (this.freeze > 0) { this.freeze -= dt; dt *= 0.12; }
    if (!this.over) { this.acc = Math.min(this.acc + dt, 0.2); const inp = this.read(dt); while (this.acc >= G.DT && !st.done) { this.acc -= G.DT; G.step(st, inp); if (inp.roll) this.want.roll = 0; if (inp.pot) this.want.pot = 0; inp.roll = inp.pot = false; } this.events(); if (st.done) this.finish(); }
    const m = this.mouse && !this.over && view.aim(...this.mouse); view.frame(st, this.over ? 1 : clamp(this.acc / G.DT, 0, 1), dt, { cam: 'run', aim: m && this.hold ? m[0] : undefined }); audio.amb(0, 0.05, false); if (!this.over) this.show(real);
  }
  events() {
    const st = this.st, { view, audio } = this.x, buzz = v => { try { navigator.vibrate?.(v); } catch { /* egal */ } }; let taken = 0;
    for (const e of st.ev) {
      const own = e.u === st.home; view.event(e, st); if (own || !QUIET.has(e.k)) sound(e, audio, st.t);
      if (!own && (QUIET.has(e.k) || e.k === 'shrine')) continue; if (e.k === 'dmg') this.num(e.x, e.y, short(Math.max(1, e.v)), e.crit ? 'crit' : e.dot ? 'dot' : ''); else if (e.k === 'hurt') { taken += e.v; if (!e.dot) { this.freeze = 0.05; buzz(40); const h = this.el.hurt; h.classList.remove('go'); void h.offsetWidth; h.classList.add('go'); } }
      else if (e.k === 'kill') { if (e.boss) this.freeze = 0.5; else if (e.elite) this.freeze = 0.12; } else if (e.k === 'level') { this.pop(`Level ${e.n}!`, 'Ein Talentpunkt wartet im Lager'); buzz([30, 30, 60]); }
      else if (e.k === 'loot') { if (e.item) { this.S.run.push(e.item); this.feed(`${D.itemIcon(e.item)} ${esc(e.item.n)}`, D.RARE[e.item.r].c); if (e.item.r === 4) { this.pop('Legendär!', e.item.n, true); buzz([60, 40, 120]); } this.saveT = 1; } else if (e.iron) this.feed(`🔩 ${e.iron} Eisen`); else if (e.dust) this.feed(`✨ ${e.dust} Runenstaub`, '#d9a8ff'); }
      else if (e.k === 'immun') { this.num(e.x, e.y, e.rear ? 'nur von hinten' : 'falsche Farbe', 'dot'); if (!this.tips[e.rear]) { this.tips[e.rear] = 1; this.pop(e.rear ? 'Nur von hinten!' : 'Falsche Farbe!', e.rear ? 'Der Gejagte lockt, der andere schlägt zu' : `Du triffst nur ${D.SIDES[st.home].n}, ${this.with} den Rest`, true); } }
      else if (e.k === 'seele') { if (!this.tips.soul) { this.tips.soul = 1; this.pop('Seelenband!', `Besiegt beide innerhalb von ${G.SOUL} Sekunden`, true); } } else if (e.k === 'rune') this.pop('Das Runentor ist offen', '', true); else if (e.k === 'mark') { if (e.i === st.home) { this.pop('Hrodmar jagt dich!', '', true); buzz([50, 30, 50]); } } else if (e.k === 'bruder') this.pop('Der Bruder erwacht!', 'Hrodulf trägt einen Farbschild', true);
      else if (e.k === 'fight') this.pop(D.FOES[st.boss.k].title || D.FOES[st.boss.k].name, 'Das Tor ist zu', true); else if (e.k === 'phase') this.pop(e.n === 2 ? 'Raserei!' : 'Der Zorn erwacht!'); else if (e.k === 'boss') this.pop('Sieg!', st.won === 'neu' ? `${D.label(D.nextOf(this.depth))} ist offen` : 'Der Ausgang ist offen', true); else if (e.k === 'down') { this.pop(own ? 'Du bist gefallen' : `${this.with} ist gefallen`, own ? `${this.with} kann dir aufhelfen` : 'Stell dich daneben, um aufzuhelfen', true); buzz([60, 40, 120]); } else if (e.k === 'revive') { if (own) this.pop(e.mate ? 'Wieder auf den Beinen!' : 'Noch nicht!', e.mate ? '' : 'Du stehst wieder auf'); } else if (e.k === 'shrine') this.pop('Schrein der Ahnen', 'Volles Leben, ein Trank dazu'); else if (e.k === 'chest') this.pop('Truhe!');
    }
    st.ev.length = 0; if (this.koop) this.freeze = 0; if (taken >= 1) this.num(st.h.x, st.h.y, '−' + short(taken), 'me'); if (this.saveT) { this.saveT = 0; this.x.save.put(true); }
  }
  show(dt) {
    const st = this.st, h = st.h, P = st.P, el = this.el, S = this.S, set = (o, k, v) => { if (o['_' + k] !== v) { o['_' + k] = v; if (k === 't') o.textContent = v; else o.style.transform = v; } };
    set(el.hp, 'x', `scaleX(${clamp(h.hp / h.max, 0, 1).toFixed(3)})`); set(el.hpt, 't', `${Math.max(0, Math.ceil(h.hp))} / ${h.max}`); set(el.xp, 'x', `scaleX(${clamp(S.xp / D.xpNeed(S.lv), 0, 1).toFixed(3)})`); set(el.lv, 't', `Level ${S.lv}${st.twin && this.koop ? ` · ${D.SIDES[st.home].n} · ${st.rev === 1 ? '1 Aufhilfe' : `${Math.max(0, st.rev)} Aufhilfen`}` : ''}`);
    const cd = (k, v, max) => { const b = this.btn[k], q = clamp(v / max, 0, 1); set(b.cd, 'x', `scaleY(${q.toFixed(2)})`); b.el.classList.toggle('wait', q > 0); }; cd('roll', h.rcd, P.roll); cd('s1', h.s1, P.W.sk[0].cd * P.cdr); cd('s2', h.s2, P.W.sk[1].cd * P.cdr); cd('pot', h.pots ? h.pcd : 1, h.pots ? 1.5 : 1); const pb = this.btn.pot.el.lastChild; if (pb.textContent !== String(h.pots)) pb.textContent = h.pots;
    const b = st.boss, on = st.locked && b.hp > 0; el.boss.hidden = !on; if (on) { set(el.bn, 't', D.FOES[b.k].title || D.FOES[b.k].name); set(el.bb, 'x', `scaleX(${(b.hp / b.max).toFixed(3)})`); }
    const s = this.stick; el.stick.hidden = !s; if (s) { el.stick.style.left = s.x0 + 'px'; el.stick.style.top = s.y0 + 'px'; el.stick.firstChild.style.transform = `translate(${(s.x - s.x0) * 0.7}px,${(s.y - s.y0) * 0.7}px)`; } if ((this.mapT = (this.mapT || 0) - dt) <= 0) { this.mapT = 0.2; this.map(); }
    if (this.hint < 4) { const H = HINTS(this.touch), x = H[this.hint]; if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) { this.hint++; el.teach.innerHTML = ''; if (this.hint > 3) { this.x.pref.grabTaught = true; this.x.savePref(); } } } else if (st.t > 2.5 && x[0](st)) { this.hintT = 5.5; el.teach.innerHTML = `<b>${x[1]}</b><small>${x[2]}</small>`; } }
  }
  // Karte: nur betretene Räume, der Bossraum als Ziel
  map() {
    const st = this.st, c = this.el.map, g = c.getContext('2d'), h = st.h, s = 132 / 46, X = v => 66 + (v - h.x) / 2 * s, Y = v => 66 + (v - h.y) / 2 * s; g.clearRect(0, 0, 132, 132); g.save(); g.beginPath(); g.arc(66, 66, 64, 0, 7); g.clip(); g.fillStyle = 'rgba(5,16,24,.6)'; g.fillRect(0, 0, 132, 132); const seen = r => st.seen.has(r.i);
    g.strokeStyle = 'rgba(200,225,240,.35)'; g.lineWidth = 2 * s; for (const r of st.rooms) if (r.from >= 0 && (seen(r) || seen(st.rooms[r.from]))) { const p = st.rooms[r.from]; g.beginPath(); g.moveTo(X(p.x), Y(p.y)); g.lineTo(X(r.x), Y(r.y)); g.stroke(); }
    for (const r of st.rooms) { const k = seen(r), near = r.from >= 0 && seen(st.rooms[r.from]); if (!k && !near) continue; g.fillStyle = r.type === 'boss' ? 'rgba(229,64,47,.75)' : k ? 'rgba(200,225,240,.55)' : 'rgba(200,225,240,.18)'; g.fillRect(X(r.x) - r.hw * s, Y(r.y) - r.hh * s, r.hw * 2 * s, r.hh * 2 * s); if (r.type === 'schatz' && !st.C.find(c => c.x === r.x)?.open) { g.fillStyle = '#ffd23d'; g.fillRect(X(r.x) - 3, Y(r.y) - 3, 6, 6); } }
    for (const q of st.runes || []) if (!q.open && seen(st.rooms[q.i])) q.pads.forEach(([x, y], i) => { g.fillStyle = D.SIDES[i].c; g.fillRect(X(x) - 3, Y(y) - 3, 6, 6); }); if (st.shrine && !st.shrine.used && st.seen.has(st.rooms.find(r => r.shrine).i)) { g.fillStyle = '#4aff9a'; g.fillRect(X(st.shrine.x) - 3, Y(st.shrine.y) - 3, 6, 6); } g.fillStyle = '#ff5a46'; for (const e of st.E) if (e.s !== 'sleep') g.fillRect(X(e.x) - 1.5, Y(e.y) - 1.5, 3, 3); if (st.portal) { g.fillStyle = '#7fd4ff'; g.beginPath(); g.arc(X(st.portal.x), Y(st.portal.y), 4, 0, 7); g.fill(); } if (st.U.length > 1) { const q = st.U[1 - st.home].h, dx = X(q.x) - 66, dy = Y(q.y) - 66, k = Math.min(1, 58 / (Math.hypot(dx, dy) || 1)); g.fillStyle = q.down ? '#ff5a46' : st.twin ? D.SIDES[1 - st.home].c : '#ffd23d'; g.beginPath(); g.arc(66 + dx * k, 66 + dy * k, 4, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(66, 66, 3.5, 0, 7); g.fill(); g.restore();
  }
  finish() {
    this.over = true; const st = this.st, S = this.S, all = st.done === 'raus', items = st.done === 'raus' ? st.found : st.found.filter((it, i) => it.r === 4 || i % 2 === 0); this.stick = null; this.hold = false; if (st.won) { for (const l of st.L) if (l.u !== st.home) continue; else if (l.item) items.push(l.item); else if (l.iron) st.iron += l.iron; else if (l.dust) st.dust += l.dust; }
    this.kept = items; this.lost = all ? 0 : st.found.length - st.found.filter(i => items.includes(i)).length; this.extra = bagIn(S, items); S.iron += st.iron; S.dust += st.dust; delete S.run; this.x.save.lock = false; this.x.save.put(); this.el.teach.innerHTML = ''; if (this.el.mate) this.el.mate.hidden = this.el.wait.hidden = true; if (st.done === 'tot') this.pop('Gefallen', st.by ? `durch ${st.by}` : '', true); if (st.won === 'neu') this.x.score(this);
    setTimeout(() => { this.x.hud.hidden = true; this.x.onEnd(this); }, st.done === 'tot' ? 2300 : 500);
  }
}
// Beute in den Beutel. Passt nicht alles hinein, wird das Schwächste zu Eisen.
export function bagIn(S, items) { S.bag.push(...items.map(i => ({ ...i, neu: 1 }))); let n = 0; while (S.bag.length > D.BAG) { const free = S.bag.filter(i => !i.fav), it = (free.length ? free : S.bag).reduce((a, b) => (b.r * 4 + b.l < a.r * 4 + a.l ? b : a)); S.bag.splice(S.bag.indexOf(it), 1); const p = D.scrap(it); S.iron += p.iron; S.dust += p.dust; n++; } return n; }
// Wurde das Spiel mitten im Dungeon geschlossen, zählt das wie eine Flucht.
export function recover(S) { if (!S?.run) return 0; const it = S.run.filter((x, i) => x.r === 4 || i % 2 === 0); delete S.run; bagIn(S, it); return it.length; }
