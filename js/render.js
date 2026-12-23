// 3D-Welt: Meer, Himmel, Wetter, Schiffe, Hindernisse, Kamera.
import * as THREE from '../lib/three.module.min.js';
import { wave, obsX, rng, sun, WIDTH } from './core.js';

const V3 = THREE.Vector3, C3 = THREE.Color;
const lerp = (a, b, u) => a + (b - a) * u, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const NW = 5;

/* ---------- Geometrie-Helfer: alles in ein Netz mit Eckfarben ---------- */
function merge(parts) {
  const P = [], N = [], C = [];
  for (const [geo, color, m] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m); g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, own = g.attributes.color, c = new C3(color || '#fff');
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i));
      own ? C.push(own.getX(i), own.getY(i), own.getZ(i)) : C.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}
const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));

/* ---------- Langschiff (Bug zeigt nach -z) ---------- */
let shipGeo, sailGeo;
function hullGeometry() {
  const nU = 26, prof = [[0, 0], [0.42, 0.06], [0.75, 0.3], [0.93, 0.6], [1, 1]], P = [], C = [];
  const planks = ['#4a2c17', '#6b4122', '#7d4d29', '#5a3519'].map(c => new C3(c));
  const pt = (u, j, side) => {
    const a = Math.abs(u), w = 1.35 * Math.pow(1 - Math.pow(a, 2.3), 0.8), top = 0.95 + 1.5 * Math.pow(a, 3.4), keel = -0.55 + 1.35 * Math.pow(a, 4);
    return [side * w * prof[j][0], keel + (top - keel) * prof[j][1], u * 4.9];
  };
  for (let i = 0; i < nU; i++) for (let j = 0; j < 4; j++) for (const side of [-1, 1]) {
    const u0 = i / nU * 2 - 1, u1 = (i + 1) / nU * 2 - 1;
    const a = pt(u0, j, side), b = pt(u1, j, side), c = pt(u1, j + 1, side), d = pt(u0, j + 1, side), col = planks[j];
    const tri = side > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
    for (const v of tri) { P.push(...v); C.push(col.r, col.g, col.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}
function buildShipGeo() {
  const wood = '#7d4d29', dark = '#3c2412', gold = '#e0a92e';
  const deck = new THREE.CircleGeometry(1, 24); deck.rotateX(-Math.PI / 2); deck.scale(1.2, 1, 4.2);
  const neck = new THREE.CatmullRomCurve3([new V3(0, 0.7, -4.5), new V3(0, 2, -5.2), new V3(0, 3.1, -5.1), new V3(0, 3.7, -5.4)]);
  const tail = new THREE.CatmullRomCurve3([new V3(0, 0.7, 4.5), new V3(0, 2.1, 5.2), new V3(0, 3.1, 4.9), new V3(0, 3.2, 4.3), new V3(0, 2.7, 4.3)]);
  const parts = [
    [hullGeometry()], [deck, '#a0703f', M(0, 0.35, 0)],
    [new THREE.TubeGeometry(neck, 12, 0.17, 6), wood], [new THREE.TubeGeometry(tail, 14, 0.13, 6), wood],
    [new THREE.BoxGeometry(0.42, 0.42, 0.7), wood, M(0, 3.8, -5.55)], [new THREE.BoxGeometry(0.3, 0.16, 0.75), gold, M(0, 3.78, -6.05, 0.1)], [new THREE.BoxGeometry(0.26, 0.1, 0.6), '#b3261e', M(0, 3.58, -5.98, 0.35)],
    [new THREE.ConeGeometry(0.1, 0.5, 5), gold, M(0.15, 4.2, -5.35, 0.6)], [new THREE.ConeGeometry(0.1, 0.5, 5), gold, M(-0.15, 4.2, -5.35, 0.6)],
    [new THREE.SphereGeometry(0.08, 6, 5), '#fff6c8', M(0.22, 3.92, -5.75)], [new THREE.SphereGeometry(0.08, 6, 5), '#fff6c8', M(-0.22, 3.92, -5.75)],
    [new THREE.CylinderGeometry(0.1, 0.14, 6.4, 7), dark, M(0, 3.4, 0.1)], [new THREE.CylinderGeometry(0.08, 0.08, 5.4, 6), dark, M(0, 6.05, -0.05, 0, 0, Math.PI / 2)],
    [new THREE.SphereGeometry(0.17, 8, 6), gold, M(0, 6.7, 0.1)],
  ];
  const sh = ['#c8372d', '#ecc046', '#2c6aa0', '#efe6d2'];
  for (let i = 0; i < 7; i++) for (const side of [-1, 1]) {
    const z = -2.7 + i * 0.9, a = Math.abs(z / 4.9), x = side * (1.38 * Math.pow(1 - Math.pow(a, 2.3), 0.8) + 0.06), y = 0.95 + 1.5 * Math.pow(a, 3.4);
    parts.push([new THREE.CylinderGeometry(0.4, 0.4, 0.07, 12), sh[(i + (side > 0 ? 1 : 0)) % 4], M(x, y, z, 0, 0, Math.PI / 2)], [new THREE.SphereGeometry(0.12, 6, 5), '#c9ccd0', M(x + side * 0.05, y, z)]);
  }
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) { // Besatzung
    const z = -1.9 + i * 1.25, x = side * 0.55;
    parts.push([new THREE.CylinderGeometry(0.2, 0.27, 0.65, 7), i % 2 ? '#3f5c3a' : '#5b4a78', M(x, 0.8, z)], [new THREE.SphereGeometry(0.2, 8, 6), '#e6b48c', M(x, 1.28, z)], [new THREE.SphereGeometry(0.22, 8, 4, 0, 6.3, 0, 1.5), '#8f979e', M(x, 1.32, z)],
      [new THREE.ConeGeometry(0.06, 0.26, 5), '#f4ecd8', M(x + 0.2, 1.48, z, 0, 0, -0.5)], [new THREE.ConeGeometry(0.06, 0.26, 5), '#f4ecd8', M(x - 0.2, 1.48, z, 0, 0, 0.5)]);
  }
  shipGeo = merge(parts);
  sailGeo = new THREE.PlaneGeometry(5, 4, 10, 8);
  const p = sailGeo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 2.5, y = p.getY(i) / 2; p.setZ(i, -(1 - x * x) * (1 - y * y * 0.8) * 1.15); }
  sailGeo.computeVertexNormals();
}
const sailCache = {};
function sailTexture(color, emblem) {
  const key = color + emblem; if (sailCache[key]) return sailCache[key];
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const light = color === '#f0ece0';
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? (light ? '#c9bfa8' : '#f3ead6') : color; g.fillRect(i * 32, 0, 32, 256); }
  g.fillStyle = '#f3ead6'; g.beginPath(); g.arc(128, 128, 74, 0, 7); g.fill(); g.lineWidth = 9; g.strokeStyle = light ? '#23303b' : color; g.stroke();
  g.font = '92px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#222'; g.fillText(emblem, 128, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (sailCache[key] = t);
}
function nameSprite(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.font = '700 56px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = 'rgba(5,20,30,.75)'; g.strokeText(text, 256, 48); g.fillStyle = '#fff'; g.fillText(text, 256, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(9, 1.7, 1); s.position.y = 8.6; return s;
}

export class Ship {
  constructor(player, ghost, label) {
    if (!shipGeo) buildShipGeo();
    this.g = new THREE.Group(); this.body = new THREE.Group(); this.g.add(this.body);
    const op = ghost ? { transparent: true, opacity: 0.42 } : {};
    this.mats = [new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...op }), new THREE.MeshLambertMaterial({ map: sailTexture(player.color, player.emblem), side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: sailTexture(player.color, player.emblem), emissiveIntensity: 0.22, ...op })];
    this.body.add(new THREE.Mesh(shipGeo, this.mats[0]));
    this.sail = new THREE.Mesh(sailGeo, this.mats[1]); this.sail.position.set(0, 4, 0); this.body.add(this.sail);
    if (label) { this.label = nameSprite(player.name); this.g.add(this.label); }
    this.pitch = 0; this.roll = 0; this.yaw = 0; this.sp = 0; this.tumble = 0;
  }
  // p: { s,x,y,slope,hx,air,press,stun,spin,v,vx,vy? }
  pose(p, dt, t) {
    this.g.position.set(p.x, p.y + 0.25, -p.s);
    const k = 1 - Math.exp(-dt * (p.air ? 5 : 12));
    this.pitch += (Math.atan(clamp(p.slope, -0.9, 0.9)) * 0.95 - this.pitch) * k;
    this.roll += (clamp(-p.vx * 0.022, -0.42, 0.42) + Math.atan(p.hx || 0) * (p.air ? 0 : 0.7) - this.roll) * k;
    this.yaw += (Math.atan2(-p.vx, Math.max(p.v, 8)) * 0.8 - this.yaw) * k;
    this.sp = p.spin || p.stun ? this.sp + dt * (p.spin ? 5 : 3) : this.sp * Math.exp(-dt * 4);
    if (!(p.spin || p.stun) && this.sp > 3.2) this.sp -= 6.283;
    this.body.rotation.set(this.pitch, this.yaw + this.sp, this.roll + (p.stun ? Math.sin(t * 22) * 0.12 : 0), 'YXZ');
    this.sail.scale.set(1, p.press ? 0.86 : 1, p.press ? 0.45 : 1 + Math.sin(t * 5) * 0.06);
  }
}

