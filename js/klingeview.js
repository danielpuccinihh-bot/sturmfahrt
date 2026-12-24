// Darstellung von „Klingentanz“: Insel, Kämpfer, Gegner, Funken, Kamera von oben. Nutzt Himmel, Meer und Wetter der Schiffswelt.
// Spielfeld x/y wird zu x/z in der 3D-Welt. Alle Figuren schauen im Ruhezustand nach +x.
import * as THREE from '../lib/three.module.min.js';
import { rng } from './core.js';
import { merge, M } from './render.js';
import { canvasTex, Puffs } from './carview.js';
import { KL, FOES, DIR, tierOf, reachOf } from './klinge.js';

const V3 = THREE.Vector3, C3 = THREE.Color, lerp = (a, b, u) => a + (b - a) * u, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const G = 1.5, MAX = KL.MAX + 20, THIRD = Math.PI / 3;
export const RAGE = ['#e8f4ff', '#ffe08a', '#ffb52e', '#ff7a2e', '#ff4b6e', '#d65bff'];
const lam = o => new THREE.MeshLambertMaterial(o), glow = o => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, ...o });
const box = (w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0) => [new THREE.BoxGeometry(w, h, d), c, M(x, y, z, rx, ry, rz)];
const ball = (r, c, x, y, z, sx = 1, sy = 1, sz = 1) => [new THREE.SphereGeometry(r, 10, 8), c, M(x, y, z, 0, 0, 0, sx, sy, sz)];
const cyl = (a, b, h, c, x, y, z, rx = 0, ry = 0, rz = 0) => [new THREE.CylinderGeometry(a, b, h, 9), c, M(x, y, z, rx, ry, rz)];
const cone = (r, h, c, x, y, z, rx = 0, ry = 0, rz = 0) => [new THREE.ConeGeometry(r, h, 8), c, M(x, y, z, rx, ry, rz)];

const FIG = {
  draugr: () => merge([cyl(0.3, 0.46, 1, '#47705c', 0, 0.6, 0), ball(0.33, '#a9d6b0', 0.06, 1.35, 0), ball(0.35, '#2c4238', -0.08, 1.42, 0, 1, 0.9, 1.05), ball(0.09, '#ff4a2a', 0.36, 1.42, 0.13), ball(0.09, '#ff4a2a', 0.36, 1.42, -0.13), box(0.7, 0.16, 0.16, '#a9d6b0', 0.5, 0.98, 0.34), box(0.7, 0.16, 0.16, '#a9d6b0', 0.5, 0.98, -0.34)]),
  wolf: () => merge([box(1.15, 0.5, 0.46, '#4a5263', 0, 0.62, 0), box(0.5, 0.6, 0.6, '#39404f', 0.36, 0.72, 0), box(0.46, 0.36, 0.36, '#5d677b', 0.86, 0.86, 0), box(0.3, 0.2, 0.22, '#cfd4dd', 1.14, 0.78, 0), cone(0.1, 0.28, '#39404f', 0.76, 1.14, 0.14), cone(0.1, 0.28, '#39404f', 0.76, 1.14, -0.14), ball(0.06, '#ffd23d', 1.02, 0.98, 0.13), ball(0.06, '#ffd23d', 1.02, 0.98, -0.13), box(0.6, 0.14, 0.14, '#39404f', -0.8, 0.78, 0, 0, 0, -0.4), ...[[0.4, 0.2], [0.4, -0.2], [-0.42, 0.2], [-0.42, -0.2]].map(([x, z]) => box(0.14, 0.45, 0.14, '#39404f', x, 0.22, z))]),
  schild: () => merge([cyl(0.38, 0.54, 1.05, '#7a4630', 0, 0.62, 0), ball(0.36, '#e0b08a', 0.05, 1.42, 0), ball(0.4, '#aeb7bd', -0.02, 1.52, 0, 1, 0.85, 1), box(0.1, 0.34, 0.1, '#aeb7bd', 0.38, 1.4, 0), box(0.24, 0.3, 0.4, '#b5562c', 0.3, 1.12, 0), box(0.8, 0.12, 0.12, '#6b4122', 0.45, 0.9, -0.5), box(0.4, 0.42, 0.06, '#c9d0d5', 0.8, 0.98, -0.5)]),
  bogen: () => merge([cyl(0.24, 0.46, 1.05, '#6d4a9c', 0, 0.62, 0), ball(0.28, '#e0b08a', 0.08, 1.38, 0), cone(0.38, 0.72, '#51357a', -0.06, 1.56, 0, 0, 0, 0.25), [new THREE.TorusGeometry(0.62, 0.05, 5, 14, Math.PI), '#e0a92e', M(0.35, 1, 0, Math.PI / 2, 0, -Math.PI / 2)], box(0.6, 0.12, 0.12, '#6d4a9c', 0.35, 1, 0.1)]),
  troll: () => merge([cyl(0.8, 1.05, 1.7, '#4f7f9e', 0, 1.15, 0), ball(0.95, '#5b8fb0', -0.1, 1.95, 0, 1, 0.75, 1.25), ball(0.52, '#7eaec9', 0.5, 2.45, 0), ball(0.1, '#fff06a', 0.95, 2.6, 0.2), ball(0.1, '#fff06a', 0.95, 2.6, -0.2), cone(0.13, 0.5, '#f2ead2', 0.55, 2.95, 0.36, 0.4), cone(0.13, 0.5, '#f2ead2', 0.55, 2.95, -0.36, -0.4), box(0.4, 0.5, 0.9, '#e9f2f6', 0.72, 2.05, 0), cyl(0.28, 0.32, 1.3, '#5b8fb0', 0.45, 1.5, 1.15, 0, 0, -0.9), cyl(0.28, 0.32, 1.3, '#5b8fb0', 0.45, 1.5, -1.15, 0, 0, -0.9), ball(0.42, '#7eaec9', 1.05, 1.15, 1.15), ball(0.42, '#7eaec9', 1.05, 1.15, -1.15)]),
};

