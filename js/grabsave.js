// Spielstand für „Runengrab“: sofort auf diesem Gerät, danach in die Google-Tabelle (Blatt „Spielstände“).
// Jeder Stand hat dort eine Nummer (rev). Wer mit einer alten Nummer speichert, bekommt den neueren Stand zurück statt ihn zu überschreiben.
import { CFG } from './config.js';
import { local } from './net.js';
import { sane } from './grabdata.js';

// Ein Spieler hat bis zu MAX_HEROES Helden. Alle liegen zusammen in einem Spielstand (eine Tabellenzelle fasst 50 000 Zeichen):
// obenauf der Held, der gerade spielt, die anderen unter „alts“. Ohne „alts“ stammt der Stand aus einer älteren Fassung.
export const MAX_HEROES = 3;
const hero = (raw, hid) => { const o = sane(raw); if (!o) return null; o.hid = String(raw.hid ?? '').replace(/\W/g, '').slice(0, 20) || hid || 'h1'; o.name = heroName(raw.name); return o; };
export const heroName = v => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, 14);
const unpack = (raw, hid) => { const S = hero(raw, hid); if (!S) return { S: null, alts: [] }; const seen = new Set([S.hid]); return { S, alts: (Array.isArray(raw.alts) ? raw.alts : []).map(a => hero(a)).filter(a => a && !seen.has(a.hid) && seen.add(a.hid)).slice(0, MAX_HEROES - 1) }; };

export class SaveStore {
  // mode: 'api', 'local' oder 'demo' (nichts wird gespeichert); onchange: Anzeige auffrischen
  constructor(mode, onchange) { this.mode = mode; this.onchange = onchange; this.S = null; this.alts = []; this.meta = {}; this.state = ''; this.other = null; }
  key(k, user = this.user) { return `sf-grab-${user.toLowerCase()}-${k}`; }
  open(user) {
    if (this.user === user) return; clearTimeout(this.tm); this.user = user; this.other = null; this.state = ''; Object.assign(this, unpack(this.mode === 'demo' ? null : local.get(this.key('save'), null)));
    this.meta = { rev: 0, dirty: false, pin: '', stamps: [], ...(this.mode === 'demo' ? {} : local.get(this.key('meta'), {})) }; if (this.mode === 'api') this.sync();
  }
  keep() { if (this.mode === 'demo') return true; const a = local.set(this.key('save'), this.S && this.pack()), b = local.set(this.key('meta'), this.meta); return a && b; }
  pack() { return { ...this.S, alts: this.alts }; }

  /* Helden */
  get heroes() { return this.S ? [this.S, ...this.alts].sort((a, b) => (a.hid || 'h1') < (b.hid || 'h1') ? -1 : 1) : []; }
  use(hid) { const i = this.alts.findIndex(a => a.hid === hid); if (i < 0) return true; const old = this.S; old.hid ||= 'h1'; this.S = this.alts[i]; this.alts[i] = old; return this.put(); }
  add(S, name) { if (this.S && this.alts.length >= MAX_HEROES - 1) return false; S.hid = 'h' + Date.now().toString(36); S.name = heroName(name); if (this.S) { this.S.hid ||= 'h1'; this.alts.push(this.S); } this.S = S; return this.put(); }
  drop(hid) { if (!this.alts.length) return false; if ((this.S.hid || 'h1') === hid) this.S = this.alts.shift(); else this.alts = this.alts.filter(a => a.hid !== hid); return this.put(); }
  // Vor einem Spielerwechsel Offenes noch hochladen, aber nicht lange darauf warten. Der Rest folgt, wenn der Spieler wiederkommt.
  flush() { clearTimeout(this.tm); return this.user && (this.meta.dirty || this.busy) ? Promise.race([this.sync(), new Promise(r => setTimeout(r, 4000))]) : Promise.resolve(); }
  // PIN eines Spielers auf diesem Gerät vergessen
  forget(user) { const k = this.key('meta', user), m = local.get(k, null); if (m) local.set(k, { ...m, pin: '' }); }
  // Einen Stand aus der Tabelle übernehmen. Der Held, der hier gerade spielt, bleibt es auch.
  take({ S, alts, old }) {
    const all = this.heroes, now = this.S?.hid || 'h1', top = this.meta.top || now; let kept = false;
    if (old) { S.hid = top; if (!S.name) S.name = all.find(h => (h.hid || 'h1') === top)?.name || ''; alts = all.filter(h => (h.hid || 'h1') !== top).slice(0, MAX_HEROES - 1); kept = alts.length > 0; } // eine ältere Fassung kennt nur einen Helden und hat die anderen weggelassen
    this.meta.top = S.hid; const i = alts.findIndex(a => a.hid === now); if (i >= 0) { const h = alts[i]; alts[i] = S; S = h; } this.S = S; this.alts = alts; return kept;
  }