// Kachelbares Rauschen: R = Wert, G/B = Steigung. Einmal berechnet statt pro Bildpunkt.
function noiseTexture() {
  const N = 512, U = 32, r = rng('rauschen'), H = new Float32Array(N * N), D = new Uint8Array(N * N * 4);
  for (let o = 0, a = 0.5, f = 1; o < 4; o++, a *= 0.5, f *= 2) {
    const L = U * f, g = new Float32Array(L * L).map(() => r()), st = L / N;
    for (let y = 0; y < N; y++) { const Y = y * st, y0 = Y | 0, y1 = (y0 + 1) % L, v = Y - y0, w = v * v * (3 - 2 * v); for (let x = 0; x < N; x++) { const X = x * st, x0 = X | 0, x1 = (x0 + 1) % L, u = X - x0, s = u * u * (3 - 2 * u); H[y * N + x] += a * lerp(lerp(g[y0 * L + x0], g[y0 * L + x1], s), lerp(g[y1 * L + x0], g[y1 * L + x1], s), w); } }
  }
  const px = N / U, at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)], b = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; D[i] = b(H[y * N + x]); D[i + 1] = b((at(x + 2, y) - at(x - 2, y)) * px / 4 / 6 + 0.5); D[i + 2] = b((at(x, y + 2) - at(x, y - 2)) * px / 4 / 6 + 0.5); D[i + 3] = 255; }
  const t = new THREE.DataTexture(D, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ---------- Shader ---------- */
const SKYFN = `
uniform vec3 uZen,uHor,uSunC,uSunD; uniform float uCloud,uNight,uTime,uAur,uFlash;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
uniform sampler2D uN;float fbm(vec2 p){return texture2D(uN,p/32.).r;}
vec3 skyBase(vec3 d){float y=max(d.y,0.);vec3 c=mix(uHor,uZen,pow(smoothstep(0.,.75,y),.6));
 float sd=max(dot(d,uSunD),0.);c+=uSunC*(pow(sd,8.)*.22+pow(sd,90.)*.5)*(1.-uCloud*.75);return c;}
`;
const skyMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: {},
  vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader: `precision highp float;varying vec3 vD;${SKYFN}
  void main(){vec3 d=normalize(vD);vec3 c=skyBase(d);float y=d.y;
   float up=smoothstep(.0,.12,y);
   if(uNight>.01){vec2 q=d.xz/(abs(y)+.35)*70.;float st=h21(floor(q));float tw=.6+.4*sin(uTime*2.+st*90.);
     c+=vec3(.9,.95,1.)*step(.986,st)*smoothstep(.45,.0,length(fract(q)-.5))*tw*uNight*up*(1.-uCloud*.8);
     if(uAur>.01){vec2 p=d.xz/(y+.25);float w=fbm(vec2(p.x*1.4+uTime*.03,p.y*.5));float b=smoothstep(.1,.0,abs(w-.46+.05*sin(p.x*3.+uTime*.25)));
       float ray=.55+.45*vn(vec2(p.x*22.,uTime*.4));c+=mix(vec3(.05,.95,.5),vec3(.5,.15,.9),smoothstep(.15,.7,y))*b*ray*uAur*uNight*smoothstep(.02,.2,y)*(1.-uCloud*.6);}}
   float sd=dot(d,uSunD);c+=uSunC*smoothstep(.9988,.9993,sd)*mix(2.,1.,uNight)*(1.-smoothstep(.5,1.,uCloud));
   vec2 cp=d.xz/(max(y,0.)+.16)*1.25+vec2(uTime*.012,uTime*.02);float n=fbm(cp)+.35*fbm(cp*2.7)-.17;
   float cv=smoothstep(.78-uCloud*.62,1.02-uCloud*.5,n+.12)*smoothstep(0.,.1,y);
   float lit=clamp(fbm(cp+uSunD.xz*.25)-n+.55,0.,1.);
   vec3 dark=mix(uHor*.62,uZen*.45,.4);vec3 cc=mix(dark,uHor*1.1+uSunC*.4,lit*(1.-uCloud*.55));
   c=mix(c,cc,cv*(.55+.4*uCloud));c+=uFlash*vec3(.7,.75,1.)*(.35+cv);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`,
});
const seaMat = () => new THREE.ShaderMaterial({
  uniforms: {},
  vertexShader: `precision highp float;uniform vec4 uW[${NW}];uniform float uP[${NW}],uT;uniform vec3 uO;uniform float uYaw;varying vec3 vP,vN;varying float vCr,vG,vB;
  void main(){float cy=cos(uYaw),sy=sin(uYaw);vec3 p=vec3(position.x*cy+position.z*sy,0.,position.z*cy-position.x*sy)+uO;float s=-p.z,h=0.,dx=0.,ds=0.;
   float fade=1.-smoothstep(260.,620.,-position.z)*.75;
   for(int i=0;i<${NW};i++){float a=uW[i].x*p.x+uW[i].y*s-uW[i].z*uT+uP[i];float A=uW[i].w*fade;h+=sin(a)*A;float c=cos(a)*A;dx+=c*uW[i].x;ds+=c*uW[i].y;}
   vG=0.;for(int i=0;i<4;i++){float a=uW[i].x*p.x+uW[i].y*s-uW[i].z*uT+uP[i];vG+=cos(a)*uW[i].w*uW[i].y;}
   vB=uW[0].x*p.x+uW[0].y*s-uW[0].z*uT+uP[0]-1.5708;p.y=h;vP=p;vN=normalize(vec3(-dx,1.,ds));vCr=h/(uW[0].w*1.25);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader: `precision highp float;varying vec3 vP,vN;varying float vCr,vG,vB;uniform float uBand;uniform vec3 uDeep,uLit,uFogC;uniform float uT,uRough,uFogD,uAmb,uGuide;${SKYFN}
  void main(){vec3 v=cameraPosition-vP;float dist=length(v);v/=dist;
   vec2 q=vP.xz;float det=exp(-dist*.011);
   vec3 nt=texture2D(uN,(q*.55+vec2(uT*.5,uT*.9))/32.).rgb;float n0=nt.r;vec2 ng=(nt.gb-.5)*6.;
   vec3 n=normalize(vN-vec3(ng.x,0.,ng.y)*.2*(.9+uRough*.9)*det);
   float fr=.02+.98*pow(1.-max(dot(n,v),0.),5.);
   vec3 r=reflect(-v,n);r.y=abs(r.y)+.02;vec3 refl=skyBase(normalize(r));refl=mix(refl,uHor*.7,uCloud*.45);
   float crest=clamp(vCr*.5+.5,0.,1.);
   vec3 body=mix(uDeep,uLit,pow(crest,2.2)*.85+.08*n0);
   body+=uLit*pow(max(dot(v,-uSunD)*.5+.5,0.),3.)*crest*.35;
   vec3 c=mix(body,refl,clamp(fr,0.,.85));
   c+=uSunC*pow(max(dot(reflect(-v,n),uSunD),0.),mix(220.,60.,uRough))*1.3*(1.-uCloud*.8);
   float streak=fbm(vec2(q.x*.22,q.y*.8)+vec2(0.,uT*.25));float bub=fbm(q*1.9+uT*.2);
   float rg=1.-abs(fbm(q*.8+vec2(uT*.12,-uT*.1)+n0*.6)*2.1-1.);float lace=smoothstep(.72,.98,rg)*.8+smoothstep(.5,.75,bub)*.35;float mask=smoothstep(.0,.42,crest-.86+(streak-.47)*1.1+uRough*.2);
   float foam=mask*(lace+mask*.25)+smoothstep(.62,.78,streak)*uRough*.3*lace;
   float gd=uGuide*smoothstep(-.03,-.075,vG)*smoothstep(33.,30.,abs(vP.x))*exp(-dist*.006);
   if(uBand>0.){float e=abs(mod(vB+3.14159,6.28318)-3.14159);float rd=uGuide*(1.-smoothstep(uBand*.8,uBand*1.1,e))*smoothstep(33.,30.,abs(vP.x))*exp(-dist*.0035);c=mix(c,vec3(1.,.07,.04)*(.65+.45*uAmb)*(.85+.4*n0),rd*.62);gd=0.;}
   c=mix(c,vec3(1.,.58,.02)*(.6+.45*uAmb)*(.8+.5*n0),gd*.74);
   c=mix(c,vec3(.93,.97,1.)*uAmb,clamp(foam,0.,.9)*(det*.75+.25));
   c+=uFlash*.25;
   c=mix(c,uFogC,1.-exp(-pow(dist*uFogD,1.6)));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`,
});

function seaGeometry() {
  const nx = 90, nz = 230, P = [], I = [];
  const zf = i => { const u = i / nz; return 30 - (u < 0.62 ? u / 0.62 * 175 : 175 + Math.pow((u - 0.62) / 0.38, 2.2) * 900 + (u - 0.62) * 300); };
  const xf = i => { const u = (i / nx) * 2 - 1; return Math.sign(u) * (Math.abs(u) * 60 + Math.pow(Math.abs(u), 4) * 640); };
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) P.push(xf(i) * (1 + j / nz * 0.6), 0, zf(j));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}

/* ---------- Hindernisse ---------- */
function rockGeo(seed, r, top, ice) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, C = [], c = new C3();
  const n = (x, y, z) => Math.sin(x * 3.1 + seed * 40) * Math.cos(z * 3.7 + seed * 17) * 0.17 + Math.sin(y * 5 + x * 4 + seed * 9) * 0.1;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + n(x, y, z) * (ice ? 1.6 : 1.3);
    x *= k; y *= k; z *= k; const nar = y > 0 ? 1 - y * (ice ? 0.25 : 0.42) : 1.1;
    p.setXYZ(i, x * r * 1.05 * nar, y > 0 ? y * top * 1.05 : y * 5, z * r * 1.05 * nar);
  }
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, v = 0.85 + ((i * 7919 + seed * 1000) % 100) / 330;
    c.set(ice ? (y < 0.7 ? '#5fb6d6' : '#e4f3fa') : y < 0.6 ? '#2a3a35' : y > top * 0.72 ? '#cfd0c8' : '#6a6d70').multiplyScalar(v);
    for (let j = 0; j < 3; j++) C.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}
function tentacle(len, r) {
  const n = 12, parts = [], P = [], g = new THREE.CylinderGeometry(0.12 * r, r, len, 8, n, true); g.translate(0, len / 2, 0); return g;
}
const krakenMat = () => {
  const m = new THREE.MeshLambertMaterial({ color: '#a3274f', side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.uT = m.userData.t = { value: 0 };
    s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=vec3(position);float q=position.y/11.;float ph=modelMatrix[3].x*.0+instPh();transformed.x+=sin(uT*1.7+q*4.+ph)*q*q*3.4;transformed.z+=cos(uT*1.3+q*3.+ph)*q*q*2.6;`).replace('void main() {', 'float instPh(){return modelMatrix[0].x*5.+modelMatrix[0].z*3.;}\nvoid main() {');
  };
  return m;
};

