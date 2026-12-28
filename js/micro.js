// The inward journey: leaf, tissue, cell, chloroplast, membrane, protein, molecule, atom.
// Every stage has its own unit of length and puts the thing you are zooming into at the origin.
import { THREE, U, rng, clamp, smooth, mix } from './common.js';
const V = THREE.Vector3, C = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const L = { uKey: { value: new V(-.45, .75, .5).normalize() }, uTime: U.uTime, uFade: { value: 1 }, uBg: { value: C(.02, .03, .02) }, uFog: { value: new THREE.Vector2(1e6, 2e6) }, uNoise: U.uNoise, uW: { value: 1 } };

const HEAD = /* glsl */`precision highp float; uniform vec3 uKey,uBg,uC; uniform float uTime,uFade,uW,uAl,uRough,uTrans,uRim; uniform vec2 uFog; uniform vec4 uClip; uniform sampler2D uNoise;
#define PI 3.14159265
float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return n3(p)*.55+n3(p*2.1)*.28+n3(p*4.3)*.17;}
vec3 shade(vec3 al,vec3 n,vec3 v,float ao){float d=dot(n,uKey);vec3 c=al*(vec3(2.1,2.0,1.85)*mix(max(d,0.),d*.5+.5,.35)+mix(vec3(.16,.17,.15),vec3(.40,.46,.50),n.y*.5+.5))*ao;
 c+=al*vec3(1.2,1.5,.6)*uTrans*pow(max(1.-abs(dot(n,v)),0.),1.5);vec3 h=normalize(uKey+v);float g=exp2(10.*(1.-uRough)+1.);c+=vec3(.55)*pow(max(dot(n,h),0.),g)*(g+8.)/40.*(1.-uRough)*ao;return c+vec3(.5,.6,.55)*uRim*pow(clamp(1.-dot(n,v),0.,1.),3.);}
`;
const VS = HEAD + /* glsl */`attribute vec4 iP,iQ; attribute vec4 iS; varying vec3 vP,vN,vL; varying vec4 vS; varying vec2 vUv; uniform float uWob;
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){vec3 s=iS.xyz;vec3 p=position*s;vec3 n=normalize(normal/s);
#ifdef WOB
 float a=fb(position*uWob+iP.xyz*3.1);p*=.72+.56*a;
#endif
 p=qr(iQ,p);n=qr(iQ,n);
#ifdef MOVE
 p+=vec3(sin(uTime*.6+iP.w*9.),cos(uTime*.5+iP.w*7.),sin(uTime*.4+iP.w*5.))*MOVE;
#endif
 vL=position;vP=p+iP.xyz;vN=n;vUv=uv;vS=vec4(iS.w,iP.w,0.,0.);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const FS = HEAD + /* glsl */`varying vec3 vP,vN,vL; varying vec4 vS; varying vec2 vUv;
