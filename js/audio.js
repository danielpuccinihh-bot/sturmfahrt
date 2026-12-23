// Alle Geräusche werden live erzeugt, es gibt keine Audiodateien.
let ac, out, eng, wind, windF, sea, muted = false;
const noise = () => { const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = l * 1.6; } return b; };
let nb;
export const audio = {
  unlock() {
    if (ac) { ac.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(ac.destination); nb = noise();
    const loop = (type, f, q) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(out); s.start(); return [g, fl]; };
    [wind, windF] = loop('bandpass', 500, 1.4); [sea] = loop('lowpass', 420, 0.3);
  },
  mute(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.8; },
  amb(v, storm, air) { if (!ac) return; const t = ac.currentTime; wind.gain.setTargetAtTime(0.02 + storm * 0.1 + v * 0.0035 + (air ? 0.1 : 0), t, 0.12); windF.frequency.setTargetAtTime(320 + v * 17 + (air ? 420 : 0) + Math.sin(t) * 60, t, 0.15); sea.gain.setTargetAtTime(air ? 0.03 : 0.1 + v * 0.006, t, 0.08); },
  burst(vol, freq, dur, type = 'lowpass') { if (!ac) return; const s = ac.createBufferSource(); s.buffer = nb; const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, ac.currentTime); f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.25), ac.currentTime + dur); const g = ac.createGain(); g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur); s.connect(f).connect(g).connect(out); s.start(0, Math.random() * 2, dur); },
  tone(f0, f1, dur, vol = 0.2, type = 'triangle', at = 0) { if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05); },
  land(q) { this.burst(q < 0 ? 0.9 : 0.5, q < 0 ? 1600 : 900, q < 0 ? 0.6 : 0.4); if (q === 2) { this.tone(520, 540, 0.18, 0.14); this.tone(780, 800, 0.25, 0.14, 'triangle', 0.07); } },
  // Motor: r = Drehzahl 0–1 (0 = aus), skid = Reifenquietschen, boost = Turbo
  engine(r, skid = 0, boost = false) {
    if (!ac || (!r && !eng)) return; const t = ac.currentTime;
    if (!eng) {
      eng = { g: ac.createGain(), f: ac.createBiquadFilter(), sg: ac.createGain(), o: [] }; eng.g.gain.value = 0; eng.f.type = 'lowpass'; eng.f.connect(eng.g).connect(out);
      for (const [type, m] of [['sawtooth', 1], ['square', 0.5], ['sawtooth', 1.51]]) { const o = ac.createOscillator(); o.type = type; o.connect(eng.f); o.start(); eng.o.push([o, m]); }
      const s = ac.createBufferSource(), sf = ac.createBiquadFilter(); s.buffer = nb; s.loop = true; sf.type = 'bandpass'; sf.frequency.value = 1900; sf.Q.value = 7; eng.sg.gain.value = 0; s.connect(sf).connect(eng.sg).connect(out); s.start();
    }
    for (const [o, m] of eng.o) o.frequency.setTargetAtTime((48 + r * 125) * m, t, 0.05); eng.f.frequency.setTargetAtTime(260 + r * 1100 + (boost ? 900 : 0), t, 0.08); eng.g.gain.setTargetAtTime(r ? 0.05 + r * 0.05 : 0, t, 0.06); eng.sg.gain.setTargetAtTime(skid * 0.32, t, 0.05);
  },
  turbo(l) { this.burst(0.35 + l * 0.18, 1400 + l * 700, 0.5 + l * 0.15, 'bandpass'); this.tone(160 + l * 60, 500 + l * 220, 0.35, 0.2, 'sawtooth'); },
  crash() { this.burst(1.2, 2200, 0.9); this.tone(150, 38, 0.6, 0.5, 'sawtooth'); },
  boost() { [523, 659, 880].forEach((f, i) => this.tone(f, f * 1.01, 0.22, 0.15, 'triangle', i * 0.06)); },
  horn(long) { for (const f of [98, 147, 196]) this.tone(f * 0.94, f, long ? 1.8 : 0.35, 0.16, 'sawtooth'); },
  thunder() { setTimeout(() => this.burst(0.7, 260, 2.4), 500 + Math.random() * 900); },
};
