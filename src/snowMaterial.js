// مادة الثلج: حبيبات دقيقة، وميض بلوري، ونفاذ ضوء مزرقّ تحت السطح
import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';

export const shared = { uTime: { value: 0 }, uSparkle: { value: 1 }, uSSS: { value: new THREE.Color(0.4, 0.62, 1) } };

const inject = (src, map) => { for (const [k, v] of Object.entries(map)) { if (!src.includes(k)) throw new Error('shader chunk ' + k); src = src.replace(k, v); } return src; };

/** kind: 'body' للدب، 'ball' للكرة، 'ground' للأرض */
export function snowMaterial(kind, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.9, 0.93, 0.965), roughness: 0.86, metalness: 0 });
  const uniforms = { uScale: { value: 1 }, ...extra };
  m.userData.uniforms = uniforms;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, uniforms);
    const G = kind === 'ground';
    sh.vertexShader = inject(sh.vertexShader, {
      '#include <common>': `#include <common>
        uniform float uScale; varying vec3 vP; varying vec3 vW; varying float vAO;
        ${kind === 'body' ? 'attribute float ao;' : ''} ${G ? 'varying vec3 vBN;' + GROUND_GLSL : ''}`,
      '#include <begin_vertex>': `#include <begin_vertex>
        vAO = ${kind === 'body' ? 'ao' : '1.'};
        ${G ? `transformed.y = groundH(position.xz);
          { vec2 p = position.xz; float e = .05 + length(p) * .01; vBN = vec3(baseH(p - vec2(e,0.)) - baseH(p + vec2(e,0.)), 2.*e, baseH(p - vec2(0.,e)) - baseH(p + vec2(0.,e))) / (2.*e); }` : ''}
        vP = transformed * uScale; vW = (modelMatrix * vec4(transformed, 1.)).xyz;`,
    });
    sh.fragmentShader = inject(sh.fragmentShader, {
      '#include <common>': `#include <common>
        uniform mat3 normalMatrix; uniform float uTime, uSparkle, uScale; uniform vec3 uSSS;
        varying vec3 vP; varying vec3 vW; varying float vAO; float gAO; float gSun = 1.;
        ${GLSL_NOISE} ${G ? 'varying vec3 vBN;' + GROUND_GLSL + GROUND_FRAG : ''}
        float glint(vec3 p, vec3 v, vec3 l, float cell){
          vec3 q = p / cell, id = floor(q), r = h33(id), o = fract(q) - .5 - (r - .5) * .6;
          vec3 nn = normalize(h33(id + 17.) * 2. - 1.);
          float a = pow(max(dot(nn, normalize(v + l)), 0.), 220.);
          return a * smoothstep(.34, .05, length(o)) * step(.45, r.x);
        }`,
      '#include <normal_fragment_maps>': `
        float px = length(fwidth(vW));
        vec3 g = vec3(0.); float hgt = 0.;
        ${G ? 'normal = groundN(vW, px);' : ''}
        ${[[9, 0.0035], [26, 0.0021], [71, 0.0012], [190, 0.0010], [430, 0.0006]].map(([f, a]) => `
        { float w = 1. - smoothstep(.12, .55, px * ${f}.); if (w > 0.) { vec4 n = noised(vP * ${f}. + ${f % 7}.3); g += n.yzw * ${(f * a).toFixed(4)} * w; hgt += (n.x - .5) * w * .5; } }`).join('')}
        g *= ${G ? 'mix(.75, 1.25, gTrack)' : '1.45'};
        ${G ? 'normal = normalize(normal - (g - dot(g, normal) * normal)); vec3 wN = normal; normal = normalize((viewMatrix * vec4(normal, 0.)).xyz);'
          : 'vec3 gv = normalMatrix * g * uScale; normal = normalize(normal - (gv - dot(gv, normal) * normal));'}
        gAO = vAO * (1. + hgt * .16); diffuseColor.rgb *= 1. + hgt * .035;
        ${G ? 'gAO *= gGroundAO;' : ''}`,
      '#include <lights_fragment_end>': `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          vec3 L = directionalLights[0].direction, V = normalize(vViewPosition);
          vec3 sunC = directionalLights[0].color;
          ${G ? 'reflectedLight.directDiffuse *= groundSun(vW);' : ''}
          float ndl = dot(normal, L);
          float wrap = clamp((ndl + .55) / 1.55, 0., 1.); wrap = wrap * wrap - max(ndl, 0.);
          reflectedLight.indirectDiffuse += max(wrap, 0.) * sunC * uSSS * .075 * gAO;
          float back = pow(max(dot(V, -L), 0.), 3.) * pow(1. - max(dot(normal, V), 0.), 2.);
          reflectedLight.directDiffuse += back * sunC * uSSS * .10 * gAO;
          // الوميض
          float lit = dot(reflectedLight.directDiffuse, vec3(.33)) + .15 * dot(reflectedLight.indirectDiffuse, vec3(.33));
          vec3 vw = normalize((vec4(V, 0.) * viewMatrix).xyz), lw = normalize((vec4(L, 0.) * viewMatrix).xyz);
          float lv = log2(max(px * 520., 1.)), fl = floor(lv), c0 = .0052 * exp2(fl);
          float gl = mix(glint(vW, vw, lw, c0), glint(vW, vw, lw, c0 * 2.), lv - fl);
          reflectedLight.directSpecular += gl * lit * 26. * uSparkle * exp(-px * 60.);
        #endif
        reflectedLight.indirectDiffuse *= pow(vec3(clamp(gAO, 0., 1.)), vec3(1.25, 1.05, .8));
        reflectedLight.directDiffuse *= mix(vec3(1.), vec3(gAO), vec3(.5, .42, .34));`,
    });
  };
  m.customProgramCacheKey = () => 'snow-' + kind;
  return m;
}

