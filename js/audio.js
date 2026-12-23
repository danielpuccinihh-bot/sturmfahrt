// Alle Geräusche werden live erzeugt, es gibt keine Audiodateien.
let ac, out, hum, humG, wind, windF, sea, muted = false;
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
  // Spannung der Feder: steigender Ton beim Halten
  load(c) { if (!ac || (!c && !hum)) return; const t = ac.currentTime; if (!hum) { hum = ac.createOscillator(); hum.type = 'triangle'; humG = ac.createGain(); humG.gain.value = 0; hum.connect(humG).connect(out); hum.start(); } hum.frequency.setTargetAtTime(90 + c * 150, t, 0.04); humG.gain.setTargetAtTime(c ? 0.03 + c * 0.05 : 0, t, 0.03); },
  drum(v) { this.tone(v > 0.5 ? 105 : 150, v > 0.5 ? 42 : 70, 0.22, 0.42 * v, 'sine'); this.burst(0.18 * v, 700, 0.07); },
  fire(q, combo) { this.burst(0.35 + q * 0.2, 1500, 0.45, 'bandpass'); if (q === 2) { const f = 440 * Math.pow(2, Math.min(combo, 12) / 12); this.tone(f, f * 1.5, 0.22, 0.16); } },
  near() { this.burst(0.7, 2600, 0.3, 'bandpass'); },
  crash() { this.burst(1.2, 2200, 0.9); this.tone(150, 38, 0.6, 0.5, 'sawtooth'); },
  boost() { [523, 659, 880].forEach((f, i) => this.tone(f, f * 1.01, 0.22, 0.15, 'triangle', i * 0.06)); },
  horn(long) { for (const f of [98, 147, 196]) this.tone(f * 0.94, f, long ? 1.8 : 0.35, 0.16, 'sawtooth'); },
  thunder() { setTimeout(() => this.burst(0.7, 260, 2.4), 500 + Math.random() * 900); },
};
