import * as THREE from 'three';
import { SnowVolume } from './volume.js';
import { snowMaterial, shared } from './snowMaterial.js';
import { Ground } from './ground.js';
import { createSky, MOODS } from './sky.js';
import { createForest } from './trees.js';
import { Snowfall } from './snowfall.js';
import { Particles } from './particles.js';
import { makeProp, buildScarf, seat, makeLantern, dust } from './props.js';
import { Sound } from './audio.js';
import { PARTS, STEPS, FACE } from './bear.js';
import { lumps } from './noise.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, ease = (t) => t * t * (3 - 2 * t);
const num = (n) => Math.round(n).toLocaleString('ar-EG');

// ───── المشهد
const canvas = $('#scene');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('#fail').hidden = false; throw e; }
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 900);
scene.fog = new THREE.FogExp2(0, 0.02);
const sun = new THREE.DirectionalLight(); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4.5, bottom: -4.5, near: 1, far: 34 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.034; sun.shadow.radius = 3.2;
scene.add(sun, sun.target);

const ground = new Ground(), vol = new SnowVolume(snowMaterial('body')), sky = createSky(renderer), flakes = new Snowfall(), bits = new Particles(ground, new THREE.MeshStandardMaterial({ color: '#e6edf6', roughness: 0.9 })), sound = new Sound();
const lantern = makeLantern(); lantern.group.position.set(-1.75, ground.height(-1.75, 1) - 0.03, 1.0); ground.press(-1.75, 1, 0.17, 0.03);
scene.add(sky.mesh, ground.mesh, createForest(ground), vol.group, flakes.mesh, bits.mesh, bits.puffs, lantern.group);

let mood = 'day', lamp = 0;
function setMood(id) {
  mood = id; const m = MOODS[id];
  scene.environment = sky.apply(m); scene.environmentIntensity = m.env;
  sun.color.copy(m.sunC); sun.intensity = m.sunI;
  const d = V(...m.sun).normalize(); sun.position.copy(d).multiplyScalar(16); sun.target.position.set(0, 0.4, 0); ground.sun.value.copy(d);
  scene.fog.color.copy(m.hor); scene.fog.density = m.fog; renderer.toneMappingExposure = m.exp; shared.uSSS.value.copy(m.sss); lamp = m.lamp;
  flakes.u.uCol.value.set('#ffffff').lerp(m.hor, 0.35).multiplyScalar(m.flake); bits.u.uCol.value.copy(flakes.u.uCol.value);
  $$('[data-mood]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mood === id));
  document.body.dataset.mood = id;
}

// ───── الكاميرا
const cam = { az: 0.3, el: 0.1, d: 6.2, taz: 0.3, tel: 0.1, td: 5.7, at: V(0, 0.92, 0) };
function updateCamera(dt) {
  const k = 1 - Math.exp(-dt * 9); cam.az += (cam.taz - cam.az) * k; cam.el += (cam.tel - cam.el) * k; cam.d += (cam.td - cam.d) * k;
  const d = cam.d * Math.max(1, 0.98 / camera.aspect), c = Math.cos(cam.el);
  camera.position.set(Math.sin(cam.az) * c * d, cam.at.y + Math.sin(cam.el) * d, Math.cos(cam.az) * c * d);
  camera.position.y = Math.max(camera.position.y, ground.height(camera.position.x, camera.position.z) + 0.3);
  camera.lookAt(cam.at); camera.updateMatrixWorld();
}
let dpr = Math.min(devicePixelRatio || 1, 2), pxScale = 1;
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix(); pxScale = h * dpr / (2 * Math.tan(camera.fov * Math.PI / 360));
}
addEventListener('resize', resize);

// ───── الحالة
let tool = 'hand', brush = 0.15, guide = true, busy = false, action = null, hover = null;
const balls = [], props = [], built = new Set(), undo = [], falling = [], tweens = [];
const tween = (dur, fn) => new Promise((res) => tweens.push({ t: 0, dur, fn, res }));