  // later: nur auf dem Gerät sichern, hochgeladen wird beim nächsten put()
  put(later) { this.meta.dirty = true; const ok = this.keep(); if (this.mode === 'api' && !later) { clearTimeout(this.tm); this.tm = setTimeout(() => this.sync(), 1500); } return ok; }
  async call(o) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
    try { const r = await fetch(CFG.API, { method: 'POST', body: JSON.stringify({ user: this.user, pin: this.meta.pin, ...o }), signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Fehler'); return j.save || { old: true }; } finally { clearTimeout(t); }
  }
  sync() { if (this.mode !== 'api' || this.other) return Promise.resolve(); if (this.busy) { this.again = true; return this.busy; } const p = this.run().catch(e => { console.warn('Spielstand', e.message); this.set('netz'); }).finally(() => { this.busy = null; if (this.again) { this.again = false; this.sync(); } }); return (this.busy = p); }
  set(s) { if (this.state !== s) { this.state = s; this.onchange?.(); } }
  // state: ok | netz | alt (Google-Skript kennt noch keine Spielstände) | neu (PIN festlegen) | pin (PIN eingeben) | falsch | warten | wahl (zwei Stände)
  async run() {
    const who = this.user, m = this.meta; let r = await this.call({ op: 'load' }); if (this.user !== who) return; if (r.old) return this.set('alt');
    if (this.lock) return; if (r.need) return this.set('pin'); if (r.error === 'pin') { m.pin = ''; this.keep(); } if (r.error) return this.set({ pin: 'falsch', wait: 'warten' }[r.error] || 'netz');
    if (!r.none && r.rev !== m.rev) {
      const raw = JSON.parse(r.data), d = unpack(raw); d.old = !Array.isArray(raw?.alts); if (!d.S) return this.set('netz'); if (m.stamps.includes(d.S.stamp)) m.rev = r.rev; // unser eigener Stand, nur die Antwort ging verloren
      else if (!m.dirty || !this.S) { m.rev = r.rev; m.dirty = this.take(d); this.keep(); if (m.dirty) this.again = true; this.state = 'ok'; return this.onchange?.(true); } else { this.other = { ...d, rev: r.rev }; return this.set('wahl'); }
    }
    if (r.none && !m.pin) return this.set('neu'); if (!this.S || (!m.dirty && !r.none)) return this.set('ok');
    const stamp = (this.S.stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)); m.stamps = [...m.stamps.slice(-4), stamp]; m.dirty = false; const top = this.S.hid || 'h1'; this.keep();
    const undo = () => { m.dirty = true; local.set(this.key('meta', who), m); }; // auch dann beim richtigen Spieler, wenn inzwischen ein anderer dran ist
    try { r = await this.call({ op: 'save', base: r.none ? 0 : m.rev, data: JSON.stringify(this.pack()) }); } catch (e) { undo(); throw e; }
    if (r.rev && !r.conflict) { m.rev = r.rev; m.top = top; local.set(this.key('meta', who), m); return this.user === who ? this.set('ok') : undefined; } undo(); if (this.user !== who) return; if (r.conflict) this.again = true; else this.set('netz');
  }
  pin(v) { this.meta.pin = v; this.keep(); this.state = ''; return this.sync(); }
  choose(theirs) { const o = this.other; if (!o) return; this.other = null; this.meta.rev = o.rev; if (theirs) this.meta.dirty = this.take(o); else this.meta.dirty = true; this.keep(); this.state = 'ok'; this.sync(); }
}
