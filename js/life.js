// Animals of the swamp and the mangrove mud: air-breathing catfish, butterflyfish and mudskippers.
// Each body is lofted from cross-sections; the vertex shader swims it, the classes at the end decide where it goes.
import { THREE, U, mat, rng, clamp, smooth, mix } from './common.js';

const V = THREE.Vector3, TAU = Math.PI * 2;
const lerpKeys = (K, s, k) => { for (let i = 1; i < K.length; i++) if (s <= K[i][0]) { const a = K[i - 1], b = K[i], u = (s - a[0]) / (b[0] - a[0]), p = K[Math.max(i - 2, 0)], q = K[Math.min(i + 1, K.length - 1)], d = b[0] - a[0], m0 = i > 1 ? (b[k] - p[k]) / (b[0] - p[0]) * d : b[k] - a[k], m1 = i < K.length - 1 ? (q[k] - a[k]) / (q[0] - a[0]) * d : b[k] - a[k], u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * m1; } return K.at(-1)[k]; };

// Coordinates are in body lengths. Nose at z = +.4, tail tip at z = -.6, s runs 0 to 1 between them.
const Z = s => .4 - s;
class Body {
  constructor() { this.p = []; this.n = []; this.a = []; this.h = []; this.i = []; }
  // part: 0 skin, 1 fin on the midline, 2 tail fin, 3 pectoral, 4 pelvic, 5 barbel or free ray, 6 eye. (u, v) run along and across a fin.
  vert(p, n, s, part, u, v, h = [0, 0, 0, 0]) { this.p.push(...p); this.n.push(...n); this.a.push(s, part, u, v); this.h.push(...h); return this.p.length / 3 - 1; }
  grid(b, nu, nv) { for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b + i * (nv + 1) + j; this.i.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2); } }
  loft(K, ns, nr, sq = 2.2) { // K: s, half width, top, bottom
    const b = this.p.length / 3, S = i => K[0][0] + (K.at(-1)[0] - K[0][0]) * Math.pow(i / ns, 1.45), at = (s, j) => { const a = j / nr * TAU, c = Math.cos(a), q = Math.sin(a), w = lerpKeys(K, s, 1), t = lerpKeys(K, s, 2), d = lerpKeys(K, s, 3), e = 2 / sq; return new V(Math.sign(c) * Math.pow(Math.abs(c), e) * w, q > 0 ? Math.pow(q, e) * t : -Math.pow(-q, e) * d, Z(s)); };
    for (let i = 0; i <= ns; i++) for (let j = 0; j <= nr; j++) { const s = S(i), p = at(s, j), ds = .004, u = at(Math.min(s + ds, K.at(-1)[0]), j).sub(at(Math.max(s - ds, K[0][0]), j)), v = at(s, j + .3).sub(at(s, j - .3)), n = v.cross(u).normalize(); if (n.lengthSq() < .5) n.set(0, 0, i ? -1 : 1); if (n.x * p.x + n.y * p.y < -1e-6) n.negate(); this.vert(p.toArray(), n.toArray(), s, 0, i / ns, j / nr); }
    this.grid(b, ns, nr); for (const [i, z] of [[0, 1], [ns, -1]]) { const s = S(i), c = this.vert([0, (lerpKeys(K, s, 2) - lerpKeys(K, s, 3)) / 2, Z(s) + z * .006], [0, 0, z], s, 0, i / ns, 0); for (let j = 0; j < nr; j++) z > 0 ? this.i.push(c, b + j, b + j + 1) : this.i.push(c, b + i * (nr + 1) + j + 1, b + i * (nr + 1) + j); }
  }
  // a membrane between a root curve and an edge curve, both functions of v
  fin(part, root, edge, nu, nv, h, sOf) { const b = this.p.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, f = (a, c) => { const r = root(c), e = edge(c); return new V(mix(r[0], e[0], a), mix(r[1], e[1], a) + (r[3] || 0) * Math.sin(a * Math.PI), mix(r[2], e[2], a)); }, p = f(u, v), n = f(u + .01, v).sub(f(u - .01, v)).cross(f(u, v + .01).sub(f(u, v - .01))).normalize(); this.vert(p.toArray(), n.toArray(), sOf ? sOf(p) : clamp(.4 - p.z), part, u, v, h); } this.grid(b, nu, nv); }
  rod(part, pts, r, h, sides = 5, v = 0, sBase = null) { const b = this.p.length / 3, c = new THREE.CatmullRomCurve3(pts.map(p => new V(...p))), n = 14; for (let i = 0; i <= n; i++) { const u = i / n, p = c.getPoint(u), t = c.getTangent(u), x = new V(0, 1, 0).cross(t).normalize(), y = t.clone().cross(x), q = r * Math.pow(1 - u, .8) * .9 + r * .10; for (let j = 0; j <= sides; j++) { const a = j / sides * TAU, m = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); this.vert(p.clone().addScaledVector(m, q).toArray(), m.toArray(), sBase ?? .4 - pts[0][2], part, u, v, h); } } this.grid(b, n, sides); }
  ball(p, r, s, h, nx = 14, ny = 10, k = [1, 1, 1]) { const b = this.p.length / 3; for (let i = 0; i <= ny; i++) for (let j = 0; j <= nx; j++) { const a = i / ny * Math.PI, c = j / nx * TAU, n = [Math.sin(a) * Math.cos(c), Math.cos(a), Math.sin(a) * Math.sin(c)]; this.vert(n.map((q, m) => p[m] + q * r * k[m]), n, s, 6, n[0] * h[3], n[1], h); } this.grid(b, ny, nx); }
  geo(cap) { const g = new THREE.InstancedBufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); f('position', this.p, 3); f('aN', this.n, 3); f('aP', this.a, 4); f('aH', this.h, 4); g.setIndex(this.i); g.inst = ['iA', 'iB', 'iC', 'iD'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = cap; return g; }
}