const ballGeo = (() => {
  const g = new THREE.SphereGeometry(1, 72, 52), p = g.attributes.position, n = g.attributes.normal, v = V(), h = 0.01;
  const f = (x, y, z) => lumps(x * 0.42 + 3, y * 0.42, z * 0.42) * 2.4 + lumps(x + 8, y, z) * 0.8;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const a = f(v.x, v.y, v.z);
    const q = V(f(v.x + h, v.y, v.z) - a, f(v.x, v.y + h, v.z) - a, f(v.x, v.y, v.z + h) - a).divideScalar(h); q.addScaledVector(v, -q.dot(v));
    p.setXYZ(i, v.x * (1 + a), v.y * (1 + a), v.z * (1 + a)); q.multiplyScalar(-1).add(v).normalize(); n.setXYZ(i, q.x, q.y, q.z);
  }
  return g;
})();
function addBall(p, r) {
  const m = new THREE.Mesh(ballGeo, snowMaterial('ball')); m.castShadow = m.receiveShadow = true; m.position.copy(p);
  const b = { m, r }; m.quaternion.random(); setR(b, r); balls.push(b); scene.add(m); return b;
}
function setR(b, r) { b.r = r; b.m.scale.setScalar(r); b.m.material.userData.uniforms.uScale.value = r; }
function dropBall(b) { const i = balls.indexOf(b); if (i >= 0) balls.splice(i, 1); scene.remove(b.m); b.m.material.dispose(); }

function snapshot() {
  undo.push({ f: vol.isEmpty ? null : vol.f.slice(), built: [...built], balls: balls.map((b) => ({ p: b.m.position.clone(), r: b.r })), props: props.map((o) => ({ o, p: o.position.clone(), q: o.quaternion.clone(), a: o.userData.anchor?.clone() })) });
  if (undo.length > 14) undo.shift(); $('#undo').disabled = false;
}
function restore() {
  const s = undo.pop(); if (!s || busy) return;
  if (s.f) { vol.f.set(s.f); vol.dirtyAll(); } else vol.clear();
  built.clear(); s.built.forEach((x) => built.add(x));
  [...balls].forEach(dropBall); s.balls.forEach((b) => addBall(b.p, b.r));
  props.forEach((o) => scene.remove(o)); props.length = falling.length = 0;
  s.props.forEach((x) => { x.o.position.copy(x.p); x.o.quaternion.copy(x.q); x.o.userData.anchor = x.a; props.push(x.o); scene.add(x.o); });
  vol.update(); ground.ao.fill(0); ground.contact(vol); refresh(); $('#undo').disabled = !undo.length;
}

// ───── دليل الأجزاء الشفاف
const ghosts = PARTS.map((p) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: 0 }, c: { value: new THREE.Color('#5cb4ff') } },
    vertexShader: 'varying vec3 n,v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying vec3 n,v; uniform float a; uniform vec3 c; void main(){ float f=pow(1.-abs(dot(n,v)),2.2); gl_FragColor=vec4(c,a*(.07+.8*f)); }' }));
  m.position.copy(p.c); m.scale.copy(p.r); m.quaternion.copy(p.q); m.visible = false; m.renderOrder = 3; scene.add(m); return m;
});
const step = () => STEPS.find((s) => (s.id === 'face' ? !faceDone() : PARTS.some((p) => p.step === s.id && !built.has(p.id))));
const faceDone = () => props.filter((o) => o.userData.kind === 'eye').length >= 2 && props.some((o) => o.userData.kind === 'nose');
const openParts = () => { const s = guide && step(); return s ? PARTS.filter((p) => p.step === s.id && !built.has(p.id)) : []; };
let doneShown = false;
function refresh() {
  const s = step(), open = openParts();
  PARTS.forEach((p, i) => (ghosts[i].visible = open.includes(p)));
  $$('#steps li').forEach((li, i) => { const st = STEPS[i], d = st.id === 'face' ? faceDone() : PARTS.every((p) => p.step !== st.id || built.has(p.id)); li.className = d ? 'done' : st === s ? 'now' : ''; li.toggleAttribute('aria-current', st === s); });
  $('#guide h2').textContent = s ? s.t : 'اكتمل الدب'; $('#guide p').textContent = s ? s.h : 'زيّنه بوشاح وقبعة، أو انحت تفاصيله كما تحب، ثم التقط له صورة.';
  if (!s && !doneShown) { doneShown = true; for (let i = 0; i < 6; i++) bits.burst(V(Math.sin(i) * 0.6, 1.9, Math.cos(i) * 0.6), 12, 1.1, 1.3); }
  $('#guide').hidden = !guide; $('#guideBtn').setAttribute('aria-pressed', guide);
}

