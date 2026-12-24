// أرض ثلجية تتشوه: خنادق الدحرجة، آثار، وامتلاء تدريجي بالثلج المتساقط
import * as THREE from 'three';
import { snowMaterial } from './snowMaterial.js';
import { noise3 } from './noise.js';

export const SIZE = 14, M = 512, GC = SIZE / M;
const { sin, cos, hypot, max, min, abs } = Math;
const ss = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export class Ground {
  constructor() {
    this.d = new Float32Array(M * M);
    this.ao = new Float32Array(M * M);
    this.data = new Uint16Array(M * M * 2);
    this.tex = new THREE.DataTexture(this.data, M, M, THREE.RGFormat, THREE.HalfFloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
    this.balls = Array.from({ length: 9 }, () => new THREE.Vector4());
    this.sun = { value: new THREE.Vector3(1, 1, 1) };
    // شبكة كثيفة في المركز ومتباعدة نحو الأفق
    const n = 440, pos = new Float32Array((n + 1) ** 2 * 3), idx = [];
    const w = (u) => u * (5.4 + 175 * abs(u) ** 6);
    for (let j = 0, p = 0; j <= n; j++) for (let i = 0; i <= n; i++, p += 3) { pos[p] = w(i / n * 2 - 1); pos[p + 2] = w(j / n * 2 - 1); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, snowMaterial('ground', { uMap: { value: this.tex }, uBalls: { value: this.balls }, uSunW: this.sun }));
    this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.row = 0;
  }
  base(x, z) {
    const r = hypot(x, z), n = ss(1.6, 6, r), t = ss(12, 95, r);
    return n * (0.10 * sin(x * 0.55 + 1.3) * cos(z * 0.48) + 0.05 * sin(x * 1.3 + z * 0.9) + 0.03 * sin(z * 2.1 - x * 0.7))
      + t * (9 + 6 * sin(x * 0.045 + 2) * cos(z * 0.05) + 3 * sin(x * 0.09 - z * 0.07));
  }
  delta(x, z) {
    const i = Math.floor((x / SIZE + 0.5) * M), j = Math.floor((z / SIZE + 0.5) * M);
    return i < 0 || j < 0 || i >= M || j >= M ? 0 : this.d[j * M + i];
  }
  height(x, z) { return this.base(x, z) + this.delta(x, z); }
  _put(k) { this.data[k * 2] = THREE.DataUtils.toHalfFloat(this.d[k]); this.data[k * 2 + 1] = THREE.DataUtils.toHalfFloat(this.ao[k]); }
  _each(x, z, r, fn) {
    const c = (v) => (v / SIZE + 0.5) * M - 0.5, i0 = max(2, Math.floor(c(x - r))), i1 = min(M - 3, Math.ceil(c(x + r))), j0 = max(2, Math.floor(c(z - r))), j1 = min(M - 3, Math.ceil(c(z + r)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = (i + 0.5) * GC - SIZE / 2, Z = (j + 0.5) * GC - SIZE / 2, k = j * M + i;
      fn(k, X, Z, hypot(X - x, Z - z)); this._put(k);
    }
    this.tex.needsUpdate = true;
  }
  /** يضغط الثلج تحت الكرة ويرفع حافتي الأثر */
  press(x, z, w, depth) {
    const R = w * 1.7;
    this._each(x, z, R, (k, X, Z, r) => {
      const n = noise3(X * 13, 3, Z * 13), n2 = noise3(X * 34, 7, Z * 34), q = r / (w * (1 + n * 0.12));
      if (q < 1) this.d[k] = min(this.d[k], -depth * (1 - q ** 4) * (1 + n * 0.25 + n2 * 0.18));
      else if (this.d[k] > -0.006) this.d[k] = max(this.d[k], depth * 0.42 * (1 - ss(1, 1.6, q)) * ss(1, 1.12, q) * (1 + n * 0.6 + n2 * 0.5));
    });
  }
  /** ظل التلامس وتكدس الثلج حول قاعدة المجسم */
  contact(vol) {
    this._each(0, 0, vol.half, (k, X, Z) => {
      const a = vol.sample(X, 0.04, Z), b = vol.sample(X, 0.22, Z), c = vol.sample(X, 0.45, Z);
      this.ao[k] = min(0.62, 0.5 * (1 - ss(0, 0.2, a)) + 0.3 * (1 - ss(0, 0.32, b)) + 0.2 * (1 - ss(0, 0.4, c)));
      const w = 1 - ss(0, 0.11, a);
      if (w > 0) this.d[k] = max(this.d[k], w * w * (0.05 + 0.02 * noise3(X * 12, 1, Z * 12)));
    });
  }
  clear() { this.d.fill(0); this.ao.fill(0); for (let k = 0; k < M * M; k++) this._put(k); this.tex.needsUpdate = true; }
  /** الثلج المتساقط يملأ الآثار ببطء */
  refill(rate) {
    const f = Math.exp(-rate);
    for (let n = 0; n < 6; n++) {
      const o = this.row * M;
      for (let k = o; k < o + M; k++) if (this.d[k] < -0.001) { this.d[k] *= f; this._put(k); }
      if (++this.row === M) { this.row = 0; this.tex.needsUpdate = true; }
    }
  }
  raycast(o, d, max = 60) {
    let a = 0;
    for (let t = 0.2; t < max; t += Math.max(0.03, t * 0.02)) {
      if (o.y + d.y * t < this.height(o.x + d.x * t, o.z + d.z * t)) {
        let b = t;
        for (let i = 0; i < 10; i++) { const m = (a + b) / 2; o.y + d.y * m < this.height(o.x + d.x * m, o.z + d.z * m) ? (b = m) : (a = m); }
        return { t: b, p: new THREE.Vector3().copy(d).multiplyScalar(b).add(o), n: new THREE.Vector3(0, 1, 0) };
      }
      a = t;
    }
    return null;
  }
}
