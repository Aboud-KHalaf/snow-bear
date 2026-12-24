import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';
const C = (h) => new THREE.Color(h);

export const MOODS = {
  day: { sun: [-0.76, 0.47, 0.44], sunC: C('#ffeeda'), sunI: 4.7, top: C('#6f97c2'), hor: C('#c9dcee'), glow: C('#fff0d8'), cloud: C('#f3f7fb'), cover: 0.5, env: 0.8, fog: 0.019, exp: 0.86, sss: C('#78a6f0'), lamp: 0, flake: 1.15, stars: 0 },
  dusk: { sun: [-0.86, 0.17, 0.10], sunC: C('#ffd6b0'), sunI: 5.2, top: C('#3b5688'), hor: C('#a6a4c4'), glow: C('#ffb06a'), cloud: C('#b79aac'), cover: 0.5, env: 0.85, fog: 0.02, exp: 0.85, sss: C('#ff9a78'), lamp: 7, flake: 0.8, stars: 0.1 },
  night: { sun: [-0.62, 0.56, 0.40], sunC: C('#a9c4ff'), sunI: 1.15, top: C('#070d1f'), hor: C('#1f3050'), glow: C('#5f7fb8'), cloud: C('#1b2944'), cover: 0.45, env: 1.1, fog: 0.022, exp: 1.15, sss: C('#5f8dff'), lamp: 11, flake: 0.36, stars: 1 },
};

export function createSky(renderer) {
  const u = { uSun: { value: new THREE.Vector3() }, uTop: { value: C(0) }, uHor: { value: C(0) }, uGlow: { value: C(0) }, uCloud: { value: C(0) }, uCover: { value: 0.5 }, uStars: { value: 0 }, uTime: { value: 0 }, uEnv: { value: 0 }, uGround: { value: C(0) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 uSun,uTop,uHor,uGlow,uCloud,uGround; uniform float uCover,uStars,uTime,uEnv;
    ${GLSL_NOISE}
    float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noised(p).x; p=p*2.03+7.1; a*=.5; } return s; }
    void main(){
      vec3 v=normalize(d); float h=max(v.y,0.), s=max(dot(v,uSun),0.);
      vec3 c=mix(uHor,uTop,1.-exp(-h*3.2));
      c+=uGlow*(pow(s,6.)*.16+pow(s,90.)*.5)*(1.-uEnv*.5);
      if(uStars>0.){ vec3 q=v*170., id=floor(q); vec3 r=h33(id); float st=smoothstep(.14,.0,length(fract(q)-.5-(r-.5)*.6))*step(.975,r.y); c+=st*uStars*(.4+.8*r.x)*smoothstep(.05,.35,h);
        c+=uStars*vec3(.8,.88,1.)*smoothstep(.99962,.99975,dot(v,uSun))*1.6; }
      vec2 p=v.xz/(h+.16); float n=fbm(vec3(p*1.1+uTime*.004,uTime*.006)), n2=fbm(vec3(p*1.1+uSun.xz*.22+uTime*.004,uTime*.006+.1));
      float k=smoothstep(uCover-.14,uCover+.2,n);
      vec3 cl=uCloud*(.82+.9*clamp(n-n2+.12,0.,.5))+uGlow*pow(s,4.)*.28;
      c=mix(c,cl,k*.82*smoothstep(.0,.22,h));
      c=mix(uHor,c,smoothstep(-.02,.16,v.y));
      if(uEnv>.5) c=mix(uGround,c,smoothstep(-.12,.04,v.y));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), em = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), mat);
  es.add(em); let rt;
  return {
    mesh, u,
    apply(m) {
      u.uSun.value.set(...m.sun).normalize(); u.uTop.value.copy(m.top); u.uHor.value.copy(m.hor); u.uGlow.value.copy(m.glow); u.uCloud.value.copy(m.cloud);
      u.uCover.value = m.cover; u.uStars.value = m.stars;
      u.uGround.value.copy(m.hor).lerp(m.top, 0.35).multiplyScalar(0.62);
      u.uEnv.value = 1; const old = rt; rt = pm.fromScene(es, 0.02); u.uEnv.value = 0; old?.dispose();
      return rt.texture;
    },
  };
}