// ───── الالتقاط
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), mouse = { x: 0, y: 0 };
function aim(x, y) { mouse.x = x; mouse.y = y; ptr.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(ptr, camera); return ray.ray; }
const inside = (p) => Math.abs(p.x) < 1.3 && Math.abs(p.z) < 1.3;
function surface(r) { const a = vol.raycast(r.origin, r.direction), b = ground.raycast(r.origin, r.direction); if (a && (!b || a.t < b.t)) return { ...a, k: 'snow' }; return b && { ...b, k: 'ground' }; }
function pick(r) {
  let best = surface(r);
  for (const b of balls) { const h = r.intersectSphere(new THREE.Sphere(b.m.position, Math.max(b.r, 0.09)), V()); if (h) { const t = h.distanceTo(r.origin); if (!best || t < best.t) best = { k: 'ball', b, t, p: h }; } }
  const h = props.length && ray.intersectObjects(props, true)[0];
  if (h && (!best || h.distance < best.t + 0.02)) { let o = h.object; while (!props.includes(o)) o = o.parent; best = { k: 'prop', o, t: h.distance, p: h.point }; }
  return best;
}
const toScreen = (p) => { const v = p.clone().project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; };

const chip = $('#chip');
function say(p, text, good) { const s = toScreen(p); chip.hidden = false; chip.textContent = text; chip.classList.toggle('good', !!good); chip.style.transform = `translate(${clamp(s.x, 90, innerWidth - 90)}px, ${clamp(s.y, 60, innerHeight - 60)}px) translate(-50%, -100%)`; }
let toastT; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3200); }

// ───── الدحرجة
function roll(b, tx, tz, dt, k = 0.05, maxV = 3.2) {
  const p = b.m.position; let dx = tx - p.x, dz = tz - p.z; const D = Math.hypot(dx, dz);
  if (D < 0.004) return 0;
  const sp = Math.min(D * 7, maxV / (1 + b.r * 0.9)), ds = Math.min(D, sp * dt); dx /= D; dz /= D;
  p.x = clamp(p.x + dx * ds, -5.8, 5.8); p.z = clamp(p.z + dz * ds, -5.8, 5.8);
  // لا تخترق المجسم أو الفانوس
  const y = Math.max(p.y, 0.1), s = vol.sample(p.x, y, p.z);
  if (s < b.r * 0.92) { const n = vol.normal(p.x, y, p.z); n.y = 0; if (n.lengthSq() > 0.01) p.addScaledVector(n.normalize(), Math.min(0.08, b.r * 0.92 - s)); }
  const L = lantern.group.position, l = Math.hypot(p.x - L.x, p.z - L.z), m = b.r * 0.9 + 0.15; if (l < m) { p.x = L.x + (p.x - L.x) / l * m; p.z = L.z + (p.z - L.z) / l * m; }
  b.m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V(dz, 0, -dx), ds / b.r));
  const need = guide && !busy && openParts()[0]?.need, cap = need ? Math.max(b.r, need * 1.18) : 0.62;
  setR(b, Math.min(cap, Math.sqrt(b.r * b.r + k * ds)));
  const depth = 0.028 + b.r * 0.075; ground.press(p.x, p.z, b.r * 0.6 + 0.02, depth);
  p.y = ground.base(p.x, p.z) - depth + b.r * 0.985;
  if (Math.random() < ds * 26) bits.burst(V(p.x - dx * b.r * 0.4, p.y - b.r * 0.8, p.z - dz * b.r * 0.4), 2, 0.4 + sp * 0.12, 0.6 + b.r);
  sound.crunch(sp, b.r); return sp;
}
const sizeText = (b) => { const o = openParts()[0]; const ok = o && b.r >= o.need * 0.97; return [`${num(b.r * 200)} سم` + (o ? (ok ? ` · تكفي لـ${STEPS.find((s) => s.id === o.step).t.replace(/^ال/, 'ل')}` : ' · تابع الدحرجة') : ''), ok]; };

