// Ground, water, sky and the low plants around the viewer.
import { THREE, U, mat, rng, clamp, smooth } from './common.js';

const TVS = /* glsl */`
uniform vec4 uL; varying vec3 vP; varying float vCan; varying vec2 vXZ;
float hAt(vec2 xz,out float can){float h=ground(xz);vec4 m=mapAt(xz);float d=length(xz-uEye.xz);can=smoothstep(uFar*.90,uFar*1.02,d)*smoothstep(.35,.8,m.y);
 return h+can*(canopyH(m)*.80+(texture(uNoise,xz/210.).b-.5)*16.+(texture(uNoise,xz/90.).r-.5)*9.);}
void main(){ vec2 g=position.xz; vec2 xz=uL.xy+g*uL.z; float c,h; vec2 e=step(vec2(uL.w-.5),abs(g)); vec2 od=mod(abs(g),2.);
 if(e.x>.5&&od.y>.5){float a=hAt(xz+vec2(0.,uL.z),c),b=hAt(xz-vec2(0.,uL.z),c);h=.5*(a+b);}
 else if(e.y>.5&&od.x>.5){float a=hAt(xz+vec2(uL.z,0.),c),b=hAt(xz-vec2(uL.z,0.),c);h=.5*(a+b);}
 else h=hAt(xz,c);
 vP=vec3(xz.x,h,xz.y);vXZ=g;vCan=c;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const TFS = /* glsl */`