void main(){if(dot(uClip.xyz,vP)>uClip.w)discard;vec3 v=normalize(cameraPosition-vP),n=normalize(vN);bool bk=dot(n,v)<0.;if(bk)n=-n;vec3 al=uC*mix(.82,1.18,vS.y);float a=uAl;float ao=1.;
 BODY
 vec3 col=shade(al,n,v,ao);float fogK=smoothstep(uFog.x,uFog.y,length(cameraPosition-vP));col=mix(col,uBg,fogK);
#ifdef ALPHA
 a=mix(a,min(1.,a*4.+.25),pow(max(1.-abs(dot(n,v)),0.),2.));a*=(1.-fogK)*uFade;gl_FragColor=vec4(col*a,a);
#else
 gl_FragColor=vec4(col,1.);
#endif
}`;
function M(o = {}) {
  const { c = [.5, .5, .5], a = 1, rough = .5, trans = 0, rim = 0, body = '', wob = 0, move = 0, side = THREE.FrontSide, clip, u = {} } = o, d = {}; if (a < 1) d.ALPHA = 1; if (wob) d.WOB = 1; if (move) d.MOVE = move.toFixed(5);
  return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS.replace('BODY', body), defines: d, side, transparent: a < 1, depthWrite: a >= 1, blending: a < 1 ? THREE.CustomBlending : THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...L, uC: { value: C(...c) }, uAl: { value: a }, uRough: { value: rough }, uTrans: { value: trans }, uRim: { value: rim }, uWob: { value: wob }, uClip: { value: clip || new THREE.Vector4(0, 0, 0, 1e9) }, ...u } });
}
const Q = new THREE.Quaternion(), E = new THREE.Euler(), UPY = new V(0, 1, 0);
function inst(geo, mat, list, order = 0) { // list rows: x y z sx sy sz qx qy qz qw tone extra
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.attributes = { ...geo.attributes }; const n = list.length, P = new Float32Array(n * 4), S = new Float32Array(n * 4), R = new Float32Array(n * 4);
  list.forEach((o, i) => { P.set([o.p.x, o.p.y, o.p.z, o.t ?? ((i * .61803) % 1)], i * 4); const s = o.s; S.set(typeof s === 'number' ? [s, s, s, o.e || 0] : [s[0], s[1], s[2], o.e || 0], i * 4); const q = o.q; R.set(q ? [q.x, q.y, q.z, q.w] : [0, 0, 0, 1], i * 4); });
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(R, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; return m;
}
const one = (geo, mat, p = new V(), s = 1, q, order) => inst(geo, mat, [{ p, s, q, t: .5 }], order);
const qe = (x, y, z) => new THREE.Quaternion().setFromEuler(E.set(x, y, z)), qto = d => new THREE.Quaternion().setFromUnitVectors(UPY, d.clone().normalize());
const SPH = (a = 24, b = 16) => new THREE.SphereGeometry(1, a, b);
const CAP = (r, h, a = 6, b = 14) => new THREE.CapsuleGeometry(r, h, a, b);
class Stage { constructor(name, unit, w0, w1) { Object.assign(this, { name, unit, w0, w1, labels: [], bg: [.02, .03, .02], az: 0, el: .4, fog: [1.6, 4] }); this.scene = new THREE.Scene(); } add(...m) { this.scene.add(...m); return this; } label(t, p, w0 = 0, w1 = 1e9) { this.labels.push({ t, p, w0, w1 }); return this; } }

// --- 1. the leaf ----------------------------------------------------------------------------------------------
const LV = /* glsl */`varying vec3 vP,vN; varying vec2 vUv; varying float vK; attribute float aK; void main(){vP=position;vN=normal;vUv=uv;vK=aK;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const LF = HEAD + /* glsl */`varying vec3 vP,vN; varying vec2 vUv; varying float vK; uniform vec3 uSun; uniform float uCut;
vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
float vor(vec2 x){vec2 n=floor(x),f=fract(x),mg,mr;float md=8.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=vec2(i,j),r=g+h2(n+g)*.85-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}md=8.;for(int j=-2;j<3;j++)for(int i=-2;i<3;i++){vec2 g=mg+vec2(i,j),r=g+h2(n+g)*.85-f;if(dot(mr-r,mr-r)>1e-4)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}return md;}
float ln(float d,float w,float aa){return 1.-smoothstep(w*.4,w+aa,d);}
// vein relief: midrib, looping side veins, then finer nets. p in metres along (y) and across (x) the leaflet
vec3 veins(vec2 p,float aa){float ax=abs(p.x),m=ln(ax,.0011*(1.1-p.y*2.6),aa);float sg=step(0.,p.x);
 float s=p.y-ax*.62-ax*ax*9.+sg*.006;float q=.0165;float id=floor(s/q);float sd=abs(fract(s/q)-.5)*q*.80;float sec=ln(sd,.00034*(1.25-ax*18.),aa)*smoothstep(.0,.0008,ax);
 float lat=(s/q-id-.5)*q;vec2 t=vec2(ax*150.+sin(lat*500.+id*3.)*.5+id*7.,lat*105.+id*5.);float ter=ln(vor(t)/125.,.00011,aa)*.75;
 float qu=ln(vor(p*520.+3.)/520.,.000045,aa)*.55;float fi=ln(vor(p*1500.+9.)/1500.,.000014,aa)*.4;return vec3(max(m,sec),ter,max(qu*smoothstep(.0012,.0003,aa),fi*smoothstep(.0002,.00005,aa)));}
void main(){vec3 v=normalize(cameraPosition-vP),n=normalize(vN);bool under=dot(n,v)<0.;if(under)n=-n;vec2 p=vUv;float aa=max(length(fwidth(p))*.7,1e-7);
 if(vK>.5){vec3 al=mix(vec3(.10,.16,.045),vec3(.16,.09,.045),smoothstep(1.5,2.,vK));float d=max(dot(n,uSun),0.);gl_FragColor=vec4(al*(vec3(3.2,3.,2.5)*d+vec3(.4,.46,.55)*(.5+.5*n.y)),1.);return;}
 vec3 w=veins(p,aa);float hgt=w.x*1.+w.y*.5+w.z*.3;
 vec3 T=normalize(dFdx(vP)),B=normalize(dFdy(vP));vec2 e=vec2(max(aa*1.5,2e-6),0.);vec3 wx=veins(p+e.xy,aa),wy=veins(p+e.yx,aa);float gx=(wx.x+wx.y*.5+wx.z*.3-hgt),gy=(wy.x+wy.y*.5+wy.z*.3-hgt);
 vec3 du=dFdx(vP)*0.;vec2 dx=dFdx(p),dy=dFdy(p);float dt=dx.x*dy.y-dx.y*dy.x;vec3 pu=(dFdx(vP)*dy.y-dFdy(vP)*dx.y)/dt,pv=(dFdy(vP)*dx.x-dFdx(vP)*dy.x)/dt;pu=normalize(pu);pv=normalize(pv);
 float q1=fb(vec3(p*90.,1.)),q2=fb(vec3(p*900.,2.)),q3=fb(vec3(p*9000.,4.));vec3 nn=normalize(n+(pu*gx+pv*gy)*(under?-.7:.42)+((q1-.5)*.18+(q2-.5)*.10)*pu);
 float cell=vor(p*38000.)/1.;float cz=smoothstep(4e-5,6e-6,aa);nn=normalize(nn+pu*(vor((p+vec2(2e-6,0.))*38000.)-cell)*1.2*cz+pv*(vor((p+vec2(0.,2e-6))*38000.)-cell)*1.2*cz);
 vec3 g=mix(vec3(.030,.098,.016),vec3(.060,.150,.026),q1*.8+q2*.3);g*=.86+.28*q3;vec3 vc=vec3(.135,.205,.060);vec3 al=mix(g,vc,sat1(w.x)*.75);al=mix(al,vc*.62,w.y*.55);al=mix(al,vc*.40,w.z*.5);
 al=mix(al,al*vec3(1.25,.9,.5),smoothstep(.62,.78,fb(vec3(p*55.,9.)))*.35);al*=mix(1.,.74+.45*smoothstep(0.,.35,cell),cz);if(under)al=mix(al,vec3(.10,.17,.07),.6);
 float ndl=dot(nn,uSun);vec3 sunC=vec3(3.3,3.0,2.5);float sh=1.;vec3 c=al*(sunC*max(ndl,0.)+mix(vec3(.14,.17,.09),vec3(.45,.51,.70),nn.y*.5+.5));
 if(under){float th=1.-.55*w.x-.3*w.y;c+=al*vec3(1.8,2.4,.4)*sunC*sat1(-dot(nn,uSun)+.1)*.55*th;}
 vec3 h=normalize(uSun+v);float nh=max(dot(nn,h),0.);float ro=.34+.18*q2;float a2=ro*ro*ro*ro;float D=a2/(PI*pow(max(nh*nh*(a2-1.)+1.,1e-6),2.));c+=sunC*min(D,7.)*.030*max(ndl,0.);
 float fr=.03+.6*pow(clamp(1.-dot(nn,v),0.,1.),5.);vec3 r=reflect(-v,nn);c+=mix(vec3(.08,.12,.05),vec3(.55,.62,.78),smoothstep(-.2,.5,r.y))*fr*.8;gl_FragColor=vec4(c,1.);}`.replace('vec2 h2(', 'float sat1(float x){return clamp(x,0.,1.);}\nvec2 h2(');

function leafStage() {
  const S = new Stage('leaf', 1, 3, .0016), P = [], N = [], T = [], K = [], I = [], r = rng(12);
  // one leaflet: ovate-oblong, rounded base, drawn-out tip; matrix places it
  const leaflet = (m, Ln, Wd, fold, droop, hero) => {
    const nu = hero ? 60 : 24, nv = hero ? 30 : 10, b = P.length / 3, p = new V(), at = (t, s, o) => { const w = Wd * (Math.pow(Math.sin(Math.PI * Math.pow(clamp(t), .72)), .78)) * (1 - .62 * smooth(.70, 1, t)) + (t > .97 ? 0 : .0008), x = s * w / 2; return o.set(x, -droop * t * t * Ln - Math.abs(x) * fold + (hero ? .0008 : .0013) * Math.sin(t * 19 + s * 2) * s * s, t * Ln - Ln * .42); };
    const a = new V(), c = new V(), n = new V(); for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const t = i / nu, s = j / nv * 2 - 1; at(t, s, p); at(Math.min(t + .01, 1), s, a); at(t, s + .02, c); if (t > .985) { at(t - .02, s, a); a.subVectors(p, a); } else a.sub(p); c.sub(p); n.crossVectors(a, c).normalize(); if (n.lengthSq() < .5) n.set(0, 1, 0); if (n.y < 0) n.negate(); T.push(p.x, p.z + Ln * .42); p.applyMatrix4(m); n.transformDirection(m); P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); K.push(0); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = b + i * (nv + 1) + j; I.push(q, q + nv + 1, q + 1, q + 1, q + nv + 1, q + nv + 2); }
  };
  const tube = (pts, r0, r1, k) => { let pv = -1, f = new V(1, .2, .1); pts.forEach((p, i) => { const t = i / (pts.length - 1), d = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), b = d.clone().cross(f).normalize(); f = b.clone().cross(d); const id = P.length / 3, rr = mix(r0, r1, t) * (i === 0 || i === pts.length - 1 ? 1.35 : 1); for (let a = 0; a < 10; a++) { const c = Math.cos(a * .6283), s = Math.sin(a * .6283), n = f.clone().multiplyScalar(c).addScaledVector(b, s); P.push(p.x + n.x * rr, p.y + n.y * rr, p.z + n.z * rr); N.push(n.x, n.y, n.z); T.push(0, 0); K.push(k); } if (pv >= 0) for (let a = 0; a < 10; a++) I.push(pv + a, id + a, pv + (a + 1) % 10, pv + (a + 1) % 10, id + a, id + (a + 1) % 10); pv = id; }); };
  // compound leaves around a twig tip; leaflet 4 of the first leaf carries the zoom target
  const node = new V(.085, -.075, -.30), frame = (o, dir, nrm) => { const z = dir.clone().normalize(), x = nrm.clone().cross(z).normalize(), y = z.clone().cross(x); return new THREE.Matrix4().makeBasis(x, y, z).setPosition(o); };
  const compound = (az, el, len, pairs, ll, isHero) => {
    const d = new V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), side = new V().crossVectors(UPY, d).normalize(), up = new V().crossVectors(d, side), pt = t => node.clone().addScaledVector(d, len * t).add(new V(0, -.16 * t * t * len, 0)), pts = []; for (let i = 0; i <= 12; i++) pts.push(pt(i / 12)); tube(pts, .0026, .0012, 1);
    for (let i = 1; i <= pairs; i++) for (const s of i === pairs ? [0] : [-1, 1]) { const t = .34 + .66 * i / pairs, b = pt(t), q = d.clone().multiplyScalar(s ? .55 : 1).addScaledVector(side, s * .85).add(new V(0, -.10 - r() * .16, 0)).normalize(), L0 = ll * (.8 + .3 * r()), st = b.clone().addScaledVector(q, .030), nn = up.clone().addScaledVector(side, (r() - .5) * .5).addScaledVector(d, (r() - .5) * .3); tube([b, b.clone().addScaledVector(q, .015).add(new V(0, .001, 0)), st], .0013, .001, 1); const c = st.clone().addScaledVector(q, L0 * .42); if (!isHero || c.distanceTo(new V()) > .11) leaflet(frame(c, q, nn), L0, L0 * (.30 + .04 * r()), .10 + r() * .22, .06 + r() * .14, false); }
  };
  const hd = new V(-.42, -.05, .9).normalize(); leaflet(frame(new V(0, 0, 0), hd, new V(.05, 1, .06)), .205, .062, .10, .05, true); { const b = new V().addScaledVector(hd, -.086); tube([b, b.clone().addScaledVector(hd, -.014).add(new V(0, -.001, 0)), b.clone().addScaledVector(hd, -.034).add(new V(.004, -.006, -.004))], .001, .0014, 1); }
  compound(-.12, .30, .40, 5, .19, true); compound(1.35, .16, .38, 5, .18); compound(-1.45, .25, .40, 5, .19); compound(2.5, .42, .36, 4, .17); compound(-2.5, .1, .38, 5, .18); compound(.6, -.32, .4, 5, .185); compound(-.75, -.45, .38, 5, .18); tube([new V(.12, -1.2, -.5), new V(.13, -.8, -.42), new V(.10, -.4, -.35), node.clone()], .009, .005, 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(K), 1)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: LV, fragmentShader: LF, side: THREE.DoubleSide, uniforms: { ...L, uC: { value: C(1, 1, 1) }, uAl: { value: 1 }, uRough: { value: .4 }, uTrans: { value: 0 }, uRim: { value: 0 }, uClip: { value: new THREE.Vector4() }, uSun: U.uSun, uCut: { value: 0 } } })); m.frustumCulled = false; S.add(m);
  S.overlay = true; S.label('Midrib', new V().addScaledVector(hd, .045).add(new V(0, .001, 0)), .02, .5).label('Drip tip sheds rain', new V().addScaledVector(hd, .115).add(new V(0, -.012, 0)), .12, .6).label('Side vein', new V(.013, .001, .012), .012, .11).label('Vein net feeds every patch', new V(-.0012, .0003, .0009), .002, .012); return S;
}