// ───── الحمل والرصّ
function carryTarget(b, r) {
  let near = null, bd = 1e9;
  for (const p of openParts()) { const s = toScreen(p.c), e = toScreen(p.c.clone().setY(p.c.y + p.r.y)), d = Math.hypot(s.x - mouse.x, s.y - mouse.y); if (d < Math.max(56, Math.abs(s.y - e.y) * 1.15) && d < bd) { bd = d; near = p; } }
  if (near) { if (b.r >= near.need * 0.8) return { part: near, pos: near.c, ok: true }; return { pos: r.at(near.c.distanceTo(r.origin) - near.r.z - b.r, V()), small: true }; }
  const h = surface(r);
  if (h && h.k === 'snow') { const pos = h.p.clone().addScaledVector(h.n, b.r * 0.68); if (pos.y + b.r < vol.top - 0.05 && Math.max(Math.abs(pos.x), Math.abs(pos.z)) + b.r < vol.half) return { pos, ok: true, free: true }; }
  if (h && h.k === 'ground' && Math.hypot(h.p.x, h.p.z) < 5.8) { const pos = h.p.clone(); pos.y += b.r * 0.9; return { pos, ok: inside(h.p) && !guide && Math.max(Math.abs(pos.x), Math.abs(pos.z)) + b.r < vol.half, free: true, ground: true }; }
  return { pos: r.at(cam.d * 0.9, V()) };
}
async function pack(b, tg) {
  const part = tg.part, p0 = b.m.position.clone(), q0 = b.m.quaternion.clone(), s0 = b.m.scale.clone(), s1 = part ? part.r.clone() : V(1, 1, 1).multiplyScalar(b.r), q1 = part ? part.q : q0;
  await tween(part ? 0.42 : 0.16, (t) => { const e = ease(t); b.m.position.lerpVectors(p0, tg.pos, e); b.m.quaternion.slerpQuaternions(q0, q1, e); b.m.scale.lerpVectors(s0, s1, e); });
  if (part) { vol.stamp(part); part.extra?.forEach((x) => vol.stamp({ k: 0.13, ...x })); built.add(part.id); } else vol.stamp({ c: tg.pos, r: s1, q: q1 });
  dropBall(b); vol.update(); ground.contact(vol); sound.pack(b.r);
  const R = Math.max(s1.x, s1.y, s1.z);
  for (let i = 0; i < 9; i++) { const d = V().randomDirection(), o = tg.pos.clone().add(d.clone().multiply(s1)); if (Math.abs(vol.sample(o.x, o.y, o.z)) < 0.08) bits.burst(o, 7, 0.55, 0.5 + R, d.multiplyScalar(0.5)); }
  refresh();
}

function settle(box) {
  for (const { c, r } of vol.dropFloating()) { bits.burst(c, 40, 0.5, 1 + r * 3); sound.pack(r); }
  for (const o of [...props]) if (o.userData.anchor && vol.sample(o.userData.anchor.x, o.userData.anchor.y, o.userData.anchor.z) > 0.045) letFall(o);
  if (box && !box.isEmpty()) vol.touch(box.getCenter(V()), box.getSize(V()).length() / 2 + brush + 0.1);
  vol.update(); ground.ao.fill(0); ground.contact(vol); refresh();
}
function letFall(o) { o.userData.anchor = null; if (o.userData.kind === 'scarf') { props.splice(props.indexOf(o), 1); scene.remove(o); toast('انزلق الوشاح لأن الثلج تحته أزيل'); } else falling.push({ o, v: 0 }); }

function placeProp(kind, h) {
  if (kind === 'scarf') {
    const g = buildScarf(vol, h.p); if (!g) { toast('الوشاح يحتاج عنقاً يلتف حوله. جرّب بين الرأس والجسم.'); return null; }
    snapshot(); g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    props.filter((o) => o.userData.kind === 'scarf').forEach((o) => { props.splice(props.indexOf(o), 1); scene.remove(o); });
    props.push(g); scene.add(g); sound.tick(); refresh(); return g;
  }
  snapshot(); const o = makeProp(kind); seat(o, h.p, h.n); props.push(o); scene.add(o); sound.tick(); bits.burst(h.p, 4, 0.3, 0.3, h.n.clone().multiplyScalar(0.5)); refresh(); return o;
}