uniform vec4 uL,uIn; uniform sampler2DArray uGd,uGn; varying vec3 vP; varying float vCan; varying vec2 vXZ;
void main(){ if(all(lessThan(abs(vP.xz-uIn.xy),vec2(uIn.z))))discard; if(vP.y<uClipY||vP.y>uClipTop)discard;
 vec4 m=mapAt(vP.xz);float e=max(uL.z,.25);vec3 N=normalize(vec3(ground(vP.xz-vec2(e,0.))-ground(vP.xz+vec2(e,0.)),2.*e,ground(vP.xz-vec2(0.,e))-ground(vP.xz+vec2(0.,e))));
 vec3 v=normalize(cameraPosition-vP);vec3 c;
 if(vCan>.02){ // beyond the last individually drawn tree the canopy becomes a surface
  vec2 p2=mat2(.77,.64,-.64,.77)*vP.xz;float a=texture(uNoise,vP.xz/53.).r*.55+texture(uNoise,p2/79.).r*.45,b=texture(uNoise,vP.xz/150.).b,k=texture(uNoise,vP.xz/17.).g;
  vec3 n=normalize(vec3((texture(uNoise,p2/61.+.3).r-.5)*1.6,1.,(texture(uNoise,p2.yx/67.).r-.5)*1.6));
  vec3 al=mix(vec3(.018,.040,.013),vec3(.045,.078,.024),sat(b*1.2-.1))*(.75+.5*k);c=al*(uSunC*max(dot(n,uSun),0.)*smoothstep(.2,.7,a)*.8+ambient(n)*(.25+.75*a));
  
 }else{
  float n1=texture(uNoise,vP.xz*.045).b,n2=texture(uNoise,vP.xz*.31).g;float dist=length(cameraPosition-vP);
  float wet=1.-smoothstep(-.02,.30+.35*n2,vP.y);wet=max(wet,m.w*.85*smoothstep(.62,.30,vP.y+.35*texture(uNoise,vP.xz*.62).r-.10));
  // layer weights: dark litter, pale litter, mud, forest mud, sand, mossy mud
  float mang=m.w,sw=m.z,up=(1.-mang)*(1.-sw);float w0=up*smoothstep(.62,.42,n1),w1=up-w0,w2=mang*(1.-.35*n2)+(1.-m.y)*up*.6,w3=sw,w4=smoothstep(.0,-1.2,vP.y)*(1.-sw)*.7,w5=mang*.35*n2*step(.2,vP.y);
  float s=1./1.7;vec2 q=vP.xz*s,q2=mat2(.8,.6,-.6,.8)*vP.xz*s*.37;float far=smoothstep(8.,60.,dist)*.6;
  vec3 a=vec3(0.),r=vec3(0.);float W=0.;
#define LY(w,i) if(w>.03){a+=w*mix(texture(uGd,vec3(q,i)).rgb,texture(uGd,vec3(q2,i)).rgb,far);r+=w*texture(uGn,vec3(q,i)).rgb;W+=w;}
  LY(w0,0.) LY(w1,1.) LY(w2,2.) LY(w3,3.) LY(w4,4.) LY(w5,5.)
  a/=max(W,.01);r/=max(W,.01);a=mix(a,vec3(dot(a,vec3(.33))),.42*up)*mix(vec3(1.),vec3(.80,.74,.66),up);a*=mix(vec3(1.),vec3(.50,.37,.24),mang)*(.7+.6*n2);
  a=mix(a,vec3(.022,.034,.010),smoothstep(.60,.78,n1*.5+n2*.5)*up*.6);
  a=mix(a,mix(vec3(.011,.021,.006),vec3(.024,.046,.013),n2),smoothstep(18.,75.,dist)*m.y*(1.-m.w)*(1.-wet)*.93);
  float cl=1.-smoothstep(1.5,7.,dist);if(cl>0.){float e=.004;vec2 u=vP.xz;float g1=texture(uNoise,u*2.9).r,g2=texture(uNoise,u*8.7).g,g3=texture(uNoise,u*23.).r;a*=mix(1.,.45+.45*g1+.35*g2+.30*g3,cl*.8);vec2 dg=vec2(texture(uNoise,(u+vec2(e,0.))*8.7).g-g2,texture(uNoise,(u+vec2(0.,e))*8.7).g-g2)+.6*vec2(texture(uNoise,(u+vec2(e,0.))*23.).r-g3,texture(uNoise,(u+vec2(0.,e))*23.).r-g3);N=normalize(N-vec3(dg.x,0.,dg.y)*cl*.9);} // grain for a viewer lying on the ground
  a*=mix(1.,.42,wet);float ro=mix(mix(.6,1.,r.z),.18,wet*.9);vec2 k=(r.xy*2.-1.)*mix(1.,.35,wet)*(1.-far*.6);
  vec3 n=normalize(N+vec3(k.x,0.,-k.y)*.9);c=lit(a,n,v,vP,.85+.15*r.z,0.,ro,mix(.25,1.5,wet));
 }
 gl_FragColor=vec4(finish(c,vP),1.); }`;

export class Ground {
  constructor(tx, levels = 9) {
    this.group = new THREE.Group(); const N = 80, H = N / 2, pos = [], idx = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) pos.push(i - H, 0, j - H);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); this.H = H; this.lv = [];
    for (let l = 0; l < levels; l++) { const u = { uL: { value: new THREE.Vector4(0, 0, .5 * 2 ** l, H) }, uIn: { value: new THREE.Vector4(0, 0, 0, 0) }, uGd: { value: tx.gd }, uGn: { value: tx.gn } }, m = new THREE.Mesh(g, mat(TVS, TFS, { uniforms: u })); m.frustumCulled = false; this.group.add(m); this.lv.push(u); }
  }
  update(p) { let px = 0, pz = 0; this.lv.forEach((u, l) => { const s = .5 * 2 ** l, x = Math.round(p.x / (2 * s)) * 2 * s, z = Math.round(p.z / (2 * s)) * 2 * s; u.uL.value.set(x, z, s, this.H); u.uIn.value.set(px, pz, l ? this.H * s / 2 - s * .35 : 0, 0); px = x; pz = z; }); }
}

const WVS = /* glsl */`varying vec3 vP; varying vec4 vR; uniform mat4 uRM; void main(){vP=vec3(position.x+uEye.x,0.,position.z+uEye.z);vR=uRM*vec4(vP,1.);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const WFS = /* glsl */`varying vec3 vP; varying vec4 vR; uniform sampler2D uRefl; uniform float uHasR;
vec2 slope(vec2 q){return texture(uWave,q).rg*2.-1.;}
void main(){ vec3 r=cameraPosition-vP;float d=length(r);vec3 v=r/d; vec4 m=mapAt(vP.xz);float bed=ground(vP.xz);float dep=-bed;if(dep<-.03)discard;
 // how much wind reaches this water: none under trees and in pools, most on the open estuary
 float open=smoothstep(.5,3.6,-m.x)*(1.-m.z*.9)*(1.-m.y*.8);float sea=smoothstep(-5.,-8.,m.x);
 float gust=smoothstep(.30,.72,texture(uNoise,vP.xz*.0016+uTime*vec2(.0011,.0007)).b);
 float amp=mix(.010,.075,open)*mix(.35,1.15,gust)+sea*.07;float t=uTime;
 float f1=1.-smoothstep(12.,70.,d),f2=1.-smoothstep(60.,420.,d),f3=1.-smoothstep(300.,2200.,d);
 vec2 W=vec2(.93,.36);
 vec2 s=slope(vP.xz*.55*mat2(.8,.6,-.6,.8)-W*t*.09)*.55*f1+slope(vP.xz*.35-W.yx*t*.055)*.35*f1
  +slope(vP.xz*.115-W*t*.032)*.75*f2+slope(vP.xz*.071*mat2(.6,-.8,.8,.6)+W*t*.021)*.45*f2+slope(vP.xz*.021-W*t*.0095)*.7*f3*open;
 // a drifting current drags faint streaks along the river
 s+=(slope(vec2(vP.x*.05,vP.z*.012-t*.006)).x)*vec2(.25,.05)*open*f3*(1.-sea);
 vec2 g=s*amp;float var=amp*amp*(.45*(1.-f1)+.75*(1.-f2)+.5*(1.-f3)+.05);
 // rain-drip and insect rings on still water
 if(open<.6&&d<14.){for(int i=0;i<2;i++){vec2 cl=vP.xz/(2.6+float(i)*1.3)+float(i)*7.3;vec2 id=floor(cl);float h=hash(id+float(i)*17.);float ph=fract(t*(.13+.1*h)+h*9.);vec2 c=fract(cl)-.5-(vec2(hash(id+3.),hash(id+5.))-.5)*.45;float q=length(c)*(2.6+float(i)*1.3);float rr=ph*1.15;float w=exp(-sq((q-rr)*9.))*(1.-ph)*(1.-ph)*step(.45,h);g+=c/max(length(c),.01)*sin((q-rr)*34.)*w*.045*(1.-smoothstep(5.,14.,d));}}
 if(d<60.)g+=rings(vP.xz)*(1.-smoothstep(20.,60.,d));
 float shore=smoothstep(0.,.25,dep);g*=.25+.75*shore;
 vec3 n=normalize(vec3(-g.x,1.,-g.y));float nv=max(dot(n,v),.02);float sg=sqrt(var);
 float F=.02+.98*pow(sat(1.-nv),5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
 vec3 R=reflect(-v,n);R.y=abs(R.y);vec3 rc;
 if(uHasR>.5){vec2 uv=vR.xy/vR.w;vec2 off=vec2(dot(g,vec2(-v.z,v.x)/max(length(v.xz),.1)),dot(g,-v.xz/max(length(v.xz),.1))*2.2);uv+=off*mix(.55,.9,sat(1.-v.y))*vec2(.8,1.);float lod=sat(sg*16.)*3.2;uv=clamp(uv,.002,.998);
  rc=textureLod(uRefl,uv,lod).rgb*.4+textureLod(uRefl,uv+vec2(0.,.004+sg*.32),lod).rgb*.35+textureLod(uRefl,uv-vec2(0.,.004+sg*.18),lod).rgb*.25;}
 else rc=skyFull(R)*mix(1.,.2,occl(vP));
 float cov;float sh=shadow(vP,vec3(0.,1.,0.),cov);float o=occl(vP);sh*=mix(mix(1.,.06,smoothstep(.15,.8,o)),1.,cov);
 // sun glitter from the unresolved wave slopes
 vec3 h=normalize(uSun+v);float a2=max(var*2.+.0006+d*d*2e-9,.0006);float th=(1.-h.y*h.y)/(h.y*h.y);vec3 hn=vec3(h.x/h.y+g.x,1.,h.z/h.y+g.y);float gl=exp(-dot(hn.xz,hn.xz)/a2)/(PI*a2);
 vec3 spec=uSunC*PI*min(gl,60.)*F*.25/max(v.y*uSun.y,.25)*sh*.8;
 vec3 c=rc*F+spec;float al=F;float edge=smoothstep(-.03,.02,dep);
 vec4 f=fogOf(vP);c=mix(c,f.rgb*al,f.a);gl_FragColor=vec4(c*edge,al*edge); }`;

// The surface seen from below: the world above is squeezed into a bright disc (Snell's window), and beyond it the surface is a mirror.
const UFS = /* glsl */`varying vec3 vP; varying vec4 vR; uniform sampler2D uRefl,uUp;
vec2 slope(vec2 q){return texture(uWave,q).rg*2.-1.;}
void main(){ if(-ground(vP.xz)<-.03)discard; vec3 r=vP-cameraPosition;float d=length(r);vec3 v=r/d;float t=uTime,f=1.-smoothstep(3.,16.,d);
 vec2 g=(slope(vP.xz*.35-vec2(.36,.93)*t*.045)*.045+slope(vP.xz*1.1*mat2(.8,.6,-.6,.8)-vec2(.93,.36)*t*.08)*.035*f)+rings(vP.xz)*1.4;
 vec3 n=normalize(vec3(-g.x,1.,-g.y));float ci=clamp(dot(v,n),0.,1.),s2=1.769*(1.-ci*ci);
 vec2 uv=vR.xy/vR.w+g*vec2(.55,.9);vec3 m=textureLod(uRefl,clamp(uv,.002,.998),sat(d*.12)*1.5).rgb;vec3 c=m;
 if(s2<1.){float ct=sqrt(1.-s2),a=(1.33*ci-ct)/(1.33*ci+ct),b=(ci-1.33*ct)/(ci+1.33*ct),F=sat(.5*(a*a+b*b));vec3 w=normalize(1.33*v+(ct-1.33*ci)*n);
  vec2 q=w.xz/max(w.y,.12);float e=length(q);q*=min(1.,3.4/max(e,.01))/3.6;vec3 u=textureLod(uUp,vec2(.5+.5*q.x,.5-.5*q.y),.3+e*.25).rgb;u=mix(u,vec3(.10,.13,.07),smoothstep(2.6,7.,e)*.7);
  float h=max(dot(w,uSun),0.);float cv,sh=shadow(vP,vec3(0.,1.,0.),cv);u+=uSunC*(pow(h,900.)*14.+pow(h,60.)*.7)*sh;
  vec3 T=exp(-uWK*d);c=mix(u*T+waterBack(v)*(1.-T),m,F);}
 gl_FragColor=vec4(c,1.); }`;

export class Water {
  constructor() {
    const g = new THREE.BufferGeometry(), p = [], id = []; const n = 48, rs = [0]; for (let r = 2; r < 14000; r *= 1.35) rs.push(r); rs.forEach(r => { for (let i = 0; i < n; i++) p.push(Math.cos(i / n * 6.28318) * r, 0, Math.sin(i / n * 6.28318) * r); });
    for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; id.push(a, b, a + n, b, b + n, a + n); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(id);
    this.u = { uRefl: { value: null }, uRM: { value: new THREE.Matrix4() }, uHasR: { value: 0 } };
    this.mesh = new THREE.Mesh(g, mat(WVS, WFS, { uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
    this.u.uUp = { value: null }; this.under = new THREE.Mesh(g, mat(WVS, UFS, { uniforms: this.u, side: THREE.DoubleSide })); this.under.frustumCulled = false; this.under.visible = false; this.under.renderOrder = 6;
    this.cam = new THREE.PerspectiveCamera();
  }
  setCam(c) { // mirror the camera in the plane y = 0
    const m = this.cam; m.fov = c.fov; m.aspect = c.aspect; m.near = c.near; m.far = c.far; m.updateProjectionMatrix(); const f = c.getWorldDirection(new THREE.Vector3()), u = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion);
    m.position.set(c.position.x, -c.position.y, c.position.z); m.up.set(-u.x, u.y, -u.z); m.lookAt(m.position.x + f.x, m.position.y - f.y, m.position.z + f.z); m.updateMatrixWorld();
    this.u.uRM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
  }
}

export function sky() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
  const m = new THREE.Mesh(g, mat(`varying vec3 vD; void main(){vec4 a=inverse(projectionMatrix)*vec4(position.xy,1.,1.);vD=(inverse(viewMatrix)*vec4(a.xyz/a.w,0.)).xyz;gl_Position=vec4(position.xy,1.,1.);}`,
    `varying vec3 vD; void main(){vec3 d=normalize(vD);vec3 c=uUnder>.5?waterBack(d):skyFull(d);gl_FragColor=vec4(c,1.);}`, { depthWrite: false, depthFunc: THREE.LessEqualDepth })); m.frustumCulled = false; m.renderOrder = 5; return m;
}

// ---- ferns, prayer plants, aroids, litter: scattered around the viewer
const PVS = /* glsl */`attribute vec4 aN,iA,iB; varying vec3 vP,vN; varying vec2 vUv; varying float vA,vT,vF; uniform float uRad; void main(){ float c=cos(iB.x),s=sin(iB.x);mat3 R=mat3(c,0.,s,0.,1.,0.,-s,0.,c);vec3 p=R*(position*iA.w);
 p.y+=dot(p.xz,iB.zw);p+=iA.xyz;if(uUnder>.5&&iA.y>0.&&iA.y<.02)p.y-=.03; /* floating leaves hang just under the surface when seen from below */p+=windAt(p,sat(position.y)*.6,iB.y);vP=p;vN=R*aN.xyz;vUv=uv;vA=mix(.45,1.,smoothstep(0.,.35,position.y));vT=iB.y;vF=1.-smoothstep(uRad*.75,uRad,distance(uEye.xz,iA.xz));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const PFS = /* glsl */`varying vec3 vP,vN; varying vec2 vUv; varying float vA,vT,vF; uniform sampler2D uPd,uPn; uniform float uFlat; void main(){ if(vP.y<uClipY||vP.y>uClipTop||ign(gl_FragCoord.xy)>vF)discard; vec4 t=texture(uPd,vUv);float al=clamp((t.a-.45)/max(fwidth(t.a),.02)+.5,0.,1.);
#ifdef SHADOW
 if(t.a<.45)discard;gl_FragColor=vec4(1.);
#else
 if(al<.06)discard;vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(uFlat>.5)n=vec3(0.,1.,0.);else if(dot(n,v)<0.)n=-n;
 vec3 a=dFdx(vP),b=dFdy(vP);vec2 c=dFdx(vUv),d=dFdy(vUv);vec3 q=cross(b,n),r=cross(n,a);vec3 T=q*c.x+r*d.x,B=q*c.y+r*d.y;float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));vec3 m=texture(uPn,vUv).xyz*2.-1.;n=normalize(mat3(T*k,B*k,n)*vec3(m.x,-m.y,m.z));
 vec3 col=t.rgb*mix(vec3(.72,.8,.7),vec3(1.2,1.15,.95),vT);if(uUnder>.5&&vP.y<-.1)col=mix(col,vec3(dot(col,vec3(.33)))*vec3(1.1,.72,.40),.9)*.6;gl_FragColor=vec4(finish(lit(col,n,v,vP,mix(vA,1.,uFlat),uFlat>.5?.0:.7,.4,.7),vP),al);
#endif
}`;
export class Plants {
  constructor(land, meta, buf, tx, q) {
    this.land = land; this.group = new THREE.Group(); this.shadow = new THREE.Group(); this.q = q; this.kinds = []; this.key = '';
    const add = (g, u, cap, rad, flat) => {
      const G = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) G.setAttribute(k, g.attributes[k]); G.setIndex(g.index); const A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); G.setAttribute('iA', A); G.setAttribute('iB', B); G.instanceCount = 0;
      const un = { uPd: { value: u[0] }, uPn: { value: u[1] }, uRad: { value: rad }, uFlat: { value: flat ? 1 : 0 } }; const m = new THREE.Mesh(G, mat(PVS, PFS, { uniforms: un, side: THREE.DoubleSide, alphaToCoverage: true })); m.frustumCulled = false; this.group.add(m);
      if (!flat) { const s = new THREE.Mesh(G, mat(PVS, PFS, { uniforms: un, side: THREE.DoubleSide, defines: { SHADOW: 1 } })); s.frustumCulled = false; this.shadow.add(s); } this.kinds.push({ G, A, B, cap, rad, n: 0 });
    };
    for (const m of meta) { const g = new THREE.BufferGeometry(), p = new Int16Array(buf, m.off, m.nv * 3), P = new Float32Array(m.nv * 3); for (let i = 0; i < P.length; i++) P[i] = p[i] / 32767 * m.scale; let o = m.off + m.nv * 6; const n = new Int8Array(buf, o, m.nv * 3), n4 = new Int8Array(m.nv * 4); for (let i = 0; i < m.nv; i++) for (let k = 0; k < 3; k++) n4[i * 4 + k] = n[i * 3 + k]; o += m.nv * 3; const uv = new Uint16Array(buf.slice(o, o + m.nv * 4)); o += m.nv * 4; o += (4 - (m.nv * 13) % 4) % 4; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.BufferAttribute(n4, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(o, o + m.ni * 2)), 1)); add(g, [tx.pd, tx.pn], 1500, q.plant); }
    const card = (cell, vert) => { const g = new THREE.BufferGeometry(), p = [], n = [], uv = [], id = [], u0 = cell % 4 / 4 + .003, v0 = Math.floor(cell / 4) / 4 + .003, k = vert ? 3 : 1; for (let q = 0; q < k; q++) { const a = q / k * Math.PI, c = Math.cos(a), s = Math.sin(a), b = p.length / 3; for (let i = 0; i < 4; i++) { const x = (i & 1) - .5, y = i >> 1; vert ? p.push(x * c - s * .12 * (1 - y), y * .95 - .05, x * s + c * .12) : p.push(x, .0, .5 - y); vert ? n.push(-s * 60, 100, c * 60, 0) : n.push(0, 127, 0, 0); uv.push(u0 + x * .244 + .122, v0 + (1 - y) * .244); } id.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(n), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(id); return g; };
    this.nm = meta.length; add(card(14, false), [tx.ld, tx.ln], 2600, 30, true); add(card(12, true), [tx.ld, tx.ln], 5200, 75); add(card(15, false), [tx.ld, tx.ln], 2600, 70, true); add(card(2, true), [tx.ld, tx.ln], 2600, 75);
    // breathing roots of Avicennia
    const g = new THREE.BufferGeometry(), P = [], NN = [], UV = [], ID = [], ns = 7, nh = 9; for (let i = 0; i <= nh; i++) for (let k = 0; k <= ns; k++) { const v = i / nh, a = k / ns * 6.28318, y = -.03 + v * .235, r = (.0062 * (1 - .42 * v) * Math.sqrt(Math.max(1 - Math.pow(v, 9), 0)) + .0004) * (1 + .16 * Math.sin(v * 17 + a * 2) + .10 * Math.sin(v * 31 - a)), bx = .010 * Math.sin(v * 3.1) + .003 * Math.sin(v * 11), bz = .007 * Math.sin(v * 4.3 + 1); P.push(bx + Math.cos(a) * r, y, bz + Math.sin(a) * r); NN.push(Math.cos(a) * 120, 25 + 90 * Math.pow(v, 8), Math.sin(a) * 120, 0); UV.push(k / ns, v); }
    for (let i = 0; i < nh; i++) for (let k = 0; k < ns; k++) { const a = i * (ns + 1) + k; ID.push(a, a + ns + 1, a + 1, a + 1, a + ns + 1, a + ns + 2); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(NN), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(UV), 2)); g.setIndex(ID);
    const W = 32, HH = 128, px = new Uint8Array(W * HH * 4), pr = rng(12); for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) { const v = y / HH, mud = clamp((.46 + .10 * Math.sin(x * .8) + .05 * Math.sin(x * 2.1 + 2) - v) * 7), n = pr(), len = pr() < .05 * (1 - mud) ? 1.7 : 1, c = [78, 66, 50].map((q, k) => (q * (1 - mud) + [70, 55, 38][k] * mud) * (.40 + .30 * n) * len); px.set([...c.map(q => Math.min(q, 255)), 255], (y * W + x) * 4); }
    const w = new THREE.DataTexture(px, W, HH), w2 = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); w.colorSpace = THREE.SRGBColorSpace; w.generateMipmaps = true; w.minFilter = THREE.LinearMipmapLinearFilter; w.magFilter = THREE.LinearFilter; w.wrapS = THREE.RepeatWrapping; w.needsUpdate = w2.needsUpdate = true; add(g, [w, w2], 6000, 42);
  }
  update(p) {
    const L = this.land, h = p.y - L.height(p.x, p.z); this.group.visible = this.shadow.visible = h < 48; if (!this.group.visible) return; const key = Math.round(p.x / 3) + ',' + Math.round(p.z / 3); if (key === this.key) return; this.key = key; for (const k of this.kinds) k.n = 0;
    const put = (k, x, z, s, yaw, t, dy = 0, y = null) => { const K = this.kinds[k]; if (K.n >= K.cap || Math.hypot(x - p.x, z - p.z) > K.rad) return; const o = K.n++ * 4, y0 = y ?? L.height(x, z), sl = y === null ? [(L.height(x + .4, z) - y0) / .4, (L.height(x, z + .4) - y0) / .4] : [0, 0]; K.A.array.set([x, y0 + dy, z, s], o); K.B.array.set([yaw, t, sl[0], sl[1]], o); };
    const grid = (sp, rad, seed, f) => { const n = Math.ceil(rad / sp), cx = Math.floor(p.x / sp), cz = Math.floor(p.z / sp); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const a = cx + i, b = cz + j, r = rng(a * 92837111 ^ b * 689287499 ^ seed), x = (a + r()) * sp, z = (b + r()) * sp; f(x, z, r, L.base(x, z), L.mask(0, x, z), L.mask(1, x, z), L.mask(2, x, z)); } };
    const Q = this.q.plant;
    grid(1.12, Q, 1, (x, z, r, b, f, s, m) => { if (m > .4 || b < .18 || f < .4) return; const c = L.detail(x * .8 + 11, z * .8), u = r(); if (u > .52 + (c - .5) * 2.2) return; const t = r(), k = c > .56 ? 0 : t < .3 ? 0 : t < .62 ? 3 : t < .9 ? 8 : 6, v = k === 0 ? (t < .2 ? 0 : t < .75 ? 1 : 2) : k === 3 ? 3 + Math.floor(r() * 2.6) : k === 8 ? 8 + (t > .76 ? 1 : 0) : 6 + (t > .95 ? 1 : 0); put(v, x, z, (k === 0 ? 1.5 : k === 3 ? 1.9 : k === 8 ? 1.5 : 2.6) * (.9 + .8 * r()), r() * 6.28, r(), -.03); });
    grid(1.25, 30, 2, (x, z, r, b, f, s, m) => { if (s > .4 && b < -.3) { put(this.nm + (r() < .5 ? 0 : 2), x, z, .22 + .34 * r(), r() * 6.28, r(), .012 + r() * .02); return; } if (b < .12 || f < .3 || (m > .4 && r() < .7)) return; put(this.nm, x, z, .8 + .8 * r(), r() * 6.28, r(), .015 + r() * .012); });
    grid(2.3, 75, 3, (x, z, r, b, f, s, m) => { if (m > .4 || b < .2 || f < .35) return; const u = r(), d = Math.hypot(x - p.x, z - p.z); if (u < .62) put(this.nm + (u < .4 ? 1 : 3), x, z, .75 + .95 * r(), r() * 6.28, r() * .7); });
    grid(.62, 40, 4, (x, z, r, b, f, s, m) => { if (s < .4 || b > -.12) return; const c = L.detail(x * .55 + 5, z * .55 + 9) + (r() - .5) * .12; if (c > .63) put(this.nm + 2, x, z, .16 + .22 * r(), r() * 6.28, r(), .006 + r() * .01, 0); });
    grid(.30, 26, 5, (x, z, r, b, f, s, m) => { if (m < .5 || b < -.22) return; const c = L.detail(x * .5 + 45, z * .5 + 19); if (Math.hypot(x + 85.1, z - 1171.2) < 1.15 && r() < .82) return; if (c + r() * .25 > .70) put(this.nm + 4, x, z, .55 + .75 * r(), r() * 6.28, r(), -.02); });
    for (const K of this.kinds) { K.G.instanceCount = K.n; for (const a of [K.A, K.B]) { a.clearUpdateRanges(); a.addUpdateRange(0, K.n * 4); a.needsUpdate = K.n > 0; } }
  }
}