// --- 2. tissue: a razor cut through the leaf. unit 100 micrometres ----------------------------------------------
function tissueStage() {
  const S = new Stage('tissue', 1e-4, 45, .8), r = rng(4), X = 17; S.bg = [.030, .052, .022]; S.fog = [1.5, 5];
  const top = .72, deep = -2.05;                                      // epidermis top and bottom, target cell at the origin
  const wall = M({ c: [.36, .56, .20], a: .07, rough: .3, rim: .12, trans: .3 }), epiB = 'al*=.9+.2*fb(vP*9.);';
  // solid slab behind the cells, so the interior looks like packed tissue
  const back = [], cell = [], plast = [], ep = [], spong = [], spPl = []; const q = new THREE.Quaternion();
  for (let row = 0; row < 7; row++) for (let i = -X / .165; i < X / .165; i++) {
    const x = i * .165 + (row & 1) * .082, z = -row * .15; if (row === 0 && Math.abs(x) < .05 && 0) continue; const j = (r() - .5) * .03, h1 = .70 + r() * .10;
    const c = { p: new V(x + j * .5, .02 + (r() - .5) * .05, z), s: [.076, h1 / .92 * .5 * .92, .076], t: r() }; if (row === 0 && i === 0) { c.p.set(0, 0, 0); c.s[1] = .36; } if (Math.abs(x) > 6 && row > 1) continue;
    (row < 2 ? cell : back).push(c); const c2 = { p: new V(x + .06 + j, -.69 + (r() - .5) * .08, z), s: [.080, .27 + r() * .04, .080], t: r() }; (row < 2 ? cell : back).push(c2);
    if (row < 2 && Math.abs(x) < 7) for (const k of [c, c2]) { const hh = k.s[1], n = Math.round(hh * 88); for (let m = 0; m < n; m++) { const a = m * 2.39996 + r(), y = (m + .5) / n * 2 - 1, cap = Math.sqrt(Math.max(.05, 1 - Math.pow(Math.abs(y), 6))); const d = new V(Math.cos(a), 0, Math.sin(a)); if (row && d.z < -.3) continue; plast.push({ p: k.p.clone().add(new V(d.x * .056 * cap, y * hh * .9, d.z * .056 * cap)), s: [.026, .012, .022], q: new THREE.Quaternion().setFromUnitVectors(UPY, d), t: r() }); } }
  }
  const caps = CAP(1, 0, 1, 1); const col = new THREE.CapsuleGeometry(.36, 1.28, 6, 14); col.scale(2.78, 1, 2.78);
  S.add(inst(col, M({ c: [.075, .17, .030], rough: .6, body: 'al*=.55+.8*fb(vP*30.);ao=.35+.65*smoothstep(-.95,-.05,vP.z);' }), back), inst(SPH(10, 7), M({ c: [.055, .20, .022], rough: .45, trans: .5 }), plast), inst(col, wall, cell, 3)); caps.dispose();
  // upper epidermis: clear, jigsaw-like cells under a waxy cuticle
  for (let row = 0; row < 5; row++) for (let i = -54; i <= 54; i++) { const x = i * .31 + (row & 1) * .155 + (r() - .5) * .06, z = -row * .27 + .0; ep.push({ p: new V(x, .515, z), s: [.165, .115, .150], t: r() }); }
  const box = new THREE.BoxGeometry(2, 2, 2, 6, 3, 6); { const p = box.attributes.position, v = new V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const l = Math.pow(Math.abs(v.x) ** 5 + Math.abs(v.y) ** 5 + Math.abs(v.z) ** 5, .2); v.divideScalar(l); p.setXYZ(i, v.x, v.y, v.z); } box.computeVertexNormals(); }
  S.add(inst(box, M({ c: [.30, .42, .22], rough: .3, body: epiB + 'ao=.55+.45*smoothstep(.40,.62,vP.y);al*=mix(vec3(1.),vec3(.45,.75,.35),smoothstep(.02,-.1,vP.z));' }), ep));
  const sheet = (y, t) => { const g = new THREE.PlaneGeometry(34, 8, 260, 90); g.rotateX(-Math.PI / 2); g.translate(0, 0, -4 + .16); return g; };
  S.add(one(sheet(), M({ c: [.055, .135, .026], rough: .28, trans: .25, side: THREE.DoubleSide, body: `vec2 q=vP.xz/vec2(.31,.27)+(vec2(fb(vP*2.6),fb(vP*2.6+9.))-.5)*1.5+(vec2(fb(vP*11.),fb(vP*11.+5.))-.5)*.5;float rw=floor(-q.y+.5);q.x+=mod(rw,2.)*.5;vec2 e=abs(fract(q+vec2(.5,.5))-.5);float ed=smoothstep(.40,.50,max(e.x,e.y+.02));n=normalize(n+vec3((fract(q.x+.5)-.5)*.35,0.,(fract(q.y+.5)-.5)*.35));al=mix(al*(.8+.5*fb(vP*4.)),al*.55,ed*.8);` }), new V(0, .635, 0)));
  // spongy layer: lobed cells with air between them
  for (let k = 0; k < 1150; k++) { const x = (r() - .5) * 33.4, z = -.06 - Math.pow(r(), 1.3) * 1.5, y = -1.08 - r() * .74; if (Math.hypot(x - 2.1, (y + 1.05) * 1.0) < .45 || Math.hypot(x + .62, y + 1.92) < .30) continue; const s = .13 + r() * .06; spong.push({ p: new V(x, y, z), s: [s * 1.25, s, s * 1.1], q: qe(r() * 6, r() * 6, r() * 6), t: r() }); if (z > -.55 && Math.abs(x) < 8) for (let m = 0; m < 13; m++) { const d = new V(r() - .5, r() - .5, r() * .8 - .1).normalize(); spPl.push({ p: new V(x, y, z).addScaledVector(d, s * .92), s: [.026, .012, .022], q: new THREE.Quaternion().setFromUnitVectors(UPY, d), t: r() }); } }
  S.add(inst(SPH(26, 18), M({ c: [.10, .21, .045], wob: 1.6, rough: .62, trans: .3, body: 'ao=.30+.70*smoothstep(-1.5,-.1,vP.z);al*=.8+.4*fb(vP*20.);' }), spong), inst(SPH(8, 6), M({ c: [.06, .21, .025], rough: .45 }), spPl));
  // lower epidermis with a stoma
  const lo = []; for (let row = 0; row < 9; row++) for (let i = -60; i <= 60; i++) { const x = i * .28 + (row & 1) * .14; if (Math.abs(x + .62) < .22 && row < 2) continue; lo.push({ p: new V(x, -1.95, -row * .26), s: [.146, .075, .14], t: r() }); } S.add(inst(box, M({ c: [.24, .34, .17], rough: .4, body: epiB }), lo));
  const gc = new THREE.TorusGeometry(.105, .05, 14, 30, Math.PI); S.add(inst(gc, M({ c: [.16, .34, .08], rough: .35, trans: .4 }), [{ p: new V(-.60, -1.94, -.06), s: [1, 1.15, 1.25], q: qe(Math.PI / 2, 0, -Math.PI / 2) }, { p: new V(-.64, -1.94, -.06), s: [1, 1.15, 1.25], q: qe(Math.PI / 2, 0, Math.PI / 2) }]));
  // a small vein, cut across: thick xylem pipes above, phloem below, sheath around
  const pipe = new THREE.CylinderGeometry(1, 1, 3.4, 22, 1, true); pipe.rotateX(Math.PI / 2); pipe.translate(0, 0, -1.68); const ring = new THREE.RingGeometry(.72, 1, 26), vx = new V(2.1, -1.05, 0), xy = [], sh = [], ph = [];
  for (let i = 0; i < 15; i++) { const a = -Math.PI * .02 + i % 5 / 4 * Math.PI, R = .08 + Math.floor(i / 5) * .075; xy.push({ p: vx.clone().add(new V(Math.cos(a) * R * 1.15, .03 + Math.sin(a) * R, .02)), s: [.042 + r() * .012, .042 + r() * .012, 1], t: r() }); }
  for (let i = 0; i < 16; i++) { const a = Math.PI + (i % 8 + .5) / 8 * Math.PI, R = .09 + Math.floor(i / 8) * .07; ph.push({ p: vx.clone().add(new V(Math.cos(a) * R * 1.2, -.02 + Math.sin(a) * R, .0)), s: [.030, .030, 1], t: r() }); } for (let i = 0; i < 17; i++) { const a = i / 17 * 6.283; sh.push({ p: vx.clone().add(new V(Math.cos(a) * .35, Math.sin(a) * .33, -.03)), s: [.066, .062, 1], t: r() }); }
  const cf = (lst, c, c2) => { S.add(inst(pipe, M({ c, rough: .5, side: THREE.DoubleSide, body: 'if(bk)al*=.35;' }), lst), inst(ring, M({ c: c2, rough: .5, side: THREE.DoubleSide }), lst.map(o => ({ ...o, p: o.p.clone().add(new V(0, 0, .02)) })))); }; cf(xy, [.42, .20, .12], [.62, .34, .22]); cf(ph, [.30, .34, .14], [.44, .50, .24]);
  S.add(inst(pipe, M({ c: [.24, .36, .14], rough: .5 }), sh), inst(new THREE.CircleGeometry(1, 22), M({ c: [.30, .44, .18], rough: .5, body: 'al*=.8+.5*smoothstep(.6,.95,length(vL.xy));' }), sh.map(o => ({ ...o, p: o.p.clone().add(new V(0, 0, .021)) }))));
  S.add(one(new THREE.PlaneGeometry(33, 2.6), M({ c: [.012, .022, .008], rough: 1 }), new V(0, -.75, -1.7)));
  S.label('Waxy cuticle', new V(-1.3, .64, .1), 1.6, 7).label('Upper epidermis', new V(-.55, .5, .1), 1.4, 5).label('Palisade cells, packed with chloroplasts', new V(.42, .1, .08), 1.2, 6).label('Spongy cells and air spaces', new V(-1.15, -1.35, 0), 2.2, 7).label('Stoma, the pore for gas and water', new V(-.62, -1.98, 0), 2.6, 7).label('Vein: xylem brings water, phloem takes sugar', new V(2.1, -1.0, .05), 3.2, 9); return S;
}