// ───── الإدخال
const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 64), new THREE.MeshBasicMaterial({ color: '#2f8fe0', transparent: true, opacity: 0.75, depthTest: false })); ring.renderOrder = 9; ring.visible = false; scene.add(ring);
let preview = null; const pointers = new Map(); let pinch = 0;
const PROPS = ['eye', 'nose', 'pebble', 'twig', 'scarf', 'hat'], BRUSH = ['add', 'carve', 'smooth'];
const HINT = { hand: 'اسحب على الثلج للدحرجة، وعلى السماء لتدوير المشهد', add: 'اضغط واسحب لإضافة ثلج', carve: 'اضغط واسحب للنحت', smooth: 'مرّر يدك لتنعيم السطح', scarf: 'اضغط على العنق ليلتف الوشاح حوله' };
function setTool(t) {
  tool = t; $$('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tool === t)); $('#size').hidden = !BRUSH.includes(t); ring.visible = false;
  if (preview) { scene.remove(preview); preview = null; }
  if (PROPS.includes(t) && t !== 'scarf') { preview = makeProp(t); preview.visible = false; scene.add(preview); }
  $('#hint').textContent = HINT[t] || 'اضغط على الدب لتثبيت القطعة. لتحريكها لاحقاً اختر اليد واسحبها.';
}
function down(e) {
  if (e.target !== canvas) return; sound.start(); canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { finish(true); action = { t: 'orbit' }; pinch = dist2(); return; }
  if (pointers.size > 2) return;
  if (busy || e.button === 2 || e.button === 1 || e.shiftKey) { action = { t: 'orbit' }; return; }
  const r = aim(e.clientX, e.clientY);
  if (tool === 'hand') {
    const h = pick(r);
    if (h?.k === 'ball') { snapshot(); action = { t: 'carry', b: h.b }; canvas.style.cursor = 'grabbing'; }
    else if (h?.k === 'prop' && h.o.userData.kind !== 'scarf') { snapshot(); action = { t: 'prop', o: h.o }; const i = falling.findIndex((f) => f.o === h.o); if (i >= 0) falling.splice(i, 1); }
    else if (h?.k === 'ground' && Math.hypot(h.p.x, h.p.z) < 5.7) action = { t: 'roll', b: null, s: h.p, to: h.p.clone() };
    else action = { t: 'orbit' };
  } else if (BRUSH.includes(tool)) {
    const h = surface(r); if (h && (h.k === 'snow' || (tool === 'add' && inside(h.p)))) { snapshot(); action = { t: 'brush', last: null, box: new THREE.Box3() }; } else action = { t: 'orbit' };
  } else action = { t: 'place', x: e.clientX, y: e.clientY, moved: false };
}
const dist2 = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
function orbit(dx, dy) { cam.taz -= dx * 0.0055; cam.tel = clamp(cam.tel + dy * 0.0045, -0.09, 1.25); }
function move(e) {
  const p = pointers.get(e.pointerId);
  if (!p) { if (e.target === canvas) hover = { x: e.clientX, y: e.clientY }; else hover = null; return; }
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 2) { orbit(dx / 2, dy / 2); const d = dist2(); cam.td = clamp(cam.td * pinch / d, 2, 12); pinch = d; return; }
  if (!action) return; hover = { x: e.clientX, y: e.clientY };
  if (action.t === 'orbit') orbit(dx, dy);
  else if (action.t === 'place' && Math.hypot(e.clientX - action.x, e.clientY - action.y) > 9) action = { t: 'orbit' };
  else aim(e.clientX, e.clientY);
}
function up(e) { const had = pointers.delete(e.pointerId); if (had && !pointers.size) finish(e.type === 'pointercancel'); if (e.pointerType === 'touch') hover = null; }
function finish(cancel) {
  const a = action; action = null; chip.hidden = true; canvas.style.cursor = ''; if (!a) return;
  if (a.t === 'roll' && a.b && a.b.r < 0.062) dropBall(a.b);
  if (a.t === 'carry') {
    const g = a.tg; a.b.m.material.userData.held = false;
    if (g?.ok && !cancel) { pack(a.b, g); return; }
    if (g?.small) toast('هذه الكرة أصغر من المطلوب. أنزلها ودحرج كرة أكبر.');
    const p = a.b.m.position; if (Math.hypot(p.x, p.z) > 5.6 || vol.sample(p.x, 0.15, p.z) < a.b.r) { const an = cam.az + 0.5; p.x = Math.sin(an) * 2; p.z = Math.cos(an) * 2; }
    a.b.fall = 0;
  }
  if (a.t === 'prop') { if (a.on) sound.tick(); else letFall(a.o); refresh(); }
  if (a.t === 'brush') settle(a.box);
  if (a.t === 'place' && !cancel) { const h = surface(aim(a.x, a.y)); if (h?.k === 'snow') placeProp(tool, h); else toast(vol.isEmpty ? 'ابنِ الجسم أولاً، ثم أضف الزينة' : 'اضغط على الدب نفسه لتثبيت القطعة'); }
}
canvas.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.td = clamp(cam.td * Math.exp(e.deltaY * 0.001), 2, 12); }, { passive: false });

