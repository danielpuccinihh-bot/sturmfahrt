// Darstellung des Auto-Modus: Küstenstraße, Auto, Funken, Kamera. Nutzt Himmel, Meer und Wetter der Schiffswelt.
import * as THREE from '../lib/three.module.min.js';
import { rng } from './core.js';
import { roadAt, CAR } from './car.js';
import { merge, M } from './render.js';

const V3 = THREE.Vector3, C3 = THREE.Color, lerp = (a, b, u) => a + (b - a) * u, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const SPARK = ['#ffffff', '#4cc3ff', '#ff9a2e', '#d65bff'];

const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const lam = o => new THREE.MeshLambertMaterial(o);

/* ---------- Auto (Front zeigt nach -z) ---------- */
export class Car {
  constructor(p, ghost) {
    this.g = new THREE.Group(); this.g.rotation.order = 'YXZ'; this.body = new THREE.Group(); this.g.add(this.body); this.ghost = ghost;
    const ex = (pts, w) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 1 }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return g; };
    const col = p.color, dark = '#15191d', box = (w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0) => [new THREE.BoxGeometry(w, h, d), c, M(x, y, z, rx, ry, rz)];
    const parts = [
      [ex([[-2.1, 0.32], [2.15, 0.32], [2.25, 0.55], [1.9, 0.78], [0.85, 0.95], [-1.95, 1.02], [-2.2, 0.8]], 1.75), col],
      [ex([[-1.6, 1], [0.8, 0.95], [0.1, 1.42], [-0.95, 1.45]], 1.35), dark], [ex([[-0.98, 1.44], [0.12, 1.4], [0.06, 1.5], [-0.9, 1.53]], 1.4), col],
      box(0.5, 0.02, 1.25, '#f3efe4', 0, 0.9, -1.35, -0.16), box(2, 0.12, 0.35, dark, 0, 0.3, -2.15), box(1.95, 0.08, 0.42, col, 0, 1.42, 2.05), box(0.08, 0.4, 0.25, dark, 0.7, 1.2, 2.02), box(0.08, 0.4, 0.25, dark, -0.7, 1.2, 2.02),
      box(1.5, 0.3, 0.1, dark, 0, 0.5, 2.2),
    ];
    for (const s of [-1, 1]) {
      for (const z of [-1.35, 1.35]) parts.push(box(0.3, 0.34, 1.05, col, s * 0.95, 0.72, z));
      parts.push(box(0.42, 0.13, 0.08, '#fff7d0', s * 0.66, 0.66, -2.22), [new THREE.CylinderGeometry(0.09, 0.09, 0.25, 8), '#8b9096', M(s * 0.45, 0.36, 2.28, Math.PI / 2)]);
      parts.push([new THREE.ConeGeometry(0.13, 0.5, 8), '#f2ead2', M(s * 0.82, 1.62, 0.35, 0, 0, -s * 1.05)], [new THREE.ConeGeometry(0.09, 0.42, 8), '#e0d3ac', M(s * 1.08, 1.86, 0.35, 0, 0, -s * 0.15)]); // Hörner, Ehrensache
    }
    const op = ghost ? { transparent: true, opacity: 0.35, depthWrite: false } : {};
    this.body.add(new THREE.Mesh(merge(parts), lam({ vertexColors: true, flatShading: true, ...op })));
    this.brake = new THREE.MeshBasicMaterial({ color: '#7a1512', ...op }); for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.06), this.brake); b.position.set(s * 0.68, 0.82, 2.27); this.body.add(b); }
    const em = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ transparent: true, opacity: ghost ? 0.4 : 1, map: canvasTex(128, 128, x => { x.fillStyle = '#f3efe4'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.font = '80px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(p.emblem, 64, 70); }) })); em.rotation.x = -Math.PI / 2; em.position.set(0, 1.62, 0.42); this.body.add(em);
    const wg = merge([[new THREE.CylinderGeometry(0.37, 0.37, 0.3, 14), '#111315', M(0, 0, 0, 0, 0, Math.PI / 2)], [new THREE.CylinderGeometry(0.21, 0.21, 0.32, 5), '#c9ced3', M(0, 0, 0, 0, 0, Math.PI / 2)]]), wm = lam({ vertexColors: true, flatShading: true, ...op });
    this.wheels = []; for (const z of [-1.35, 1.35]) for (const s of [-1, 1]) { const h = new THREE.Group(), w = new THREE.Mesh(wg, wm); h.position.set(s * 0.95, 0.37, z); h.add(w); this.g.add(h); this.wheels.push([h, w, z < 0]); }
    if (!ghost) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.4), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(64, 64, x => { const q = x.createRadialGradient(32, 32, 8, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.62)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); }) })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.06; this.g.add(sh);
      const fg = new THREE.ConeGeometry(0.2, 1.7, 8, 1, true); fg.rotateX(Math.PI / 2); fg.translate(0, 0, 0.85); this.fm = new THREE.MeshBasicMaterial({ color: '#59c8ff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      this.flames = [-1, 1].map(s => { const f = new THREE.Mesh(fg, this.fm); f.position.set(s * 0.45, 0.36, 2.38); this.body.add(f); return f; });
    }
    this.spin = 0; this.roll = 0;
  }
  // p: { s, x, ang, v, steer, slip, boost 0–1, nitro }
  pose(c, p, dt) {
    const r = roadAt(c, p.s, (this.r ||= {})), ca = Math.cos(r.a), sa = Math.sin(r.a);
    this.g.position.set(r.x + ca * p.x, r.y, r.z + sa * p.x); this.g.rotation.set(Math.atan(r.dy), -(r.a + p.ang), 0);
    this.roll = lerp(this.roll, clamp((p.yaw || 0) * p.v / 900 + (p.slip || 0) * 0.08, -0.12, 0.12), 1 - Math.exp(-dt * 8)); this.body.rotation.z = this.roll; this.body.rotation.x = p.boost ? 0.025 * p.boost : 0; this.body.position.y = Math.sin(p.s * 1.7) * 0.008;
    this.spin -= p.v * dt / 0.37; for (const [h, w, front] of this.wheels) { w.rotation.x = this.spin; if (front) h.rotation.y = clamp(-(p.steer || 0) * 0.3 + (p.slip || 0) * 0.9, -0.6, 0.6); }
    if (this.flames) { const b = p.boost || 0; this.fm.color.set(p.nitro ? '#59c8ff' : '#ffa030'); for (const f of this.flames) { f.visible = b > 0.08; f.scale.set(0.8 + b * 0.8, 0.8 + b * 0.8, (0.3 + b * 0.75) * (0.75 + Math.random() * 0.5)); } }
  }
}