export class World {
  constructor(canvas) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75); r.setPixelRatio(this.dpr);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, 0.3, 1800);
    this.scene.fog = new THREE.FogExp2('#88a', 0.004);
    this.sunL = new THREE.DirectionalLight('#fff', 2.4); this.hemi = new THREE.HemisphereLight('#bcd', '#234', 1.6); this.scene.add(this.sunL, this.sunL.target, this.hemi);
    const U = (this.U = {});
    for (const [k, v] of Object.entries({ uZen: new C3(), uHor: new C3(), uSunC: new C3(), uSunD: new V3(0, 1, 0), uCloud: 0.3, uNight: 0, uTime: 0, uAur: 0, uFlash: 0, uDeep: new C3(), uLit: new C3(), uFogC: new C3(), uT: 0, uRough: 0.3, uFogD: 0.004, uAmb: 1, uGuide: 0, uBand: 0, uYaw: 0, uN: noiseTexture(), uO: new V3(), uW: Array.from({ length: NW }, () => new THREE.Vector4()), uP: new Array(NW).fill(0) })) U[k] = { value: v };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 24), skyMat()); this.sky.material.uniforms = U; this.sky.frustumCulled = false; this.sky.renderOrder = 10; this.scene.add(this.sky);
    this.sea = new THREE.Mesh(seaGeometry(), seaMat()); this.sea.material.uniforms = U; this.sea.frustumCulled = false; this.scene.add(this.sea);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.ships = new THREE.Group(); this.scene.add(this.ships);
    this.initSpray(); this.initStreaks(); this.initRain(); this.initWake();
    this.camP = new V3(0, 8, 14); this.camL = new V3(); this.shake = 0; this.clock = 0; this.flashT = 4; this.fps = 60; this.slow = 0;
    addEventListener('resize', () => this.resize()); this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h;
    this.baseFov = w < h ? 68 : 52; this.cam.fov = this.baseFov; this.cam.updateProjectionMatrix();
  }

  /* Wetter und Licht: place für den Sonnenstand, ms = Zeitpunkt */
  setSky(world, ms) {
    const w = world.weather, p = world.place, alt = sun(p.lat, p.lon, ms), U = this.U;
    const day = smooth(-7, 14, alt), gold = smooth(-9, -1, alt) * (1 - smooth(4, 20, alt)), night = 1 - smooth(-12, -3, alt);
    const cloud = clamp((w.cloud ?? 50) / 100, 0, 1), wet = this.wet = rainOf(w.code), storm = clamp(w.wind / 80, 0, 1), grey = clamp(cloud * 0.75 + (wet ? 0.2 : 0), 0, 0.92);
    const mix = (n, d, g) => new C3(n).lerp(new C3(d), day).lerp(new C3(g), gold * (1 - grey * 0.6));
    const zen = mix('#0a1734', '#2f7ec4', '#4a5c9a'), hor = mix('#24426a', '#b3dcee', '#ff9e5e');
    const gz = mix('#0c1522', '#6d7f8d', '#5d5a70'), gh = mix('#1f3042', '#b4c0c6', '#c39a88');
    zen.lerp(gz, grey); hor.lerp(gh, grey); if (storm > 0.6) { zen.multiplyScalar(0.82); hor.multiplyScalar(0.88); }
    U.uZen.value.copy(zen); U.uHor.value.copy(hor); U.uFogC.value.copy(hor);
    const isNight = alt < -4, el = isNight ? 0.42 : clamp(Math.max(alt, 1.5) * 0.0145, 0.03, 0.95), az = Math.sin(ms / 864e5 * 6.283 + p.lon * 0.0174) * 0.45;
    U.uSunD.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    const sc = isNight ? new C3('#9db8e8').multiplyScalar(0.55) : new C3('#fff3d8').lerp(new C3('#ff8a3c'), gold).multiplyScalar(lerp(0.75, 1, day)); U.uSunC.value.copy(sc);
    const trop = smooth(16, 27, w.temp ?? 10), cold = 1 - smooth(-2, 6, w.temp ?? 10);
    const deep = new C3('#0b3a4e').lerp(new C3('#05568a'), trop).lerp(new C3('#123248'), cold), lit = new C3('#2f8c8c').lerp(new C3('#22c4c0'), trop).lerp(new C3('#4d92a8'), cold);
    const lum = lerp(0.36, 1, day) * lerp(1, 0.8, grey); U.uDeep.value.copy(deep).multiplyScalar(lum); U.uLit.value.copy(lit).multiplyScalar(lum);
    U.uCloud.value = cloud; U.uNight.value = night; U.uAur.value = Math.abs(p.lat) > 54 ? 0.75 : 0; U.uRough.value = clamp(0.12 + w.wind / 75, 0, 1); U.uAmb.value = lerp(0.5, 1, day);
    const fogW = w.code === 45 || w.code === 48; this.scene.fog.density = fogW ? 0.0085 : wet ? 0.0045 : 0.0026; U.uFogD.value = this.scene.fog.density; this.scene.fog.color.copy(hor);
    this.sunL.color.copy(isNight ? new C3('#a9c1ee') : new C3('#fff1dc').lerp(new C3('#ffa25c'), gold)); this.sunL.intensity = lerp(1.6, 2.6, day) * (1 - grey * 0.5);
    this.hemi.color.copy(hor).lerp(new C3('#fff'), 0.35); this.hemi.groundColor.copy(U.uLit.value); this.hemi.intensity = lerp(1.9, 2, day);
    this.thunder = w.code >= 95; this.night = night; this.rain.visible = !!wet; this.rainKind = wet; this.wind = w.wind;
    this.rain.material.color.set(wet === 'snow' ? '#ffffff' : '#c4d8e4'); this.rain.material.opacity = wet === 'snow' ? 0.85 : 0.38;
    this.alt = alt;
  }

  setCourse(course, world, opts = {}) {
    this.course = course; this.temp = world.weather.temp ?? 10;
    this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.root.clear(); this.anim = [];
    course.waves.forEach((w, i) => { this.U.uW.value[i].set(w.kx, w.ks, w.w, w.A); this.U.uP.value[i] = w.p; });
    const ice = this.temp < 4, lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    if (!opts.empty) for (const o of course.obs) {
      const g = new THREE.Group(); g.position.set(o.x, 0, -o.s); this.root.add(g);
      if (o.type === 'riff') g.add(new THREE.Mesh(rockGeo(o.look || 0.5, o.r, course.rockTop + 0.4, ice && !o.trap), lam));
      else if (o.type === 'strudel') this.anim.push(this.whirl(g, o));
      else if (o.type === 'fass') this.anim.push(this.barrel(g, o));
      else this.anim.push(this.kraken(g, o));
    }
    this.boosts = opts.empty ? [] : course.boosts.map((b, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.3, 8, 26), new THREE.MeshLambertMaterial({ color: '#ffcf3f', emissive: '#ff9d00', emissiveIntensity: 0.75 })); m.position.set(b.x, 0, -b.s); m.userData = b; this.root.add(m); return m;
    });
    this.buoys(course, opts.empty); this.scenery(course); if (!opts.empty) this.gate(course.len);
  }
  whirl(g, o) {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, a: this.U.uAmb }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float t,a;void main(){float r=length(u);float an=atan(u.y,u.x);float s=.5+.5*sin(an*3.+log(r+.03)*7.+t*5.);float e=smoothstep(1.,.82,r);vec3 c=mix(vec3(.01,.07,.11),vec3(.85,.96,1.),smoothstep(.45,.95,s)*smoothstep(.12,.5,r))*a;gl_FragColor=vec4(c,e*mix(.95,smoothstep(.3,.9,s)*.8+.25,r));\n#include <colorspace_fragment>\n}' });
    const geo = new THREE.PlaneGeometry(o.r * 2.3, o.r * 2.3, 14, 14); geo.rotateX(-Math.PI / 2); const me = new THREE.Mesh(geo, m); me.renderOrder = 2; g.add(me); const P = geo.attributes.position, W = {};
    return (t, at) => { if (Math.abs(o.s - at - 170) > 260) return; m.uniforms.t.value = t; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), d = Math.hypot(x, z) / (o.r * 1.15); wave(this.course.waves, o.x + x, o.s - z, t, W); P.setY(i, W.h + 0.28 + (d < 1 ? (d - 1) * 0.2 : 0)); } P.needsUpdate = true; };
  }
  barrel(g, o) {
    const parts = []; for (const [x, z, r] of [[0, 0, 0.1], [1.5, 0.7, -0.3], [-1.3, 0.9, 0.25]]) parts.push([new THREE.CylinderGeometry(0.75, 0.75, 1.9, 10), '#9c2f1f', M(x, 0.7, z, r, 0, r)], [new THREE.CylinderGeometry(0.8, 0.8, 0.2, 10), '#2a2320', M(x, 1.2, z, r, 0, r)], [new THREE.CylinderGeometry(0.8, 0.8, 0.2, 10), '#2a2320', M(x, 0.3, z, r, 0, r)]);
    const me = new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true })); me.scale.setScalar(1.25); const f = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd35a' })); f.position.y = 2.4; g.add(me, f); const W = {};
    return (t, at) => { if (Math.abs(o.s - at - 170) > 260) return; wave(this.course.waves, o.x, o.s, t, W); g.position.y = W.h; g.rotation.set(Math.atan(W.hs) + Math.sin(t * 2) * 0.1, t * 0.2, 0); f.scale.setScalar(0.7 + Math.abs(Math.sin(t * 9)) * 0.8); f.material.color.setRGB(1, 0.5 + Math.random() * 0.4, 0.2); };
  }
  kraken(g, o) {
    const m = krakenMat(), parts = [];
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283, t = new THREE.Mesh(tentacle(11, 0.95), m); t.position.set(Math.cos(a) * 5.6, -1.5, Math.sin(a) * 5.6); t.rotation.y = a; g.add(t); }
    const head = new THREE.SphereGeometry(3, 18, 14); head.scale(1, 1.25, 1); parts.push([head, '#b52d58', M(0, 1.4, 0)]);
    for (const s of [-1, 1]) parts.push([new THREE.SphereGeometry(0.85, 12, 10), '#fff3b8', M(s * 1.35, 2.3, 2.35)], [new THREE.SphereGeometry(0.42, 10, 8), '#1a0a10', M(s * 1.35, 2.3, 3.05)], [new THREE.BoxGeometry(1.7, 0.35, 0.5), '#7c1a3b', M(s * 1.35, 3.1, 2.75, 0, 0, s * 0.35)]);
    g.add(new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true }))); const W = {};
    return (t, at) => { if (Math.abs(o.s - at - 170) > 260) return; const x = obsX(o, t); wave(this.course.waves, x, o.s, t, W); g.position.set(x, W.h * 0.8 - 0.4, -o.s); if (m.userData.t) m.userData.t.value = t; };
  }
  buoys(course, empty) {
    const n = empty ? 0 : Math.floor(course.len / 40) * 2; const geo = merge([[new THREE.ConeGeometry(0.8, 2.4, 8), '#ffffff', M(0, 1.3, 0)], [new THREE.CylinderGeometry(1, 0.8, 0.6, 8), '#ffffff', M(0, 0, 0)]]);
    const im = (this.bu = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0 }), Math.max(n, 1))); im.count = n; im.frustumCulled = false; this.root.add(im);
    for (let i = 0; i < n; i++) im.setColorAt(i, new C3(i % 2 ? '#23b26b' : '#e53b2e'));
  }
  gate(len) {
    const parts = [], wood = '#5a3519';
    for (const s of [-1, 1]) parts.push([new THREE.CylinderGeometry(0.9, 1.3, 22, 9), wood, M(s * 26, 7, 0)], [new THREE.ConeGeometry(1.5, 3, 9), '#e0a92e', M(s * 26, 19.4, 0)]);
    parts.push([new THREE.BoxGeometry(56, 1.6, 1.2), wood, M(0, 15.5, 0)]);
    for (let i = 0; i < 9; i++) parts.push([new THREE.CylinderGeometry(2, 2, 0.4, 16), ['#c8372d', '#ecc046', '#2c6aa0', '#efe6d2'][i % 4], M(-22 + i * 5.5, 15.5, 0.8, Math.PI / 2)], [new THREE.SphereGeometry(0.55, 8, 6), '#c9ccd0', M(-22 + i * 5.5, 15.5, 1.1)]);
    const m = new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true })); m.position.z = -len; this.root.add(m);
    for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4.4, 7), new THREE.MeshBasicMaterial({ color: '#ff9a2e', fog: false })); f.position.set(s * 26, 22.5, -len); this.root.add(f); this.anim.push(t => f.scale.set(1 + Math.sin(t * 13) * 0.15, 1 + Math.sin(t * 17 + s) * 0.25, 1)); }
  }
  scenery(course) {
    const r = rng(course.seed + 'ufer'), cold = this.temp < 4, warm = this.temp > 20, parts = [];
    for (let s = -60; s < course.len + 700; s += 95 + r() * 130) for (const side of [-1, 1]) {
      if (r() < 0.35) continue;
      const x = side * (105 + r() * 190), z = -(s + r() * 60), h = 9 + r() * (cold ? 55 : warm ? 14 : 24), w = 24 + r() * 42;
      const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, C = [], c = new C3(), sd = r() * 9;
      for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), d = p.getZ(i), k = 1 + 0.28 * Math.sin(a * 4 + sd) * Math.cos(d * 5 + sd) + 0.12 * Math.sin(b * 9 + a * 7); p.setXYZ(i, a * k * w, b > 0 ? b * k * h : b * 6, d * k * w * 1.25); }
      for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3; c.set(y < 3.6 ? (cold ? '#4d5459' : '#d9c48f') : cold ? (y > h * 0.45 ? '#f1f6fa' : '#5d676e') : warm ? '#3f9a4e' : y > h * 0.8 ? '#8f9466' : '#6d8f4e').multiplyScalar(0.88 + ((i * 31) % 17) / 70); for (let j = 0; j < 3; j++) C.push(c.r, c.g, c.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); parts.push([g, null, M(x, -1, z)]);
      if (!cold && r() < 0.55) for (let k = 0; k < 4; k++) { const hx = x + (r() - 0.5) * w * 0.6, hz = z + (r() - 0.5) * w * 0.6; if (warm) parts.push([new THREE.CylinderGeometry(0.35, 0.6, 9, 5), '#8a6a42', M(hx, h * 0.8 + 3, hz, 0.1, 0, 0.12)], [new THREE.ConeGeometry(4, 1.8, 6), '#2f7f3d', M(hx - 0.5, h * 0.8 + 7.6, hz)]); else parts.push([new THREE.BoxGeometry(5, 3.4, 3.6), ['#b83a2c', '#f1ead9', '#e0b23a'][k % 3], M(hx, h * 0.78 + 1.6, hz)], [new THREE.ConeGeometry(3.9, 2.4, 4), '#3b3f45', M(hx, h * 0.78 + 4.4, hz, 0, 0.785, 0)]); }
    }
    this.beams = [];
    for (let s = 260; s < course.len + 300; s += 820) {
      const side = r() < 0.5 ? -1 : 1, x = side * 74, z = -s;
      parts.push([rockGeo(r(), 13, 4.5, false), null, M(x, 0, z)]); for (let i = 0; i < 5; i++) parts.push([new THREE.CylinderGeometry(3 - i * 0.28, 3.28 - i * 0.28, 4.6, 14), i % 2 ? '#f4efe4' : '#c9302a', M(x, 5.5 + i * 4.6, z)]);
      parts.push([new THREE.CylinderGeometry(1.5, 1.5, 2.6, 10), '#ffe9a0', M(x, 29, z)], [new THREE.ConeGeometry(2.3, 2.2, 12), '#c9302a', M(x, 31.4, z)]);
      const bg = new THREE.ConeGeometry(9, 120, 14, 4, true); bg.translate(0, -60, 0); bg.rotateX(Math.PI / 2); { const q = bg.attributes.position, k = []; for (let i = 0; i < q.count; i++) { const f = Math.max(0, 1 - Math.abs(q.getZ(i)) / 119); k.push(f, f, f); } bg.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); }
      const beam = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#ffe6a0', vertexColors: true, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.position.set(x, 29, z); this.root.add(beam); this.beams.push(beam);
    }
    this.root.add(new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  }

  /* ---------- Teilchen ---------- */
  initSpray() {
    const n = (this.sn = 420), g = new THREE.BufferGeometry(); this.sp = new Float32Array(n * 3).fill(-999); this.sv = new Float32Array(n * 3); this.sl = new Float32Array(n); this.si = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.sp, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.spray = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.1, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.85 })); this.spray.frustumCulled = false; this.scene.add(this.spray);
  }
  splash(p, power, n) {
    for (let i = 0; i < n; i++) { const k = this.si++ % this.sn, a = Math.random() * 6.283, q = power * (0.3 + Math.random()); this.sp.set([p.x + Math.cos(a) * 1.6, p.y + 0.4, -p.s + Math.sin(a) * 3 - 1], k * 3); this.sv.set([Math.cos(a) * q * 0.8, q * (0.6 + Math.random() * 0.7), -p.v * 0.75 + Math.sin(a) * q * 0.6], k * 3); this.sl[k] = 0.5 + Math.random() * 0.6; }
  }
  // Fahrtwind-Striche, erst ab höherem Rausch zu sehen
  initStreaks() {
    const n = (this.kn = 70), g = new THREE.BufferGeometry(); this.ka = new Float32Array(n * 6); this.kb = Array.from({ length: n }, () => ({ a: Math.random() * 6.283, r: 7 + Math.random() * 13, z: Math.random() }));
    g.setAttribute('position', new THREE.BufferAttribute(this.ka, 3)); this.streaks = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, opacity: 0, fog: false })); this.streaks.frustumCulled = false; this.streaks.visible = false; this.scene.add(this.streaks);
  }
  updStreaks(rush, v, dt) {
    const o = clamp((rush - 0.8) / 2.2, 0, 1); this.streaks.visible = o > 0; if (!o) return;
    this.streaks.material.opacity = o * 0.42; const cp = this.cam.position, L = 3 + o * 9;
    this.kb.forEach((b, i) => { b.z += dt * v / 80; if (b.z > 1) { b.z %= 1; b.a = Math.random() * 6.283; } const x = cp.x + Math.cos(b.a) * b.r, y = cp.y + Math.sin(b.a) * b.r * 0.9, z = cp.z - 75 + b.z * 80; this.ka.set([x, y, z, x, y, z - L], i * 6); });
    this.streaks.geometry.attributes.position.needsUpdate = true;
  }
  initRain() {
    const n = (this.rn = 420), g = new THREE.BufferGeometry(); this.ra = new Float32Array(n * 6); this.rb = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) this.rb[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(this.ra, 3)); this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ transparent: true, depthWrite: false })); this.rain.frustumCulled = false; this.scene.add(this.rain);
  }
  initWake() {
    const n = (this.wn = 46), g = new THREE.BufferGeometry(); this.wa = new Float32Array(n * 15); this.wc = new Float32Array(n * 20); this.wh = [];
    const I = []; for (let i = 0; i < n - 1; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j; I.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); } g.setIndex(I);
    g.setAttribute('position', new THREE.BufferAttribute(this.wa, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.wc, 4));
    this.wake = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.wake.frustumCulled = false; this.wake.renderOrder = 1; this.scene.add(this.wake);
  }
  updWake(p, t, dt) {
    const H = this.wh; if (H.length && Math.abs(H[0].s - p.s) > 30) H.length = 0;
    if (!H.length || p.s - H[0].s > 1.1) H.unshift({ s: p.s, x: p.x, on: !p.air, n: 0.45 + Math.random() * 0.55 }); if (H.length > this.wn) H.pop();
    const W = {}, amb = this.U.uAmb.value, col = [-1, -0.62, 0, 0.62, 1], al = [0, 0.75, 0.16, 0.75, 0];
    for (let i = 0; i < this.wn; i++) { const q = H[Math.min(i, H.length - 1)], w = 1.1 + i * 0.1, f = q.on && i < H.length ? q.n * (1 - i / this.wn) * Math.min(1, p.v / 18) : 0; for (let j = 0; j < 5; j++) { const x = q.x + col[j] * w, k = i * 5 + j; wave(this.course.waves, x, q.s, t, W); this.wa[k * 3] = x; this.wa[k * 3 + 1] = W.h + 0.16; this.wa[k * 3 + 2] = -q.s + 2; this.wc[k * 4] = this.wc[k * 4 + 1] = this.wc[k * 4 + 2] = amb; this.wc[k * 4 + 3] = f * al[j]; } }
    this.wake.geometry.attributes.position.needsUpdate = true; this.wake.geometry.attributes.color.needsUpdate = true;
  }

  /* ---------- Bild ---------- */
  // f: Schiff, dem die Kamera folgt (Pose), t: Rennzeit, mode: 'chase' | 'idle' | 'side'
  frame(f, t, dt, mode = 'chase') {
    this.clock += dt; const U = this.U; U.uGuide.value = this.guide || 0; U.uBand.value = f.beat ? f.beat.win * f.beat.rate : 0; U.uTime.value = this.clock; U.uT.value = t;
    const W = {}, c = this.course;
    for (const g of this.root.children) if (g.isGroup) { const d = -g.position.z - f.s; g.visible = d > -60 && d < 620; } for (const a of this.anim) a(t, f.s);
    for (const m of this.boosts) { const b = m.userData, d = b.s - f.s; m.visible = d > -20 && d < 420; if (!m.visible) continue; wave(c.waves, b.x, b.s, t, W); m.position.y = W.h + 1.9; m.rotation.y = Math.sin(t * 1.6) * 0.5; m.scale.setScalar(m.userData.gone && m.userData.gone < t ? 0.001 : 1); }
    if (this.bu.count) { const q = new THREE.Matrix4(); for (let i = 0; i < this.bu.count; i++) { const s = (i >> 1) * 40; const x = (i % 2 ? 1 : -1) * (WIDTH + 3.5); wave(c.waves, x, s, t, W); q.makeRotationZ(-W.hx * 1.5 + Math.sin(t * 1.7 + i) * 0.12); q.setPosition(x, W.h + 0.2, -s); this.bu.setMatrixAt(i, q); } this.bu.instanceMatrix.needsUpdate = true; this.bu.material.emissiveIntensity = 0; }
    for (const [i, b] of this.beams.entries()) { b.visible = this.night > 0.15; b.rotation.y = this.clock * 0.8 + i * 2; }

    // Kamera
    const v = f.v || 0; let px, py, pz, lx, ly, lz;
    if (mode === 'idle') { const a = this.clock * 0.07 + 0.55; px = f.x + Math.sin(a) * 17; pz = -f.s + Math.cos(a) * 17; wave(c.waves, px, -pz, t, W); py = Math.max(4.6, W.h + 2.6); lx = f.x; ly = f.y * 0.4 + (innerWidth < innerHeight ? 0.2 : 3); lz = -f.s; }
    else if (mode === 'side') { px = f.x + 17; py = f.y * 0.6 + 6.5; pz = -f.s - 9; lx = f.x; ly = f.y + 2.4; lz = -f.s - 2; }
    else { px = f.x * 0.86; py = f.y * 0.62 + 11.2 + (f.air ? 1.2 : 0); pz = -f.s + 17 + v * 0.07; wave(c.waves, px, -pz, t, W); py = Math.max(py, W.h + 3.2); lx = f.x * 0.9; ly = f.y * 0.6 + 2.6; lz = -f.s - 24; }
    const jump = Math.abs(this.camP.z - pz) > 60 || this.lastMode !== mode; this.lastMode = mode;
    const k = jump ? 1 : 1 - Math.exp(-dt * 7), kz = jump || mode !== 'idle' ? 1 : k;
    this.camP.set(lerp(this.camP.x, px, k), lerp(this.camP.y, py, k), lerp(this.camP.z, pz, kz)); this.camL.set(lerp(this.camL.x, lx, k), lerp(this.camL.y, ly, k), lerp(this.camL.z, lz, kz));
    this.shake *= Math.exp(-dt * 5); const sh = this.shake; this.cam.position.copy(this.camP).add(new V3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, 0)); this.cam.lookAt(this.camL);
    this.kick = (this.kick || 0) * Math.exp(-dt * 3); const fov = this.baseFov + (mode !== 'chase' ? 0 : f.beat ? clamp((v - 24) * 0.68, 0, 30) + this.kick * 6 : clamp((v - 20) * 0.65, 0, 19)); this.cam.fov = lerp(this.cam.fov, fov, 1 - Math.exp(-dt * 4)); this.cam.updateProjectionMatrix();

    U.uO.value.set(Math.round(this.camP.x / 2) * 2, 0, Math.round(this.camP.z / 2) * 2);
    U.uYaw.value = mode === 'chase' ? 0 : Math.atan2(this.camP.x - this.camL.x, this.camP.z - this.camL.z);
    this.sunL.position.copy(this.cam.position).addScaledVector(U.uSunD.value, 100); this.sunL.position.y += 60; this.sunL.position.z += 90; this.sunL.target.position.copy(this.cam.position);
    this.sky.position.copy(this.cam.position);

    for (let i = 0; i < this.sn; i++) { if (this.sl[i] <= 0) { this.sp[i * 3 + 1] = -999; continue; } this.sl[i] -= dt; this.sv[i * 3 + 1] -= 16 * dt; for (let j = 0; j < 3; j++) this.sp[i * 3 + j] += this.sv[i * 3 + j] * dt; } this.spray.geometry.attributes.position.needsUpdate = true; this.spray.material.color.setScalar(U.uAmb.value);
    if (this.rain.visible) {
      const snow = this.rainKind === 'snow', sp = snow ? 7 : 34, L = snow ? 0.18 : 1.5, wx = this.wind * 0.012, B = 44, cp = this.cam.position;
      for (let i = 0; i < this.rn; i++) { const b = this.rb, j = i * 3, fr = (x, m) => ((x % m) + m) % m; const x = cp.x - B / 2 + fr(b[j] * B - cp.x + this.clock * wx * sp + (snow ? Math.sin(this.clock + i) : 0), B), y = cp.y - 14 + fr(b[j + 1] * 28 - cp.y - this.clock * sp, 28), z = cp.z - B + 4 + fr(b[j + 2] * B - cp.z, B); this.ra.set([x, y, z, x + wx * L, y - L, z + (mode === 'chase' ? -v * 0.012 * L : 0)], i * 6); }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    this.flash = Math.max(0, (this.flash || 0) - dt * 3); if (this.thunder && (this.flashT -= dt) < 0) { this.flashT = 3 + Math.random() * 7; this.flash = 1; this.onThunder?.(); } U.uFlash.value = this.flash > 0.4 && this.flash < 0.6 ? 0.1 : this.flash * 0.8;
    this.updStreaks(f.rush || 0, v, dt); this.updWake(f, t, dt);
    this.r.render(this.scene, this.cam);
    // Auflösung senken, wenn das Handy nicht mitkommt
    if (dt > 0) { this.fps = lerp(this.fps, 1 / dt, 0.03); if (!this.locked && this.fps < 42 && document.visibilityState === 'visible') { if (++this.slow > 90) { this.slow = 0; if (this.dropFps && this.fpsAt < this.dropFps * 1.1 && this.fps < this.dropFps * 1.1) { this.dpr = this.dropDpr; this.locked = true; } else if (this.dpr > 0.8) { this.dropFps = this.fps; this.dropDpr = this.dpr; this.fpsAt = 0; this.dpr *= 0.8; } else this.locked = true; this.r.setPixelRatio(this.dpr); this.resize(); } } else this.slow = 0; }
  }
}

export function rainOf(code) {
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain';
  return null;
}
