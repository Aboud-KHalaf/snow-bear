// كتلة الثلج: حقل مسافات (SDF) على شبكة، يُحوَّل إلى سطح بخوارزمية Surface Nets
import * as THREE from 'three';
import { lumps } from './noise.js';

const N = 112, S = N + 1, C = 16, NC = N / C;
export const CELL = 0.027;
const FAR = 0.4;
const ORG = new THREE.Vector3(-N * CELL / 2, -0.15, -N * CELL / 2);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

const CORNERS = [];
for (let i = 0; i < 8; i++) CORNERS.push([i & 1, (i >> 1) & 1, (i >> 2) & 1]);
const EDGES = [];
for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) EDGES.push([i, i | b]);

export class SnowVolume {
  constructor(material) {
    this.f = new Float32Array(S * S * S).fill(FAR);
    this.group = new THREE.Group();
    this.chunks = [];
    this.dirty = new Set();
    for (let i = 0; i < NC ** 3; i++) {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), material);
      m.castShadow = m.receiveShadow = true; m.visible = false;
      this.chunks.push(m); this.group.add(m);
    }
    this.half = N * CELL / 2;
    this.top = ORG.y + N * CELL;
    this._vi = new Int32Array((C + 1) ** 3);
  }
  sample(x, y, z) {
    x = (x - ORG.x) / CELL; y = (y - ORG.y) / CELL; z = (z - ORG.z) / CELL;
    if (x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N) return FAR;
    const i = x | 0, j = y | 0, k = z | 0, f = this.f, p = i + S * (j + S * k), q = p + S * S;
    x -= i; y -= j; z -= k;
    const a = f[p] + (f[p + 1] - f[p]) * x, b = f[p + S] + (f[p + S + 1] - f[p + S]) * x;
    const c = f[q] + (f[q + 1] - f[q]) * x, d = f[q + S] + (f[q + S + 1] - f[q + S]) * x;
    const e = a + (b - a) * y, g = c + (d - c) * y;
    return e + (g - e) * z;
  }
  normal(x, y, z, out = new THREE.Vector3(), h = CELL) {
    out.set(this.sample(x + h, y, z) - this.sample(x - h, y, z),
      this.sample(x, y + h, z) - this.sample(x, y - h, z),
      this.sample(x, y, z + h) - this.sample(x, y, z - h));
    return out.lengthSq() < 1e-12 ? out.set(0, 1, 0) : out.normalize();
  }
  /** يمر على كل نقاط الشبكة داخل صندوق ويعلّم الأجزاء المتأثرة */
  _region(c, r, fn, pad = 1) {
    const lo = [], hi = [];
    for (const [a, ax] of [[0, 'x'], [1, 'y'], [2, 'z']]) {
      lo[a] = clamp(Math.floor((c[ax] - r - ORG[ax]) / CELL), 1, N - 1);
      hi[a] = clamp(Math.ceil((c[ax] + r - ORG[ax]) / CELL), 1, N - 1);
    }
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++)
      fn(i + S * (j + S * k), ORG.x + i * CELL, ORG.y + j * CELL, ORG.z + k * CELL);
    const cl = (v) => clamp(Math.floor(v / C), 0, NC - 1);
    for (let k = cl(lo[2] - pad); k <= cl(hi[2] + pad); k++)
      for (let j = cl(lo[1] - pad); j <= cl(hi[1] + pad); j++)
        for (let i = cl(lo[0] - pad); i <= cl(hi[0] + pad); i++) this.dirty.add(i + NC * (j + NC * k));
  }
  /** يدمج مجسماً بيضاوياً من الثلج (أو يحفره عند sub) */
  stamp({ c, r, q, sub = false, k = 0.075 }) {
    const f = this.f, R = Math.max(r.x, r.y, r.z), p = new THREE.Vector3(), iq = (q || new THREE.Quaternion()).clone().invert();
    this._region(c, R + 0.2, (id, x, y, z) => {
      p.set(x - c.x, y - c.y, z - c.z).applyQuaternion(iq);
      const ax = p.x / r.x, ay = p.y / r.y, az = p.z / r.z;
      const k0 = Math.hypot(ax, ay, az), k1 = Math.hypot(ax / r.x, ay / r.y, az / r.z);
      let d = k1 < 1e-6 ? -Math.min(r.x, r.y, r.z) : k0 * (k0 - 1) / k1;
      if (d < 0.3) d += lumps(x, y, z) * Math.min(1, R * 3.5);
      f[id] = clamp(sub ? smax(f[id], -d, 0.04) : smin(f[id], d, k), -FAR, FAR);
    }, 8);
  }
  inflate(c, r, amount) {
    const f = this.f;
    this._region(c, r, (id, x, y, z) => {
      const t = 1 - ((x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2) / (r * r);
      if (t > 0) f[id] = clamp(f[id] - amount * t * t * (1 + 14 * lumps(x * 2, y * 2, z * 2)), -FAR, FAR);
    });
  }
  smooth(c, r, amount) {
    const f = this.f, upd = [];
    this._region(c, r, (id, x, y, z) => {
      const t = 1 - ((x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2) / (r * r);
      if (t <= 0) return;
      const avg = (f[id - 1] + f[id + 1] + f[id - S] + f[id + S] + f[id - S * S] + f[id + S * S]) / 6;
      upd.push(id, f[id] + (avg - f[id]) * Math.min(1, t * 2) * amount);
    });
    for (let i = 0; i < upd.length; i += 2) f[upd[i]] = upd[i + 1];
  }
  touch(c, r) { this._region(c, r, () => {}, 8); }
  /** يزيل القطع التي لم تعد متصلة بالأرض، ويعيد أماكنها */
  dropFloating() {
    const f = this.f, seen = new Uint8Array(f.length), st = [];
    const flood = (cb) => {
      while (st.length) {
        const p = st.pop(); cb && cb(p);
        for (const d of [1, -1, S, -S, S * S, -S * S]) { const q = p + d; if (!seen[q] && f[q] < 0) { seen[q] = 1; st.push(q); } }
      }
    };
    const gy = Math.ceil((0.05 - ORG.y) / CELL);
    for (let k = 1; k < N; k++) for (let j = 1; j <= gy; j++) for (let i = 1; i < N; i++) {
      const p = i + S * (j + S * k); if (f[p] < 0 && !seen[p]) { seen[p] = 1; st.push(p); }
    }
    flood();
    const out = [];
    for (let p = 0; p < f.length; p++) if (f[p] < 0 && !seen[p]) {
      seen[p] = 1; st.push(p); let n = 0; const c = new THREE.Vector3(), cells = [];
      flood((q) => { n++; cells.push(q); c.x += q % S; c.y += Math.floor(q / S) % S; c.z += Math.floor(q / (S * S)); });
      const mine = new Set(cells);
      for (const q of cells) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let e = -2; e <= 2; e++) {
        const w = q + a + S * (b + S * e); if (w >= 0 && w < f.length && (f[w] >= 0 || mine.has(w))) f[w] = Math.max(f[w], 0.08);
      }
      c.multiplyScalar(CELL / n).add(ORG);
      const r = Math.cbrt(n) * CELL * 0.62;
      this.touch(c, r * 2.5 + 0.1);
      out.push({ c, r });
    }
    return out;
  }
  raycast(o, d, max = 30) {
    // تقاطع الشعاع مع الصندوق ثم السير داخله
    let t0 = 0, t1 = max;
    for (const a of ['x', 'y', 'z']) {
      const lo = ORG[a], hi = lo + N * CELL, i = 1 / d[a];
      let p = (lo - o[a]) * i, q = (hi - o[a]) * i; if (p > q) [p, q] = [q, p];
      t0 = Math.max(t0, p); t1 = Math.min(t1, q);
    }
    let prev = t0;
    for (let t = t0; t < t1;) {
      const s = this.sample(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
      if (s < 0) {
        let a = prev, b = t;
        for (let i = 0; i < 9; i++) { const m = (a + b) / 2; this.sample(o.x + d.x * m, o.y + d.y * m, o.z + d.z * m) < 0 ? (b = m) : (a = m); }
        const p = new THREE.Vector3().copy(d).multiplyScalar(b).add(o);
        return { t: b, p, n: this.normal(p.x, p.y, p.z) };
      }
      prev = t; t += clamp(s * 0.6, CELL * 0.5, 0.12);
    }
    return null;
  }
  clear() { this.f.fill(FAR); this.dirtyAll(); }
  dirtyAll() { for (let i = 0; i < this.chunks.length; i++) this.dirty.add(i); }
  get isEmpty() { return !this.chunks.some((c) => c.visible); }
  update() {
    if (!this.dirty.size) return false;
    for (const i of this.dirty) this._mesh(i);
    this.dirty.clear(); return true;
  }
  _mesh(ci) {
    const f = this.f, cx = (ci % NC) * C, cy = (Math.floor(ci / NC) % NC) * C, cz = Math.floor(ci / NC / NC) * C;
    const vi = this._vi.fill(-1), D = C + 1, pos = [], nor = [], ao = [], idx = [], v = new Float64Array(8), n = new THREE.Vector3();
    for (let k = 0; k < D; k++) for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {
      const x = cx + i - 1, y = cy + j - 1, z = cz + k - 1;
      if (x < 0 || y < 0 || z < 0) continue;
      const b = x + S * (y + S * z); let m = 0;
      for (let q = 0; q < 8; q++) { const o = CORNERS[q]; v[q] = f[b + o[0] + S * (o[1] + S * o[2])]; if (v[q] < 0) m |= 1 << q; }
      if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (const [a, e] of EDGES) if ((v[a] < 0) !== (v[e] < 0)) {
        const t = v[a] / (v[a] - v[e]), A = CORNERS[a], B = CORNERS[e];
        sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; cnt++;
      }
      const px = ORG.x + (x + sx / cnt) * CELL, py = ORG.y + (y + sy / cnt) * CELL, pz = ORG.z + (z + sz / cnt) * CELL;
      this.normal(px, py, pz, n, CELL * 0.9);
      let occ = 0;
      for (const [d, w] of [[0.05, 0.3], [0.12, 0.35], [0.24, 0.35]]) {
        const s = Math.min(this.sample(px + n.x * d, py + n.y * d, pz + n.z * d), Math.max(0, py + n.y * d));
        occ += w * clamp((d - s) / d, 0, 1);
      }
      vi[i + D * (j + D * k)] = pos.length / 3;
      pos.push(px, py, pz); nor.push(n.x, n.y, n.z); ao.push(1 - occ);
    }
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
    };
    const V = (i, j, k) => vi[i + D * (j + D * k)];
    if (pos.length) for (let k = 1; k < D; k++) for (let j = 1; j < D; j++) for (let i = 1; i < D; i++) {
      const p = cx + i - 1 + S * (cy + j - 1 + S * (cz + k - 1)), s = f[p] < 0;
      if (s !== f[p + 1] < 0) quad(V(i, j - 1, k - 1), V(i, j, k - 1), V(i, j, k), V(i, j - 1, k), !s);
      if (s !== f[p + S] < 0) quad(V(i - 1, j, k - 1), V(i - 1, j, k), V(i, j, k), V(i, j, k - 1), !s);
      if (s !== f[p + S * S] < 0) quad(V(i - 1, j - 1, k), V(i, j - 1, k), V(i, j, k), V(i - 1, j, k), !s);
    }
    const mesh = this.chunks[ci];
    mesh.geometry.dispose();
    mesh.visible = idx.length > 0;
    if (!mesh.visible) return;
    const g = mesh.geometry = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('ao', new THREE.Float32BufferAttribute(ao, 1));
    g.setIndex(idx);
  }
}