// --- 3. one palisade cell. unit 1 micrometre --------------------------------------------------------------------
function cellStage() {
  const S = new Stage('cell', 1e-6, 130, 5.5), r = rng(8); S.bg = [.024, .046, .018]; S.fog = [1.7, 4.5]; S.offset = new V(0, 0, 0);
  // the target chloroplast sits at the origin; the cell axis runs vertically behind it
  const A = new V(-5.0, 1, -3.2), R = 7.6, H = 28, cut = new THREE.Vector4(.30, 0, .954, 0); cut.w = .30 * A.x + .954 * A.z + 1.0;
  const cap = CAP(1, 1, 18, 60), shell = (rr, hh) => { const g = new THREE.CapsuleGeometry(rr, 2 * (hh - rr), 20, 64, 1); return g; }; cap.dispose();
  const wallN = 'al*=.8+.4*fb(vec3(vP.x*.8,vP.y*.25,vP.z*.8)*2.);if(bk)ao=.72;';
  S.add(one(shell(R + .55, H + .55), M({ c: [.30, .46, .16], rough: .55, side: THREE.DoubleSide, clip: cut, body: wallN, trans: .3 }), A), one(shell(R, H), M({ c: [.42, .56, .26], rough: .5, side: THREE.DoubleSide, clip: cut, body: wallN + 'ao*=.9;' }), A));
  // cut faces of the wall
  const nb = []; for (const [x, z] of [[-16.3, 0], [16.3, 0], [8.2, -14.5], [-8.2, -14.5]]) nb.push({ p: A.clone().add(new V(x, (r() - .5) * 6, z)), s: 1 }); S.add(inst(shell(R + .4, H), M({ c: [.20, .36, .10], a: .10, rough: .4, rim: .15, trans: .4, body: 'al*=.6+.8*fb(vP*.35);' }), nb, 1));
  const npl = []; for (const n of nb) for (let i = 0; i < 90; i++) { const a = i * 2.39996, y = ((i + .5) / 90 * 2 - 1) * (H - 4), d = new V(Math.cos(a), 0, Math.sin(a)); npl.push({ p: n.p.clone().add(new V(d.x * (R - 1.9), y, d.z * (R - 1.9))), s: [2.3 + r() * .5, 1.1, 1.9], q: new THREE.Quaternion().setFromUnitVectors(UPY, d), t: r() }); } S.add(inst(SPH(16, 10), M({ c: [.040, .15, .022], rough: .6, body: 'al*=.7+.6*fb(vL*5.);' }), npl));
  const chl = new THREE.SphereGeometry(1, 28, 18), pl = [], keep = p => cut.x * p.x + cut.z * p.z < cut.w + 1.6;
  pl.push({ p: new V(0, 0, 0), s: [2.6, 1.35, 2.1], q: qe(Math.PI / 2 - .25, .15, 0), t: .5 });
  for (let i = 0; i < 74; i++) { const a = i * 2.39996 + .4, y = ((i + .5) / 74 * 2 - 1) * (H - 3.2), cp = Math.abs(y) > H - R ? Math.sqrt(Math.max(.05, 1 - ((Math.abs(y) - H + R) / R) ** 2)) : 1, d = new V(Math.cos(a), 0, Math.sin(a)), p = A.clone().add(new V(d.x * (R - 1.7) * cp, y, d.z * (R - 1.7) * cp)); if (p.length() < 5.2 || !keep(p) || p.distanceTo(A.clone().add(new V(2.6, -13.5, .4))) < 5) continue; pl.push({ p, s: [2.3 + r() * .5, 1.15 + r() * .25, 1.9 + r() * .4], q: new THREE.Quaternion().setFromUnitVectors(UPY, d).multiply(qe(0, r() * 6, 0)), t: r() }); }
  S.add(inst(chl, M({ c: [.060, .245, .028], rough: .38, trans: .55, move: .10, body: 'float g=0.;vec3 q=vL*vec3(6.5,3.,6.5);vec3 ii=floor(q),ff=fract(q)-.5;g=smoothstep(.42,.22,length(ff.xz+(vec2(h1(ii),h1(ii+7.))-.5)*.4));al=mix(al*1.25,al*.42,g*.75);al*=.85+.3*fb(vL*5.);' }), pl));
  // vacuole, nucleus, and the small organelles in the thin layer of cytoplasm
  S.add(one(shell(4.6, 23.5), M({ c: [.34, .52, .55], a: .20, rough: .12, rim: .5, body: 'al*=.9+.2*fb(vP*.4);' }), A.clone().add(new V(-1.2, 2, -.8)), 1, undefined, 4));
  const nu = A.clone().add(new V(2.6, -13.5, .4)); S.add(one(SPH(48, 32), M({ c: [.34, .23, .42], rough: .5, body: 'vec3 q=vL*13.;vec3 i=floor(q);float d=length(fract(q)-.5);al=mix(al,al*.45,smoothstep(.36,.20,d));al*=.8+.4*fb(vL*4.);', clip: new THREE.Vector4(.45, .35, .82, .45 * nu.x + .35 * nu.y + .82 * nu.z + 1.4), side: THREE.DoubleSide }), nu, 3.1));
  S.add(one(SPH(40, 26), M({ c: [.52, .40, .58], rough: .7, clip: new THREE.Vector4(.45, .35, .82, .45 * nu.x + .35 * nu.y + .82 * nu.z + 1.3), side: THREE.DoubleSide, body: 'al*=.5+1.*fb(vP*2.4);' }), nu, 2.9), one(SPH(), M({ c: [.30, .13, .32], rough: .6, body: 'al*=.8+.4*fb(vP*4.);' }), nu.clone().add(new V(-.3, .2, .4)), 1.05), one(new THREE.CircleGeometry(2.58, 48), M({ c: [.42, .30, .50], rough: .8, body: 'float h=fb(vP*2.2);al=mix(al*.55,al*1.25,smoothstep(.35,.62,h));' }), nu.clone().add(new V(.45, .35, .82).multiplyScalar(1.24)), 1, new THREE.Quaternion().setFromUnitVectors(new V(0, 0, 1), new V(.45, .35, .82).normalize())));
  const mi = [], per = [], er = [], gol = []; const ring = (n, f) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, y = (r() * 2 - 1) * (H - 5), rr = 5.2 + r() * 1.4, p = A.clone().add(new V(Math.cos(a) * rr, y, Math.sin(a) * rr)); if (!keep(p) || p.length() < 3.4 || p.distanceTo(nu) < 4) continue; f(p); } };
  ring(170, p => mi.push({ p, s: [.42, .42, .42 + r() * .25], q: qe(r() * 6, r() * 6, r() * 6), t: r() })); ring(46, p => per.push({ p, s: .45 + r() * .15, t: r() })); ring(320, p => er.push({ p, s: .10 + r() * .06, t: r() }));
  S.add(inst(CAP(.8, 1.7), M({ c: [.52, .20, .08], rough: .45, move: .22, body: 'al*=.8+.35*sin(vL.y*22.+fb(vL*4.)*3.);' }), mi), inst(SPH(16, 12), M({ c: [.55, .48, .22], rough: .4, move: .18 }), per), inst(SPH(8, 6), M({ c: [.50, .52, .36], rough: .6, move: .3 }), er));
  const erG = new THREE.PlaneGeometry(1, 1, 60, 10); { const p = erG.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) * 4.4, y = p.getY(i) * 4.6; p.setXYZ(i, Math.sin(a) * (1 + .05 * Math.sin(y * 3)), y * .5, Math.cos(a) * (1 + .05 * Math.sin(a * 6 + y * 2))); } erG.computeVertexNormals(); }
  S.add(inst(erG, M({ c: [.36, .42, .52], rough: .5, side: THREE.DoubleSide, body: 'vec3 q=vP*5.;al=mix(al,vec3(.16,.14,.22),smoothstep(.30,.16,length(fract(q)-.5)));' }), [3.5, 3.95, 4.4].map((s, i) => ({ p: nu, s: [s, 2.4 - i * .4, s], q: qe(0, .55 + i * .12, 0) }))));
  for (const gp of [new V(2.2, 13.5, 1.6), new V(-7.6, -21, 1.2)]) for (let k = 0; k < 5; k++) gol.push({ p: A.clone().add(gp).add(new V(0, k * .26, 0)), s: [1.1 - Math.abs(k - 2) * .1, .07, .85], t: k / 5 }); S.add(inst(new THREE.TorusGeometry(.62, .42, 10, 32).rotateX(Math.PI / 2), M({ c: [.62, .45, .14], rough: .4 }), gol));
  S.label('Cell wall', A.clone().add(new V(-7.6, 14, 2.5)), 26, 120).label('Vacuole: water and pigments', A.clone().add(new V(-2, 7, 3)), 22, 110).label('Nucleus', nu.clone().add(new V(0, .6, 2.2)), 16, 110).label('Chloroplast', new V(0, .6, 1.4), 9, 90).label('Mitochondrion', (mi.find(o => o.p.length() < 11 && o.p.z > -4) || mi[0]).p, 9, 34).label('Golgi stack', A.clone().add(new V(2.2, 14, 1.8)), 16, 80); return S;
}

