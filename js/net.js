// Speicher: Google-Tabelle, nur dieses Handy oder Demo.
import { CFG, SEEDS } from './config.js';
import { rng, makeCourse, autopilot, buildState } from './core.js';
import { makeRoad, autoDrive } from './car.js';
import { botFight, RULES } from './klinge.js';

const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
export const local = { get, set };

async function fetchJson(url, opt = {}, ms = 20000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { ...opt, signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}

export class Store {
  constructor(mode) {
    this.mode = mode; this.ns = 'sf-' + (mode === 'api' ? 'g' : mode) + '-';
    this.rows = mode === 'demo' ? [] : get(this.ns + 'rows', []); this.queue = get(this.ns + 'queue', []); this.trackMem = new Map(); this.fresh = false; this.online = false;
    if (mode === 'demo') { this.queue = []; }
  }
  get state() { const have = new Set(this.rows.map(r => r.id)); return buildState([...this.rows, ...this.queue.filter(r => !have.has(r.id))]); }
  get pending() { return this.mode === 'api' ? this.queue.length : 0; }

  async sync() {
    if (this.mode !== 'api') { this.online = this.fresh = true; return true; }
    if (this.syncing) return this.syncing;
    this.syncing = (async () => {
      try {
        let res;
        if (this.queue.length) {
          const batch = this.queue.slice(0, 6);
          res = await fetchJson(CFG.API, { method: 'POST', body: JSON.stringify({ rows: batch }) }, 30000);
          if (!res.ok) throw new Error(res.error);
          const sent = new Set(batch.map(r => r.id)); this.queue = this.queue.filter(r => !sent.has(r.id)); set(this.ns + 'queue', this.queue);
        } else res = await fetchJson(CFG.API + '?a=state');
        if (!res.ok) throw new Error(res.error);
        this.rows = res.rows.map(([id, type, day, user, ts, data]) => { try { return { id, type, day: +day, user: String(user), ts, data: JSON.parse(data) }; } catch { return null; } }).filter(Boolean);
        set(this.ns + 'rows', this.rows); this.online = this.fresh = true;
        return true;
      } catch (e) { console.warn('Sync', e.message); this.online = false; return false; } finally { this.syncing = null; }
    })();
    const ok = await this.syncing;
    if (ok && this.queue.length) return this.sync();
    return ok;
  }

  add(type, user, data, track) {
    const row = { id: `${type}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, type, day: 0, user, ts: Date.now(), data };
    if (track && track.length > 48000) track = null; // passt nicht in eine Tabellenzelle: Bestleistung zählt, nur ohne Replay
    if (track) this.keepTrack(row.id, track);
    if (this.mode === 'api') { this.queue.push(track ? { ...row, track } : row); set(this.ns + 'queue', this.queue); this.sync().then(() => this.onchange?.()); }
    else { this.rows.push(row); if (this.mode === 'local') set(this.ns + 'rows', this.rows); }
    return row;
  }

  keepTrack(id, track) { this.trackMem.set(id, track); if (this.mode !== 'demo') try { localStorage.setItem(this.ns + 't-' + id, track); } catch { /* voll: bleibt im Arbeitsspeicher */ } }
  async tracks(ids) {
    const out = {}, miss = [];
    for (const id of ids) { let t = this.trackMem.get(id); if (!t && this.mode !== 'demo') t = localStorage.getItem(this.ns + 't-' + id); if (t) { this.trackMem.set(id, t); out[id] = t; } else miss.push(id); }
    if (miss.length && this.mode === 'api') {
      try { const r = await fetchJson(CFG.API + '?a=tracks&ids=' + encodeURIComponent(miss.join(',')), {}, 30000); for (const id in r.tracks || {}) { this.keepTrack(id, r.tracks[id]); out[id] = r.tracks[id]; } } catch (e) { console.warn('Spuren', e.message); }
    }
    return out;
  }
}

// Wetter für Zufallsstrecken
export function diceWeather(r = Math.random) {
  const wind = Math.round(10 + r() * 55);
  return { wind, gust: Math.round(wind * 1.4), dir: 270, code: [0, 2, 3, 61, 80, 95][Math.floor(r() * 6)], temp: Math.round(r() * 28 - 3), cloud: Math.round(r() * 100), wave: +(wind * 0.05).toFixed(1), period: 7 };
}

/* ---------- Demo: erfundene Crew, gespielt vom Computer ---------- */
export function fillDemo(store, worlds, me) {
  const crew = [['Smilla', '#1f7fd1', '🐋', 0.8], ['Bjarne', '#d8342b', '🐻', 0.62], ['Lotte', '#f2b51d', '🧀', 0.74], ['Fiete', '#2aa35a', '🐙', 0.5], ['Ronja', '#e85c9a', '🦊', 0.68], ['Knut', '#23303b', '⚓', 0.3]];
  const add = (id, type, user, data) => store.rows.push({ id, type, day: 0, user, ts: Date.now() - 864e5, data }), course = makeCourse(worlds.schiff, SEEDS.schiff), road = makeRoad(SEEDS.auto);
  store.rows = []; for (const [n, color, emblem] of [...crew, [me, '#f0ece0', '🦀']]) add('p-' + n, 'player', n, { color, emblem });
  crew.forEach(([n, , , sk], i) => {
    const put = (game, time, data, track) => { const id = `run-${game}-${n}`; add(id, 'run', n, { game, time: +time.toFixed(2), ...data }); store.trackMem.set(id, track); };
    const a = autopilot(course, sk, n); put('schiff', a.st.t, { hits: a.st.hits.length, jumps: a.st.jumps, air: +a.st.bestAir.toFixed(1), vmax: Math.round(a.st.vmax * 3.6) }, a.track);
    if (i < 4) { const b = autoDrive(road, sk); put('auto', b.st.t, { drifts: b.st.drifts, vmax: Math.round(b.st.vmax * 3.6), hits: b.st.hits }, b.track); }
    const seed = 100 + i * 37, k = botFight(seed, sk, rng(n)); put('klinge', k.st.n / 60, { kills: k.st.kills, streak: k.st.best, tips: k.st.tips, wave: k.st.wave, by: k.st.by, seed, v: RULES }, k.track);
    if (i !== 5) add('run-grab-' + n, 'run', n, { game: 'grab', time: [7, 4, 5, 2, 3][i], lv: [17, 10, 12, 5, 8][i], w: ['speer', 'axt', 'stab', 'schwert', 'bogen'][i], sec: 300 });
  });
}