// ارتفاع الأرض: شكل ثابت + خريطة آثار متغيرة
const GROUND_GLSL = /* glsl */ `
uniform sampler2D uMap;
float baseH(vec2 p){
  float r = length(p), n = smoothstep(1.6, 6., r);
  float h = n * (.10*sin(p.x*.55+1.3)*cos(p.y*.48) + .05*sin(p.x*1.3+p.y*.9) + .03*sin(p.y*2.1-p.x*.7));
  float t = smoothstep(12., 95., r);
  return h + t*(9. + 6.*sin(p.x*.045+2.)*cos(p.y*.05) + 3.*sin(p.x*.09-p.y*.07));
}
vec2 mapUV(vec2 p){ return p / ${'14.'} + .5; }
float deltaH(vec2 p){ vec2 u = mapUV(p); if (u.x<0.||u.y<0.||u.x>1.||u.y>1.) return 0.; return textureLod(uMap, u, 0.).r; }
float groundH(vec2 p){ return baseH(p) + deltaH(p); }
`;
const GROUND_FRAG = /* glsl */ `
uniform vec4 uBalls[9]; uniform vec3 uSunW;
float gGroundAO = 1., gTrack = 0.;
vec3 groundN(vec3 w, float px){
  vec2 p = w.xz; vec3 n = vBN;
  if (abs(p.x) < 6.95 && abs(p.y) < 6.95) {
    float e = max(.028, px * 1.5);
    n += vec3(deltaH(p-vec2(e,0)) - deltaH(p+vec2(e,0)), 0., deltaH(p-vec2(0,e)) - deltaH(p+vec2(0,e))) / (2.*e);
    vec2 t = textureLod(uMap, mapUV(p), 0.).rg;
    gTrack = smoothstep(-.004, -.03, t.r);
    float q = .11, av = (deltaH(p-vec2(q,0)) + deltaH(p+vec2(q,0)) + deltaH(p-vec2(0,q)) + deltaH(p+vec2(0,q))) * .25;
    gGroundAO = (1. - t.g) * clamp(1. - (av - t.r) * 5., .45, 1.08);
    for (int i = 0; i < 9; i++) { vec4 b = uBalls[i]; if (b.w > 0.) {
      vec3 v = b.xyz - w; float dd = length(v), s = b.w / max(dd, b.w);
      gGroundAO *= 1. - .85 * s * s * clamp(v.y / dd + .1, 0., 1.); } }
  }
  return normalize(n);
}
float groundSun(vec3 w){
  if (abs(w.x) > 6.8 || abs(w.z) > 6.8) return 1.;
  // المقارنة على خريطة الآثار وحدها، مع ميل الأرض الأساسي
  vec2 dir = normalize(uSunW.xz); float h0 = deltaH(w.xz) + .004, occ = 0., k = uSunW.y / length(uSunW.xz) + dot(vBN.xz, dir) / vBN.y;
  for (int i = 1; i <= 8; i++) { float t = float(i) * .036; occ = max(occ, (deltaH(w.xz + dir*t) - (h0 + k*t)) / (.006 + t*.09)); }
  return 1. - clamp(occ, 0., 1.);
}`;

/** يضيف طبقة ثلج رقيقة على الوجوه العلوية لأي مادة */
export function dusted(mat, amount = { value: 0.4 }) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDust = amount;
    sh.vertexShader = inject(sh.vertexShader, {
      '#include <common>': '#include <common>\nvarying vec3 vWd;',
      '#include <begin_vertex>': `#include <begin_vertex>
        { vec4 q = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          q = instanceMatrix * q;
        #endif
        vWd = (modelMatrix * q).xyz; }`,
    });
    sh.fragmentShader = inject(sh.fragmentShader, {
      '#include <common>': `#include <common>\nvarying vec3 vWd; uniform float uDust; ${GLSL_NOISE}`,
      '#include <lights_physical_fragment>': `
        { float up = dot(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz));
          float n = noised(vWd * 34.).x * .5 + noised(vWd * 110.).x * .5;
          float s = smoothstep(.05, .3, uDust * (up * .9 + .25) * 1.5 - n * .75);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .93, .965), s); roughnessFactor = mix(roughnessFactor, .9, s); }
        #include <lights_physical_fragment>`,
    });
  };
  mat.customProgramCacheKey = () => 'dusted';
  return mat;
}