function catfish() {
  const B = new Body(), K = [[0, .046, .005, .010], [.012, .064, .014, .017], [.05, .083, .025, .026], [.11, .094, .036, .036], [.18, .098, .048, .047], [.25, .090, .060, .060], [.34, .070, .068, .070], [.48, .055, .066, .066], [.62, .041, .060, .054], [.76, .027, .051, .045], [.87, .013, .040, .036], [.915, .005, .033, .030]], top = s => lerpKeys(K, s, 2), bot = s => lerpKeys(K, s, 3); B.loft(K, 64, 30, 2.15);
  const rise = v => Math.pow(smooth(0, .10, v), .8) * (1 - .55 * smooth(.86, 1, v));
  B.fin(1, v => { const s = mix(.30, .905, v); return [0, top(s) - .006, Z(s)]; }, v => { const s = mix(.31, .925, v); return [0, top(s) + .037 * rise(v), Z(s) - .012]; }, 5, 70, [0, 0, 0, 1]);
  B.fin(1, v => { const s = mix(.52, .905, v); return [0, -bot(s) + .006, Z(s)]; }, v => { const s = mix(.525, .925, v); return [0, -bot(s) - .030 * rise(v), Z(s) - .012]; }, 5, 50, [0, 0, 0, -1]);
  B.fin(2, v => [0, mix(-.029, .032, v), Z(.905)], v => { const a = mix(-1.25, 1.25, v); return [0, Math.sin(a) * .068 + .001, Z(.915) - Math.cos(a) * .088]; }, 10, 22, [0, 0, 0, 0]);
  for (const q of [-1, 1]) {
    const h = [q * .070, -.026, Z(.255), q]; B.fin(3, v => [q * .070, -.026 - .012 * v, Z(.25 + .018 * v)], v => { const a = mix(.30, 1.55, v), r = mix(.105, .070, v); return [q * (.070 + Math.cos(a) * r), -.034 - .014 * v, Z(.255) - Math.sin(a) * r]; }, 9, 16, h);
    B.rod(3, [[q * .070, -.026, Z(.25)], [q * .115, -.029, Z(.262)], [q * .166, -.033, Z(.288)]], .0055, h, 6);
    B.fin(4, v => [q * (.018 + .014 * v), -.055, Z(.475 + .012 * v)], v => { const a = mix(.5, 1.45, v); return [q * (.02 + Math.cos(a) * .055), -.068, Z(.48) - Math.sin(a) * .058]; }, 6, 10, [q * .02, -.055, Z(.48), q]);
    const x = (b, pts, r) => B.rod(5, [b, ...pts.map(p => [b[0] + q * p[0], b[1] + p[1], b[2] + p[2]])], r, [...b, q], 6);
    x([q * .026, .017, Z(.022)], [[.03, .03, .012], [.08, .05, -.05], [.12, .055, -.15]], .0040); x([q * .054, .004, Z(.030)], [[.05, .006, .012], [.125, -.004, -.07], [.165, -.018, -.22]], .0056);
    x([q * .042, -.018, Z(.040)], [[.032, -.022, .012], [.075, -.036, -.045], [.10, -.04, -.15]], .0044); x([q * .022, -.022, Z(.038)], [[.012, -.022, .016], [.028, -.040, -.015], [.036, -.045, -.08]], .0036);
    B.ball([q * .064, .022, Z(.075)], .0085, .075, [q * .064, .022, Z(.075), q]);
  }
  return B;
}
function butterflyfish() {
  const B = new Body(), K = [[0, .020, .034, -.018], [.012, .036, .044, -.006], [.05, .054, .052, .022], [.12, .064, .056, .056], [.22, .070, .057, .088], [.32, .067, .056, .104], [.44, .053, .054, .092], [.56, .034, .049, .062], [.66, .019, .043, .034], [.72, .008, .040, .022]]; B.loft(K, 48, 30, 2.3); const top = s => lerpKeys(K, s, 2), bot = s => lerpKeys(K, s, 3);
  B.fin(1, v => { const s = mix(.575, .67, v); return [0, top(s) - .006, Z(s)]; }, v => [0, .045 + .10 * Math.sin(mix(1.15, 2.2, v)) - .03 * v, Z(mix(.62, .80, v))], 7, 12, [0, 0, 0, 1]);
  B.fin(1, v => { const s = mix(.47, .69, v); return [0, -bot(s) + .008, Z(s)]; }, v => [0, -.085 - .095 * Math.pow(Math.sin(mix(.75, 2.75, v)), .8) + .035 * v, Z(mix(.53, .84, v))], 7, 22, [0, 0, 0, -1]);
  B.fin(2, v => [0, mix(-.020, .038, v), Z(.71)], v => { const a = mix(-1, 1, v), c = 1 - Math.abs(a); return [0, .008 + a * (.10 + .02 * c), Z(.86 + .14 * Math.pow(Math.max(c, 0), 1.6))]; }, 12, 26, [0, 0, 0, 0]);
  for (const q of [-1, 1]) {
    B.fin(3, v => [q * .062, .030 - .030 * v, Z(.215 + .035 * v), .018], v => { const a = mix(.02, 1.42, v), r = .37 * (1 - .30 * v) * (1 + .03 * Math.cos(v * 40)); return [q * (.062 + Math.cos(a) * r), .046 - .034 * v, Z(.22) - Math.sin(a) * r]; }, 18, 36, [q * .062, .022, Z(.23), q]);
    for (let i = 0; i < 4; i++) { const a = i / 3, b = [q * .018, -.098, Z(.30 + .012 * i)]; B.rod(4, [b, [b[0] + q * (.05 + .05 * (1 - a)), -.17 - .01 * i, b[2] + .03 - .05 * a], [b[0] + q * (.10 + .09 * (1 - a)), -.26, b[2] - .00 - .11 * a], [b[0] + q * (.12 + .13 * (1 - a)), -.35 + .02 * i, b[2] - .05 - .18 * a]], .0042, [...b, q], 5, a); }
    B.ball([q * .046, .022, Z(.085)], .024, .085, [q * .046, .022, Z(.085), q], 16, 12, [.72, 1, 1]);
  }
  return B;
}
function mudskipper() {
  const B = new Body(), K = [[0, .034, .010, .020], [.012, .056, .030, .036], [.045, .074, .056, .050], [.10, .083, .074, .058], [.18, .083, .080, .060], [.28, .074, .076, .058], [.40, .062, .067, .054], [.54, .049, .056, .049], [.68, .034, .045, .040], [.78, .020, .037, .032], [.825, .008, .032, .027]]; B.loft(K, 60, 32, 2.35); const top = s => lerpKeys(K, s, 2), bot = s => lerpKeys(K, s, 3);
  B.fin(1, v => { const s = mix(.29, .425, v); return [0, top(s) - .006, Z(s)]; }, v => [0, top(.36) + .115 * Math.pow(Math.sin(mix(1.0, 2.85, v)), .7), Z(mix(.335, .475, v))], 9, 18, [0, top(.36), Z(.36), 1]);
  B.fin(1, v => { const s = mix(.50, .735, v); return [0, top(s) - .006, Z(s)]; }, v => { const s = mix(.525, .79, v); return [0, top(Math.min(s, .8)) + .072 * Math.pow(Math.sin(mix(.8, 2.7, v)), .6), Z(s)]; }, 7, 26, [0, top(.6), Z(.62), 2]);
  B.fin(1, v => { const s = mix(.52, .735, v); return [0, -bot(s) + .006, Z(s)]; }, v => { const s = mix(.54, .78, v); return [0, -bot(Math.min(s, .8)) - .026 * Math.sin(mix(.5, 2.8, v)), Z(s)]; }, 4, 20, [0, 0, 0, -1]);
  B.fin(2, v => [0, mix(-.027, .032, v), Z(.815)], v => { const a = mix(-1.2, 1.2, v); return [0, Math.sin(a) * mix(.052, .070, v), Z(.83) - Math.cos(a) * mix(.13, .165, v)]; }, 10, 22, [0, 0, 0, 0]);
  for (const q of [-1, 1]) {
    const h = [q * .066, -.018, Z(.255), q]; B.rod(3, [[q * .055, -.014, Z(.25)], [q * .098, -.024, Z(.262)], [q * .135, -.040, Z(.275)], [q * .165, -.055, Z(.285)]], .024, h, 8, -1);
    B.fin(3, v => [q * .138, -.042 + .004 * v, Z(.262 + .034 * v), .008], v => { const a = mix(-.72, 1.15, v), r = .098 + .016 * Math.sin(v * Math.PI); return [q * (.138 + Math.cos(a) * r), -.066, Z(.28) - Math.sin(a) * r]; }, 9, 20, h);
    B.fin(4, v => [q * (.012 + .022 * v), -.052, Z(.235 + .012 * v)], v => { const a = mix(.2, 1.4, v); return [q * (.02 + Math.cos(a) * .05), -.064, Z(.245) - Math.sin(a) * .06]; }, 5, 10, [q * .02, -.052, Z(.24), q]);
    const e = [q * .034, .082, Z(.082)]; B.ball(e, .0255, .082, [...e, q], 20, 14, [.92, 1, 1]);
  }
  return B;
}