// --- 4. chloroplast. unit 1 micrometre ---------------------------------------------------------------------------
function plastidStage() {
  const S = new Stage('chloroplast', 1e-6, 8, .42), r = rng(3); S.bg = [.018, .050, .016]; S.fog = [2.2, 6];
  const c0 = new V(-.35, -.12, -.55), R = [2.6, 1.25, 1.75], cut = new THREE.Vector4(0, .50, .866, .5 * c0.y + .866 * c0.z + .62), inside = (p, k = 1) => ((p.x - c0.x) / R[0]) ** 2 + ((p.y - c0.y) / R[1]) ** 2 + ((p.z - c0.z) / R[2]) ** 2 < k, open = p => .5 * p.y + .866 * p.z < cut.w + .12;
  const env = (k, c) => one(SPH(96, 64), M({ c, rough: .4, clip: cut, side: THREE.DoubleSide, body: 'al*=.85+.3*fb(vP*7.);if(bk){al*=vec3(.75,.95,.6);ao=.55;}', trans: .4 }), c0, [R[0] * k, R[1] * k, R[2] * k]); S.add(env(1, [.20, .42, .12]), env(.965, [.26, .50, .17]));
  const disc = new THREE.CylinderGeometry(1, 1, 1, 30, 1); { const p = disc.attributes.position, n = disc.attributes.normal; for (let i = 0; i < p.count; i++) if (Math.abs(n.getY(i)) < .5) p.setXYZ(i, p.getX(i) * 1.02, p.getY(i), p.getZ(i) * 1.02); }
  const D = [], stacks = []; const put = (p, n, rad) => { stacks.push({ p, n, rad }); for (let k = 0; k < n; k++) D.push({ p: p.clone().add(new V((r() - .5) * .018, (k - (n - 1) / 2) * .0205, (r() - .5) * .018)), s: [rad * (.95 + .1 * r()), .0165, rad * (.95 + .1 * r())], t: r() }); };
  put(new V(0, 0, 0), 14, .235); for (let i = 0; i < 2600 && stacks.length < 64; i++) { const p = new V(c0.x + (r() * 2 - 1) * R[0], c0.y + (r() * 2 - 1) * R[1], c0.z + (r() * 2 - 1) * R[2]), rad = .20 + r() * .06, n = 7 + Math.floor(r() * 13); if (!inside(p, .68) || !open(p.clone().add(new V(0, .1, .1)))) continue; if (stacks.some(s => Math.hypot(s.p.x - p.x, s.p.z - p.z) < s.rad + rad + .05 && Math.abs(s.p.y - p.y) < .36)) continue; put(p, n, rad); }
  S.add(inst(disc, M({ c: [.055, .235, .022], rough: .42, trans: .25, body: 'al*=mix(.62,1.12,smoothstep(.2,.5,abs(vL.y)));al*=.85+.35*fb(vP*30.);' }), D));
  // stroma lamellae: single membranes that join neighbouring stacks
  const lam = [], pg = [], ri = [], st = []; for (const a of stacks) { const near = stacks.filter(b => b !== a).sort((x, y) => x.p.distanceTo(a.p) - y.p.distanceTo(a.p)).slice(0, 4); for (const b of near) for (let k = 0; k < 3; k++) { const u = a.p.clone().add(new V(0, (r() - .5) * a.n * .018, 0)), v = b.p.clone().add(new V(0, (r() - .5) * b.n * .018, 0)), d = v.clone().sub(u), l = d.length(); if (l > 1) continue; const z = d.clone().normalize(), x = new V().crossVectors(UPY, z).normalize(), y = new V().crossVectors(z, x); lam.push({ p: u.clone().add(v).multiplyScalar(.5), s: [.13 + r() * .10, .010, l / 2], q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), t: r() }); } }
  const bx = new THREE.BoxGeometry(2, 1, 2, 1, 1, 1); S.add(inst(bx, M({ c: [.11, .33, .05], rough: .45, trans: .3 }), lam));
  for (let i = 0; i < 5200; i++) { const p = new V(c0.x + (r() * 2 - 1) * R[0], c0.y + (r() * 2 - 1) * R[1], c0.z + (r() * 2 - 1) * R[2]); if (!inside(p, .88) || !open(p) || p.length() < .3) continue; if (stacks.some(s => Math.hypot(s.p.x - p.x, s.p.z - p.z) < s.rad + .02 && Math.abs(s.p.y - p.y) < s.n * .011 + .02)) continue; if (i % 38 === 0) pg.push({ p, s: .035 + r() * .045, t: r() }); else ri.push({ p, s: .011 + r() * .005, t: r() }); }
  for (const p of [new V(-1.55, .05, -.55), new V(1.15, -.35, -.5), new V(.4, .62, -1.1)]) st.push({ p, s: [.42, .19, .30], q: qe(.2, r() * 3, .15), t: r() });
  S.add(inst(SPH(14, 10), M({ c: [.66, .52, .13], rough: .3 }), pg), inst(SPH(6, 5), M({ c: [.42, .46, .26], rough: .7 }), ri), inst(SPH(40, 28), M({ c: [.68, .68, .60], rough: .35, body: 'al*=.92+.1*sin(length(vL.xz-.2)*34.);' }), st));
  S.label('Double envelope', new V(-2.4, .55, -.35), 3.2, 9).label('Granum: a stack of thylakoids', new V(.02, .16, .2), .8, 5).label('Starch grain', st[0].p.clone().add(new V(0, .1, .25)), 2.2, 8).label('Lamella joining two stacks', lam.sort((a, b) => a.p.length() - b.p.length())[3].p, .8, 3.4).label('Oil droplet', (pg.filter(o => o.p.length() < 1.5)[0] || pg[0]).p, 1.2, 4).label('Ribosomes', (ri.filter(o => o.p.length() < .6 && o.p.z > 0)[0] || ri[0]).p, .6, 2); return S;
}

