// Koop: Direktverbindung zwischen zwei Geräten über WebRTC.
// Ein Vermittler (PeerJS-Server, siehe config.js) reicht nur die Verbindungsdaten weiter. Danach reden die Geräte direkt miteinander.
// Wer einen eigenen Server oder eine Weiterleitung will, muss nur diese Datei und CFG.KOOP ändern.
import { CFG } from './config.js';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PRE = 'sturmfahrt-koop-', PART = 12000, MAX = 2e6; // ohne 0/O, 1/I/L, damit man den Code vorlesen kann
const rand = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), b => ABC[b % ABC.length]).join('');
export const CODE = 5, cleanCode = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE);

// on: { state(zustand, grund), msg(m), fast(m) }
// Zustände: suche → wartet (nur Gastgeber) → verbinde → offen → zu
export class Link {
  constructor(on) { this.on = on; this.state = ''; this.code = ''; this.buf = ''; this.last = 0; this.quiet = false; }
  set(s, why = '') { if (this.state === 'zu' || this.state === s) return; this.state = s; this.on.state(s, why); }
  host() { this.role = 'host'; this.code = rand(CODE); this.id = PRE + this.code; this.dial(); }
  join(code) { this.role = 'gast'; this.code = cleanCode(code); this.id = PRE + 'g-' + rand(12); this.to = PRE + this.code; this.dial(); this.give = setTimeout(() => this.close('stumm'), 25000); }