class Puffs {
  constructor(n, size, add) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3).fill(-9999); this.c = new Float32Array(n * 3); this.b = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.l = new Float32Array(n); this.L = new Float32Array(n).fill(1); this.add = add;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3));
    this.m = new THREE.Points(g, new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, depthWrite: false, opacity: add ? 1 : 0.3, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !add, map: canvasTex(32, 32, x => { const q = x.createRadialGradient(16, 16, 1, 16, 16, 15); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 32, 32); }) })); this.m.frustumCulled = false; this.m.renderOrder = 12;
  }
  emit(x, y, z, vx, vy, vz, life, col) { const k = this.i++ % this.n; this.p.set([x, y, z], k * 3); this.v.set([vx, vy, vz], k * 3); this.b.set([col.r, col.g, col.b], k * 3); this.l[k] = this.L[k] = life; }
  tick(dt) { for (let i = 0; i < this.n; i++) { if (this.l[i] <= 0) { this.p[i * 3 + 1] = -9999; continue; } this.l[i] -= dt; const f = this.add ? Math.max(0, this.l[i] / this.L[i]) : 1; if (this.add) this.v[i * 3 + 1] -= 14 * dt; for (let j = 0; j < 3; j++) { this.p[i * 3 + j] += this.v[i * 3 + j] * dt; this.c[i * 3 + j] = this.b[i * 3 + j] * f; } } this.m.geometry.attributes.position.needsUpdate = true; this.m.geometry.attributes.color.needsUpdate = true; }
}

