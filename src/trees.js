// أشجار تنوب مغطاة بالثلج: أغصان حقيقية (بطاقات منحنية) على جذع
import * as THREE from 'three';
import { dusted } from './snowMaterial.js';

function rng(s) { return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

function branchTexture() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), R = rng(77); g.lineCap = 'round';
  const needles = (x0, y0, x1, y1, len) => {
    const n = Math.hypot(x1 - x0, y1 - y0) / 1.9, a = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, l = len * (0.6 + R() * 0.6) * (1 - t * 0.45);
      for (const s of [-1, 1]) {
        const b = a + s * (0.55 + R() * 0.5), k = R();
        g.strokeStyle = `rgb(${24 + k * 30},${46 + k * 38},${34 + k * 24})`; g.lineWidth = 2.1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke();
      }
    }
  };
  const twigs = [];
  for (let x = 40; x < W - 60; x += 25) for (const s of [-1, 1]) {
    const L = (H * 0.47) * Math.pow(1 - x / W, 0.62) * (0.68 + R() * 0.36), a = 0.72 + R() * 0.24;
    twigs.push([x, H / 2, x + Math.cos(a) * L, H / 2 + s * Math.sin(a) * L]);
  }
  g.strokeStyle = '#3b2f28'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W - 40, H / 2); g.stroke();
  for (const t of twigs) needles(...t, 21);
  needles(20, H / 2, W - 25, H / 2, 24);
  // ثلج عالق على الأغصان
  for (const [x0, y0, x1, y1] of [...twigs, [60, H / 2, W - 60, H / 2], [60, H / 2, W - 60, H / 2]]) {
    const n = Math.hypot(x1 - x0, y1 - y0) / 7;
    for (let i = 0; i < n; i++) {
      if (R() < 0.36) continue;
      const t = i / n * 0.94, r = (4 + R() * 7) * (1 - t * 0.4), k = 222 + R() * 30;
      g.fillStyle = `rgba(${k - 8},${k - 2},${k + 4},${0.75 + R() * 0.25})`;
      g.beginPath(); g.ellipse(x0 + (x1 - x0) * t + (R() - 0.5) * 7, y0 + (y1 - y0) * t + (R() - 0.5) * 7, r * 1.35, r * 0.8, R() * 3, 0, 7); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function treeGeometry(seed) {
  const R = rng(seed), pos = [], nor = [], uv = [], col = [], idx = [];
  const levels = 30, v = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let l = 0; l < levels; l++) {
    const y = 0.06 + 0.92 * Math.pow(l / (levels - 1), 0.92), L = (0.235 * Math.pow(1 - y, 0.82) + 0.018) * (0.86 + R() * 0.28), nb = Math.round(8 - y * 4);
    for (let b = 0; b < nb; b++) {
      const a = (b + R() * 0.8) / nb * Math.PI * 2 + l * 1.7, len = L * (0.8 + R() * 0.35), W = len * 0.62, droop = 0.5 + R() * 0.35 - y * 0.5, roll = (R() - 0.5) * 0.9;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (const vert of [0, 1]) {
        const base = pos.length / 3;
        for (let i = 0; i <= 3; i++) for (const s of [-1, 1]) {
          const t = i / 3, r = len * t, dy = len * (0.16 * t - droop * t * t);
          const ang = roll + (vert ? 1.35 : 0), sw = s * W * 0.5 * (vert ? 0.6 : 1), sx = Math.cos(ang) * sw, sy = Math.sin(ang) * sw - Math.abs(s) * t * W * 0.08;
          v.set(ca * r - sa * sx, y + dy + sy, sa * r + ca * sx);
          pos.push(v.x, v.y, v.z);
          nn.set(ca, 0.75, sa).normalize(); nor.push(nn.x, nn.y, nn.z);
          uv.push(t, s * 0.5 + 0.5); const k = 0.28 + 0.72 * Math.pow(t, 0.8); col.push(k, k, k);
        }
        for (let i = 0; i < 3; i++) { const p = base + i * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  g.setIndex(idx); return g;
}

export function createForest(ground) {
  const group = new THREE.Group(), R = rng(4242);
  const leaf = new THREE.MeshStandardMaterial({ map: branchTexture(), alphaTest: 0.32, side: THREE.DoubleSide, vertexColors: true, roughness: 0.95 });
  // وجها البطاقة يضاءان بالاتجاه نفسه حتى تبدو كتلة واحدة
  leaf.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); };
  const bark = dusted(new THREE.MeshStandardMaterial({ color: '#3a2e27', roughness: 1 }), { value: 0.3 });
  const spots = [];
  for (let tries = 0; tries < 6000 && spots.length < 150; tries++) {
    const a = R() * Math.PI * 2, r = 11 + Math.pow(R(), 1.25) * 66, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (r < 26 && Math.sin(a * 3 + 1.2) + Math.sin(a * 7) * 0.5 > -0.25) continue;
    if (spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 2.6 + r * 0.02)) continue;
    spots.push([x, z, (4.6 + R() * 6.5) * (r < 18 ? 0.72 : 1), R() * 6.28]);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), trunk = new THREE.CylinderGeometry(0.003, 0.017, 0.97, 8).translate(0, 0.485, 0);
  for (let k = 0; k < 4; k++) {
    const list = spots.filter((_, i) => i % 4 === k), A = new THREE.InstancedMesh(treeGeometry(100 + k * 37), leaf, list.length), B = new THREE.InstancedMesh(trunk, bark, list.length);
    list.forEach(([x, z, h, a], i) => {
      m.compose(new THREE.Vector3(x, ground.base(x, z) - 0.15, z), q.setFromEuler(e.set((R() - 0.5) * 0.05, a, (R() - 0.5) * 0.05)), new THREE.Vector3(h, h, h));
      A.setMatrixAt(i, m); B.setMatrixAt(i, m);
      const c = 0.8 + R() * 0.35; A.setColorAt(i, new THREE.Color(c, c, c));
    });
    A.frustumCulled = B.frustumCulled = false; group.add(A, B);
  }
  return group;
}