  /* Vermittler */
  dial() {
    if (this.state === 'zu') return; if (!this.state) this.set('suche'); this.token ||= rand(10); const { SIGNAL, KEY } = CFG.KOOP; let ws;
    try { ws = this.ws = new WebSocket(`${SIGNAL}?key=${KEY}&id=${this.id}&token=${this.token}&version=1.5.4`); } catch { return this.close('netz'); }
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (ws === this.ws) this.signal(m).catch(x => { console.warn('Koop', x.message); this.close('fehler'); }); };
    // Der Gastgeber verschickt den Code oft über eine andere App. Dabei reißt die Leitung zum Vermittler, also neu wählen.
    ws.onclose = () => { clearInterval(this.beat); if (ws !== this.ws || this.state === 'offen' || this.state === 'zu') return; this.tries = (this.tries || 0) + 1; if (this.tries > (this.role === 'host' ? 40 : 2)) return this.close('netz'); this.redial = setTimeout(() => this.dial(), 1500); };
  }
  // Aufbau wie bei PeerJS: Andere Formen weist der Vermittler ab und legt auf
  say(type, payload) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type, dst: this.to, payload: { ...payload, type: 'data', connectionId: this.cid } })); }
  sdp() { const { type, sdp } = this.pc.localDescription; return { sdp: { type, sdp }, label: 'runengrab', reliable: true, serialization: 'raw' }; }
  async signal(m) {
    if (m.type === 'OPEN') {
      this.tries = 0; clearInterval(this.beat); this.beat = setInterval(() => { if (this.ws?.readyState === 1) this.ws.send('{"type":"HEARTBEAT"}'); }, 5000);
      if (this.role === 'host') { if (this.state === 'suche') this.set('wartet'); } else if (!this.pc) { this.set('verbinde'); this.cid = 'dc_' + rand(12); const pc = this.peer(); this.wire(pc.createDataChannel('sicher')); this.wire(pc.createDataChannel('schnell', { ordered: false, maxRetransmits: 0 })); await pc.setLocalDescription(await pc.createOffer()); this.say('OFFER', this.sdp()); }
    } else if (m.type === 'ID-TAKEN') { if (this.role === 'host' && this.state === 'suche') { this.code = rand(CODE); this.id = PRE + this.code; this.token = ''; } } // nach dem Schließen wird neu gewählt
    else if (m.type === 'ERROR') this.close('netz');
    else if (m.type === 'EXPIRE') { if (this.role === 'gast' && !this.pc?.remoteDescription) this.close('stumm'); }
    else if (m.type === 'OFFER' && this.role === 'host' && this.state !== 'offen') { this.pc?.close(); this.to = m.src; this.cid = m.payload.connectionId; this.r = this.f = null; const pc = this.peer(); pc.ondatachannel = e => this.wire(e.channel); await pc.setRemoteDescription(m.payload.sdp); await this.flush(); await pc.setLocalDescription(await pc.createAnswer()); this.say('ANSWER', this.sdp()); this.set('verbinde'); }
    else if (m.type === 'ANSWER' && this.role === 'gast' && m.src === this.to && this.pc && !this.pc.remoteDescription) { await this.pc.setRemoteDescription(m.payload.sdp); await this.flush(); }
    else if (m.type === 'CANDIDATE' && m.payload?.candidate) { if (m.src === this.to && this.pc?.remoteDescription) await this.pc.addIceCandidate(m.payload.candidate).catch(() => {}); else (this.early ||= []).push(m); }
  }
  async flush() { const list = (this.early || []).filter(m => m.src === this.to); this.early = []; for (const m of list) await this.pc.addIceCandidate(m.payload.candidate).catch(() => {}); }

  /* Direktverbindung */
  peer() {
    const pc = (this.pc = new RTCPeerConnection({ iceServers: CFG.KOOP.ICE })); pc.onicecandidate = e => { if (e.candidate && pc === this.pc) this.say('CANDIDATE', { candidate: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc !== this.pc || pc.connectionState !== 'failed') return; if (this.state === 'offen') this.close('weg'); else if (this.role === 'gast') this.close('sperre'); else { this.pc = null; this.set('wartet'); } }; return pc;
  }
  // „sicher“ kommt vollständig und in Reihenfolge an, „schnell“ darf verloren gehen: Der nächste Stand folgt sofort
  wire(ch) {
    const main = ch.label === 'sicher', pc = this.pc; if (main) this.r = ch; else this.f = ch;
    ch.onmessage = e => { if (typeof e.data !== 'string') return; this.last = performance.now(); try { if (!main) return this.on.fast(JSON.parse(e.data)); this.buf += e.data.slice(1); if (this.buf.length > MAX) return this.close('fehler'); if (e.data[0] === '+') return; const s = this.buf; this.buf = ''; const m = JSON.parse(s); if (m.t === '.') { this.quiet = !!m.q; return; } if (m.t === 'bye') return this.close('bye'); this.on.msg(m); } catch (x) { console.error(x); } };
    ch.onopen = () => { if (this.r?.readyState !== 'open' || this.f?.readyState !== 'open' || this.state === 'offen') return; clearTimeout(this.give); const ws = this.ws; this.ws = null; clearInterval(this.beat); ws?.close(); this.last = this.seen = performance.now(); this.pulse = setInterval(() => this.check(), 1000); this.set('offen'); };
    ch.onclose = () => { if (pc === this.pc && this.state === 'offen') this.close('weg'); };
  }
  check() {
    const now = performance.now(); if (now - this.seen > 3500) this.last = now; this.seen = now; // wir selbst waren weg, nicht der andere
    this.send({ t: '.', q: document.hidden ? 1 : 0 }); if (this.silent > (this.quiet ? 90 : 12)) this.close('weg');
  }
  get silent() { return this.state === 'offen' ? (performance.now() - this.last) / 1000 : 0; } // Sekunden seit dem letzten Lebenszeichen
  send(m) { if (this.r?.readyState !== 'open') return; const s = JSON.stringify(m); for (let i = 0; i < s.length; i += PART) this.r.send((i + PART < s.length ? '+' : '!') + s.slice(i, i + PART)); }
  fast(m) { if (this.f?.readyState === 'open' && this.f.bufferedAmount < 60000) this.f.send(JSON.stringify(m)); }
  close(why = '') {
    if (this.state === 'zu') return; if (!why) this.send({ t: 'bye' }); clearTimeout(this.give); clearTimeout(this.redial); clearInterval(this.beat); clearInterval(this.pulse); const { ws, pc } = this; this.ws = null; ws?.close(); setTimeout(() => pc?.close(), why ? 0 : 300); this.set('zu', why || 'selbst');
  }
}