const VS = /* glsl */`
attribute vec3 aN; attribute vec4 aP,aH,iA,iB,iC,iD; varying vec3 vP,vN,vL; varying vec4 vQ,vD; varying float vS;
// iA place and length; iB yaw, pitch, roll, swim phase; iC bend, swim strength, limb phase, limb strength; iD individual number, blink, sail, mouth
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
 vec3 q=position,n=aN; float s=aP.x,u=aP.z,k=aP.y,t=uTime,sd=iD.x,side=sign(aH.w);
#if SP==0
 float A=.012-.02*s+.108*s*s,W=6.6; if(k>.5&&k<1.5){float f=sin(s*30.-t*5.+sd)*.010*u;q.x+=f;}
 if(k>2.5&&k<4.5){vec3 d=q-aH.xyz;float a=side*(.18*sin(iC.z+k)*iC.w+.35*iC.y);d.xz=rot(a)*d.xz;d.xy=rot(side*(.25*sin(iC.z*.7)*iC.w-.12))*d.xy;q=aH.xyz+d;}
 if(k>4.5&&k<5.5){vec3 d=q-aH.xyz;d.xz=rot(-side*(.10+.55*iC.y)*u)*d.xz;d.x+=u*u*.035*sin(t*1.9+sd+aH.y*90.+side);d.y+=u*u*.03*sin(t*1.4+sd*2.+aH.x*70.)-u*u*.03*(1.-iC.y);q=aH.xyz+d;}
#elif SP==1
 float A=.004+.095*s*s,W=5.2; if(k>.5&&k<2.5)q.x+=sin(aP.w*5.-t*6.+sd)*.012*u*u;
 if(k>2.5&&k<3.5){vec3 d=q-aH.xyz;float f=sin(iC.z-u*1.1-aP.w*1.3);d.xy=rot(side*(.05+.30*f*iC.w*(.3+.7*u)))*d.xy;d.xz=rot(side*.62*iC.y)*d.xz;q=aH.xyz+d;}
 if(k>3.5&&k<4.5){vec3 d=q-aH.xyz;d.xz+=u*u*vec2(.030*sin(t*1.1+sd+aP.w*4.),.035*sin(t*.9+sd*3.+aP.w*3.+side));d.yz=rot(-1.0*iC.y*u)*d.yz;q=aH.xyz+d;}
#else
 float A=.10*s*s,W=4.5; if(k>.5&&k<1.5&&aH.w>.5&&aH.w<1.5){float r=mix(1.35,0.,iD.z);vec3 d=q-aH.xyz;float h=max(d.y,0.);d.z-=h*sin(r)*.95;d.y=min(d.y,0.)+h*mix(.22,1.,cos(r));d.x+=.010*u*sin(aP.w*6.+t*3.)*iD.z;q=aH.xyz+d;}
 if(k>.5&&k<1.5&&aH.w>1.5){float h=max(q.y-.05,0.);q.y-=h*.45*(1.-iD.z);q.z-=h*.5*(1.-iD.z);}
 if(k>2.5&&k<3.5){ // the pectoral fins work like crutches: planted while they pull, lifted while they swing forward
  vec3 d=q-aH.xyz;float sw=cos(iC.z),lf=max(-sin(iC.z),0.);d.xz=rot(-side*(.62*sw-.10)*iC.w)*d.xz;d.xy=rot(side*(.55*lf*iC.w-.05))*d.xy;q=aH.xyz+d;}
 if(k>5.5){vec3 d=q-aH.xyz;q=aH.xyz+d*mix(1.,.86,iD.y)-vec3(0.,.034*iD.y,0.);}
 else if(k<.5){float e=length(vec2(abs(q.x)-.034,q.z-.318));q.y+=.020*exp(-e*e*900.)*step(.0,q.y)*(1.-.75*iD.y);
  q.y-=.010*iD.w*smoothstep(.10,.0,s)*step(q.y,0.);q.y-=.012*(.5+.5*sin(t*5.2+sd))*exp(-sq((s-.13)/.06))*step(q.y,0.);float g=exp(-sq((s-.19)/.05));q.x*=1.+g*.11*(.5+.5*sin(t*5.2+sd));}
#endif
 // the travelling wave of a swimming fish, plus the curve of a turn
 float w=A*iC.y*sin(W*s-iB.w)*step(.0001,s),dw=A*W*iC.y*cos(W*s-iB.w); float z=q.z-.10,b=iC.x;
#if SP==2
 float tl=max(s-.25,0.);w+=b*tl*tl*1.6;dw+=b*tl*3.2;
#else
 w+=b*z*z*.8;dw-=b*z*1.6;
#endif
 q.x+=w;n=normalize(vec3(n.x,n.y,n.z+n.x*dw)); 
 float cy=cos(iB.x),sy=sin(iB.x),cp=cos(iB.y),sp=sin(iB.y),cr=cos(iB.z),sr=sin(iB.z);
 mat3 M=mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy)*mat3(1.,0.,0., 0.,cp,-sp, 0.,sp,cp)*mat3(cr,sr,0., -sr,cr,0., 0.,0.,1.);
 vL=position;vQ=aP;vD=iD;vS=aH.w;vN=M*n;vP=M*(q*iA.w)+iA.xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;

const FS = /* glsl */`
varying vec3 vP,vN,vL; varying vec4 vQ,vD; varying float vS;
float nz(vec2 q){return texture(uNoise,q).r*.6+texture(uNoise,q*2.7+.3).g*.4;}
void main(){ if(vP.y<uClipY||vP.y>uClipTop)discard; float k=floor(vQ.y+.5),s=vQ.x,u=vQ.z,v=vQ.w,sd=vD.x; vec3 V=normalize(cameraPosition-vP),n=normalize(vN),c; if(dot(n,V)<0.)n=-n; float al=1.,tr=0.,ro=.34,sp=1.,ao=1.;
 float sg=vL.x>0.?1.:0.; vec2 q=vec2(vL.z,k<.5?abs(fract(v+.25)-.5)*.42:vL.y+vL.x*.6)+sd*.137; // skin pattern unrolled around the body, mirrored at the back
 float m=nz(q*1.7),f=nz(q*6.),fine=texture(uNoise,q*19.).r;
 if(k<.5){ // relief of the skin
  float e=.004;vec2 g=vec2(nz((q+vec2(e,0.))*9.)-nz(q*9.),nz((q+vec2(0.,e))*9.)-nz(q*9.));vec3 T=normalize(cross(n,vec3(0.,1.,.01)));n=normalize(n+(T*g.x+cross(T,n)*g.y)*BUMP);}
#if SP==0
 vec3 back=mix(vec3(.050,.036,.016),vec3(.155,.112,.048),smoothstep(.38,.72,m*.65+f*.35)),bel=vec3(.36,.29,.17); back=mix(back,vec3(.27,.21,.10),smoothstep(.70,.80,fine)*.35);
 if(k<.5){ c=mix(bel,back,smoothstep(-.036,.004,vL.y+(f-.5)*.02));
  float jaw=smoothstep(.0042,.0012,abs(vL.y+.004+.10*s))*smoothstep(.062,.045,s);c*=1.-.8*jaw; float gill=smoothstep(.006,.001,abs(s-.215-.9*max(-vL.y,0.)+.25*max(vL.y,0.)))*smoothstep(.03,.0,vL.y);c*=1.-.55*gill;
  float lat=smoothstep(.0022,.0008,abs(vL.y-.004))*step(.24,s);c*=1.-.25*lat; ro=.30; }
 else if(k<4.5){float e=k<1.5?s*260.:v*(k<2.5?66.:50.);float ray=.5+.5*cos(e);c=mix(back*1.05,vec3(.20,.145,.07),.45+.25*ray);c=mix(c,vec3(.30,.22,.12),k<2.5&&k>1.5?smoothstep(.70,.86,u)*.7:0.);c*=.72+.4*ray;tr=.35;ro=.5;sp=.5;al=k>2.5||k<1.5?1.:1.;}
 else if(k<5.5){c=mix(back*1.2,vec3(.22,.16,.09),u);ro=.5;}
#elif SP==1
 float bn=smoothstep(.48,.62,f*.55+m*.45); vec3 bk=mix(vec3(.105,.090,.036),vec3(.050,.040,.018),bn),sil=mix(vec3(.40,.34,.18),vec3(.40,.20,.12),smoothstep(.55,.75,m));
 if(k<.5){ c=mix(sil,bk,smoothstep(-.055,.038,vL.y+(f-.5)*.03)); vec2 sc=vec2(vL.z*58.,vL.y*50.);sc.x+=.5*mod(floor(sc.y),2.);float sl=length(fract(sc)-vec2(.35,.5));c*=.80+.32*smoothstep(.62,.38,sl);
  float band=smoothstep(.022,.010,abs(vL.z-.315-.18*(vL.y-.02)));c=mix(c,vec3(.030,.022,.012),band*.85); float mo=smoothstep(.0042,.0012,abs(vL.y-.040+1.05*s))*smoothstep(.085,.07,s);c*=1.-.85*mo; ro=.28;sp=1.2; }
 else if(k<3.5){float N=k<1.5?26.:k<2.5?22.:19.;float r=abs(fract(v*N)-.5)*2.;float ray=smoothstep(.55,.95,r);float id=floor(v*N+.5),bd=smoothstep(.50,.80,sin(u*(k>2.5?30.:24.)+hash(vec2(id,sd))*.7+v*2.)*.5+.5)*(1.-.5*smoothstep(.5,1.,r));
  c=mix(vec3(.36,.235,.165),vec3(.10,.050,.040),bd*.75);c=mix(c,vec3(.20,.125,.075),ray*.6);tr=.7;ro=.5;sp=.5;float ed=k>2.5?.965:.95;al=mix(.62,1.,max(ray,bd*.8));al*=1.-smoothstep(ed,1.,u)*smoothstep(.25,.0,r-.55);}
 else if(k<5.5){float bd=smoothstep(.35,.65,sin(u*46.)*.5+.5);c=mix(vec3(.36,.25,.17),vec3(.075,.042,.030),bd);ro=.5;}
#else
 vec3 mud=mix(vec3(.062,.047,.028),vec3(.165,.130,.078),smoothstep(.32,.70,m*.5+f*.5)); float bars=smoothstep(.52,.70,sin((s-vL.y*.9)*31.+m*4.)*.5+.5)*smoothstep(-.03,.02,vL.y);
 if(k<.5){ c=mix(vec3(.33,.30,.24),mud,smoothstep(-.040,-.006,vL.y+(f-.5)*.02)); c*=1.-.45*bars*step(.2,s); vec2 cell=vec2(vL.z*46.,(vL.y+abs(vL.x)*.5)*46.);vec2 id=floor(cell);float h=hash(id+sg*31.+sd);float dt=smoothstep(.30,.14,length(fract(cell)-.5-(vec2(hash(id+7.),hash(id+3.))-.5)*.4));c=mix(c,vec3(.26,.31,.31),dt*step(.80,h)*smoothstep(-.03,.01,vL.y)*.75);
  float mo=smoothstep(.005,.0014,abs(vL.y+.012+.05*s-.012*vD.w))*smoothstep(.095,.075,s);c*=1.-.8*mo; ro=.34;sp=.75; }
 else if(k<4.5){float N=k<1.5?(vS>1.5?13.:11.):k<2.5?16.:15.;float r=abs(fract(v*N)-.5)*2.,ray=smoothstep(.6,.95,r);
  if(k>2.5&&v<-.5){c=mud*.70;ro=.4;sp=.6;}
  else {c=mix(vec3(.20,.165,.115),mud*.8,ray*.7);tr=.45;ro=.42;sp=.8;
   if(k<1.5&&vS>.5){float bl=smoothstep(.80,.86,u)*(1.-smoothstep(.93,.97,u));c=mix(mix(vec3(.13,.095,.06),vec3(.27,.20,.13),ray),vec3(.030,.022,.020),smoothstep(.52,.62,u)*(1.-smoothstep(.76,.80,u)));c=mix(c,vec3(.36,.48,.56),bl);}
   else if(k>1.5){c=mix(c,mud*.45,smoothstep(.4,.6,sin(u*24.+v*2.)*.5+.5)*.6);}
   al=1.-smoothstep(.95,1.,u)*smoothstep(.3,.0,r-.5);}}
#endif
 if(k>5.5){ // eyes: v is height on the ball, u the direction away from the body
  float o=length(vec2(v-EYE.x,sqrt(max(1.-u*u-v*v,0.))*EYE.y));float pu=smoothstep(PUP+.05,PUP-.03,o)*step(0.,u),ir=smoothstep(IRI+.06,IRI-.04,o)*step(0.,u);c=mix(EYEC*.55,EYEI*(.7+.6*fine),ir);c=mix(c,vec3(.004),pu);ro=.10;sp=2.4;
#if SP==2
  c=mix(c,vec3(.085,.075,.05),max(step(.0,v)*smoothstep(.55,.75,v),vD.y));
#endif
 }
 c*=k>5.5?.6:ALB;if(uUnder>.5)sp*=.35;
 gl_FragColor=vec4(finish(lit(c,n,V,vP,ao,tr,ro,sp),vP),al); }`;

const EYES = ['#define EYE vec2(.1,.8)\n#define PUP .42\n#define IRI .78\n#define EYEC vec3(.10,.08,.04)\n#define EYEI vec3(.42,.33,.13)\n#define BUMP .8\n#define ALB .48\n', '#define EYE vec2(.05,.9)\n#define PUP .46\n#define IRI .90\n#define EYEC vec3(.10,.08,.05)\n#define EYEI vec3(.24,.19,.09)\n#define BUMP .35\n#define ALB .34\n', '#define EYE vec2(.05,.75)\n#define PUP .40\n#define IRI .74\n#define EYEC vec3(.10,.078,.045)\n#define EYEI vec3(.26,.15,.05)\n#define BUMP 1.0\n#define ALB .30\n'];

// one species drawn as a single instanced mesh
class Shoal {
  constructor(sp, body, n) { this.g = body.geo(n); const d = { SP: sp }; this.mesh = new THREE.Mesh(this.g, mat(VS, EYES[sp] + FS, { defines: d, side: THREE.DoubleSide, alphaToCoverage: true })); this.mesh.frustumCulled = false; }
  write(list) { const [A, B, C, D] = this.g.inst; list.forEach((f, i) => { const o = i * 4; A.array.set([f.p.x, f.p.y, f.p.z, f.L], o); B.array.set([f.yaw, f.pitch, f.roll || 0, f.phase], o); C.array.set([f.bend, f.swim, f.limb, f.limbA], o); D.array.set([f.id, f.blink || 0, f.sail || 0, f.mouth || 0], o); }); for (const a of [A, B, C, D]) a.needsUpdate = true; }
}

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
export const POOL = [-670, -300], MUD = [-85.06, 1171.13];

export class Life {
  constructor(land) {
    this.land = land; this.R = rng(41); this.group = new THREE.Group(); this.shadow = new THREE.Group(); const R = this.R; this.home = new V(POOL[0], 0, POOL[1]); this.ring = 0; this.eye = new V(); this.look = new V(0, 0, -1); this.wide = 1.1; this.under = false;
    const base = (i, L) => ({ id: i * 1.37 + .5, L, p: new V(), v: new V(), yaw: R() * TAU, pitch: 0, roll: 0, phase: R() * 9, bend: 0, swim: .3, limb: R() * 6, limbA: 1, mode: 'go', t: R() * 3, sp: 0, goal: new V() });
    this.cat = [.36, .30, .26, .33, .23, .28].map((L, i) => base(i, L)); this.fly = [.105, .092, .11, .085, .098, .10, .088].map((L, i) => base(i + 9, L)); this.mud = [.135, .115, .14, .10, .125, .09, .13, .11].map((L, i) => base(i + 20, L));
    this.cat.forEach(f => { this.spot(f); f.p.copy(f.goal); f.gulp = 6 + R() * 26; this.spot(f); }); this.fly.forEach(f => { this.spot(f, 1); f.p.copy(f.goal); f.p.y = -f.L * .075; f.t = 2 + R() * 6; });
    this.mud.forEach((f, i) => { for (let k = 0; k < 90; k++) { const a = R() * TAU, r = .05 + .50 * Math.sqrt(R()), x = MUD[0] + Math.cos(a) * r, z = MUD[1] + Math.sin(a) * r; if (this.dry(x, z) && this.mud.slice(0, i).every(o => Math.hypot(o.p.x - x, o.p.z - z) > .22)) { f.p.set(x, 0, z); break; } } f.mode = 'idle'; f.t = R() * 3; f.wink = R() * 4; f.sail = 0; f.blink = 0; f.mouth = 0; f.limbA = 1; f.limb = .4; });
    this.shoals = [new Shoal(0, catfish(), this.cat.length), new Shoal(1, butterflyfish(), this.fly.length), new Shoal(2, mudskipper(), this.mud.length)]; for (const s of this.shoals) this.group.add(s.mesh);
    this.contact(); this.debris(); this.motes(); this.update(.016, null);
  }
  dry(x, z) { const h = this.land.height(x, z); return h > .03 && h < .46; }
  depth(x, z) { return -this.land.height(x, z); }
  splash(x, z, a) { U.uRing.value[this.ring].set(x, z, U.uTime.value, a); this.ring = (this.ring + 1) % 8; }
  // choose somewhere to swim, more often than not within the viewer's sight
  spot(f, top) {
    const R = this.R; for (let k = 0; k < 40; k++) {
      let x, z, lo = -9; if (this.under && R() < .75 && k < 25) { const a = Math.atan2(this.look.x, this.look.z) + (R() - .5) * this.wide, far = .5 * (1.1 - this.wide), r = far + (top ? 1.05 + .8 * R() : .75 + 1.35 * R()); x = this.eye.x + Math.sin(a) * r; z = this.eye.z + Math.cos(a) * r; lo = this.eye.y - r * .32; } else { const a = R() * TAU, r = 5 * Math.sqrt(R()); x = this.home.x + Math.cos(a) * r; z = this.home.z + Math.sin(a) * r; }
      const d = this.depth(x, z); if (d < (top ? .3 : .55)) continue; f.goal.set(x, top ? -f.L * .075 : Math.max(lo, -d + f.L * .16) + R() * R() * Math.min(d - .35, .5), z); if (!top) f.goal.y = Math.min(f.goal.y, -.22); return true; } return false;
  }
  steer(f, dt, want, rate, turn) { // head for the goal with a limited turning rate; returns the distance left
    const dx = f.goal.x - f.p.x, dz = f.goal.z - f.p.z, d = Math.hypot(dx, dz); let a = Math.atan2(dx, dz); const e = f.p.clone().sub(this.eye), el = e.length(); if (this.under && el < .55) a = Math.atan2(e.x, e.z);
    const da = clamp(wrap(a - f.yaw) * 2.2, -turn, turn); f.turn = ease(f.turn || 0, da, 5, dt); f.yaw += f.turn * dt; f.sp = ease(f.sp, want * (Math.abs(da) > turn * .9 ? .55 : 1), rate, dt); f.bend = ease(f.bend, clamp(f.turn * .55, -1, 1), 6, dt); return d;
  }
  catfishStep(f, dt) {
    const R = this.R, L = f.L; f.t -= dt; f.gulp -= dt; let want = 0, vy = 0, pt = 0; const bed = -this.depth(f.p.x, f.p.z) + L * .085;
    if (f.mode === 'rest') { f.pitch = ease(f.pitch, -.10, 2, dt); vy = (bed - f.p.y) * 1.4; f.nod = Math.sin(f.t * 3) * .04; if (f.t < 0) { f.mode = 'go'; f.nod = 0; this.spot(f); f.t = 14; } this.steer(f, dt, .015, 2, .25); }
    else if (f.mode === 'go') { want = L * (.75 + .35 * Math.sin(f.id * 5)); const d = this.steer(f, dt, want, 1.6, 1.25); vy = clamp((Math.max(f.goal.y, bed) - f.p.y) * .8, -.16, .16); pt = Math.atan2(vy, .22) * .7; f.pitch = ease(f.pitch, pt, 2.5, dt);
      if (f.gulp < 0) { f.mode = 'rise'; f.t = 6; } else if (d < .22 || f.t < 0) { if (R() < .4) { f.mode = 'rest'; f.t = 2 + R() * 5; } else { this.spot(f); f.t = 14; } } }
    else if (f.mode === 'rise') { this.steer(f, dt, L * .9, 2, .5); const top = -L * .29; vy = clamp((top + .02 - f.p.y) * 2.4, 0, .34); f.pitch = ease(f.pitch, .85, 2.2, dt); if (f.p.y > top - .012 || f.t < 0) { f.mode = 'gulp'; f.t = .42; if (f.p.y > top - .06) this.splash(f.p.x + Math.sin(f.yaw) * L * .27, f.p.z + Math.cos(f.yaw) * L * .27, 1); } }
    else if (f.mode === 'gulp') { f.sp = ease(f.sp, L * .15, 5, dt); f.pitch = ease(f.pitch, .7, 5, dt); if (f.t < 0) { f.mode = 'dive'; f.t = 1.6; this.puff(f); } }
    else { this.steer(f, dt, L * 1.6, 3, 1.1); vy = -.30 * smooth(0, .3, 1.6 - f.t); f.pitch = ease(f.pitch, -.75, 3, dt); if (f.t < 0 || f.p.y < bed + .05) { f.mode = 'go'; f.gulp = 22 + R() * 30; this.spot(f); f.t = 14; } }
    f.vy = ease(f.vy || 0, vy, 4, dt); this.move(f, dt, bed); const k = f.sp / L; f.swim = ease(f.swim, clamp(.22 + k * .62 + Math.abs(f.vy) * 1.2 + Math.abs(f.turn || 0) * .2, 0, 1.15), 4, dt) * (f.mode === 'rest' ? .97 : 1); f.phase += dt * TAU * (.35 + k * 1.05 + Math.abs(f.vy) * 1.5); f.limb += dt * (2.2 + k * 2); f.limbA = f.mode === 'go' ? .55 : 1.2; f.roll = ease(f.roll, clamp(-(f.turn || 0) * .16, -.3, .3), 3, dt);
  }
  move(f, dt, bed) { const nx = f.p.x + Math.sin(f.yaw) * f.sp * dt, nz = f.p.z + Math.cos(f.yaw) * f.sp * dt; if (this.depth(nx, nz) > .28) { f.p.x = nx; f.p.z = nz; } else { f.goal.copy(this.home); f.yaw += dt * 1.6; } f.p.y += (f.vy || 0) * dt; f.p.y = Math.max(f.p.y, bed); f.p.y = Math.min(f.p.y, -f.L * .075); }
  butterflyStep(f, dt) {
    const R = this.R, L = f.L, lie = -L * .075; f.t -= dt;
    if (f.mode === 'leap') { f.vy -= 9.81 * dt; f.p.y += f.vy * dt; f.p.x += Math.sin(f.yaw) * f.sp * dt; f.p.z += Math.cos(f.yaw) * f.sp * dt; f.pitch = Math.atan2(f.vy, f.sp + .3); f.limb += dt * 60; f.limbA = .9; f.phase += dt * 60; if (f.vy < 0 && f.p.y < lie) { f.mode = 'hang'; f.t = 5 + R() * 9; f.sp *= .3; this.splash(f.p.x, f.p.z, .9); f.p.y = lie - .02; } return; }
    if (f.mode === 'dart') { this.steer(f, dt, .62, 9, 5); f.limbA = .15; f.swim = ease(f.swim, 1.25, 12, dt); f.phase += dt * 48; if (f.t < 0) { if (R() < .35 && this.depth(f.p.x + Math.sin(f.yaw) * .4, f.p.z + Math.cos(f.yaw) * .4) > .4) { f.mode = 'leap'; f.vy = 1.05 + R() * .35; f.sp = .75; this.splash(f.p.x, f.p.z, .7); return; } f.mode = 'hang'; f.t = 4 + R() * 9; this.splash(f.p.x, f.p.z, .35); } }
    else { const slow = .018 + .022 * (.5 + .5 * Math.sin(f.t * .9 + f.id)); if (this.steer(f, dt, slow, 1.5, .5) < .15) this.spot(f, 1); f.swim = ease(f.swim, .16, 3, dt); f.limb += dt * (5 + 3 * Math.sin(f.t * .7)); f.limbA = ease(f.limbA, .55 + .25 * Math.sin(f.t * 1.3), 4, dt); f.phase += dt * 5; if (f.t < 0) { f.mode = 'dart'; f.t = .28 + R() * .3; this.spot(f, 1); } }
    f.pitch = ease(f.pitch, .04, 6, dt); f.vy = 0; f.p.y = ease(f.p.y, lie - .004 + .003 * Math.sin(f.t * 1.7), 5, dt); this.move(f, dt, -9); f.roll = ease(f.roll, .04 * Math.sin(f.t * 1.1 + f.id), 3, dt);
  }
  mudStep(f, dt) {
    const R = this.R, H = this.land, L = f.L; f.t -= dt; f.wink -= dt; if (f.wink < -.22) f.wink = 1.6 + R() * 5; f.blink = f.wink < 0 ? Math.sin(-f.wink / .22 * Math.PI) : 0; const ahead = (d, yaw = f.yaw) => [f.p.x + Math.sin(yaw) * d, f.p.z + Math.cos(yaw) * d];
    const free = (x, z) => this.dry(x, z) && Math.hypot(x - MUD[0], z - MUD[1]) < .66 && Math.hypot(x - this.eye.x, z - this.eye.z) > .5 && this.mud.every(o => o === f || Math.hypot(o.p.x - x, o.p.z - z) > .15);
    let sail = 0, bend = 0, lift = 0, nose = 0, mouth = 0;
    const next = () => { const u = R(); if (u < .52) { f.mode = 'walk'; f.t = 1.2 + R() * 2.6; const a = wrap(Math.atan2(MUD[0] - f.p.x, MUD[1] - f.p.z)); f.want = Math.hypot(f.p.x - MUD[0], f.p.z - MUD[1]) > .36 ? a + (R() - .5) : f.yaw + (R() - .5) * 2.4; f.limb = 5.2; } else if (u < .66) { f.mode = 'coil'; f.t = .22; } else if (u < .84) { f.mode = 'flag'; f.t = 1.1 + R() * 1.3; } else { f.mode = 'peck'; f.t = .9 + R() * .9; } };
    if (f.mode === 'idle') { // never quite still: the throat pumps, the head looks around, the fins shift their grip
      const q = f.age = (f.age || f.id * 9) + dt, look = Math.sin(q * .9 + f.id) + .6 * Math.sin(q * 2.3 + f.id * 2); bend = .16 * look; f.yaw += .16 * Math.cos(q * 1.3 + f.id * 3) * dt; nose = .045 * Math.sin(q * 1.7) + .03; lift = .007 * Math.sin(q * 5.2); f.fidget = .55 * Math.max(0, Math.sin(q * 1.9 + f.id * 4)) ** 6; sail = Math.sin(q * .7 + f.id * 5) > .93 ? .8 : .08; if (f.t < 0) next(); }
    else if (f.mode === 'walk') { // crutching: the body lurches forward only while both fins push
      f.limb += dt * 8.2; const push = Math.max(Math.sin(f.limb), 0), da = clamp(wrap(f.want - f.yaw), -1, 1); f.yaw += da * push * dt * 2.6; const v = L * 3.1 * push, [x, z] = ahead(v * dt + L * .5), ok = free(x, z); if (ok) { f.p.x += Math.sin(f.yaw) * v * dt; f.p.z += Math.cos(f.yaw) * v * dt; } else f.want = Math.atan2(MUD[0] - f.p.x, MUD[1] - f.p.z) + (R() - .5); lift = .030 * push; bend = da * .35 + .10 * Math.sin(f.limb); if (f.t < 0 && push < .05) { f.mode = 'idle'; f.t = .3 + R() * 1.5; } }
    else if (f.mode === 'coil') { bend = .95 * smooth(.22, .05, f.t) * (f.id * 7 % 2 > 1 ? 1 : -1); lift = -.008; if (f.t < 0) { const d = L * (1.6 + R() * 1.6); let ok = false; for (const a of [0, .7, -.7, 1.5, -1.5]) { const [x, z] = ahead(d, f.yaw + a); if (free(x, z)) { f.yaw += a * .6; const q = ahead(d); if (free(...q)) { f.to = q; ok = true; break; } } } if (ok) { f.mode = 'hop'; f.T = .20 + d * .35; f.t = f.T; f.from = [f.p.x, f.p.z]; f.flip = -Math.sign(f.bend); } else { f.mode = 'idle'; f.t = 1; } } }
    else if (f.mode === 'hop') { const k = clamp(1 - f.t / f.T); f.p.x = mix(f.from[0], f.to[0], k); f.p.z = mix(f.from[1], f.to[1], k); f.air = 4 * k * (1 - k) * f.T * f.T * 9.81 / 8; bend = f.flip * .55 * Math.sin(k * Math.PI); nose = .5 * (1 - 2 * k); sail = .6; if (f.t < 0) { f.mode = 'idle'; f.t = .4 + R() * 1.2; f.air = 0; } }
    else if (f.mode === 'flag') { sail = smooth(-.35, .45, Math.sin(f.t * 7.5)); lift = .012; nose = .10; if (f.t < 0) { f.mode = 'idle'; f.t = .4 + R() * 1.6; } }
    else { const k = Math.max(Math.sin(f.t * 8), 0); nose = -.17 * k; mouth = k; bend = .15 * Math.sin(f.t * 3); if (f.t < 0) { f.mode = 'idle'; f.t = .3 + R() * 1.4; } }
    if (f.mode !== 'walk') f.limb = ease(f.limb, Math.round((f.limb - .5) / TAU) * TAU + .5, 5, dt); f.limbA = 1; if (f.mode === 'idle') f.limb += (f.fidget || 0) * dt * 9; const x = f.p.x, z = f.p.z, e = L * .35, s = Math.sin(f.yaw), c = Math.cos(f.yaw), hf = H.height(x + s * e, z + c * e), hb = H.height(x - s * e, z - c * e), hr = H.height(x + c * e * .5, z - s * e * .5), hl = H.height(x - c * e * .5, z + s * e * .5);
    f.lift = ease(f.lift || 0, lift, 14, dt); f.nose = ease(f.nose || 0, nose, 12, dt); f.sail = ease(f.sail, sail, 16, dt); f.mouth = ease(f.mouth, mouth, 18, dt); f.bend = ease(f.bend, bend, f.mode === 'hop' ? 30 : 12, dt); f.pitch = ease(f.pitch, Math.atan2(hf - hb, 2 * e), 8, dt); const pitch = f.pitch; f.roll = Math.atan2(hr - hl, e); f.swim = 0; f.gy = (hf + hb) / 2; f.p.y = f.gy + L * (.056 + f.lift) + (f.air || 0); f.show = pitch + .07 + f.nose;
  }
  puff(f) { const n = 5 + Math.floor(this.R() * 5); for (let i = 0; i < n; i++) { const b = this.bub[this.nb = ((this.nb || 0) + 1) % this.bub.length], R = this.R; b.p.set(f.p.x + (R() - .5) * .05, f.p.y - .02 * R() - .02, f.p.z + (R() - .5) * .05); b.r = .0014 + .0036 * R() * R(); b.a = R() * 9; b.on = -.05 * i; } }
  // the soft dark patch under each mudskipper and catfish, finer and cheaper than a shadow map
  contact() {
    const n = this.mud.length + this.cat.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), 3)); g.setIndex([0, 2, 1, 1, 2, 3]); this.ca = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.cb = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('iA', this.ca); g.setAttribute('iB', this.cb); g.instanceCount = n;
    this.blob = new THREE.Mesh(g, mat('attribute vec4 iA,iB; varying vec2 vQ; varying float vA; varying vec3 vP; void main(){float c=cos(iB.x),s=sin(iB.x),h=iB.y;vQ=position.xz;vec2 q=position.xz*vec2(.125,.50)*(1.+h*2.);q.y-=.06;vec3 p=vec3(c*q.x+s*q.y,0.,-s*q.x+c*q.y)*iA.w;p.xz-=uSun.xz/uSun.y*(h+.035)*iA.w;p.y=dot(p.xz,iB.zw)+.0035;vP=p+iA.xyz;vA=1./(1.+h*(iA.y<-.2?2.5:7.));gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}', 'varying vec2 vQ; varying float vA; varying vec3 vP; void main(){if(vP.y<uClipY)discard;gl_FragColor=vec4(0.,0.,0.,vA*.85*pow(max(1.-dot(vQ,vQ),0.),1.7)*(uUnder>.5?exp(-uWK.g*1.6*distance(vP,cameraPosition)):vP.y<0.?.3:1.));}', { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); this.blob.frustumCulled = false; this.blob.renderOrder = 7; this.group.add(this.blob);
  }
  // sunken branches, one mesh repeated on the bed around the viewer
  debris() {
    const p = [], n = [], uv = [], id = [], R = rng(8), tube = (pts, r0) => { const c = new THREE.CatmullRomCurve3(pts), ns = 9, m = Math.max(8, Math.round(c.getLength() * 16)), b = p.length / 3, f = new V(0, 1, 0), T = new V(), B = new V(); let len = 0, q0 = null; for (let i = 0; i <= m; i++) { const u = i / m, q = c.getPoint(u); T.copy(c.getTangent(u)); if (q0) len += q.distanceTo(q0); q0 = q; B.crossVectors(T, f).normalize(); f.crossVectors(B, T).normalize(); for (let j = 0; j <= ns; j++) { const a = j / ns * TAU, r = r0 * (1 - .72 * u) * (1 + .13 * Math.sin(u * 23 + a) + .10 * Math.sin(a * 3 + u * 9)) * (i === m ? .25 : 1), d = f.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); p.push(q.x + d.x * r, q.y + d.y * r, q.z + d.z * r); n.push(d.x, d.y, d.z); uv.push(j / ns * Math.max(1, Math.round(r0 * 12)) * .5, len * .9); } } for (let i = 0; i < m; i++) for (let j = 0; j < ns; j++) { const a = b + i * (ns + 1) + j; id.push(a, a + ns + 1, a + 1, a + 1, a + ns + 1, a + ns + 2); } return c; };
    const grow = (a, d, L, r, lv) => { const pts = [a.clone()], q = a.clone(), e = d.clone(); for (let i = 0; i < 5; i++) { e.add(new V((R() - .5) * .7, (R() - .45) * .42, (R() - .5) * .7)).normalize(); q.addScaledVector(e, L / 5); pts.push(q.clone()); } const c = tube(pts, r); if (lv) for (let i = 0; i < 4; i++) { const u = .25 + .65 * (i + R()) / 4; grow(c.getPoint(u), c.getTangent(u).add(new V((R() - .5) * 2, .35 + R() * .6, (R() - .5) * 2)).normalize(), L * (.28 + .3 * R()), r * (1 - .72 * u) * .62, lv - 1); } }; grow(new V(-.9, .03, 0), new V(1, .10, .1).normalize(), 2.0, .050, 2);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(id); this.wa = new THREE.InstancedBufferAttribute(new Float32Array(240), 4); g.setAttribute('iA', this.wa); this.wb = new THREE.InstancedBufferAttribute(new Float32Array(240), 4); g.setAttribute('iB', this.wb); g.instanceCount = 0; this.wood = g;
    const vs = 'attribute vec3 aN; attribute vec4 iA,iB; varying vec3 vP,vN; varying vec2 vUv; void main(){float c=cos(iB.x),s=sin(iB.x);mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c);vec3 q=position*iA.w;q=R*q;q.y+=dot(q.xz,iB.zw);vP=q+iA.xyz;vN=R*aN;vUv=uv+iB.y;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}';
    this.woodU = { uBd: { value: null }, uBn: { value: null } }; const m = new THREE.Mesh(g, mat(vs, `varying vec3 vP,vN; varying vec2 vUv; uniform sampler2DArray uBd,uBn; void main(){if(vP.y>uClipTop||vP.y<uClipY)discard;vec3 V=normalize(cameraPosition-vP),n=normalize(vN),a=dFdx(vP),b=dFdy(vP);vec2 c=dFdx(vUv),d=dFdy(vUv);vec3 q=cross(b,n),r=cross(n,a);vec3 T=q*c.x+r*d.x,B=q*c.y+r*d.y;float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));vec3 m=texture(uBn,vec3(vUv,3.)).rgb*2.-1.;vec3 N=normalize(mat3(T*k,B*k,n)*vec3(m.xy*1.2,.8));
      vec3 t=texture(uBd,vec3(vUv,3.)).rgb;t=mix(t,vec3(dot(t,vec3(.33))),.3)*vec3(.62,.50,.36);float si=smoothstep(.25,.9,N.y+.5*(texture(uNoise,vP.xz*1.3).g-.5));t=mix(t,vec3(.105,.080,.045),si*.75);gl_FragColor=vec4(finish(lit(t,N,V,vP,.55+.45*sat(n.y+.6),0.,.7,.25),vP),1.);}`, { uniforms: this.woodU })), s = new THREE.Mesh(g, mat(vs, 'varying vec3 vP,vN; varying vec2 vUv; void main(){gl_FragColor=vec4(1.);}', { side: THREE.DoubleSide })); m.frustumCulled = s.frustumCulled = false; this.group.add(m); this.shadow.add(s); this.woodKey = '';
  }
  strew(p) {
    const L = this.land, sp = 2.5, cx = Math.round(p.x / 3), cz = Math.round(p.z / 3), key = cx + ',' + cz; if (key === this.woodKey) return; this.woodKey = key; let n = 0; for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) { const a = Math.round(p.x / sp) + i, b = Math.round(p.z / sp) + j, r = rng(a * 73856093 ^ b * 19349663 ^ 5), x = (a + r()) * sp, z = (b + r()) * sp; if (r() > .42 || n > 59) continue; const h = L.height(x, z); if (h > -.45 || L.mask(1, x, z) < .4) continue; this.wa.array.set([x, h - .02, z, Math.min(.45 + r() * .75, -h * .95)], n * 4); this.wb.array.set([r() * TAU, r(), (L.height(x + .5, z) - h) * 2, (L.height(x, z + .5) - h) * 2], n++ * 4); } this.wood.instanceCount = n; this.wa.needsUpdate = this.wb.needsUpdate = true;
  }
  // drifting particles that show the water moving, and rising bubbles
  motes() {
    const N = 900, R = rng(3), a = new Float32Array(N * 3), b = new Float32Array(N); for (let i = 0; i < N; i++) { a.set([R(), R(), R()], i * 3); b[i] = R(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aS', new THREE.BufferAttribute(b, 1)); this.pu = { uH: { value: 540 } };
    const o = { transparent: true, depthWrite: false, uniforms: this.pu }; this.dust = new THREE.Points(g, mat(`attribute float aS; varying float vA; varying vec3 vP; uniform float uH; void main(){vec3 b=vec3(4.4,2.6,4.4);vec3 q=position*b+vec3(uTime*.012,-uTime*.004*(.4+aS),uTime*.007)+.05*vec3(sin(uTime*.31+aS*40.),sin(uTime*.23+aS*70.),cos(uTime*.27+aS*55.));q=mod(q-uEye+b*.5,b)-b*.5;vP=q+uEye;vec4 c=viewMatrix*vec4(vP,1.);float r=mix(.0006,.0019,aS*aS*aS);gl_Position=projectionMatrix*c;float px=r*uH*projectionMatrix[1][1]/max(-c.z,.05);gl_PointSize=clamp(px,1.4,9.);vA=min(px/1.4,1.)*smoothstep(.10,.35,-c.z)*(1.-smoothstep(1.6,2.2,length(q)));if(vP.y>-.01)gl_Position=vec4(2.,2.,2.,1.);}`,
      `varying float vA; varying vec3 vP; void main(){float d=length(gl_PointCoord-.5)*2.;float cv;float s=shadow(vP,vec3(0.,1.,0.),cv);vec3 c=vec3(.26,.20,.12)*(uSunC*.55*s*exp(uWK*vP.y*.9)+vec3(.35));gl_FragColor=vec4(finish(c,vP),vA*.55*smoothstep(1.,.3,d));}`, o));
    this.bub = Array.from({ length: 40 }, () => ({ p: new V(0, 9, 0), r: 0, a: 0, on: 1 })); const h = new THREE.BufferGeometry(); this.ba = new THREE.BufferAttribute(new Float32Array(120), 3); this.bs = new THREE.BufferAttribute(new Float32Array(40), 1); h.setAttribute('position', this.ba); h.setAttribute('aS', this.bs);
    this.air = new THREE.Points(h, mat(`attribute float aS; varying vec3 vP; uniform float uH; void main(){vP=position;vec4 c=viewMatrix*vec4(vP,1.);gl_Position=projectionMatrix*c;gl_PointSize=clamp(aS*2.*uH*.5*projectionMatrix[1][1]/max(-c.z,.05),1.5,60.);if(aS<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
      `varying vec3 vP; void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);if(r>1.)discard;float rim=smoothstep(.55,.98,r),hi=smoothstep(.35,.1,length(q-vec2(-.3,-.45)));vec3 c=uWS*2.2+uSunC*.35*hi+vec3(.55,.45,.28)*rim*.6;gl_FragColor=vec4(finish(c,vP),.18+.75*max(rim,hi));}`, o));
    this.dust.frustumCulled = this.air.frustumCulled = false; this.dust.renderOrder = 12; this.air.renderOrder = 13; this.water = new THREE.Group(); this.water.add(this.dust, this.air); this.group.add(this.water);
  }
  update(dt, cam) {
    if (cam) { this.eye.copy(cam.position); cam.getWorldDirection(this.look); if (cam.aspect) this.wide = clamp(1.5 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect), .3, 1.1); /* keep the fish inside a narrow screen */ this.under = cam.position.y < 0; }
    const ds = Math.hypot(this.eye.x - this.home.x, this.eye.z - this.home.z), dm = Math.hypot(this.eye.x - MUD[0], this.eye.z - MUD[1]), high = Math.abs(this.eye.y) > 45;
    // the shoal lives in one pool, and takes up residence near you if you dive elsewhere in the swamp
    if (this.under && ds > 14 && this.land.mask(1, this.eye.x, this.eye.z) > .5) { this.home.set(this.eye.x, 0, this.eye.z); for (const f of [...this.cat, ...this.fly]) { f.mode = this.cat.includes(f) ? 'go' : 'hang'; const u = this.under; this.under = false; this.spot(f, !this.cat.includes(f)); this.under = u; f.p.copy(f.goal); } }
    // arriving under water: bring the shoal within the few metres that can be seen
    if (this.under && !this.was) { this.cat.forEach((f, i) => { if (i < 5) { this.spot(f); f.p.copy(f.goal); f.yaw = Math.atan2(this.look.x, this.look.z) + (i % 2 ? 1.5 : -1.5); f.mode = 'go'; this.spot(f); } }); this.fly.forEach((f, i) => { if (i < 5) { this.spot(f, 1); f.p.copy(f.goal); f.mode = 'hang'; this.spot(f, 1); } }); } this.was = this.under;
    const wet = !cam || (ds < 60 && !high), dry = !cam || (dm < 40 && !high); this.shoals[0].mesh.visible = this.shoals[1].mesh.visible = wet; this.shoals[2].mesh.visible = dry; this.water.visible = this.under; dt = Math.min(dt, .1);
    for (let k = Math.ceil(dt / .034), i = 0; i < k; i++) { const h = dt / k; if (wet) { this.cat.forEach(f => this.catfishStep(f, h)); this.fly.forEach(f => this.butterflyStep(f, h)); } if (dry) this.mud.forEach(f => this.mudStep(f, h)); }
    if (wet) { this.cat.forEach(f => { f.show = f.pitch + (f.nod || 0); }); this.fly.forEach(f => { f.show = f.pitch; }); }
    const w = (s, l) => { const keep = l.map(f => f.pitch); l.forEach(f => { f.pitch = f.show ?? f.pitch; }); s.write(l); l.forEach((f, i) => { f.pitch = keep[i]; }); }; if (wet) { w(this.shoals[0], this.cat); w(this.shoals[1], this.fly); } this.blob.visible = dry || wet; if (dry) w(this.shoals[2], this.mud); if (dry || wet) { [...this.mud, ...this.cat].forEach((f, i) => { if (i >= this.mud.length) { const x = f.p.x, z = f.p.z, g = this.land.height(x, z); this.ca.array.set([x, g, z, f.L], i * 4); this.cb.array.set([f.yaw, Math.max(f.p.y - g, 0) / f.L * .8, (this.land.height(x + .2, z) - g) * 5, (this.land.height(x, z + .2) - g) * 5], i * 4); return; } const s = Math.sin(f.yaw), c = Math.cos(f.yaw), a = Math.tan(f.pitch), b = Math.tan(f.roll); this.ca.array.set([f.p.x, f.gy, f.p.z, f.L], i * 4); this.cb.array.set([f.yaw, (f.air || 0) / f.L + Math.max(f.lift, 0), a * s + b * c, a * c - b * s], i * 4); }); this.ca.needsUpdate = this.cb.needsUpdate = true; }
    this.bub.forEach((b, i) => { b.on += dt; if (b.r && b.on > 0) { b.p.y += dt * (.12 + b.r * 26); b.p.x += Math.sin(b.on * 13 + b.a) * dt * .03; b.p.z += Math.cos(b.on * 11 + b.a) * dt * .03; if (b.p.y > -.004) b.r = 0; } this.ba.setXYZ(i, b.p.x, b.p.y, b.p.z); this.bs.setX(i, b.on > 0 ? b.r : 0); }); this.ba.needsUpdate = this.bs.needsUpdate = true; if (cam) this.strew(cam.position);
  }
}