/* ---------- Welt ---------- */
export class CarView {
  constructor(world) {
    this.w = world; this.root = new THREE.Group(); this.road = new THREE.Group(); this.cars = new THREE.Group(); this.root.add(this.road, this.cars); world.scene.add(this.root); this.root.visible = false;
    this.sparks = new Puffs(260, 0.3, true); this.smoke = new Puffs(130, 2.1, false); this.root.add(this.sparks.m, this.smoke.m);
    const n = (this.kn = 80), g = new THREE.BufferGeometry(); this.ka = new Float32Array(n * 6); this.kb = Array.from({ length: n }, () => ({ a: Math.random() * 6.283, r: 5 + Math.random() * 11, z: Math.random() })); g.setAttribute('position', new THREE.BufferAttribute(this.ka, 3));
    this.streaks = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#fff', transparent: true, depthWrite: false, opacity: 0, fog: false })); this.streaks.frustumCulled = false; this.root.add(this.streaks);
    this.sn = 260; const sg = new THREE.BufferGeometry(); this.sa = new Float32Array(this.sn * 12); const I = []; for (let i = 0; i < this.sn; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); sg.setIndex(I); sg.setAttribute('position', new THREE.BufferAttribute(this.sa, 3));
    this.skid = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#08090a', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.skid.frustumCulled = false; this.skid.renderOrder = 1; this.root.add(this.skid);
    this.cp = new V3(); this.shake = 0; this.kick = 0; this.camA = 0; this.clock = 0;
  }
  show(on) { this.root.visible = on; const w = this.w; w.root.visible = w.ships.visible = w.wake.visible = w.spray.visible = !on; }
  setCourse(c, world) {
    this.c = c; this.road.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); }); this.road.clear(); this.cars.clear(); this.sa.fill(0); this.si = 0; this.lastS = null; this.fresh = true;
    this.sparks.l.fill(0); this.smoke.l.fill(0);
    const U = this.w.U; [[60, 0.35, 0.3], [34, 0.18, 1.2], [21, 0.1, -0.7], [90, 0.25, 0.1], [13, 0.06, 2]].forEach(([L, A, an], i) => { const k = 6.283 / L; U.uW.value[i].set(k * Math.sin(an), k * Math.cos(an), k * 4, A); U.uP.value[i] = i * 1.7; });
    const r = rng(c.seed + 'land'), temp = world.weather.temp ?? 10, cold = temp < 4, warm = temp > 20, N = c.n, D = c.D, ph = [0, 1].map(() => [r() * 6, r() * 6, r() * 6]);
    // Ein Punkt neben der Straße
    const at = (i, x, y = 0) => { const a = c.A[i]; return [c.X[i] + Math.cos(a) * x, c.Y[i] + y, c.Z[i] + Math.sin(a) * x]; };
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; this.road.add(m); return m; };
    const geoOf = (P, C, I, T) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); if (T) g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); if (I) g.setIndex(I); g.computeVertexNormals(); return g; };

    /* Asphalt */
    { const P = [], T = [], I = []; for (let i = 0; i <= N; i++) { P.push(...at(i, -CAR.ROAD), ...at(i, CAR.ROAD)); T.push(0, i * D / 16, 1, i * D / 16); if (i < N) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const t = canvasTex(256, 256, (x, w, h) => { x.fillStyle = cold ? '#4b5258' : '#3d4246'; x.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 45 + Math.random() * 50 | 0; x.fillStyle = `rgba(${v},${v},${v + 4},.35)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 4); } x.fillStyle = 'rgba(20,22,24,.25)'; for (const q of [48, 88, 158, 198]) x.fillRect(q, 0, 14, h); x.fillStyle = '#f2f2ea'; x.fillRect(7, 0, 5, h); x.fillRect(w - 12, 0, 5, h); x.fillStyle = '#ffd24a'; x.fillRect(w / 2 - 3, 0, 6, h * 0.5); });
      t.wrapT = THREE.RepeatWrapping; add(geoOf(P, null, I, T), lam({ map: t })); }

    /* Bankett, Hang und Klippe */
    const hill = (this.hill = (sd, s) => { const p = ph[sd > 0 ? 1 : 0]; return clamp(Math.sin(s / 210 + p[0]) * 0.8 + Math.sin(s / 83 + p[1]) * 0.35 + (sd < 0 ? 0.45 : -0.35), -1, 1); });
    const curveMax = new Float32Array(N + 1); for (let i = 0; i <= N; i++) for (let j = -12; j <= 12; j++) { const q = c.k[clamp(i + j, 0, N)]; if (Math.abs(q) > Math.abs(curveMax[i])) curveMax[i] = q; }
    const land = (i, sd, d) => { const h = hill(sd, i * D), k = curveMax[i] * sd, dm = k > 0 ? Math.min(d, 0.8 / k) : d, e = Math.max(0, d - 12), bump = (Math.sin(i * 0.9 + d) + Math.sin(i * 0.37 + d * 2.1)) * Math.min(1, e / 12); return [dm, Math.max(h > 0 ? h * e * (0.35 + e * 0.008) + bump : h * e * 1.5 + bump * 0.5, -c.Y[i] - 4)]; };
    { const off = [CAR.ROAD, 11.8, 16, 24, 36, 54, 80], P = [], C = [], I = [], col = new C3(), W = off.length + 1;
      for (const sd of [-1, 1]) { const base = P.length / 3; for (let i = 0; i <= N; i++) {
        off.forEach((d, j) => { const [x, y] = j < 2 ? [d, -0.03] : land(i, sd, d), wy = c.Y[i] + y; P.push(...at(i, x * sd, y)); const f = 0.86 + ((i * 7919 + j * 104729) % 97) / 340;
          col.set(j < 2 ? (cold ? '#c9d3da' : warm ? '#d9bf86' : '#9a9078') : wy < 3 ? (cold ? '#59636a' : '#a89a78') : y < -4 ? '#77746c' : cold ? '#eef4f8' : warm ? (y > 14 ? '#8d8a55' : '#5fa04a') : y > 18 ? '#868a62' : '#5f8a48').multiplyScalar(f); C.push(col.r, col.g, col.b); });
        P.push(...at(i, land(i, sd, 80)[0] * sd * 1.001, -c.Y[i] - 6)); C.push(0.3, 0.3, 0.3);
        if (i < N) for (let j = 0; j < W - 1; j++) { const a = base + i * W + j, b = a + 1, e = a + W, f = e + 1; sd > 0 ? I.push(a, b, e, b, f, e) : I.push(a, e, b, b, e, f); } } }
      add(geoOf(P, C, I), lam({ vertexColors: true, side: THREE.DoubleSide })); }

    /* Curbs in Kurven und Leitplanken */
    { const P = [], C = [], quad = (a, b, d, e, col) => { P.push(...a, ...b, ...d, ...b, ...e, ...d); const q = new C3(col); for (let i = 0; i < 6; i++) C.push(q.r, q.g, q.b); };
      for (let i = 0; i < N; i++) for (const sd of [-1, 1]) {
        if (Math.abs(c.k[i]) > 0.0028) quad(at(i, sd * 7.5, 0.05), at(i, sd * 8.7, 0.09), at(i + 1, sd * 7.5, 0.05), at(i + 1, sd * 8.7, 0.09), i % 2 ? '#d8342b' : '#f4f1ea');
        const w = CAR.WALL + 1.05, red = c.k[i] * sd < -0.004 && i % 4 < 2; quad(at(i, sd * w, 0.38), at(i, sd * w, 0.92), at(i + 1, sd * w, 0.38), at(i + 1, sd * w, 0.92), red ? '#d8342b' : '#c5ccd1');
      }
      add(geoOf(P, C), lam({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); }

    /* Pfosten, Laternen, Kurvenschilder, Bäume, Häuser */
    const q4 = new THREE.Quaternion(), up = new V3(0, 1, 0), m4 = new THREE.Matrix4();
    const inst = (geo, mat, list) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([p, a, sc, col], i) => { m4.compose(new V3(...p), q4.setFromAxisAngle(up, -a), new V3(sc, sc, sc)); m.setMatrixAt(i, m4); if (col) m.setColorAt(i, new C3(col)); }); m.frustumCulled = false; this.road.add(m); return m; };
    const posts = [], lamps = [], signs = { '-1': [], 1: [] }, trees = [], houses = [];
    for (let i = 0; i < N; i++) { const a = c.A[i];
      if (i % 2 === 0) for (const sd of [-1, 1]) posts.push([at(i, sd * (CAR.WALL + 1.2)), a, 1]);
      if (i % 14 === 0) { const sd = i % 28 ? 1 : -1; lamps.push([at(i, sd * (CAR.WALL + 1.8)), a + (sd > 0 ? Math.PI : 0), 1]); }
      if (i % 5 === 0 && Math.abs(c.k[i]) > 0.0045) { const d = Math.sign(c.k[i]); signs[d].push([at(i, -d * (CAR.WALL + 2), 1.9), a + d * 0.45, 1]); }
      for (const sd of [-1, 1]) if (r() < 0.55) { const h = hill(sd, i * D); if (h < -0.05) continue; const [x, y] = land(i, sd, 16 + r() * 34); if (x < 15) continue; trees.push([at(i, sd * x, y - 0.4), r() * 6, 0.7 + r() * 1.1, cold ? ['#dfe9ee', '#b9cbd0', '#5f7f74'][r() * 3 | 0] : ['#ffffff', '#d8e8c0', '#b8d0a0'][r() * 3 | 0]]); }
      if (i % 9 === 0 && r() < 0.35) { const sd = r() < 0.5 ? -1 : 1; if (hill(sd, i * D) > 0.05) { const [x, y] = land(i, sd, 25); if (x > 22) houses.push([at(i, sd * x, y), a, 1, ['#b83a2c', '#f1ead9', '#e0b23a', '#4a7fa5'][r() * 4 | 0]]); } } }
    inst(new THREE.BoxGeometry(0.14, 1, 0.14).translate(0, 0.45, 0), lam({ color: '#8b9399' }), posts);
    inst(merge([[new THREE.CylinderGeometry(0.09, 0.14, 7.5, 6), '#6c757b', M(0, 3.7, 0)], [new THREE.BoxGeometry(2.6, 0.12, 0.14), '#6c757b', M(1.2, 7.4, 0)]]), lam({ vertexColors: true }), lamps);
    inst(new THREE.BoxGeometry(0.9, 0.12, 0.32).translate(2.3, 7.3, 0), new THREE.MeshBasicMaterial({ color: '#ffe7a8' }), lamps);
    const arrow = d => canvasTex(128, 64, (x, w, h) => { x.fillStyle = '#d8342b'; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 13; for (const o of [34, 76]) { x.beginPath(); x.moveTo(o - 9 * d + 8, 8); x.lineTo(o + 9 * d + 8, 32); x.lineTo(o - 9 * d + 8, 56); x.stroke(); } });
    for (const d of [-1, 1]) inst(new THREE.PlaneGeometry(3, 1.5), new THREE.MeshBasicMaterial({ map: arrow(d), color: new C3(1, 1, 1).multiplyScalar(U.uAmb.value * 0.5 + 0.5) }), signs[d]);
    inst(warm ? merge([[new THREE.CylinderGeometry(0.2, 0.35, 6, 6), '#8a6a42', M(0, 3, 0)], [new THREE.ConeGeometry(2.8, 1.5, 7), '#2f7f3d', M(0, 6.3, 0)]]) : merge([[new THREE.CylinderGeometry(0.22, 0.3, 1.6, 5), '#5a4028', M(0, 0.8, 0)], [new THREE.ConeGeometry(1.9, 3.6, 7), '#2f5e3c', M(0, 3, 0)], [new THREE.ConeGeometry(1.35, 2.8, 7), '#38704a', M(0, 4.9, 0)]]), lam({ vertexColors: true, flatShading: true }), trees);
    inst(new THREE.BoxGeometry(6, 5, 8), lam({}), houses); inst(new THREE.ConeGeometry(6.2, 3, 4).rotateY(Math.PI / 4).translate(0, 4, 0), lam({ color: '#3b3f45', flatShading: true }), houses.map(h => h.slice(0, 3)));

    /* Turbofelder, Start und Ziel */
    const pt = canvasTex(64, 128, (x, w, h) => { x.fillStyle = 'rgba(0,190,255,.45)'; x.fillRect(0, 0, w, h); x.strokeStyle = '#e8fcff'; x.lineWidth = 11; for (const y of [30, 72, 114]) { x.beginPath(); x.moveTo(6, y); x.lineTo(32, y - 24); x.lineTo(58, y); x.stroke(); } }); pt.wrapT = THREE.RepeatWrapping; this.padTex = pt;
    const pm = new THREE.MeshBasicMaterial({ map: pt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, fog: false }), R = {}; for (const p of c.pads) { const P = [], T = []; for (const ds of [-4.5, 0, 4.5]) { roadAt(c, p.s + ds, R); for (const dx of [-2.2, 2.2]) { P.push(R.x + Math.cos(R.a) * (p.x + dx), R.y + 0.07, R.z + Math.sin(R.a) * (p.x + dx)); T.push(dx > 0 ? 1 : 0, (ds + 4.5) / 9); } } add(geoOf(P, null, [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4], T), pm); }
    const chk = canvasTex(256, 32, (x, w, h) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 8, j * 8, 8, 8); } });
    for (const s of [6, c.len]) { roadAt(c, s, R); const g = new THREE.Group(), bm = new THREE.MeshBasicMaterial({ map: chk }); for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 9, 8), lam({ color: '#5a3519' })); p.position.set(sd * 13, 4.5, 0); g.add(p); } const b = new THREE.Mesh(new THREE.BoxGeometry(27, 1.8, 0.5), bm); b.position.y = 8.6; g.add(b); g.position.set(R.x, R.y, R.z); g.rotation.y = -R.a; this.road.add(g); }
  }
  burst(car, n, col, pow) { const p = car.g.position, q = new C3(col); for (let i = 0; i < n; i++) this.sparks.emit(p.x + (Math.random() - 0.5) * 2, p.y + 0.4, p.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * pow + this.vx * 0.7, Math.random() * pow * 0.6, (Math.random() - 0.5) * pow + this.vz * 0.7, 0.3 + Math.random() * 0.4, q); }
  // p wie in Car.pose, dazu drift, level, rush 0–1
  frame(p, car, t, dt, mode) {
    const w = this.w, U = w.U, r = roadAt(this.c, p.s, (this.r ||= {})), pos = car.g.position, dir = r.a + (p.h || 0), v = p.v; this.clock += dt; w.clock += dt; this.vx = Math.sin(dir) * v; this.vz = -Math.cos(dir) * v;
    U.uGuide.value = 0; U.uTime.value = w.clock; U.uT.value = this.clock; this.padTex.offset.y = -this.clock * 1.6;
    // Reifen: Rauch, Funken, Spuren
    const ry = car.g.rotation.y, wheel = sd => [pos.x + Math.cos(ry) * sd * 0.95 + Math.sin(ry) * 1.35, pos.y, pos.z - Math.sin(ry) * sd * 0.95 + Math.cos(ry) * 1.35];
    if (dt && p.drift) for (const sd of [-1, 1]) {
      const q = wheel(sd); if (Math.random() < dt * 40) { const g = 0.75 * U.uAmb.value + 0.1; this.smoke.emit(q[0], q[1] + 0.5, q[2], this.vx * 0.25 + (Math.random() - 0.5) * 3, 1.5, this.vz * 0.25 + (Math.random() - 0.5) * 3, 0.4, new C3(g, g, g)); }
      if (p.level) for (let i = 0; i < 2; i++) if (Math.random() < dt * 75) this.sparks.emit(q[0], q[1] + 0.15, q[2], this.vx * 0.8 + (Math.random() - 0.5) * 9, 2 + Math.random() * 5, this.vz * 0.8 + (Math.random() - 0.5) * 9, 0.4, new C3(SPARK[p.level]));
    }
    if (p.drift) { const now = [wheel(-1), wheel(1)]; if (this.pw && Math.hypot(now[0][0] - this.pw[0][0], now[0][2] - this.pw[0][2]) < 12) { const cx = Math.cos(dir) * 0.14, cz = Math.sin(dir) * 0.14; now.forEach((n, i) => { const o = this.pw[i], k = this.si++ % this.sn; this.sa.set([o[0] - cx, o[1] + 0.05, o[2] - cz, o[0] + cx, o[1] + 0.05, o[2] + cz, n[0] - cx, n[1] + 0.05, n[2] - cz, n[0] + cx, n[1] + 0.05, n[2] + cz], k * 12); }); this.skid.geometry.attributes.position.needsUpdate = true; } this.pw = now; } else this.pw = null;
    this.sparks.tick(dt); this.smoke.tick(dt);

    // Kamera
    const cam = w.cam, port = innerWidth < innerHeight; this.kick *= Math.exp(-dt * 2.5); this.shake *= Math.exp(-dt * 6);
    if (mode === 'idle') { const a = this.clock * 0.16 + 0.6, d = port ? 9.5 : 8; this.cp.set(pos.x + Math.sin(a) * d, pos.y + 2.6, pos.z + Math.cos(a) * d); cam.up.set(0, 1, 0); cam.position.copy(this.cp); cam.lookAt(pos.x, pos.y + (port ? 0.1 : 0.7), pos.z); cam.fov = w.baseFov - 8; }
    else {
      const want = dir * 1 + (p.slip || 0) * 0.3; if (this.fresh) { this.camA = want; this.fresh = false; } this.camA += (want - this.camA) * (1 - Math.exp(-dt * 7));
      const a = this.camA, d = 6.7 - this.kick * 0.5 + clamp(v / 90, 0, 1) * 0.8, sh = this.shake + clamp((v - 55) / 1500, 0, 0.035), j = () => (Math.random() - 0.5) * sh * (dt ? 1 : 0);
      this.cp.set(pos.x - Math.sin(a) * d, pos.y + 3 - r.dy * d, pos.z + Math.cos(a) * d); cam.position.set(this.cp.x + j(), this.cp.y + j(), this.cp.z + j());
      const roll = clamp(-(p.yaw || 0) * 0.055, -0.07, 0.07); cam.up.set(Math.cos(a) * -roll, 1, Math.sin(a) * -roll);
      cam.lookAt(pos.x + Math.sin(a) * 11, pos.y + 1.1 + r.dy * 11, pos.z - Math.cos(a) * 11);
      cam.fov = lerp(cam.fov, w.baseFov - 4 + clamp((v - 25) * 0.42, 0, 27) + this.kick * 9, 1 - Math.exp(-dt * 6));
    }
    cam.updateProjectionMatrix();
    const o = mode === 'idle' ? 0 : clamp((v - 58) / 50, 0, 1); this.streaks.visible = o > 0; if (o) { this.streaks.position.copy(cam.position); this.streaks.rotation.y = -this.camA; this.streaks.material.opacity = o * 0.4; const L = 2 + o * 8; this.kb.forEach((b, i) => { b.z += dt * v / 70; if (b.z > 1) { b.z %= 1; b.a = Math.random() * 6.283; } const x = Math.cos(b.a) * b.r, y = Math.sin(b.a) * b.r, z = -68 + b.z * 72; this.ka.set([x, y, z, x, y, z - L], i * 6); }); this.streaks.geometry.attributes.position.needsUpdate = true; }
    const yaw = mode === 'idle' ? Math.atan2(cam.position.x - pos.x, cam.position.z - pos.z) : -this.camA; U.uYaw.value = yaw; U.uO.value.set(Math.round(cam.position.x / 2) * 2, 0, Math.round(cam.position.z / 2) * 2);
    w.finish(dt, v, 'car');
  }
}
