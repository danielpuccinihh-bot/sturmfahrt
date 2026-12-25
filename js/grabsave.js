// Spielstand für „Runengrab“: sofort auf diesem Gerät, danach in die Google-Tabelle (Blatt „Spielstände“).
// Jeder Stand hat dort eine Nummer (rev). Wer mit einer alten Nummer speichert, bekommt den neueren Stand zurück statt ihn zu überschreiben.
import { CFG } from './config.js';
import { local } from './net.js';
import { sane } from './grabdata.js';

export class SaveStore {
  // mode: 'api', 'local' oder 'demo' (nichts wird gespeichert); onchange: Anzeige auffrischen
  constructor(mode, onchange) { this.mode = mode; this.onchange = onchange; this.S = null; this.meta = {}; this.state = ''; this.other = null; }
  key(k) { return `sf-grab-${this.user.toLowerCase()}-${k}`; }
  open(user) {
    if (this.user === user) return; this.user = user; this.other = null; this.state = ''; this.S = this.mode === 'demo' ? null : sane(local.get(this.key('save'), null));
    this.meta = { rev: 0, dirty: false, pin: '', stamps: [], ...(this.mode === 'demo' ? {} : local.get(this.key('meta'), {})) }; if (this.mode === 'api') this.sync();
  }
  keep() { if (this.mode === 'demo') return true; const a = local.set(this.key('save'), this.S), b = local.set(this.key('meta'), this.meta); return a && b; }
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
      const d = sane(JSON.parse(r.data)); if (!d) return this.set('netz'); if (m.stamps.includes(d.stamp)) m.rev = r.rev; // unser eigener Stand, nur die Antwort ging verloren
      else if (!m.dirty || !this.S) { this.S = d; m.rev = r.rev; m.dirty = false; this.keep(); this.state = 'ok'; return this.onchange?.(true); } else { this.other = { S: d, rev: r.rev }; return this.set('wahl'); }
    }
    if (r.none && !m.pin) return this.set('neu'); if (!this.S || (!m.dirty && !r.none)) return this.set('ok');
    const stamp = (this.S.stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)); m.stamps = [...m.stamps.slice(-4), stamp]; m.dirty = false; this.keep();
    try { r = await this.call({ op: 'save', base: r.none ? 0 : m.rev, data: JSON.stringify(this.S) }); } catch (e) { m.dirty = true; this.keep(); throw e; }
    if (this.user !== who) return; if (r.rev && !r.conflict) { m.rev = r.rev; this.keep(); return this.set('ok'); } m.dirty = true; this.keep(); if (r.conflict) this.again = true; else this.set('netz');
  }
  pin(v) { this.meta.pin = v; this.keep(); this.state = ''; return this.sync(); }
  choose(theirs) { const o = this.other; if (!o) return; this.other = null; this.meta.rev = o.rev; if (theirs) { this.S = o.S; this.meta.dirty = false; } else this.meta.dirty = true; this.keep(); this.state = 'ok'; this.sync(); }
}
