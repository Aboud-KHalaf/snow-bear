// الزينة: عيون وأنف من الفحم، حصى، أغصان، وشاح محبوك يلتف على السطح الحقيقي، وقبعة
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise3 } from './noise.js';
import { dusted } from './snowMaterial.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const dust = { value: 0.12 };

function rock(r, sx, sy, sz, rough, f = 2.2, seed = 0) {
  const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // وجوه مكسورة كالفحم
    let k = 1 + rough * noise3(v.x * f + seed, v.y * f, v.z * f) + rough * 0.4 * noise3(v.x * f * 2.7, v.y * f * 2.7 + seed, v.z * f * 2.7);
    k = THREE.MathUtils.lerp(k, Math.round(k * 9) / 9, 0.35);
    p.setXYZ(i, v.x * k * r * sx, v.y * k * r * sy, v.z * k * r * sz);
  }
  g.computeVertexNormals(); return g;
}
const coal = dusted(new THREE.MeshStandardMaterial({ color: '#131417', roughness: 0.42, metalness: 0.05 }), { value: 0.05 });
const stone = dusted(new THREE.MeshStandardMaterial({ color: '#3b3a3c', roughness: 0.8 }), { value: 0.05 });
const wood = dusted(new THREE.MeshStandardMaterial({ color: '#4d3626', roughness: 0.95 }), { value: 0.35 });