function act(dt) {
  const a = action; ring.visible = false; if (preview) preview.visible = false;
  if (a?.t === 'roll') {
    const h = ground.raycast(ray.ray.origin, ray.ray.direction); if (h && Math.hypot(h.p.x, h.p.z) < 7) a.to.copy(h.p);
    if (!a.b && a.to.distanceTo(a.s) > 0.03) { snapshot(); if (balls.length > 7) dropBall(balls[0]); a.b = addBall(a.s.clone().setY(a.s.y + 0.05), 0.05); }
    if (a.b) { roll(a.b, a.to.x, a.to.z, dt); const [t, ok] = sizeText(a.b); say(a.b.m.position.clone().setY(a.b.m.position.y + a.b.r + 0.12), t, ok); }
  } else if (a?.t === 'carry') {
    a.tg = carryTarget(a.b, ray.ray); a.b.m.position.lerp(a.tg.pos, 1 - Math.exp(-dt * 14));
    say(a.b.m.position.clone().setY(a.b.m.position.y + a.b.r + 0.14), a.tg.part ? 'اترك لترصّها هنا' : a.tg.small ? 'صغيرة على هذا الجزء' : a.tg.ok ? 'اترك لتلصقها' : !guide && a.tg.ground ? 'قرّبها من وسط الساحة لتلصقها' : sizeText(a.b)[0], a.tg.ok);
  } else if (a?.t === 'prop') {
    const h = surface(ray.ray); a.on = h?.k === 'snow'; if (a.on) seat(a.o, h.p, h.n); else if (h) { a.o.position.copy(h.p); a.o.position.y += 0.06; }
  } else if (a?.t === 'brush') {
    const h = surface(ray.ray);
    if (h?.k === 'snow') {
      a.box.expandByPoint(h.p);
      if (tool === 'add') vol.inflate(h.p, brush, dt * 0.2); else if (tool === 'carve') vol.inflate(h.p, brush, -dt * 0.3); else for (let i = 0; i < 2; i++) vol.smooth(h.p, brush * 1.15, 0.75);
      if (tool === 'carve' && Math.random() < 0.35) bits.burst(h.p, 4, 0.5, 0.35 + brush, h.n.clone().multiplyScalar(0.7)); else if (tool === 'add' && Math.random() < 0.12) bits.burst(h.p, 2, 0.25, 0.4);
      sound.crunch(tool === 'smooth' ? 0.35 : 0.9, brush);
    } else if (h && tool === 'add' && inside(h.p) && (!a.last || a.last.distanceTo(h.p) > brush * 0.5)) { a.last = h.p.clone(); a.box.expandByPoint(h.p); vol.stamp({ c: h.p.clone(), r: V(brush * 0.7, brush * 0.6, brush * 0.7) }); sound.crunch(1, 0.2); }
  }
  if (hover && !busy && (!a || a.t === 'brush') && tool !== 'hand') {
    const h = surface(a ? ray.ray : aim(hover.x, hover.y));
    if (h && BRUSH.includes(tool)) { ring.visible = true; ring.position.copy(h.p).addScaledVector(h.n, 0.01); ring.quaternion.setFromUnitVectors(V(0, 0, 1), h.n); ring.scale.setScalar(brush); }
    else if (h?.k === 'snow' && preview) { preview.visible = true; seat(preview, h.p, h.n); }
  } else if (hover && !a && tool === 'hand' && !busy) { const h = pick(aim(hover.x, hover.y)); canvas.style.cursor = h?.k === 'ball' || h?.k === 'prop' ? 'grab' : h?.k === 'ground' && Math.hypot(h.p.x, h.p.z) < 5.7 ? 'pointer' : ''; }
}