class Hero {
  constructor(p) {
    const col = p.color, g = (this.g = new THREE.Group()); g.scale.setScalar(1.15);
    const mesh = (parts, up = g) => { const m = new THREE.Mesh(merge(parts), lam({ vertexColors: true, flatShading: true })); up.add(m); return m; };
    this.body = new THREE.Group(); g.add(this.body);
    mesh([cyl(0.32, 0.44, 0.85, col, 0, 0.82, 0), cyl(0.45, 0.45, 0.12, '#3c2412', 0, 0.6, 0), ball(0.34, '#e6b48c', 0.04, 1.5, 0), ball(0.24, '#d98a34', 0.22, 1.32, 0), ball(0.38, '#c9ced3', -0.02, 1.6, 0, 1, 0.85, 1), box(0.8, 0.07, 0.1, '#e0a92e', 0, 1.86, 0), cone(0.11, 0.5, '#f4ecd8', 0, 1.82, 0.48, 0.9), cone(0.11, 0.5, '#f4ecd8', 0, 1.82, -0.48, -0.9)], this.body);
    this.cape = mesh([box(0.1, 1, 0.86, col, -0.42, 0.88, 0, 0, 0, -0.3)], this.body); this.feet = [-1, 1].map(s => mesh([box(0.4, 0.28, 0.24, '#3c2412', 0.05, 0.14, s * 0.2)]));
    this.arm = new THREE.Group(); this.arm.position.y = 0.95; g.add(this.arm);
    mesh([box(0.55, 0.18, 0.18, '#e6b48c', 0.45, 0, 0), box(0.14, 0.14, 0.62, '#e0a92e', 0.78, 0, 0)], this.arm);
    this.blade = new THREE.Mesh(merge([box(1.4, 0.07, 0.24, '#ffffff', 1.5, 0, 0), [new THREE.ConeGeometry(0.17, 0.4, 4), '#ffffff', M(2.35, 0, 0, 0, 0, -Math.PI / 2, 0.7, 1, 0.3)]]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#fff', emissiveIntensity: 0.35 })); this.arm.add(this.blade);
    this.step = 0; this.a = -Math.PI / 2;
  }
}

export class KlingeView {
  constructor(world) {
    this.w = world; const root = (this.root = new THREE.Group()); world.scene.add(root); root.visible = false; this.clock = 0; this.shake = 0; this.cx = this.cz = 0; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.eu = new THREE.Euler(0, 0, 0, 'YXZ'); this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new V3(0, 1, 0), -(G + 0.8));
    this.island();
    const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; root.add(m); return m; };
    this.fig = {}; for (const k in FIG) { this.fig[k] = inst(FIG[k](), lam({ vertexColors: true, flatShading: true }), MAX); this.fig[k].setColorAt(0, new C3('#fff')); }
    this.shield = inst(merge([cyl(0.66, 0.66, 0.1, '#c8372d', 0, 0, 0, 0, 0, Math.PI / 2), cyl(0.45, 0.45, 0.12, '#efe6d2', 0, 0, 0, 0, 0, Math.PI / 2), ball(0.18, '#d8dde0', 0.08, 0, 0)]), lam({ vertexColors: true }), MAX);
    const sh = canvasTex(64, 64, x => { const q = x.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.6)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); });
    this.shadow = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glow({ map: sh }), MAX * 2);
    this.arrow = inst(merge([box(1, 0.09, 0.09, '#5a3519', 0, 0, 0), cone(0.14, 0.34, '#ffe2a0', 0.6, 0, 0, 0, 0, -Math.PI / 2), box(0.25, 0.04, 0.26, '#ff5a3c', -0.45, 0, 0)]), new THREE.MeshBasicMaterial({ vertexColors: true }), 60);
    // Warnungen am Boden: Kreis beim Troll, Linie beim Bogenschützen
    this.ring = inst(new THREE.CircleGeometry(2.7, 30).rotateX(-Math.PI / 2), glow({ color: '#ff3b22', opacity: 0.38 }), 12); this.line = inst(new THREE.PlaneGeometry(9, 0.12).rotateX(-Math.PI / 2).translate(5.2, 0, 0), glow({ color: '#ff5a3c', opacity: 0.45 }), 40);
    for (const m of [this.shadow, this.ring, this.line]) m.renderOrder = 2;
    // Schwertbogen (Helligkeit zur Spitze hin) und Anzeige der Reichweite
    const arc = (from, to, r0, r1, seg, c0, c1) => { const P = [], C = [], I = []; for (let i = 0; i <= seg; i++) { const a = lerp(from, to, i / seg); for (const [r, c] of [[r0, c0], [r1, c1]]) { P.push(Math.cos(a) * r, 0, Math.sin(a) * r); C.push(1, 1, 1, c); } if (i < seg) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); return g; };
    this.SEG = 24; const slash = (a, b) => { const m = new THREE.Mesh(arc(a, b, 0.3, 1, this.SEG, 0, 1), glow({ vertexColors: true, blending: THREE.AdditiveBlending })); m.renderOrder = 6; m.frustumCulled = false; root.add(m); return m; };
    this.slash = slash(-THIRD, THIRD); this.whirl = slash(-Math.PI, Math.PI);
    this.guide = new THREE.Mesh(arc(-THIRD, THIRD, 1 - KL.TIP / KL.REACH, 1, 24, 0.1, 1), glow({ vertexColors: true, opacity: 0.22 })); this.guide.renderOrder = 3; root.add(this.guide);
    this.waves = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), glow({ opacity: 0 })); m.t = 9; m.renderOrder = 4; root.add(m); return m; }); this.wi = 0;
    this.sparks = new Puffs(420, 0.42, true); this.blood = new Puffs(260, 0.75, false); this.blood.m.material.opacity = 0.85; root.add(this.sparks.m, this.blood.m);
    this.corpses = [];
  }
  island() {
    const r = rng('insel'), add = m => { this.root.add(m); return m; }, S = 1024, px = v => S / 2 + v / (KL.R + 2.6) * S / 2;
    const tex = canvasTex(S, S, x => {
      x.fillStyle = '#5f8d47'; x.fillRect(0, 0, S, S); const blob = (n, cols, a, b, al) => { x.globalAlpha = al; for (let i = 0; i < n; i++) { x.fillStyle = cols[r() * cols.length | 0]; x.beginPath(); x.ellipse(r() * S, r() * S, a + r() * b, a + r() * b * 0.6, r() * 3, 0, 7); x.fill(); } x.globalAlpha = 1; };
      blob(500, ['#4f7d3c', '#6f9d50', '#7fa556'], 10, 34, 0.35); const g = x.createRadialGradient(S / 2, S / 2, 60, S / 2, S / 2, S * 0.31); g.addColorStop(0, 'rgba(158,132,92,1)'); g.addColorStop(0.75, 'rgba(150,126,88,.8)'); g.addColorStop(1, 'rgba(150,126,88,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); blob(900, ['#3f6a31', '#8a7450', '#b39b6c'], 1.5, 4, 0.4);
      x.strokeStyle = 'rgba(70,52,30,.5)'; x.lineWidth = 7; for (const q of [5.2, 6.6]) { x.beginPath(); x.arc(S / 2, S / 2, px(q) - S / 2, 0, 7); x.stroke(); } x.font = '700 34px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(70,52,30,.65)'; [...'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ'].forEach((c, i) => { const a = i / 24 * 6.283; x.save(); x.translate(S / 2 + Math.cos(a) * (px(5.9) - S / 2), S / 2 + Math.sin(a) * (px(5.9) - S / 2)); x.rotate(a + Math.PI / 2); x.fillText(c, 0, 0); x.restore(); });
      const e = x.createRadialGradient(S / 2, S / 2, S * 0.43, S / 2, S / 2, S * 0.5); e.addColorStop(0, 'rgba(222,200,146,0)'); e.addColorStop(0.7, 'rgba(222,200,146,1)'); x.fillStyle = e; x.fillRect(0, 0, S, S);
    });
    const top = add(new THREE.Mesh(new THREE.CircleGeometry(KL.R + 2.6, 72).rotateX(-Math.PI / 2), lam({ map: tex }))); top.position.y = G;
    const beach = add(new THREE.Mesh(new THREE.CylinderGeometry(KL.R + 2.6, KL.R + 9, 4, 72, 1, true), lam({ color: '#dcc68f' }))); beach.position.y = G - 2;
    const stones = [], flames = []; for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * 6.283, q = KL.R + 2.1, x = Math.cos(a) * q, z = Math.sin(a) * q; if (i % 2) { stones.push(cyl(0.1, 0.16, 1.7, '#5a3519', x, G + 0.8, z), cyl(0.3, 0.16, 0.35, '#2a2320', x, G + 1.7, z)); flames.push([x, z]); } else stones.push(box(0.55, 1.7 + r(), 1, ['#7e868a', '#6a7175', '#8f979a'][i / 2 % 3], x, G + 0.8, z, (r() - 0.5) * 0.25, -a, (r() - 0.5) * 0.25)); }
    add(new THREE.Mesh(merge(stones), lam({ vertexColors: true, flatShading: true }))); this.flames = flames.map(([x, z]) => { const f = add(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 7), new THREE.MeshBasicMaterial({ color: '#ffa02e' }))); f.position.set(x, G + 2.2, z); return f; });
  }
  start(world, player) {
    const w = this.w, U = w.U; w.use(this); w.setSky(world, Date.UTC(2026, 5, 21, 17, 30)); this.corpses.length = 0; this.sparks.l.fill(0); this.blood.l.fill(0); this.fresh = true; this.trail = 0; this.shake = 0;
    [[34, 0.3, 0.3], [21, 0.16, 1.2], [13, 0.08, -0.7], [48, 0.2, 0.1], [9, 0.05, 2]].forEach(([L, A, an], i) => { const k = 6.283 / L; U.uW.value[i].set(k * Math.sin(an), k * Math.cos(an), k * 3, A); U.uP.value[i] = i * 1.7; });
    if (this.hero) { this.hero.g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); this.root.remove(this.hero.g); } this.hero = new Hero(player); this.root.add(this.hero.g);
  }
  // Mauszeiger → Richtung vom Kämpfer aus
  aim(mx, my) { this.ray.setFromCamera({ x: mx / innerWidth * 2 - 1, y: 1 - my / innerHeight * 2 }, this.w.cam); const p = this.ray.ray.intersectPlane(this.plane, new V3()), h = this.hero.g.position; return p ? [p.x - h.x, p.z - h.z] : null; }
  boom(x, y, r, col, dur = 0.4) { const m = this.waves[this.wi++ % this.waves.length]; m.t = 0; m.dur = dur; m.R = r; m.position.set(x, G + 0.12, y); m.material.color.set(col); }
  puff(x, y, n, col, pow, dx = 0, dy = 0, add = true) { const q = new C3(col), p = add ? this.sparks : this.blood; for (let i = 0; i < n; i++) p.emit(x + (Math.random() - 0.5) * 0.6, G + 0.6 + Math.random() * 0.8, y + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * pow + dx * pow * 0.8, Math.random() * pow * 0.7, (Math.random() - 0.5) * pow + dy * pow * 0.8, 0.25 + Math.random() * 0.35, q); }
  event(e, st) {
    const col = RAGE[tierOf(st.streak)];
    if (e.k === 'swing') { this.trail = 1; this.sweep = 0; if (e.whirl) { this.shake += 0.25; this.boom(st.x, st.y, reachOf(st) + 1.6, col); } }
    else if (e.k === 'kill') { this.corpses.push({ k: e.foe, x: e.x, y: e.y, dx: e.dx, dy: e.dy, t: 0, a: Math.atan2(-e.dy, -e.dx) }); if (this.corpses.length > 24) this.corpses.shift(); this.puff(e.x, e.y, 9, e.foe === 'draugr' ? '#7fd69a' : '#c33a2e', 9, e.dx, e.dy, false); this.puff(e.x, e.y, e.tip ? 12 : 5, e.tip ? '#fff2b0' : col, 11, e.dx, e.dy); this.shake += e.foe === 'troll' ? 0.7 : e.tip ? 0.12 : 0.06; if (e.foe === 'troll') this.boom(e.x, e.y, 5, '#9fd8ff', 0.6); }
    else if (e.k === 'hit' || e.k === 'block') { this.puff(e.x, e.y, 8, e.k === 'block' ? '#ffcf6a' : '#fff', 9, e.dx, e.dy); this.shake += 0.06; }
    else if (e.k === 'parry') this.puff(e.x, e.y, 10, '#ffe2a0', 10);
    else if (e.k === 'tier') this.boom(st.x, st.y, 6, RAGE[e.n], 0.6);
    else if (e.k === 'heart') { this.boom(st.x, st.y, 3, '#ff5a7a', 0.7); this.puff(st.x, st.y, 14, '#ff5a7a', 6); }
    else if (e.k === 'slam') { this.boom(e.x, e.y, 3.2, '#ffb48a', 0.45); this.puff(e.x, e.y, 16, '#a98d60', 9, 0, 0, false); this.shake += 0.6; }
    else if (e.k === 'hurt') { this.shake += 0.9; this.puff(st.x, st.y, 18, '#d42a22', 10, 0, 0, false); this.boom(st.x, st.y, 4.5, '#ff4a3a'); }
  }
  put(mesh, x, y, z, ry, rx = 0, rz = 0, s = 1, col) { const i = mesh.count; if (i >= mesh.instanceMatrix.count) return; mesh.count++; this.eu.set(rx, ry, rz); this.m4.compose(new V3(x, y, z), this.q.setFromEuler(this.eu), new V3(s, s, s)); mesh.setMatrixAt(i, this.m4); if (col) mesh.setColorAt(i, col); }
  // u: Anteil zwischen letztem und aktuellem Rechenschritt, o: { aim: Richtung der Maus in rad, guide, idle }
  frame(st, u, dt, o = {}) {
    this.clock += dt; const w = this.w, U = w.U, t = this.clock, P = this.put.bind(this); w.clock += dt; U.uGuide.value = 0; U.uTime.value = w.clock; U.uT.value = t;
    const X = lerp(st.px, st.x, u), Y = lerp(st.py, st.y, u), tier = tierOf(st.streak), col = this.col ||= new C3(), all = [...Object.values(this.fig), this.shield, this.shadow, this.arrow, this.ring, this.line]; for (const m of all) m.count = 0;

    /* Gegner */
    for (const e of st.E) {
      const f = FOES[e.k], x = lerp(e.px, e.x, u), z = lerp(e.py, e.y, u), go = e.s === 'go' || e.s === 'rise', ph = t * (e.k === 'wolf' ? 15 : e.k === 'troll' ? 5 : 9) + e.id * 1.7, wind = e.s === 'wind', a = -Math.atan2(wind || e.s === 'leap' ? e.dy : st.y - e.y, wind || e.s === 'leap' ? e.dx : st.x - e.x);
      const rise = e.s === 'rise' ? e.tm / 34 : 0, y = G - rise * 1.7 + (go ? Math.abs(Math.sin(ph)) * 0.12 : 0) + (e.s === 'leap' ? 0.7 : 0), hot = wind && Math.sin(t * 34) > -0.2;
      col.setRGB(1, 1, 1); if (e.fl > 0) col.setRGB(4, 4, 4); else if (hot) col.setRGB(2.4, 0.9, 0.7); else if (e.max > f.hp) col.setRGB(1.25, 0.8, 1.35);
      P(this.fig[e.k], x, y, z, a, go ? Math.sin(ph) * 0.09 : 0, wind ? 0.3 : e.s === 'rest' && !e.fl ? -0.16 : 0, wind ? 1.12 : 1.08, col); P(this.shadow, x, G + 0.03, z, 0, 0, 0, f.r * 3.4);
      if (e.sh) P(this.shield, x + Math.cos(a) * 0.62, y + 0.92, z - Math.sin(a) * 0.62, a, 0, 0, 1);
      if (wind && e.k === 'troll') P(this.ring, e.x + e.dx * 1.9, G + 0.08, e.y + e.dy * 1.9, 0, 0, 0, 0.35 + 0.65 * (1 - e.tm / f.wind));
      if (wind && e.k === 'bogen') P(this.line, x, G + 0.09, z, a);
    }
    for (const c of this.corpses) { c.t += dt; const q = c.t / 0.45; if (q < 1) { col.setRGB(1.6 - q, 1.4 - q, 1.4 - q); P(this.fig[c.k], c.x + c.dx * q * 2.2, G + Math.sin(q * 3.14) * 0.8 - q * 0.4, c.y + c.dy * q * 2.2, -c.a, 0, q * 2.2, 1.08 * (1 - q * 0.6), col); } } this.corpses = this.corpses.filter(c => c.t < 0.45);
    for (const a of st.A) { const x = lerp(a.px, a.x, u), z = lerp(a.py, a.y, u); P(this.arrow, x, G + 1, z, -Math.atan2(a.vy, a.vx), 0, 0, 1.15); P(this.shadow, x, G + 0.03, z, 0, 0, 0, 0.8); }

    /* Kämpfer */
    const H = this.hero, mv = Math.sqrt(st.vx * st.vx + st.vy * st.vy), act = st.act > 0, s = st.sw, turn = act ? Math.atan2(DIR[s.a][1], DIR[s.a][0]) : o.aim ?? Math.atan2(DIR[st.face][1], DIR[st.face][0]);
    let d = turn - H.a; d -= Math.round(d / 6.2832) * 6.2832; H.a += act ? d : d * (1 - Math.exp(-dt * 18)); H.g.position.set(X, G - (st.done ? 0.1 : 0), Y); H.g.rotation.y = -H.a; H.body.rotation.z = st.done ? 1.4 : -mv * 0.012; H.step += dt * mv * 2.6; H.feet.forEach((f, i) => { f.position.x = Math.sin(H.step + i * 3.14) * Math.min(0.3, mv * 0.06); f.position.y = Math.max(0, Math.cos(H.step + i * 3.14)) * Math.min(0.15, mv * 0.03); }); H.cape.rotation.z = -Math.min(0.5, mv * 0.05) + Math.sin(t * 9) * 0.04;
    H.g.visible = !(st.inv > 0 && !st.done && Math.sin(t * 40) > 0.3); P(this.shadow, X, G + 0.03, Y, 0, 0, 0, 2.1);
    this.sweep = act ? clamp((KL.ACT - st.act + u) / KL.ACT, 0, 1) : 1; const side = s?.side || 1, rest = st.done ? 0 : -side * -1.05; // zwischen den Hieben ruht das Schwert dort, wo der letzte aufhörte
    H.arm.rotation.y = act ? -(s.whirl ? (this.sweep * 2 - 1) * 3.1416 : (this.sweep * 2 - 1) * THIRD) * side : lerp(H.arm.rotation.y, clamp(-rest, -1.05, 1.05), 1 - Math.exp(-dt * 14)); const reach = reachOf(st); H.blade.scale.x = (reach - 0.2) / 2.9; H.blade.material.emissive.set(RAGE[tier]); H.blade.material.emissiveIntensity = st.whirl ? 0.75 + Math.sin(t * 16) * 0.35 : 0.3 + tier * 0.1;
    this.trail = act ? 1 : (this.trail || 0) * Math.exp(-dt * 13); for (const m of [this.slash, this.whirl]) { const on = s && this.trail > 0.03 && (m === this.whirl) === s.whirl; m.visible = !!on; if (!on) continue; const n = Math.max(1, Math.ceil(this.sweep * this.SEG)), fr = side > 0 ? 0 : this.SEG - n; m.geometry.setDrawRange(fr * 6, n * 6); m.position.set(X, G + 1.05, Y); m.rotation.y = -Math.atan2(DIR[s.a][1], DIR[s.a][0]); m.scale.setScalar(reach + (s.whirl ? 1.3 : 0)); m.material.color.set(RAGE[tier]); m.material.opacity = this.trail * 0.85; }
    this.guide.visible = !!o.guide && !st.done; this.guide.position.set(X, G + 0.06, Y); this.guide.rotation.y = -H.a; this.guide.scale.setScalar(reach); this.guide.material.color.set(st.whirl ? RAGE[Math.max(2, tier)] : '#ffffff');
    if (tier > 1 && dt && Math.random() < dt * tier * 14) { const c = H.a - H.arm.rotation.y, q = 1 + Math.random() * (reach - 1); this.sparks.emit(X + Math.cos(c) * q, G + 1.1, Y + Math.sin(c) * q, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.35, new C3(RAGE[tier])); }

    for (const m of all) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }
    for (const m of this.waves) { m.t += dt; const q = m.t / (m.dur || 1); m.visible = q < 1; if (m.visible) { m.scale.setScalar(m.R * (0.25 + 0.75 * Math.sqrt(q))); m.material.opacity = (1 - q) * 0.8; } }
    for (const [i, f] of this.flames.entries()) f.scale.set(1, 0.85 + Math.sin(t * 14 + i * 2) * 0.25, 1);
    this.sparks.tick(dt); this.blood.tick(dt);

    /* Kamera steil von oben, folgt dem Kämpfer */
    const cam = w.cam, port = innerWidth < innerHeight, k = this.fresh ? 1 : 1 - Math.exp(-dt * 6); this.fresh = false; this.cx = lerp(this.cx, X * 0.88, k); this.cz = lerp(this.cz, Y * 0.88, k); this.shake = Math.min(1.3, this.shake) * Math.exp(-dt * 8); const j = () => (dt ? (Math.random() - 0.5) * this.shake : 0), h = port ? 22 : 21, b = 9;
    cam.up.set(0, 1, 0); cam.fov = w.baseFov; cam.position.set(this.cx + j(), G + h + j(), this.cz + b + j()); cam.lookAt(this.cx, G, this.cz + (o.idle ? (port ? 2.5 : 1.5) : 0)); cam.updateProjectionMatrix();
    U.uYaw.value = 0; U.uO.value.set(0, 0, Math.round(this.cz / 2) * 2 + 25); w.finish(dt, 0, 'klinge');
  }
}