function knit(base, stripe) {
  const W = 256, H = 256, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const [c, g] = mk(), [b, h] = mk(); h.fillStyle = '#000'; h.fillRect(0, 0, W, H);
  const n = 8, s = W / n;
  g.fillStyle = base; g.fillRect(0, 0, W, H); if (stripe) { g.fillStyle = stripe; g.fillRect(0, 0, s * 2, H); }
  for (let i = 0; i < n; i++) for (let j = -1; j <= n; j++) for (const k of [-1, 1]) {
    const x = i * s + s / 2 + k * s * 0.24, y = j * s + s / 2;
    for (const [q, w] of [[g, 0], [h, 1]]) {
      q.save(); q.translate(x, y); q.rotate(-k * 0.5);
      const gr = q.createRadialGradient(0, 0, 0, 0, 0, s * 0.62);
      if (w) { gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#333'); } else { gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(0,0,0,.5)'); }
      q.fillStyle = gr; q.beginPath(); q.ellipse(0, 0, s * 0.25, s * 0.66, 0, 0, 7); q.fill();
      q.strokeStyle = w ? 'rgba(0,0,0,.35)' : 'rgba(0,0,0,.16)'; q.lineWidth = 1;
      for (let f = -2; f <= 2; f++) { q.beginPath(); q.moveTo(f * 2.4 - 2, -s * 0.5); q.lineTo(f * 2.4 + 2, s * 0.5); q.stroke(); }
      q.restore();
    }
  }
  const T = [c, b].map((k) => { const t = new THREE.CanvasTexture(k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; });
  T[0].colorSpace = THREE.SRGBColorSpace;
  return dusted(new THREE.MeshPhysicalMaterial({ map: T[0], bumpMap: T[1], bumpScale: 2.2, roughness: 0.95, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(base).lerp(new THREE.Color('#fff'), 0.3) }), dust);
}
const redKnit = knit('#a51f26', '#e6ddcc'), hatKnit = knit('#1f3f5c'), cream = new THREE.MeshStandardMaterial({ color: '#e9e1d2', roughness: 1, side: THREE.DoubleSide });

/** شريط بمقطع بيضاوي على طول مسار، outs: اتجاه الخارج عند كل نقطة */
function sweep(pts, outs, hw, ht, closed, vRep) {
  const n = pts.length, m = 14, pos = [], uv = [], idx = [], t = V(), s = V(), p = V(); let len = 0;
  const rows = closed ? n + 1 : n;
  for (let i = 0; i < rows; i++) {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)], b = pts[closed ? (i + 1) % n : Math.min(i + 1, n - 1)], c = pts[i % n], o = outs[i % n];
    if (i) len += c.distanceTo(pts[(i - 1) % n]);
    t.subVectors(b, a).normalize(); s.crossVectors(t, o).normalize();
    const e = closed ? 1 : Math.min(1, 0.55 + 0.45 * Math.min(i, n - 1 - i));
    for (let j = 0; j <= m; j++) {
      const q = j / m * Math.PI * 2, cs = Math.cos(q), sn = Math.sin(q), pw = (x) => Math.sign(x) * Math.abs(x) ** 0.7;
      p.copy(c).addScaledVector(s, pw(cs) * hw * e).addScaledVector(o, pw(sn) * ht * e);
      pos.push(p.x, p.y, p.z); uv.push(len * vRep, j / m * 3);
    }
  }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function buildScarf(vol, hit) {
  const y0 = hit.y; let cx = 0, cz = 0, n = 0;
  for (let x = -1.4; x < 1.4; x += 0.05) for (let z = -1.4; z < 1.4; z += 0.05) if (Math.hypot(x - hit.x, z - hit.z) < 1.1 && vol.sample(x, y0, z) < 0) { cx += x; cz += z; n++; }
  if (n < 6) return null; cx /= n; cz /= n;
  const front = Math.atan2(hit.z - cz, hit.x - cx), K = 72;
  const reach = (a, y, from = 1.1) => { const c = Math.cos(a), s = Math.sin(a); for (let r = from; r > 0.02; r -= 0.008) if (vol.sample(cx + c * r, y, cz + s * r) < 0) return r; return 0; };
  const group = new THREE.Group();
  const loop = (dy, lift, hw) => {
    let R = Array.from({ length: K }, (_, i) => reach(front + i / K * Math.PI * 2, y0 + dy, 0.75));
    if (R.filter((r) => r > 0.03).length < K * 0.6) return false;
    // لا يتبع القماش الكتفين، بل يغوص فيهما قليلاً
    const lim = [...R].sort((a, b) => a - b)[Math.floor(K * 0.3)] * 1.28; R = R.map((r) => Math.min(r, lim));
    for (let q = 0; q < 10; q++) R = R.map((r, i) => Math.max(r * (q < 6 ? 1 : 0), (R[(i + K - 1) % K] + R[(i + 1) % K] + r) / 3));
    const P = [], O = [];
    for (let i = 0; i < K; i++) {
      const a = front + i / K * Math.PI * 2, w = noise3(i * 0.35, dy * 9, 2), o = V(Math.cos(a), 0, Math.sin(a));
      P.push(V(cx + o.x * (R[i] + lift + w * 0.006), y0 + dy - 0.035 * Math.cos(a - front) + w * 0.008, cz + o.z * (R[i] + lift + w * 0.006)));
      O.push(o.clone().setY(0.25).normalize());
    }
    const m = new THREE.Mesh(sweep(P, O, hw, 0.034, true, 10), redKnit); group.add(m); return R[0];
  };
  const r0 = loop(0, 0.018, 0.062); if (!r0 || !loop(0.055, 0.03, 0.05)) return null;
  // طرفان متدليان
  for (const [off, L] of [[-0.14, 0.5], [0.12, 0.36]]) {
    const P = [], O = []; let r = r0 + 0.07;
    const N = 16;
    for (let i = 0; i <= N; i++) {
      const y = y0 - 0.03 - L * i / N, a = front + off * (1 + i / N * 0.5) / Math.max(r, 0.25) * 0.5;
      const w = 0.05 / Math.max(r, 0.2); r = Math.max(Math.max(reach(a - w, y, 0.95), reach(a, y, 0.95), reach(a + w, y, 0.95)) + 0.03, r - 0.012);
      P.push(V(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r)); O.push(V(Math.cos(a), 0.05, Math.sin(a)).normalize());
    }
    group.add(new THREE.Mesh(sweep(P, O, 0.068, 0.017, false, 10), redKnit));
    const e = P[N], o = O[N], s = V(-o.z, 0, o.x), fr = [];
    for (let k = -6; k <= 6; k++) { const f = new THREE.CylinderGeometry(0.0045, 0.003, 0.07, 5); f.rotateZ(noise3(k * 3.1, L, 0) * 0.2); f.translate(e.x + s.x * k * 0.0098, e.y - 0.03, e.z + s.z * k * 0.0098); fr.push(f); }
    group.add(new THREE.Mesh(mergeGeometries(fr), cream));
  }
  group.userData = { kind: 'scarf', anchor: V(cx, y0, cz) };
  const kn = new THREE.Mesh(rock(0.07, 1, 0.95, 0.75, 0.08), redKnit); kn.position.set(cx + Math.cos(front) * (r0 + 0.055), y0 - 0.01, cz + Math.sin(front) * (r0 + 0.055)); kn.lookAt(cx + Math.cos(front) * 9, y0, cz + Math.sin(front) * 9);
  kn.geometry.attributes.uv.array.forEach((v, i, a) => (a[i] = v * 2)); group.add(kn);
  return group;
}

const makers = {
  eye: () => new THREE.Mesh(rock(0.036, 1, 1.06, 0.72, 0.12, 2.2, Math.random() * 30), coal),
  nose: () => new THREE.Mesh(rock(0.068, 1.25, 0.86, 0.72, 0.13, 1.8, Math.random() * 30), coal),
  pebble: () => new THREE.Mesh(rock(0.0135, 1.1, 1, 0.8, 0.2, 2, Math.random() * 30), stone),
  twig: () => {
    const R = Math.random, parts = [], tube = (pts, r) => { const cv = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(cv, 26, r, 7), p = g.attributes.position, q = V(), o = V(); for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 8) / 26; cv.getPointAt(t, o); q.fromBufferAttribute(p, i).lerp(o, t * 0.8); p.setXYZ(i, q.x, q.y, q.z); const k = noise3(p.getX(i) * 60, p.getY(i) * 60, p.getZ(i) * 25) * r * 0.35; p.setXYZ(i, p.getX(i) + k, p.getY(i) + k, p.getZ(i)); } g.computeVertexNormals(); parts.push(g); };
    const b = V(0.03 * (R() - 0.5), 0.05, 0.3), e = V(0.06 * (R() - 0.5), 0.09 + R() * 0.05, 0.6);
    tube([V(0, 0, -0.08), V(0.01, 0.01, 0.12), b, e], 0.0125);
    for (let i = 0; i < 4; i++) { const t = 0.35 + i * 0.16, o = V(0, 0.01, 0.12).lerp(e, t), a = (i % 2 ? 1 : -1); tube([o, o.clone().add(V(a * 0.05, 0.04 + R() * 0.03, 0.06)), o.clone().add(V(a * (0.09 + R() * 0.05), 0.08 + R() * 0.06, 0.13))], 0.0062 - i * 0.0006); }
    return new THREE.Mesh(mergeGeometries(parts), wood);
  },
  hat: () => {
    const g = new THREE.Group(), pf = [[0.200, -0.02], [0.226, -0.012], [0.236, 0.03], [0.232, 0.07], [0.214, 0.084], [0.206, 0.088], [0.205, 0.12], [0.192, 0.18], [0.155, 0.235], [0.09, 0.268], [0.0001, 0.278]];
    const L = new THREE.LatheGeometry(new THREE.SplineCurve(pf.map((p) => new THREE.Vector2(...p))).getPoints(60), 72), uv = L.attributes.uv, p = L.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.035 * noise3(p.getX(i) * 9, p.getY(i) * 9, p.getZ(i) * 9); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 2.2); }
    L.computeVertexNormals(); g.add(new THREE.Mesh(L, hatKnit));
    const pos = [], a = V(), t = V(), u = V();
    for (let i = 0; i < 2600; i++) {
      a.randomDirection(); t.randomDirection().cross(a).normalize().multiplyScalar(0.0032); u.randomDirection().multiplyScalar(0.018);
      const r = 0.062 + Math.random() * 0.014, b = a.clone().multiplyScalar(0.02);
      pos.push(b.x - t.x, b.y - t.y, b.z - t.z, b.x + t.x, b.y + t.y, b.z + t.z, a.x * r + u.x, a.y * r + u.y, a.z * r + u.z);
    }
    const P = new THREE.BufferGeometry(); P.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    P.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => { const k = i - (i % 3); return pos[i] / (Math.hypot(pos[k], pos[k + 1], pos[k + 2]) || 1); }), 3));
    const pom = new THREE.Mesh(P, cream); pom.position.y = 0.315; g.add(pom); return g;
  },
};
const EMBED = { eye: 0.006, nose: 0.012, pebble: 0.002, twig: 0, hat: 0.075 };