// --- 5. thylakoid membranes. unit 1 nanometre ---------------------------------------------------------------------
function atomPoints(list, mat, order) { // ray-traced spheres on billboards; rows: x y z radius r g b flag
  const n = list.length / 8, g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedInterleavedBuffer(new Float32Array(list), 8); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(a, 4, 0)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(a, 4, 4)); g.instanceCount = n; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order || 0; return m;
}
function atomMat(o = {}) {
  return new THREE.ShaderMaterial({ transparent: !!o.a, uniforms: { ...L, uC: { value: C(1, 1, 1) }, uAl: { value: o.a || 1 }, uRough: { value: o.rough ?? .35 }, uTrans: { value: 0 }, uRim: { value: o.rim ?? .12 }, uClip: { value: new THREE.Vector4() }, uGrow: o.grow || { value: 1 }, uPeel: o.peel || { value: 0 }, uNear: { value: 0 } },
    vertexShader: HEAD + `attribute vec4 iA,iC; uniform float uGrow,uPeel; varying vec3 vCe,vCol; varying vec2 vQ; varying float vR,vA; void main(){float r=iA.w*uGrow;vec4 c=viewMatrix*vec4(iA.xyz,1.);vA=1.;
      if(iC.w<.5&&uPeel>0.){float d=length(iA.xyz);vec3 e=normalize(cameraPosition);float f=dot(iA.xyz,e);float ax=length(iA.xyz-e*f);float k=smoothstep(uPeel*1.0,uPeel*1.5,f>-4.?ax:d);r*=k;}
      vR=r;vCe=c.xyz;vQ=position.xy;vCol=iC.rgb;vec3 z=normalize(-c.xyz),x=normalize(cross(vec3(0.,1.,0.),z)),y=cross(z,x);vec3 p=c.xyz+(x*position.x+y*position.y)*r*1.08+z*r*.0;gl_Position=r<=1e-4?vec4(2.):projectionMatrix*vec4(p,1.);}`,
    fragmentShader: HEAD + `uniform mat4 projectionMatrix,viewMatrix2; varying vec3 vCe,vCol; varying vec2 vQ; varying float vR,vA; void main(){float q=dot(vQ,vQ)*1.1664;if(q>1.)discard;vec3 z=normalize(-vCe),x=normalize(cross(vec3(0.,1.,0.),z)),y=cross(z,x);vec3 n=normalize(x*vQ.x*1.08+y*vQ.y*1.08+z*sqrt(1.-q));vec3 p=vCe+n*vR;vec4 cp=projectionMatrix*vec4(p,1.);gl_FragDepth=clamp(cp.z/cp.w*.5+.5,0.,1.);
      vec3 w=normalize((vec4(n,0.)*viewMatrix).xyz),v=normalize((vec4(z,0.)*viewMatrix).xyz);vec3 c=shade(vCol,w,v,.55+.45*sqrt(1.-q));float f=smoothstep(uFog.x,uFog.y,-vCe.z);gl_FragColor=vec4(mix(c,uBg,f),1.);}`.replace('uniform mat4 projectionMatrix,viewMatrix2;', 'uniform mat4 projectionMatrix;') });
}
function membraneStage(lh) {
  const S = new Stage('membrane', 1e-9, 520, 9.5), r = rng(17); S.bg = [.014, .040, .020]; S.fog = [1.8, 5]; const gap = 20.5, bil = 4, lum = 7.5; // membrane pair spacing
  // slabs: each thylakoid is two bilayers around a lumen; the target protein sits in the upper bilayer of the middle one
  const half = lum / 2 + bil / 2, slab = [], prot = { psii: [], lhc: [], cyt: [], psi: [], atp: [], atpH: [] }, W = 236;
  for (let k = -5; k <= 5; k++) for (const s of [0, 1]) slab.push({ p: new V(0, k * gap - s * (lum + bil), 0), s: [1, 1, 1], t: r(), e: s });
  const sg = new THREE.CylinderGeometry(W, W, bil, 200, 1), body = `float cy=vL.y/${bil / 2}.;float sd=step(abs(vN.y),.5);
    // cut edge: head groups outside, tails inside. broad faces: a mosaic of lipid heads
    float hd=smoothstep(.52,.72,abs(cy));if(vP.y<101.)ao=mix(.10,1.,smoothstep(-15.,2.5,vP.z));float near=smoothstep(105.,42.,uW);vec2 g=vL.xz*1.18;vec2 ci=floor(g+vec2(0.,mod(floor(g.x),2.)*.5));vec2 f=vec2(fract(g.x)-.5,fract(g.y+mod(floor(g.x),2.)*.5)-.5);float dt=length(f);
    vec3 face=al*(.9+.3*fb(vP*.05));face=mix(face,face*mix(.55,1.25,smoothstep(.50,.12,dt)),near);n=normalize(mix(n,normalize(n+vec3(f.x,0.,f.y)*1.5),near*(1.-sd)));
    float th=atan(vL.z,vL.x)*${W}.*1.25;float tl=.62+.38*sin(th*6.283+sin(vL.y*5.)*.7);vec3 edge=mix(vec3(.52,.46,.24)*mix(1.,tl,near),al*1.35*mix(1.,.7+.5*abs(sin(th*3.1416)),near),hd);al=mix(face,edge,sd);`;
  const clipZ = new THREE.Vector4(.06, 0, 1, 2.6); // everything in front of the target is cut away
  // open disc edge replaced by a flat cut: draw caps as boxes with the same shader
  const faceG = new THREE.BoxGeometry(2 * W, bil, 2 * W, 1, 1, 1); faceG.translate(0, 0, -W + 2.5);
  const sl = M({ c: [.13, .34, .085], rough: .55, body: body.replace(`atan(vL.z,vL.x)*${W}.`, 'vL.x') }); S.add(inst(faceG, sl, slab)); sg.dispose();
  const blobs = (c, wob = 2.2, rough = .5) => M({ c, wob, rough, body: 'if(vP.y<106.)ao=mix(.14,1.,smoothstep(-16.,2.,vP.z));al*=.75+.5*fb(vL*6.+vP);n=normalize(n+(vec3(fb(vL*7.+3.),fb(vL*7.+9.),fb(vL*7.+17.))-.5)*1.1);' });
  const ok = (x, z, R, L_) => !L_.some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] + R);
  for (const [i, o] of slab.entries()) { const used = [], outer = i < 2 || i >= slab.length - 2, target = Math.abs(o.p.y) < .1; if (target) used.push([0, 0, 5]); const N = outer ? 900 : 620, up = o.e ? -1 : 1;
    for (let k = 0; k < N; k++) { const x = (r() - .5) * 2 * W * .96, z = outer ? 2 - Math.pow(r(), 1.7) * 210 : 2 - r() * 26, t = r(), y = o.p.y; const put = (R, a) => { if (z + R * .5 > 3.5 || !ok(x, z, R, used)) return; used.push([x, z, R]); a(); };
      if (outer && t < .3) put(8, () => prot.psi.push({ p: new V(x, y + up * .6, z), s: [8, 3.6, 7], q: qe(0, r() * 6, 0), t: r() })); else if (outer && t < .55) put(6, () => { prot.atp.push({ p: new V(x, y, z), s: [3, 2.6, 3], t: r() }); prot.atpH.push({ p: new V(x, y + up * 9, z), s: [5, 5, 5], t: r() }); }); else if (t < .62) put(8.5, () => { const q = qe(0, r() * 6, 0), d = new V(4.4, 0, 0).applyQuaternion(q); for (const s of [-1, 1]) prot.psii.push({ p: new V(x + d.x * s, y - up * 1.3, z + d.z * s), s: [5.2, 3.9, 5.4], q, t: r() }); }); else if (t < .72) put(5, () => prot.cyt.push({ p: new V(x, y - up * .4, z), s: [4.2, 3.4, 3.4], q: qe(0, r() * 6, 0), t: r() })); else put(4.2, () => { const a = r() * 6; for (let m = 0; m < 3; m++) prot.lhc.push({ p: new V(x + Math.cos(a + m * 2.094) * 1.9, y, z + Math.sin(a + m * 2.094) * 1.9), s: [2.3, 2.9, 2.3], q: qe(0, a + m * 2.094, 0), t: r() }); }); } }
  const B = SPH(18, 12); S.add(inst(B, blobs([.10, .42, .16]), prot.psii), inst(B, blobs([.24, .58, .07]), prot.lhc), inst(B, blobs([.50, .30, .10]), prot.cyt), inst(B, blobs([.10, .34, .50]), prot.psi), inst(B, blobs([.52, .44, .50]), prot.atp), inst(B, blobs([.58, .46, .54], 1.6), prot.atpH));
  // real coordinates for the target trimer, in nanometres
  const A = []; for (const a of lh.atoms) if (a.k !== 5) { const c = a.k === 2 || a.k === 3 ? [.07, .46, .06] : a.k === 4 ? [.75, .33, .03] : [.34, .52, .16]; A.push((a.x - lh.mg[0]) / 10, (a.y - lh.mg[1]) / 10 , (a.z - lh.mg[2]) / 10, .19, ...c, 1); } S.add(atomPoints(A, atomMat({})));
  S.dy = 0; const pick = (l, f) => (l.filter(o => o.p.z > -14 && Math.abs(o.p.x) < 95).sort((a, b) => f(a) - f(b))[0] || l[0]).p; S.label('Thylakoid membrane', new V(-30, 1.6, 2.6), 60, 420).label('Lumen, inside the sac', new V(26, -(bil / 2 + lum / 2), 0), 45, 260).label('Photosystem II', pick(prot.psii, o => o.p.length()).clone().add(new V(0, 0, 3)), 50, 330).label('Cytochrome b6f', pick(prot.cyt, o => o.p.length()).clone().add(new V(0, 0, 2)), 60, 330).label('Light-harvesting complex', new V(-2, 2.4, 3), 12, 160).label('Lipid bilayer, 4 nm thick', new V(11, 1.5, 2.6), 10, 60); return S;
}