// ───── البناء التلقائي
async function autoBuild(speed = 1) {
  if (busy) return; if (!step()) { toast('الدب مكتمل. ابدأ من جديد لتبني غيره.'); return; }
  finish(true); setTool('hand'); snapshot(); busy = true; document.body.classList.add('busy'); const T = (s) => s / speed;
  try {
    let n = 0;
    for (const p of PARTS) {
      if (built.has(p.id)) continue;
      const side = Math.sign(p.c.x) || (n % 2 ? 1 : -1), z = 1.55 + (n % 3) * 0.42, x0 = side * (2.5 + (n % 2) * 0.3), x1 = side * (p.id === 'body' ? -1.6 : 0.75); n++;
      const b = addBall(V(x0, ground.height(x0, z), z), 0.05), len = Math.abs(x1 - x0), k = (p.need * p.need * 1.05) / len, dur = T(0.55 + p.need * 2.2); let last = 0;
      await tween(dur, (t) => { const e = ease(t), dt = (e - last) * dur; last = e; const X = x0 + (x1 - x0) * e, Z = z + Math.sin(e * 3) * 0.16, M = Math.ceil(Math.abs(X - b.m.position.x) / 0.04); for (let i = 0, a = b.m.position.x, c = b.m.position.z; i < M; i++) roll(b, a + (X - a) * (i + 1) / M, c + (Z - c) * (i + 1) / M, 1, k, 99); });
      const a = b.m.position.clone(), mid = a.clone().lerp(p.c, 0.5); mid.y = Math.max(a.y, p.c.y) + 0.45; mid.z += 0.55; const c = p.c.clone().add(V(side * p.r.x * 0.2, p.r.y * 0.25, p.id === 'body' ? 0 : p.r.z * 0.7));
      const cv = new THREE.QuadraticBezierCurve3(a, mid, c); await tween(T(0.7), (t) => cv.getPoint(ease(t), b.m.position));
      await pack(b, { part: p, pos: p.c });
    }
    const put = async (kind, x, y, dz = -1) => { const h = vol.raycast(V(x, y, 2), V(0, 0, dz)); if (h) { const o = makeProp(kind); seat(o, h.p, h.n); const to = o.position.clone(), fr = to.clone().addScaledVector(h.n, 0.4); props.push(o); scene.add(o); await tween(T(kind === 'pebble' ? 0.1 : 0.32), (t) => o.position.lerpVectors(fr, to, t * t)); sound.tick(); } };
    if (!faceDone()) { for (const e of FACE.eyes) await put('eye', e.x, e.y); await put('nose', FACE.nose.x, FACE.nose.y); for (const [x, y] of FACE.smile) await put('pebble', x, y); }
    if (!props.some((o) => o.userData.kind === 'scarf')) { const h = vol.raycast(V(0.12, 1.135, 2), V(0, 0, -1)), g = h && buildScarf(vol, h.p); if (g) { g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); props.push(g); scene.add(g); sound.tick(); } }
    if (!props.some((o) => o.userData.kind === 'hat')) { const h = vol.raycast(V(0.03, 2.7, 0.04), V(0, -1, 0)); if (h) { const o = makeProp('hat'); seat(o, h.p, h.n); const y = o.position.y; props.push(o); scene.add(o); await tween(T(0.5), (t) => (o.position.y = y + (1 - t * t) * 0.7)); sound.pack(0.05); } }
  } finally { busy = false; document.body.classList.remove('busy'); refresh(); }
}

function reset() {
  if (busy) return; snapshot(); vol.clear(); vol.update(); [...balls].forEach(dropBall); props.forEach((o) => scene.remove(o)); props.length = falling.length = 0; built.clear(); doneShown = false;
  ground.clear(); ground.press(-1.75, 1, 0.17, 0.03); refresh(); toast('ساحة جديدة. يمكنك التراجع إن غيّرت رأيك.');
}
function photo() {
  const g = ghosts.map((m) => m.visible), r = ring.visible; ghosts.forEach((m) => (m.visible = false)); ring.visible = false; if (preview) preview.visible = false;
  renderer.render(scene, camera); ghosts.forEach((m, i) => (m.visible = g[i])); ring.visible = r;
  canvas.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'snow-bear.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('حُفظت الصورة'); });
  const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); sound.tick();
}

