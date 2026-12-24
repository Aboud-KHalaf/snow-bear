import * as THREE from 'three';
import { noise3 } from './noise.js';

/** فتات ثلج يتطاير وسحابة بودرة خفيفة */
export class Particles {
  constructor(ground, material) {
    this.ground = ground; this.N = 420; this.P = 260; this.i = 0; this.j = 0;
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.4 * noise3(p.getX(i) * 1.7, p.getY(i) * 1.7, p.getZ(i) * 1.7); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    g.setAttribute('normal', p.clone()); g.normalizeNormals();
    this.mesh = new THREE.InstancedMesh(g, material, this.N); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.c = Array.from({ length: this.N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, l: 0 }));
    const b = this.pg = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.P * 3), 3)); b.setAttribute('d', new THREE.BufferAttribute(new Float32Array(this.P * 2), 2));
    this.pv = Array.from({ length: this.P }, () => ({ v: new THREE.Vector3(), l: 0, m: 1, s: 0 }));
    this.u = { uPx: { value: 1 }, uCol: { value: new THREE.Color() } };
    this.puffs = new THREE.Points(b, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec2 d; uniform float uPx; varying float a; void main(){ vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=min(uPx*d.x/-v.z,180.); a=d.y; }',
      fragmentShader: 'uniform vec3 uCol; varying float a; void main(){ float r=length(gl_PointCoord*2.-1.); float m=exp(-r*r*3.2)-.04; if(m*a<.004) discard; gl_FragColor=vec4(uCol,m*a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.puffs.frustumCulled = false; this.puffs.renderOrder = 4; this.m = new THREE.Matrix4();
  }
  burst(p, n = 14, speed = 1, size = 1, normal) {
    const r = () => Math.random() - 0.5;
    for (let k = 0; k < n; k++) {
      const o = this.c[this.i = (this.i + 1) % this.N];
      o.p.copy(p).add(new THREE.Vector3(r(), r(), r()).multiplyScalar(0.12 * size));
      o.v.set(r() * 2, 0.7 + Math.random() * 1.1, r() * 2).multiplyScalar(speed); if (normal) o.v.addScaledVector(normal, speed);
      o.s = (0.004 + Math.random() ** 3 * 0.02) * size; o.l = 2 + Math.random() * 2;
      if (k % 3 === 0) {
        const i = this.j = (this.j + 1) % this.P, q = this.pv[i];
        this.pg.attributes.position.setXYZ(i, o.p.x, o.p.y, o.p.z); q.v.copy(o.v).multiplyScalar(0.3); q.l = q.m = 0.9 + Math.random() * 0.8; q.s = (0.1 + Math.random() * 0.16) * size;
      }
    }
  }
  update(dt, wind, px) {
    const m = this.m;
    for (let i = 0; i < this.N; i++) {
      const o = this.c[i];
      if (o.l > 0) {
        o.l -= dt; o.v.y -= 7.5 * dt; o.p.addScaledVector(o.v, dt);
        const h = this.ground.height(o.p.x, o.p.z) + o.s * 0.3; if (o.p.y < h) { o.p.y = h; o.v.multiplyScalar(0.3); o.v.y = 0; }
      }
      const s = o.s * Math.min(1, Math.max(0, o.l) * 1.5);
      m.makeScale(s, s, s).setPosition(o.p); this.mesh.setMatrixAt(i, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.u.uPx.value = px;
    const P = this.pg.attributes.position, D = this.pg.attributes.d;
    for (let i = 0; i < this.P; i++) {
      const q = this.pv[i]; if (q.l <= 0) { D.setXY(i, 0, 0); continue; }
      q.l -= dt; q.v.multiplyScalar(Math.exp(-2.4 * dt)); q.v.x += wind * dt * 0.4;
      P.setXYZ(i, P.getX(i) + q.v.x * dt, P.getY(i) + (q.v.y - 0.05) * dt, P.getZ(i) + q.v.z * dt);
      const t = q.l / q.m; D.setXY(i, q.s * (2.2 - 1.3 * t), 0.2 * t * Math.min(1, (1 - t) * 8));
    }
    P.needsUpdate = D.needsUpdate = true;
  }
}