// --- 6 and 7. protein, molecule, atom. unit 1 angstrom --------------------------------------------------------------
const ELR = { C: 1.7, N: 1.55, O: 1.52, S: 1.8, MG: 1.73, P: 1.8 };
function proteinStage(lh) {
  const S = new Stage('protein', 1e-10, 150, 17), names = ['C', 'N', 'O', 'S', 'MG', 'P'], P = [], G = [], r = rng(2); S.bg = [.012, .032, .022]; S.fog = [2, 5.5]; S.peel = { value: 0 };
  for (const a of lh.atoms) { const x = a.x - lh.mg[0], y = a.y - lh.mg[1], z = a.z - lh.mg[2], el = names[a.e] || 'C', R = ELR[el]; let c; if (a.k === 2) c = el === 'MG' ? [.75, .95, .20] : a.f ? [.16, .74, .10] : [.05, .40, .05]; else if (a.k === 3) c = [.16, .42, .05]; else if (a.k === 4) c = [.80, .30, .02]; else if (a.k === 5) c = [.55, .52, .44]; else { c = [.52, .56, .54]; if (el === 'O') c = [.60, .40, .38]; if (el === 'N') c = [.40, .47, .66]; if (el === 'S') c = [.66, .58, .22]; if (a.k === 0) c = c.map(v => v * .86); } (a.k >= 2 && a.k <= 4 ? G : P).push(x, y, z, R * (a.k > 1 ? .95 : .9), ...c, a.k >= 2 && a.k <= 4 ? 1 : 0); }
  S.add(atomPoints(P, atomMat({ peel: S.peel, rough: .55 })), atomPoints(G, atomMat({ rough: .35 })));
  // lipids of the surrounding membrane, schematic
  const l = [], cx = -lh.mg[0], cy = -lh.mg[1], cz = -lh.mg[2]; for (let i = 0; i < 900; i++) { const a = i * 2.39996, R = 47 + Math.sqrt(i) * 3.4, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R; if (z > 34) continue; for (const s of [-1, 1]) { const y0 = cy + s * (19 + r() * 1.5); l.push(x, y0, z, 3.0, .60, .50, .30, 1); for (let k = 1; k < 8; k++) for (const t of [-1.3, 1.3]) l.push(x + t + Math.sin(k * 1.1 + i) * .8, y0 - s * (1.8 + k * 2.15), z + Math.cos(k * 1.3 + i) * .8, 1.75, .30, .29, .22, 1); } } S.add(atomPoints(l, atomMat({ rough: .7 })));
  S.label('Protein scaffold', new V(cx * .7, cy + 12, cz + 18), 45, 150).label('Chlorophyll a', new V(-3, 3, 0), 24, 120).label('Carotenoid guards against excess light', new V(...(() => { let b = null, d = 1e9; for (const a of lh.atoms) if (a.k === 4) { const e = Math.hypot(a.x - lh.mg[0], a.y - lh.mg[1], a.z - lh.mg[2]); if (e < d && e > 9) { d = e; b = a; } } return [b.x - lh.mg[0], b.y - lh.mg[1], b.z - lh.mg[2]]; })()), 26, 110).label('Membrane lipids', new V(cx - 52, cy + 19, cz + 10), 90, 170); return S;
}
function moleculeStage(ch) {
  const S = new Stage('molecule', 1e-10, 26, .34); S.bg = [.008, .020, .018]; S.fog = [3, 9]; S.grow = { value: 1 }; S.cloud = { value: 0 }; const at = ch.atoms.map(a => ({ n: a[0], e: a[1], p: new V(a[2] - ch.mg[0], a[3] - ch.mg[1], a[4] - ch.mg[2]) })), col = { C: [.13, .15, .15], N: [.10, .22, .80], O: [.74, .07, .05], MG: [.22, .78, .16] }, A = [];
  for (const a of at) A.push(a.p.x, a.p.y, a.p.z, a.e === 'MG' ? .56 : a.e === 'C' ? .36 : .38, ...(col[a.e] || col.C), 1); S.add(atomPoints(A, atomMat({ grow: S.grow, rough: .25, rim: .25 })));
  const st = []; for (const [i, j] of ch.bonds) { const a = at[i], b = at[j], d = b.p.clone().sub(a.p), l = d.length(), mg = a.e === 'MG' || b.e === 'MG'; for (const [u, v, w] of [[0, .5, a], [.5, 1, b]]) st.push({ p: a.p.clone().addScaledVector(d, (u + v) / 2), s: [mg ? .075 : .12, l * .25, mg ? .075 : .12], q: qto(d), t: .5, e: w.e === 'N' ? 1 : w.e === 'O' ? 2 : w.e === 'MG' ? 3 : 0 }); }
  S.sticks = inst(new THREE.CylinderGeometry(1, 1, 2, 14, 1, true), M({ c: [1, 1, 1], rough: .3, rim: .2, body: 'al=vS.x<.5?vec3(.13,.15,.15):vS.x<1.5?vec3(.10,.22,.80):vS.x<2.5?vec3(.74,.07,.05):vec3(.22,.78,.16);' }), st); S.add(S.sticks);
  // electron density of the magnesium ion and its neighbours: sums of Slater-type shells, ray-marched
  const near = at.filter(a => a.p.length() < 3.6), arr = near.map(a => new THREE.Vector4(a.p.x, a.p.y, a.p.z, a.e === 'MG' ? 0 : a.e === 'N' ? 1 : 2)); while (arr.length < 24) arr.push(new THREE.Vector4(99, 0, 0, 2)); arr.length = 24;
  const cl = new THREE.Mesh(new THREE.SphereGeometry(3.1, 40, 28), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...L, uA: { value: arr }, uCl: S.cloud }, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `precision highp float; varying vec3 vP; uniform vec4 uA[24]; uniform float uCl,uTime,uW; float hh(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
    // electrons per cubic angstrom; exponents from Slater's rules (Mg 1s 11.7, 2sp 3.93; N 2sp 1.95; C 2sp 1.63 per bohr)
    vec2 rho(vec3 p){float s=0.,c=0.;for(int i=0;i<24;i++){float r=length(p-uA[i].xyz)/.529177;if(r>8.)continue;if(uA[i].w<.5){c+=2.*509.8*exp(-23.4*r)*6.748+8.*98.4*r*r*exp(-7.86*r)*6.748*.0530*6.;}else if(uA[i].w<1.5)s+=5.*2.99*r*r*exp(-3.90*r)*6.748*.106;else s+=4.*1.22*r*r*exp(-3.26*r)*6.748*.106;}return vec2(c,s);}
    void main(){vec3 o=cameraPosition,d=normalize(vP-o);float b=dot(o,d),h=b*b-dot(o,o)+9.61;if(h<0.)discard;h=sqrt(h);float t0=max(-b-h,0.),t1=-b+h;float tc=-b;vec3 acc=vec3(0.);float al=0.;float j=hh(gl_FragCoord.xy)-.5;
     const int N=64;for(int i=0;i<N;i++){float u=(float(i)+.5+j*.8)/float(N)*2.-1.;float w=(t1-t0)*.5;float sg=sign(u);float x=tc+sg*pow(abs(u),2.6)*w;float dt=2.6*pow(abs(u),1.6)*w*2./float(N);if(x<t0)continue;vec3 p=o+d*x;vec2 q=rho(p);float ed=smoothstep(3.1,2.2,length(p));
      float k=q.x*.62,m=q.y*3.4*smoothstep(.10,.5,length(p));vec3 e=vec3(.18,.85,.42)*m+mix(vec3(.62,.95,.22),vec3(1.7,1.8,1.35),smoothstep(6.,300.,q.x))*k*.62;float a=1.-exp(-(m*.55+k*.30)*dt*ed*2.);acc+=(1.-al)*e/max(m+k,1e-4)*a*1.15;al+=(1.-al)*a;}
     gl_FragColor=vec4(acc,al)*uCl;}` })); cl.frustumCulled = false; cl.renderOrder = 20; S.add(cl); S.cloudMesh = cl; const nn = near.find(a => a.e === 'N'), far = at.slice().sort((a, b) => b.p.length() - a.p.length())[6];
  S.label('Magnesium', new V(0, 0, 0), 2.4, 24).label('Nitrogen', nn.p, 3, 16).label('Carbon ring that absorbs light', at.find(a => a.n === 'CHC')?.p || at[8].p, 9, 26).label('Carbon tail anchors it in the protein', far.p, 15, 40).label('Two inner electrons, 1s shell', new V(0, .05, 0), .05, .75).label('Eight electrons in the second shell', new V(.17, -.16, .1), .5, 2.0); return S;
}

export function buildMicro(lbuf, ch) {
  const n = lbuf.byteLength / 8, d = new DataView(lbuf), atoms = []; for (let i = 0; i < n; i++) { const k = d.getUint8(i * 8 + 6); atoms.push({ x: d.getInt16(i * 8, true) / 300, y: d.getInt16(i * 8 + 2, true) / 300, z: d.getInt16(i * 8 + 4, true) / 300, k: k & 127, f: k >> 7, e: d.getUint8(i * 8 + 7) }); } const lh = { atoms, mg: ch.mg };
  return [leafStage(), tissueStage(), cellStage(), plastidStage(), membraneStage(lh), proteinStage(lh), moleculeStage(ch)];
}
export { L as MU };