// ───── الواجهة
$('#steps').innerHTML = STEPS.map((s) => `<li>${s.t}</li>`).join('');
$$('[data-tool]').forEach((b) => (b.onclick = () => !busy && setTool(b.dataset.tool)));
$$('[data-mood]').forEach((b) => (b.onclick = () => setMood(b.dataset.mood)));
$('#snow').oninput = (e) => (flakes.amount = e.target.value / 100); $('#brush').oninput = (e) => (brush = e.target.value / 100);
$('#undo').onclick = restore; $('#reset').onclick = reset; $('#photo').onclick = photo; $('#auto').onclick = () => { sound.start(); autoBuild(); };
$('#guideBtn').onclick = () => { guide = !guide; refresh(); toast(guide ? 'الدليل يعمل: ضع الكرات على الأشكال الشفافة' : 'بناء حر: ضع الكرات في أي مكان وسط الساحة'); };
$('#sound').onclick = (e) => { const on = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', on); e.currentTarget.setAttribute('aria-label', on ? 'كتم الصوت' : 'تشغيل الصوت'); };
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); restore(); } const i = '123456789'.indexOf(e.key), all = ['hand', ...BRUSH, ...PROPS]; if (i >= 0 && !e.ctrlKey && !busy && all[i]) setTool(all[i]); });

// ───── الحلقة
let last = performance.now(), time = 0, slow = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(raw, 0.05); last = now; time += dt;
  // خفض الدقة تلقائياً على الأجهزة الأضعف
  if (raw < 0.5 && ++frames > 60) { slow = slow * 0.96 + raw * 0.04; if (slow > 0.027 && dpr > 0.6) { dpr = Math.max(0.6, dpr * 0.85); resize(); slow = 0.016; frames = 0; } }
  tick(dt); renderer.render(scene, camera);
}
function tick(dt) {
  updateCamera(dt);
  if (action || hover) { if (action && action.t !== 'orbit') aim(mouse.x, mouse.y); act(dt); }
  for (const t of [...tweens]) { t.t = Math.min(1, t.t + dt / t.dur); t.fn(t.t); if (t.t >= 1) { tweens.splice(tweens.indexOf(t), 1); t.res(); } }
  for (const b of balls) if (b.fall !== undefined && action?.b !== b) {
    b.fall += dt * 9.8; const p = b.m.position; p.y -= b.fall * dt; const y = ground.base(p.x, p.z) + b.r * 0.9;
    if (p.y <= y) { const im = b.fall; p.y = y; delete b.fall; ground.press(p.x, p.z, b.r * 0.6 + 0.02, 0.03 + b.r * 0.08); bits.burst(V(p.x, y - b.r * 0.8, p.z), 10 + im * 5, 0.5 + im * 0.12, 0.6 + b.r); sound.pack(b.r * 0.6); }
  }
  for (const f of [...falling]) { f.v += 9.8 * dt; const p = f.o.position; p.y -= f.v * dt; f.o.rotation.x += dt * 2; const y = ground.height(p.x, p.z) + 0.02; if (p.y < y) { p.y = y; falling.splice(falling.indexOf(f), 1); bits.burst(p, 5, 0.3, 0.4); } }
  vol.update();
  for (let i = 0; i < 9; i++) { const b = balls[i]; ground.balls[i].set(b ? b.m.position.x : 0, b ? b.m.position.y : 0, b ? b.m.position.z : 0, b ? b.r : 0); }
  ground.refill(flakes.amount * 0.012);
  dust.value = Math.min(0.34, dust.value + dt * flakes.amount * 0.0009);
  flakes.update(dt, time, pxScale); bits.update(dt, flakes.gust, pxScale); sound.wind(flakes.gust);
  shared.uTime.value = time; sky.u.uTime.value = time;
  const fl = 0.9 + 0.1 * Math.sin(time * 9) * Math.sin(time * 5.3) + 0.05 * Math.sin(time * 23); lantern.light.intensity = lamp * fl; lantern.flame.visible = lamp > 0; lantern.flame.scale.set(1, fl, 1); lantern.glass.material.opacity = lamp ? 0.2 : 0.1;
  ghosts.forEach((m, i) => { if (m.visible) { const on = action?.tg?.part === PARTS[i]; m.material.uniforms.a.value = on ? 0.95 : 0.5 + 0.16 * Math.sin(time * 2.6); m.material.uniforms.c.value.set(on ? '#3fd19a' : '#4aa3f5'); } });
}
resize(); setMood('day'); setTool('hand'); refresh();
window.snowBear = { autoBuild, setMood, setTool, cam, vol, balls, props, tick, renderer, scene, camera, built, stats: () => ({ dpr, slow, calls: renderer.info.render }) };
$('#undo').disabled = true; requestAnimationFrame((t) => { last = t; frame(t); document.body.classList.add('ready'); });