export function makeProp(kind) {
  const o = makers[kind](); o.userData = { kind }; shadow(o); return o;
}
export function shadow(o) { o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); }

/** يثبت القطعة على السطح باتجاه العمودي */
export function seat(o, p, n) {
  const k = o.userData.kind, z = V(0, 0, 1);
  o.position.copy(p).addScaledVector(n, -EMBED[k]);
  if (k === 'hat') o.quaternion.setFromUnitVectors(V(0, 1, 0), n.clone().lerp(V(0, 1, 0), 0.5).normalize());
  else { const m = new THREE.Matrix4(), up = Math.abs(n.y) > 0.95 ? V(0, 0, -1) : V(0, 1, 0), x = V().crossVectors(up, n).normalize(); m.makeBasis(x, V().crossVectors(n, x), z.copy(n)); o.quaternion.setFromRotationMatrix(m); }
  o.userData.anchor = p.clone();
}

export function makeLantern() {
  const g = new THREE.Group(), iron = dusted(new THREE.MeshStandardMaterial({ color: '#22242a', roughness: 0.55, metalness: 0.7 }), { value: 0.62 });
  const add = (geo, y, mat = iron, x = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.CylinderGeometry(0.13, 0.145, 0.035, 6), 0.02); add(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 6), 0.33);
  add(new THREE.ConeGeometry(0.155, 0.12, 6), 0.4); add(new THREE.SphereGeometry(0.022, 12, 8), 0.47);
  const ring = add(new THREE.TorusGeometry(0.055, 0.007, 8, 28), 0.53); ring.rotation.y = 0.5;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(new THREE.CylinderGeometry(0.0065, 0.0065, 0.3, 6), 0.18, iron, Math.sin(a) * 0.115, Math.cos(a) * 0.115); }
  add(new THREE.CylinderGeometry(0.035, 0.037, 0.1, 18), 0.085, new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.6, emissive: '#ff9a3c', emissiveIntensity: 0.25 }));
  const flame = add(new THREE.SphereGeometry(0.016, 14, 12).scale(1, 2.3, 1), 0.175, new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.6, 1.5) }));
  shadow(g); const glass = add(new THREE.CylinderGeometry(0.108, 0.108, 0.29, 6, 1, true), 0.18, new THREE.MeshStandardMaterial({ color: '#ffcf8f', transparent: true, opacity: 0.12, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }));
  const light = new THREE.PointLight('#ffa24d', 0, 9, 1.7); light.position.set(0, 0.3, 0); g.add(light);
  return { group: g, light, flame, glass };
}
