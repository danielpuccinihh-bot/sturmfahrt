// Speicher (Google-Tabelle, nur dieses Handy oder Demo) und Wetterdaten.
import { CFG, PLACES } from './config.js';
import { rng, makeCourse, autopilot, buildState, trapsFor, dateKey, dayRanking, krakenOwner } from './core.js';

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

  add(type, day, user, data, track) {
    const row = { id: `${type}-${day}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, type, day, user, ts: Date.now(), data };
    if (track) this.keepTrack(row.id, track);
    if (this.mode === 'api') { this.queue.push(track ? { ...row, track } : row); set(this.ns + 'queue', this.queue); this.sync().then(() => this.onchange?.()); }
    else { this.rows.push(row); if (this.mode === 'local') set(this.ns + 'rows', this.rows); }
    return row;
  }

  // Der Tag (Ort, Wetter, Fallen) wird einmal festgelegt; der erste Eintrag gilt für alle.
  async putWorld(day, user, data) {
    const row = { id: 'world-' + day, type: 'world', day, user, ts: Date.now(), data };
    if (this.mode !== 'api') { if (!this.state.worlds[day]) { this.rows.push(row); if (this.mode === 'local') set(this.ns + 'rows', this.rows); } return; }
    const res = await fetchJson(CFG.API, { method: 'POST', body: JSON.stringify({ rows: [row] }) }, 30000);
    if (!res.ok) throw new Error(res.error); this.fresh = false; await this.sync();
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

/* ---------- Wetter ---------- */
const VARS = 'wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code,temperature_2m,cloud_cover';
export async function forecast(places, date) {
  const q = `latitude=${places.map(p => p.lat).join()}&longitude=${places.map(p => p.lon).join()}&timezone=auto&start_date=${date}&end_date=${date}`;
  const arr = x => (Array.isArray(x) ? x : [x]);
  const [f, m] = await Promise.all([
    fetchJson(`https://api.open-meteo.com/v1/forecast?${q}&hourly=${VARS}`, {}, 12000),
    fetchJson(`https://marine-api.open-meteo.com/v1/marine?${q}&hourly=wave_height,wave_period`, {}, 12000).catch(() => null),
  ]);
  const F = arr(f), Ma = m ? arr(m) : [];
  return places.map((p, i) => {
    const h = F[i].hourly, k = 12, w = Ma[i]?.hourly; // Mittag Ortszeit
    if (h.wind_speed_10m[k] == null) throw new Error('kein Wetter');
    return { wind: Math.round(h.wind_speed_10m[k]), gust: Math.round(h.wind_gusts_10m[k] ?? h.wind_speed_10m[k]), dir: h.wind_direction_10m[k], code: h.weather_code[k], temp: Math.round(h.temperature_2m[k]), cloud: h.cloud_cover[k], ...(w?.wave_height?.[k] != null ? { wave: w.wave_height[k], period: w.wave_period?.[k] ?? 6 } : {}) };
  });
}
export function diceWeather(seed) {
  const r = rng('wetter' + seed), wind = Math.round(10 + r() * 55);
  return { wind, gust: Math.round(wind * 1.4), dir: 270, code: [0, 2, 3, 61, 80][Math.floor(r() * 5)], temp: Math.round(3 + r() * 18), cloud: Math.round(r() * 100), wave: +(wind * 0.05).toFixed(1), period: 7, dice: true };
}
export async function findPlace(q) {
  const r = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=de&name=${encodeURIComponent(q)}`, {}, 10000);
  return (r.results || []).map(p => ({ n: [p.name, p.country].filter(Boolean).join(', ').slice(0, 50), lat: +p.latitude.toFixed(2), lon: +p.longitude.toFixed(2) }));
}

/* ---------- Demo: erfundene Crew mit echten, vom Autopiloten gefahrenen Rennen ---------- */
export function fillDemo(store, today, me) {
  const crew = [['Smilla', '#1f7fd1', '🐋', 0.8], ['Bjarne', '#d8342b', '🐻', 0.62], ['Lotte', '#f2b51d', '🧀', 0.74], ['Fiete', '#2aa35a', '🐙', 0.5], ['Ronja', '#e85c9a', '🦊', 0.68], ['Knut', '#23303b', '⚓', 0.42], ['Inga', '#16a5a5', '🦄', 0.86], ['Ole', '#e8742a', '🌭', 0.35], ['Piet', '#8a4fc9', '👻', 0.56]];
  const W = [{ wind: 28, gust: 40, code: 2, temp: 9, cloud: 45, wave: 1.4, period: 6 }, { wind: 66, gust: 95, code: 95, temp: 5, cloud: 95, wave: 5.2, period: 10 }, { wind: 18, gust: 25, code: 1, temp: 27, cloud: 20, wave: 1.9, period: 11 }, { wind: 41, gust: 60, code: 73, temp: -4, cloud: 80, wave: 2.4, period: 7 }, { wind: 12, gust: 18, code: 0, temp: 29, cloud: 8, wave: 0.8, period: 7 }, { wind: 52, gust: 77, code: 61, temp: 11, cloud: 100, wave: 3.6, period: 8 }, { wind: 35, gust: 50, code: 3, temp: 8, cloud: 70, wave: 2.1, period: 7 }];
  const P = [0, 2, 9, 3, 15, 11, 1].map(i => PLACES[i]);
  const msg = ['Na, schon nass?', 'Viele Grüße vom Meeresgrund!', 'Hier parkt mein Kraken.', 'Augen auf im Seeverkehr!', 'Du schuldest mir ein Eis.', 'Hygge ist anders, oder?'];
  const t0 = Date.now() - (today - 1) * 864e5, add = (id, type, day, user, data, h = 0) => store.rows.push({ id, type, day, user, ts: t0 + (day - 1) * 864e5 - 36e5 * 5 + h * 6e4, data });
  store.rows = []; crew.push([me, '#f0ece0', '🦀', 0.6]);
  for (const [n, color, emblem] of crew) add('p-' + n, 'player', 0, n, { color, emblem });
  add('start', 'start', 0, me, { date: dateKey(t0) });
  for (let d = 1; d <= Math.min(today, CFG.DAYS); d++) {
    const S = store.state, by = d > 1 ? dayRanking(S, d - 1)[0].user : null;
    const world = { place: P[d - 1], by, weather: W[d - 1], traps: trapsFor(S, d) };
    world.kraken = krakenOwner(S, d);
    add('world-' + d, 'world', d, 'Demo', world);
    const course = makeCourse(world, String(d), d);
    crew.forEach(([n, , , sk], i) => {
      const r = rng(n + d); if ((d === today && (n === me || i > 5)) || (n !== me && r() < 0.13)) return;
      const a = autopilot(course, Math.min(0.95, Math.max(0.1, sk + (r() - 0.5) * 0.35)), n + d), id = `run-${d}-${n}`;
      add(id, 'run', d, n, { time: +a.st.t.toFixed(2), hits: a.st.hits, jumps: a.st.jumps, air: +a.st.bestAir.toFixed(1), vmax: Math.round(a.st.vmax * 3.6) }, i); store.trackMem.set(id, a.track);
      if (d < CFG.DAYS) add('t' + d + n, 'trap', d, n, { type: r() < 0.12 ? 'kraken' : ['riff', 'strudel', 'fass'][Math.floor(r() * 3)], s: Math.round(220 + r() * 1600), x: Math.round((r() * 2 - 1) * 17), msg: msg[Math.floor(r() * msg.length)] }, i);
    });
  }
}
