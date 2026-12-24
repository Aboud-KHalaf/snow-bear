import * as THREE from 'three';

/** ندف الثلج: صندوق يلتف حول الكاميرا، والقريب منها يظهر كبيراً وضبابياً */
export class Snowfall {
  constructor(max = 22000) {
    const p = new Float32Array(max * 3), r = new Float32Array(max * 3);
    for (let i = 0; i < p.length; i++) { p[i] = Math.random(); r[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(r, 3));
    this.max = max; this.amount = 0.65; this.wind = new THREE.Vector2(0.3, 0.1);
    this.u = { uT: { value: 0 }, uFall: { value: 0 }, uWind: { value: new THREE.Vector2() }, uPx: { value: 1 }, uCol: { value: new THREE.Color() }, uA: { value: 1 } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 rnd; uniform float uT,uFall,uPx; uniform vec2 uWind; varying float a,soft; varying vec2 rot;
      void main(){
        vec3 B=vec3(17.,10.,17.); vec3 p=position*B;
        p.y-=uFall*(.72+.55*rnd.x); p.xz+=uWind*(.8+.5*rnd.y);
        p.x+=sin(uT*(.6+rnd.y)+rnd.z*40.)*.13; p.z+=cos(uT*(.5+rnd.x)+rnd.y*40.)*.13;
        vec3 c=cameraPosition; c.y=max(c.y+1.2,4.6);
        p=mod(p-c+B*.5,B)-B*.5+c;
        vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float d=-v.z;
        float s=.014+.022*rnd.z*rnd.z; float px=uPx*s/max(d,.1);
        soft=smoothstep(2.6,.7,d); px*=1.+soft*1.1;
        a=smoothstep(.35,.9,d)*smoothstep(8.6,5.5,length(p-c))*min(1.,px/1.7)*mix(.92,.26,soft);
        gl_PointSize=clamp(px,1.7,64.); float an=rnd.x*6.28+uT*rnd.y; rot=vec2(cos(an),sin(an));
        if(p.y<0.) a=0.;
      }`,
      fragmentShader: `uniform vec3 uCol; uniform float uA; varying float a,soft; varying vec2 rot;
      void main(){ vec2 q=gl_PointCoord*2.-1.; q=mat2(rot.x,-rot.y,rot.y,rot.x)*q; float r=length(q), t=atan(q.y,q.x);
        float ed=mix(.62+.2*sin(t*3.+1.)*sin(t*5.),.92,soft); float m=smoothstep(ed,mix(.05,.55,soft),r); if(m*a<.01) discard;
        gl_FragColor=vec4(uCol,m*a*uA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  update(dt, t, pxScale) {
    const gust = 0.55 + 0.45 * Math.sin(t * 0.17) + 0.3 * Math.sin(t * 0.43 + 1), a = this.amount;
    this.gust = gust * a;
    this.u.uT.value = t; this.u.uFall.value += dt * (0.75 + a * 0.55);
    this.u.uWind.value.x += dt * gust * (0.25 + a * a * 2.4); this.u.uWind.value.y += dt * gust * (0.1 + a * 0.3);
    this.u.uPx.value = pxScale;
    this.mesh.geometry.setDrawRange(0, Math.floor(this.max * a)); this.mesh.visible = a > 0.01;
  }
}
