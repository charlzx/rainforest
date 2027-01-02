// Trees: meshes from grown skeletons, impostors baked from those same meshes, placement and level of detail.
import { THREE, U, mat, rng, clamp, smooth, mix } from './common.js';

const V = THREE.Vector3;
//              bark layer, crown centre fraction handled below, tide = mangrove root staining
const BARK = { okoume: 0, okoume2: 0, broad: 1, broad2: 2, dark: 3, flat: 1, mid: 2, musanga: 5, uapaca: 3, rhizo: 5, rhizo2: 5, avicennia: 5, treelet: 5, treelet2: 5, raphia: 4, raphia2: 4 };

class Mesher {
  constructor() { this.p = []; this.n = []; this.uv = []; this.x = []; this.i = []; }
  vert(p, n, u, v, a, b, c, d) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.x.push(a, b, c, d); return this.p.length / 3 - 1; }
  geo() {
    const g = new THREE.InstancedBufferGeometry(), n8 = new Int8Array(this.n.length / 3 * 4);
    for (let i = 0; i < this.n.length / 3; i++) for (let k = 0; k < 3; k++) n8[i * 4 + k] = clamp(this.n[i * 3 + k], -1, 1) * 127;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('aN', new THREE.BufferAttribute(n8, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2)); g.setAttribute('aX', new THREE.BufferAttribute(new Float32Array(this.x), 4));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); return g;
  }
}

function readTree(m, buf) {
  const d = new DataView(buf, m.off), N = [], L = []; let o = 0;
  for (let i = 0; i < m.nn; i++, o += 10) N.push({ p: new V(d.getInt16(o, true) / 500, d.getInt16(o + 2, true) / 500, d.getInt16(o + 4, true) / 500), r: d.getInt16(o + 6, true) / 8000, par: d.getInt16(o + 8, true), ch: [] });
  for (let i = 0; i < m.nl; i++, o += 18) {
    const b = k => d.getInt8(o + 6 + k) / 127;
    L.push({ p: new V(d.getInt16(o, true) / 500, d.getInt16(o + 2, true) / 500, d.getInt16(o + 4, true) / 500), d: new V(b(0), b(1), b(2)), n: new V(b(3), b(4), b(5)), o: new V(b(6), b(7), b(8)), s: d.getUint8(o + 15) / 50, c: d.getUint8(o + 16), ao: d.getUint8(o + 17) / 255 });
  }
  N.forEach((n, i) => { if (n.par >= 0) N[n.par].ch.push(i); }); return { ...m, N, L };
}

// connected tubes along the skeleton, with buttress fins at the base of big trunks
function woodMesh(t, lod, layer) {
  const M = new Mesher(), { N } = t, minR = [0, .035, .12][lod], R = rng(t.nn);
  const path = (start) => {                                     // follow the thickest child; branch off the others
    const stack = [start];
    while (stack.length) {
      const s = stack.pop(), chain = []; let i = s;
      if (N[s].par >= 0) chain.push(N[s].par);
      while (i !== undefined) { chain.push(i); const c = N[i].ch.filter(j => N[j].r > minR).sort((a, b) => N[b].r - N[a].r); for (const j of c.slice(1)) stack.push(j); i = c[0]; }
      if (chain.length > 1) tube(chain, N[s].par >= 0);
    }
  };
  const tube = (chain, side) => {
    let pts = chain.map(i => N[i].p.clone()), rad = chain.map(i => N[i].r); if (side) rad[0] = Math.min(rad[0], rad[1] * 1.25);
    const trunk = chain[0] === 0, fin = trunk && t.butt > 0;
    if (trunk && t.bole) {                                      // refine the lowest few metres
      const P = [], Q = [], lim = Math.max(4, t.butt * 1.8), st = lod === 0 ? .3 : lod === 1 ? .9 : 3;
      let k = 0; for (let y = pts[0].y - .8; y < lim; y += st) { while (k < pts.length - 2 && pts[k + 1].y < y) k++; const u = clamp((y - pts[k].y) / (pts[k + 1].y - pts[k].y), -9, 1); P.push(pts[k].clone().lerp(pts[k + 1], u)); Q.push(rad[0] * (1 + .35 * Math.exp(-Math.max(y, -.3) * 1.3))); }
      while (k < pts.length && pts[k].y < lim + st * .5) k++; pts = P.concat(pts.slice(k)); rad = Q.concat(rad.slice(k));
    }
    if (lod === 2 && pts.length > 5) { const keep = pts.map((_, i) => i % 3 === 0 || i === pts.length - 1); pts = pts.filter((_, i) => keep[i]); rad = rad.filter((_, i) => keep[i]); }
    const r0 = rad[0], ns = lod === 0 ? (fin ? 40 : r0 > .15 ? 14 : r0 > .05 ? 8 : 5) : lod === 1 ? (fin ? 20 : r0 > .15 ? 8 : 4) : (r0 > .15 ? 6 : 3);
    const wrap = Math.max(1, Math.round(r0 * 2 * Math.PI / 1.1)), f = new V(1, 0, 0), T = new V(), B = new V(), C = new V(), nrm = new V(), p = new V(); let len = 0, prev = -1;
    const fins = []; if (fin) { const k = 4 + Math.floor(R() * 3); for (let i = 0; i < k; i++) fins.push([i / k * 6.283 + R() * .7, .7 + R() * .6, .75 + R() * .5]); }
    for (let j = 0; j < pts.length; j++) {
      T.copy(pts[Math.min(j + 1, pts.length - 1)]).sub(pts[Math.max(j - 1, 0)]).normalize(); if (j) len += pts[j].distanceTo(pts[j - 1]);
      B.crossVectors(T, f).normalize(); f.crossVectors(B, T).normalize(); const base = M.p.length / 3, y = pts[j].y;
      for (let k = 0; k <= ns; k++) {
        const a = k / ns * 6.28318; let r = rad[j] * (1 + .05 * Math.sin(a * 3 + y * .35) + .03 * Math.sin(a * 7 - y * .5)), dr = 0;
        for (const [fa, l, h] of fins) { const H = t.butt * h * 1.35; if (y < H) { let da = Math.atan2(Math.sin(a - fa), Math.cos(a - fa)); const u = 1 - Math.max(y, 0) / H, e = Math.exp(-da * da * 38); r += t.butt * .62 * l * u * u * e; dr += t.butt * .62 * l * u * u * e * da * 76; } }
        C.copy(f).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); p.copy(pts[j]).addScaledVector(C, r);
        nrm.copy(C).multiplyScalar(r).addScaledVector(f, -Math.sin(a) * dr).addScaledVector(B, Math.cos(a) * dr).normalize();
        const ao = mix(.45, 1, smooth(t.top, t.top * .45, y) * (.6 + .4 * smooth(-.2, 1.5, y)));
        M.vert(p, nrm, k / ns * wrap, len / 1.1, ao, layer, clamp((y - 6) / 40), clamp(rad[j] * 4));
      }
      if (prev >= 0) for (let k = 0; k < ns; k++) M.i.push(prev + k, base + k, prev + k + 1, prev + k + 1, base + k, base + k + 1); prev = base;
    }
  };
  N.forEach((n, i) => { if (n.par < 0 && n.r > minR * .6) path(i); }); return M;
}

function leafMesh(t, lod) {
  const M = new Mesher(), n = lod === 0 ? t.L.length : Math.ceil(t.L.length / (lod === 1 ? 4.2 : 14)), k = lod === 0 ? 1 : lod === 1 ? 1.85 : 3.1, up = new V(), side = new V(), a = new V(), nn = new V();
  for (let q = 0; q < n; q++) {
    const l = t.L[q], hang = l.c === 11, s = l.s * (hang ? 1 : k); up.copy(l.d); if (hang) up.set(0, 1, 0);
    side.crossVectors(up, l.n).normalize(); const u0 = (l.c % 4) / 4 + .002, v0 = Math.floor(l.c / 4) / 4 + .002, w = .246, y0 = hang ? -1 : lod === 0 ? -.12 : -.3;
    nn.copy(l.o).multiplyScalar(.8).addScaledVector(l.n, .45).normalize(); const id = M.p.length / 3, flip = q & 1 ? 1 : 0;
    for (let c = 0; c < 4; c++) { const x = c & 1, y = c >> 1; a.copy(l.p).addScaledVector(side, (x - .5) * s).addScaledVector(up, (y + y0) * s); M.vert(a, nn, u0 + (flip ? 1 - x : x) * w, v0 + (1 - y) * w, l.ao, l.c, .35 + .65 * y, 1); }
    M.i.push(id, id + 1, id + 2, id + 2, id + 1, id + 3);
  } return M;
}

// Raphia palm: fronds are real leaflets on a curved rachis
function raphia(seed, H, nf, len) {
  const R = rng(seed), N = [], mk = lod => {
    const M = new Mesher(), W = new Mesher(), r = rng(seed + 1), T = new V(), S = new V(), B = new V(), a = new V(), q = new V(), nn = new V(), step = lod === 0 ? 1 : lod === 1 ? 3 : 7;
    for (let f = 0; f < nf; f++) {
      const az = f * 2.39996, age = f / nf, L = len * (.8 + .3 * r()), e0 = mix(1.48, .75, age ** 1.2) + r() * .08, bend = mix(.75, 1.75, age) + r() * .25, n = 92, p = new V(Math.cos(az) * .12, H - .5 - age * .7, Math.sin(az) * .12), tw = (r() - .5) * .8; let prev = -1;
      for (let i = 0; i <= n; i++) {
        const t = i / n, el = e0 - bend * t * t; T.set(Math.cos(az + tw * t * t) * Math.cos(el), Math.sin(el), Math.sin(az + tw * t * t) * Math.cos(el)); if (i) p.addScaledVector(T, L / n);
        S.set(-Math.sin(az), 0, Math.cos(az)); B.crossVectors(S, T).normalize(); if (B.y < 0) B.negate();
        if (i % (lod ? 12 : 6) === 0 || i === n) { const w = mix(.075, .008, t) * (lod ? 1.3 : 1), id = W.p.length / 3; for (let k = 0; k < 4; k++) { const an = k / 3 * 6.283; q.copy(p).addScaledVector(S, Math.cos(an) * w).addScaledVector(B, Math.sin(an) * w); nn.copy(S).multiplyScalar(Math.cos(an)).addScaledVector(B, Math.sin(an)); W.vert(q, nn, k / 3, t * 8, 1, 7, t * .6, .2); } if (prev >= 0) for (let k = 0; k < 3; k++) W.i.push(prev + k, id + k, prev + k + 1, prev + k + 1, id + k, id + k + 1); prev = id; }
        if (t < .2 || i % step) continue;
        for (const sd of [-1, 1]) for (const lay of lod ? [0] : [0, 1]) {
          const ll = 1.45 * Math.sin(Math.PI * clamp((t - .12) / .9) ** .8) ** .6 * (.85 + .3 * r()), wd = .03 * (lod === 0 ? 1 : lod === 1 ? 2.6 : 5.5), dir = S.clone().multiplyScalar(sd * .82).addScaledVector(T, .5 + .25 * r()).addScaledVector(B, .42 - lay * .5 + (r() - .5) * .25).normalize(), sg = lod === 0 ? 3 : 2;
          q.copy(p).addScaledVector(T, lay * .05); const c = new V().crossVectors(dir, B).normalize(); let pr = -1;
          for (let g = 0; g <= sg; g++) { const u = g / sg, ww = wd * Math.sin(Math.PI * clamp(.18 + u * .8)); a.copy(q).addScaledVector(dir, ll * u); a.y -= ll * u * u * .55; nn.crossVectors(c, dir).normalize(); if (nn.y < 0) nn.negate(); nn.y += .25; nn.normalize(); const id = M.p.length / 3; M.vert(a.clone().addScaledVector(c, -ww), nn, 0, u, .45 + .55 * t, 20, .3 + .5 * t + u * .2, 1); M.vert(a.clone().addScaledVector(c, ww), nn, 1, u, .45 + .55 * t, 20, .3 + .5 * t + u * .2, 1); if (pr >= 0) M.i.push(pr, pr + 1, id, id, pr + 1, id + 1); pr = id; }
        }
      }
    } return [M, W];
  };
  for (let y = 0; y <= H + .01; y += H / 6) N.push({ p: new V(Math.sin(y * .4) * .12, y, Math.cos(y * .5) * .1), r: .2 * (1 - .15 * y / H), par: N.length - 1, ch: [] }); N.forEach((n, i) => { if (n.par >= 0) N[n.par].ch.push(i); });
  const wood = lod => { const w = woodMesh({ N, nn: seed, butt: 0, bole: H, top: H + len }, lod, 4), e = mk(lod), o = w.p.length / 3; w.p.push(...e[1].p); w.n.push(...e[1].n); w.uv.push(...e[1].uv); w.x.push(...e[1].x); for (const i of e[1].i) w.i.push(i + o); return [w, e[0]]; };
  return { name: 'raphia', top: H + len * .82, R: len * .72, bole: H * .5, wood };
}

const VS = /* glsl */`
attribute vec4 aN,aX,iA,iB; varying vec3 vP,vN; varying vec2 vUv; varying vec4 vX,vB; varying vec2 vF; uniform vec2 uR;
void main(){ float c=cos(iB.x),s=sin(iB.x); mat3 R=mat3(c,0.,s,0.,1.,0.,-s,0.,c); vec3 p=R*(position*iA.w)+iA.xyz;
#ifdef BAKE
 p=position;vN=aN.xyz;
#else
 p+=windAt(p,aX.z,iB.z);vN=R*aN.xyz;
#endif
 vP=p;vUv=uv;vX=aX;vB=iB;if(aX.y>7.5)vX.w=iB.y>0.?sat(.55+.5*(position.y*iA.w/max(iB.w,.1)-.7)):0.;vB.y=abs(iB.y); float d=distance(uEye,iA.xyz+vec3(0.,iB.w,0.));
 vF=vec2(uR.x<.01?1.:smoothstep(uR.x*.97,uR.x*1.02,d),1.-smoothstep(uR.y*.97,uR.y*1.02,d));
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
#ifndef BAKE
 // detail levels swap leaf spray by leaf spray, so no tree ever pops
 float fk=.5;if(LEAFY>0)fk=fract(float(gl_VertexID/4)*.61803+iB.z)*.98+.01;if(1.-vF.x>fk||1.-vF.y>1.-fk&&vF.y<1.)gl_Position=vec4(2.,2.,2.,1.);
#endif
 }`;
const HEAD = /* glsl */`varying vec3 vP,vN; varying vec2 vUv; varying vec4 vX,vB; varying vec2 vF; uniform float uOut;
void fadeOut(bool a2c){
#ifndef BAKE
 if(vP.y<uClipY||vP.y>uClipTop)discard;
#endif
}
mat3 frame(vec3 n,vec3 p,vec2 uv){vec3 a=dFdx(p),b=dFdy(p);vec2 c=dFdx(uv),d=dFdy(uv);vec3 q=cross(b,n),r=cross(n,a);vec3 T=q*c.x+r*d.x,B=q*c.y+r*d.y;float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));return mat3(T*k,B*k,n);}
vec3 tinted(vec3 c,float t){vec3 k=t<.5?mix(vec3(.50,.60,.66),vec3(1.,1.,1.),t*2.):mix(vec3(1.),vec3(1.60,1.26,.88),t*2.-1.);return c*k;}
`;
const LEAF = HEAD + /* glsl */`uniform sampler2D uLd,uLn; void main(){
#ifdef SHADOW
 fadeOut(false);
#else
 fadeOut(true);
#endif
 vec4 t; vec3 mn=vec3(0.,0.,1.); float al=1.;
 if(vX.y>15.5){float e=abs(vUv.x-.5)*2.;t=vec4(mix(vec3(.040,.110,.028),vec3(.068,.150,.040),vUv.y)*(1.-.35*smoothstep(.25,.0,e))*(.8+.2*sin(vUv.x*40.)),1.);}
 else{ t=texture(uLd,vUv);float lod=textureQueryLodX(vUv*2048.);al=t.a*(1.+max(lod,0.)*.17);
#ifdef SHADOW
  if(al<.42)discard;
#else
  al=clamp((al-.42)/max(fwidth(al),.02)+.5,0.,1.);if(al<.06)discard; mn=texture(uLn,vUv).xyz*2.-1.;
#endif
 }
#ifdef SHADOW
 gl_FragColor=vec4(1.);
#else
 vec3 v=normalize(cameraPosition-vP);vec3 g=cross(dFdx(vP),dFdy(vP));g/=max(length(g),1e-20);
#ifdef BAKE
 v=uVDir.xyz;
#endif
 if(dot(g,v)<0.)g=-g; mat3 F=frame(g,vP,vUv);vec3 m=vX.y>15.5?normalize(vN+g*.4):normalize(F*vec3(mn.x,-mn.y,mn.z));vec3 n=normalize(vN*.75+m*.8);
 float ao=vX.x;
#ifdef BAKE
 gl_FragColor=uOut<.5?vec4(pow(t.rgb,vec3(1./2.2)),al):vec4(n*.5+.5,ao);if(al<.4)discard;
#else
 gRel=max(vX.w,.46); vec3 c=tinted(t.rgb,vB.y);
 c=lit(c,n,v,vP,ao,.75,.46,.26);gl_FragColor=vec4(finish(c,vP),al);
#endif
#endif
}`.replace('textureQueryLodX(vUv*2048.)', '.5*log2(max(dot(dFdx(vUv*2048.),dFdx(vUv*2048.)),dot(dFdy(vUv*2048.),dFdy(vUv*2048.))))');
const WOOD = HEAD + /* glsl */`uniform sampler2DArray uBd,uBn; void main(){ fadeOut(false);
#ifdef SHADOW
 gl_FragColor=vec4(1.);
#else
 float ly=floor(vX.y+.5);vec3 t,q;float ro=.8;vec3 N=normalize(vN);
 if(ly>6.5){t=vec3(.075,.10,.035);q=vec3(.5,.5,.8);}
 else{t=texture(uBd,vec3(vUv,ly)).rgb;t=mix(t,vec3(dot(t,vec3(.33))),.35)*vec3(.80,.78,.74);q=texture(uBn,vec3(vUv,ly)).rgb;}
 vec3 mn=vec3(q.xy*2.-1.,0.);mn.z=sqrt(max(1.-dot(mn.xy,mn.xy),.04));ro=mix(.5,1.,q.z);
#ifndef BAKE
 vec3 n=normalize(frame(N,vP,vUv)*vec3(mn.x,-mn.y,mn.z*.9));float ao=vX.x;vec3 v=normalize(cameraPosition-vP);
 float nz=texture(uNoise,vP.xz*.21+vP.y*.11).r,nf=texture(uNoise,vec2(vP.x+vP.z,vP.y)*.9).g;
 if(ly<4.5||ly>4.5&&ly<6.){ t*=mix(vec3(.92),vec3(1.25,1.18,1.08),smoothstep(.45,.75,nz)*step(ly,1.5));
  float wet=smoothstep(4.5,.2,vP.y-mapAt(vP.xz).x);float ms=smoothstep(.52,.72,nz*.6+nf*.4+.16*N.y+.10*wet)*(1.-.6*step(ly,.5));
  t=mix(t,vec3(.034,.058,.014)*(.6+nf),ms*.8*(1.-mapAt(vP.xz).w)); }
 vec4 mm=mapAt(vP.xz);
 if(vP.y<1.3&&max(mm.w,mm.z)>.2){ // high-water stain, algae and shells
  float w=nf*.22+nz*.12;float k=smoothstep(.95+w,.35+w,vP.y);t=mix(t,mix(vec3(.030,.030,.018),vec3(.026,.020,.013),mm.z),k*.85);ro=mix(ro,.32,k*smoothstep(.62,.1,vP.y));
  float b=step(.80,texture(uNoise,vec2(vUv.x*.35+vP.x*.3,vP.y*1.4)*2.3).g+.12*nz)*smoothstep(.06,.15,vP.y)*smoothstep(.62,.42,vP.y)*mm.w;t=mix(t,vec3(.23,.22,.18),b*.6);}
 vec3 c=lit(t,n,v,vP,ao,0.,ro,vP.y<0.?0.:.42);gl_FragColor=vec4(finish(c,vP),1.);
#else
 gl_FragColor=uOut<.5?vec4(pow(t,vec3(1./2.2)),1.):vec4(N*.5+.5,vX.x);
#endif
#endif
}`;

const AZ = 6, EL = 4;                                    // impostor frames: 6 headings by 4 elevations
const IVS = /* glsl */`
attribute vec4 iA,iB; attribute vec4 iC; uniform vec2 uR; uniform vec4 uT[16]; varying vec2 vQ; varying vec4 vFr,vB; flat varying vec4 vLay; varying vec3 vC,vV,vX,vY; varying float vF; flat varying vec2 vRot; varying vec4 vZ; varying float vTop;
void main(){ int ty=int(iC.x+.5); vec4 T=uT[ty]; float hs=T.y*iA.w; vec3 c=iA.xyz+vec3(0.,T.x*iA.w,0.);
 vec3 vd=uPass>.5&&uPass<1.5?uVDir.xyz:normalize(cameraPosition-c); vd.y=max(vd.y,-.35);vd=normalize(vd);
 float cs=cos(iB.x),sn=sin(iB.x); vec3 l=vec3(vd.x*cs+vd.z*sn,vd.y,-vd.x*sn+vd.z*cs); l=vec3(cs*vd.x+sn*vd.z,vd.y,-sn*vd.x+cs*vd.z);
 float az=atan(l.z,l.x)/(2.*PI)*${AZ}.;az=mod(az+${AZ}.,${AZ}.);float el=clamp(asin(clamp(vd.y,0.,1.))/(PI*.5)*${EL - 1}.,0.,${EL - 1}.-.001);
 vFr=vec4(floor(az),fract(az),floor(el),fract(el));
 vec3 r=normalize(vec3(vd.z,0.,-vd.x)+vec3(1e-6,0.,0.));vec3 u=cross(vd,r);
 vQ=position.xy;vec3 p=c+(r*position.x+u*position.y)*hs; p+=windAt(c,.5,iB.z)*(.5+.5*position.y);
 vC=p;vV=vd;vX=r;vY=u;vLay=vec4(float(ty),hs,T.z,0.);vB=iB;vB.y=abs(iB.y);vTop=iB.y>0.?1.:0.;vRot=vec2(cs,sn);
 float d=distance(uEye,iA.xyz+vec3(0.,iB.w,0.));vF=smoothstep(uR.x*.97,uR.x*1.02,d);
 gl_Position=vF<=0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);vec4 e=projectionMatrix*viewMatrix*vec4(vd,0.);vZ=vec4(gl_Position.zw,e.zw); }`;
const IFS = HEAD.replace(/varying vec3 vP.*varying vec2 vF;/, 'varying vec2 vQ; varying vec4 vFr,vB; flat varying vec4 vLay; varying vec3 vC,vV,vX,vY; varying float vF; flat varying vec2 vRot; varying vec4 vZ; varying float vTop;').replace(/void fadeOut[\s\S]*?\n}\n/, '').replace(/mat3 frame.*\n/, '') + /* glsl */`
uniform sampler2DArray uIa,uIb;
void main(){  vec2 q=clamp(vQ*.5+.5,.004,.996);if(vF<.999&&texture(uNoise,vQ*.35+vB.z).r*1.5-.25>vF)discard;
 vec2 fr=floor(vFr.xz+.5);float a1=mod(fr.x+1.,${AZ}.);vec2 k=vec2(${AZ}.,${EL}.);
 float wa=smoothstep(.2,.8,vFr.y),we=smoothstep(.2,.8,vFr.w);
 vec2 dx=dFdx(vQ)*.5/k,dy=dFdy(vQ)*.5/k;
 vec4 w=vec4((1.-wa)*(1.-we),wa*(1.-we),(1.-wa)*we,wa*we);vec4 A=vec4(0.),B=vec4(0.);
 vec3 u0=vec3((fr+q)/k,vLay.x),u1=vec3((vec2(a1,fr.y)+q)/k,vLay.x),u2=vec3((vec2(fr.x,fr.y+1.)+q)/k,vLay.x),u3=vec3((vec2(a1,fr.y+1.)+q)/k,vLay.x);
#define T4(W,UV) if(W>.02){vec4 a=textureGrad(uIa,UV,dx,dy);vec4 b=textureGrad(uIb,UV,dx,dy);A+=a*W;B+=b*W;}  // cleared to zero, so filtered texels are already coverage-weighted
 T4(w.x,u0) T4(w.y,u1) T4(w.z,u2) T4(w.w,u3)
 float al=A.a;if(al<.02)discard;A.rgb/=al;B/=al;
 float ml=.5*log2(max(dot(dx,dx),dot(dy,dy))*uFs*uFs+1e-9);al*=1.+max(ml,0.)*.12;
 vec2 dc=vQ*vLay.y;float bulge=(B.a-.45)*.9*vLay.z*vLay.y;                     // brighter (outer) leaves sit closer to the viewer
 float tt=bulge+vLay.z*vLay.y*.35*(1.-min(dot(vQ,vQ),1.));vec3 wp=vC+vV*tt;
 gl_FragDepth=clamp((vZ.x+tt*vZ.z)/(vZ.y+tt*vZ.w)*.5+.5,0.,1.);
 if(wp.y<uClipY)discard;
#ifdef SHADOW
 if(al<.4)discard;gl_FragColor=vec4(1.);
#else
 al=clamp((al-.42)/max(fwidth(al),.03)+.5,0.,1.);if(al<.06)discard;
 vec3 ln=B.xyz*2.-1.;vec3 n=normalize(vec3(ln.x*vRot.x-ln.z*vRot.y,ln.y,ln.x*vRot.y+ln.z*vRot.x));
 vec3 c=pow(A.rgb,vec3(2.2));c=mix(c*.75,tinted(c,vB.y),smoothstep(-.05,.22,(c.g-c.r)/max(c.g,1e-3)))*mix(.42,.80,smoothstep(.25,.85,B.a));vec3 v=normalize(cameraPosition-wp);
 gRel=vTop*(.50+.5*sat(vQ.y*.6+.65));c=lit(c,n,v,wp,B.a,.75,.5,.35);gl_FragColor=vec4(finish(c,wp),al);
#endif
}`;

export class Forest {
  constructor(land, q) { this.land = land; this.q = q; this.chunks = new Map(); this.main = new THREE.Group(); this.shadow = new THREE.Group(); this.far = new THREE.Group(); this.key = ''; this.C = 128; this.lod = [q.r0, q.r1]; }
  async build(meta, buf, tx, renderer, tick) {
    const q = this.q, types = []; for (const m of meta) types.push(readTree(m, buf));
    types.push(raphia(5, 6.5, 15, 10.5), raphia(9, 2.2, 13, 9)); types[14].name = 'raphia'; types[15].name = 'raphia2'; this.types = types;
    const lu = { uLd: { value: tx.ld }, uLn: { value: tx.ln } }, bu = { uBd: { value: tx.bd }, uBn: { value: tx.bn } }; this.lu = lu; this.bu = bu;
    const o = { side: THREE.DoubleSide, alphaToCoverage: true }, mk = (fs, u, r, sh) => mat(VS, fs, { uniforms: { ...u, uR: { value: r } }, defines: { LEAFY: fs === LEAF ? 1 : 0, ...(sh ? { SHADOW: 1 } : {}) }, ...(sh ? { side: THREE.DoubleSide } : fs === LEAF ? o : {}) });
    const R0 = this.R0 = new THREE.Vector2(0, q.r0), R1 = this.R1 = new THREE.Vector2(q.r0, q.r1), R2 = this.R2 = new THREE.Vector2(q.r1, 1e5), Rs = this.Rs = new THREE.Vector2(0, q.r1);
    const Ml = [mk(LEAF, lu, R0), mk(LEAF, lu, R1)], Mw = [mk(WOOD, bu, R0), mk(WOOD, bu, R1), mk(WOOD, bu, R2)], Sl = [mk(LEAF, lu, R0, 1), mk(LEAF, lu, R1, 1)], Sw = [mk(WOOD, bu, R0, 1), mk(WOOD, bu, R1, 1)];
    this.mats = { Ml, Mw }; this.batches = [];
    for (let i = 0; i < types.length; i++) {
      const t = types[i], layer = BARK[t.name]; t.lod = []; t.geoms = [];
      for (let l = 0; l < 3; l++) {
        let w, e = null; if (t.wood) [w, e] = t.wood(l); else { w = woodMesh(t, l, layer); if (l < 2) e = leafMesh(t, l); }
        const cap = l === 0 ? 260 : l === 1 ? 1400 : 9000, A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage);
        const gw = w.geo(), ge = l < 2 && e ? e.geo() : null; for (const g of [gw, ge]) if (g) { g.setAttribute('iA', A); g.setAttribute('iB', B); g.instanceCount = 0; }
        const add = (g, m, grp) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; grp.add(x); return x; };
        if (l < 2) { add(gw, Mw[l], this.main); add(ge, Ml[l], this.main); add(gw, Sw[l], this.shadow); add(ge, Sl[l], this.shadow); }
        else if (i < 12 || i > 13) add(gw, Mw[2], this.main);
        t.lod.push({ A, B, gs: [gw, ge].filter(Boolean), cap, n: 0 }); t.geoms.push([gw, ge]);
      }
      if (i % 2) await tick(.45 * i / types.length);
    }
    await this.bake(renderer, tick);
    // impostor batch
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
    const cap = this.icap = q.icap, f = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; }; this.ia = [f(4), f(4), f(4)]; g.setAttribute('iA', this.ia[0]); g.setAttribute('iB', this.ia[1]); g.setAttribute('iC', this.ia[2]); g.instanceCount = 0; this.ig = g;
    const iu = { uIa: { value: this.rt[0].texture }, uIb: { value: this.rt[1].texture }, uT: { value: types.map(t => new THREE.Vector4(t.cy, t.hs, t.depth, 0)) }, uR: { value: R2 } }, d = { uFs: (q.fs * AZ).toFixed(1) };
    const a = new THREE.Mesh(g, mat(IVS, IFS, { uniforms: iu, defines: d, side: THREE.DoubleSide, alphaToCoverage: true })), b = new THREE.Mesh(g, mat(IVS, IFS, { uniforms: iu, defines: { ...d, SHADOW: 1 }, side: THREE.DoubleSide }));
    a.frustumCulled = b.frustumCulled = false; a.renderOrder = 2; this.main.add(a); this.far.add(b); this.impMesh = a;
  }
  async bake(renderer, tick) {
    const s = this.q.fs, n = this.types.length, rts = this.rt = [0, 1].map(() => {
      const r = new THREE.WebGLArrayRenderTarget(s * AZ, s * EL, n, { depthBuffer: true }), t = r.texture; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return r;
    });
    const uOut = { value: 0 }, mk = (fs, u) => mat(VS, fs, { uniforms: { ...u, uOut, uR: { value: new THREE.Vector2(0, 1e9) } }, defines: { BAKE: 1, LEAFY: 0 }, side: THREE.DoubleSide });
    const ml = mk(LEAF, this.lu), mw = mk(WOOD, this.bu), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200), gl = renderer.getContext();
    const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(), ac = renderer.autoClear; renderer.autoClear = false;
    for (const [li,t] of this.types.entries()) {
      const small = li === 12 || li === 13, lowest = li >= 14 ? 0 : Math.max(0, (t.bole || 0) * .75); const y0 = small ? 0 : li === 8 || li === 9 || li === 10 ? 0 : lowest, y1 = t.top + .3; t.cy = (y0 + y1) / 2; t.hs = Math.max((y1 - y0) / 2, t.R) * 1.03; t.depth = clamp(t.R / t.hs, .3, 1);
      const [gw, ge] = t.geoms[this.q.fs <= 128 ? 1 : 0], strip = g => { const h = new THREE.BufferGeometry(); for (const k of ['position', 'aN', 'uv', 'aX']) h.setAttribute(k, g.attributes[k]); h.setIndex(g.index); const z = new Float32Array(g.attributes.position.count * 4); h.setAttribute('iA', new THREE.BufferAttribute(z, 4)); h.setAttribute('iB', new THREE.BufferAttribute(z, 4)); return h; };
      const a = new THREE.Mesh(strip(gw), mw), b = new THREE.Mesh(strip(ge), ml); a.frustumCulled = b.frustumCulled = false; sc.clear(); sc.add(a, b);
      if (li === 0) await renderer.compileAsync(sc, cam);
      cam.left = cam.bottom = -t.hs; cam.right = cam.top = t.hs; cam.updateProjectionMatrix();
      for (const pass of [0, 1]) { const rt = rts[pass]; uOut.value = pass; renderer.setClearColor(0x000000, 0); rt.viewport.set(0, 0, s * AZ, s * EL); rt.scissorTest = false; renderer.setRenderTarget(rt, li); renderer.clear(true, true, true);
      for (let e = 0; e < EL; e++) for (let k = 0; k < AZ; k++) {
        const az = k / AZ * 2 * Math.PI, el = Math.min(e / (EL - 1) * Math.PI / 2, 1.5705), d = new V(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)), c = new V(0, t.cy, 0);
        cam.position.copy(c).addScaledVector(d, 100); cam.up.set(0, 1, 0); if (el > 1.5) cam.up.set(-Math.cos(az), 0, -Math.sin(az)); cam.lookAt(c); cam.updateMatrixWorld(); U.uVDir.value.set(d.x, d.y, d.z, 1);
        rt.viewport.set(k * s, e * s, s, s); renderer.setRenderTarget(rt, li); renderer.render(sc, cam);
      } }
      a.geometry.dispose(); b.geometry.dispose();
      await tick(.45 + .55 * (li+1)/n);
    }
    renderer.setRenderTarget(null); renderer.setClearColor(old, oa); renderer.autoClear = ac; ml.dispose(); mw.dispose(); U.uVDir.value.set(0, 1, 0, 0);
    // bleed-free mipmaps for the whole array
    for (const { texture: t } of rts) { const h = renderer.properties.get(t).__webglTexture; gl.bindTexture(gl.TEXTURE_2D_ARRAY, h); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, 5); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); } renderer.resetState();
  }
  // deterministic trees for one 128 m tile
  chunk(cx, cz, near) {
    const k = cx + ',' + cz; let c = this.chunks.get(k); if (c && (!near || c.small)) return c; const L = this.land, S = this.C;
    if (!c) {
      const r = rng(cx * 73856093 ^ cz * 19349663), out = [], mid = [], sp = 9.2, n = Math.floor(S / sp); let hy = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        let x = cx * S + (i + .5 + (r() - .5) * .8 + (j & 1) * .5) * S / n, z = cz * S + (j + .5 + (r() - .5) * .8) * S / n, u = r(), t2 = r(), s2 = r(), s3 = r();
        if (Math.hypot(x, z) < 9) continue; const b = L.base(x, z), f = L.mask(0, x, z), sw = L.mask(1, x, z), mg = L.mask(2, x, z), gap = L.detail(x * .19 + 37, z * .19); let t = -1, sc = .82 + .34 * s2;
        if (mg > .3 + .3 * s3) { if (b < -.32 || f < .45) continue; t = t2 < .42 ? 9 : t2 < .86 ? 10 : 11; sc *= .9 + .2 * L.detail(x * .3, z * .3); if (u < .3) this.push(out, L, x + 4 + s2 * 3, z - 3 - s3 * 3, 10, .7 + .3 * t2, r); }
        else if (sw > .35 + .25 * s3) { if (b < -.75) continue; const pal = L.detail(x * .23 + 80, z * .23) + (b < -.1 ? .06 : -.05); if (pal > .5) { t = t2 < .7 ? 14 : 15; if (u < .6) this.push(out, L, x + 4.5, z + 2 - 5 * s3, t2 < .5 ? 15 : 14, .8 + .3 * s3, r); } else t = u < .7 ? 8 : u < .85 ? 3 : 6; }
        else { if (b < .25 || f < .5) continue; const edge = b < 2.2; if (gap > .73 && !edge) { if (u < .7) t = 7; else t = 6; } else if (edge) t = u < .22 ? 7 : u < .5 ? 6 : u < .62 ? 14 : u < .82 ? 3 : 2; else t = t2 < .13 ? 0 : t2 < .25 ? 1 : t2 < .46 ? 2 : t2 < .66 ? 3 : t2 < .83 ? 4 : t2 < .91 ? 5 : t2 < .96 ? 7 : 6; }
        this.push(out, L, x, z, t, sc, r);
        if (sw < .3 && mg < .3 && b > .6 && gap < .74 && s3 < .74) { // middle storey: fills the space below the tall crowns
          const h = (s3 * 7.3) % 1, mx = x + S / n * (.42 + .2 * h), mz = z + S / n * (.4 - .3 * u); if (Math.hypot(mx, mz) > 10 && L.mask(0, mx, mz) > .5 && L.base(mx, mz) > .6) this.push(mid, L, mx, mz, u < .5 ? 6 : u < .72 ? 3 : u < .88 ? 4 : 2, u < .5 ? 1.05 + .42 * h : .60 + .20 * h, r); }
      }
      if (cx === 0 && cz === 0) out.push([0, L.height(0, 0) - .15, 0, 1, 0, .5, .3, 0]);
      for (const t of out) hy = Math.max(hy, t[1] + 48); c = { m: out, mid, small: null, cx: (cx + .5) * S, cz: (cz + .5) * S, hy }; this.chunks.set(k, c);
    }
    if (near && !c.small) {
      const r = rng(cx * 83492791 ^ cz * 29384173), out = []; const sp = 4.6, n = Math.floor(S / sp);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = cx * S + (i + r()) * S / n, z = cz * S + (j + r()) * S / n, u = r(), s = r(), b = L.base(x, z), f = L.mask(0, x, z), sw = L.mask(1, x, z), mg = L.mask(2, x, z); if (f < .5 || Math.hypot(x, z) < 3.5) continue;
        if (mg > .35) { if (b > -.1 && u < .2) this.push(out, L, x, z, 10, .3 + .25 * s, r); continue; } if (b < .12) continue;
        if (sw > .4) { if (u < .5) this.push(out, L, x, z, u < .08 ? 15 : u < .3 ? 12 : 13, .8 + .5 * s, r); continue; }
        this.push(out, L, x, z, u < .13 ? 6 : u < .5 ? 12 : 13, u < .13 ? .45 + .5 * s : .7 + .65 * s, r);
      } c.small = out;
    } return c;
  }
  push(o, L, x, z, t, s, r) { const h = L.height(x, z); o.push([x, h - .12, z, s, r() * 6.283, clamp(.5 + (r() + r() + r() - 1.5) * .62), r(), t]); }
  detail(f) { const q = this.q; this.q0 ??= [q.r0, q.r1]; q.r1 = Math.max(Math.min(42, this.q0[1]), this.q0[1] * f); q.r0 = this.q0[0] * q.r1 / this.q0[1]; this.R0.y = this.R1.x = q.r0; this.R1.y = this.R2.x = this.Rs.y = q.r1; this.key = ''; }
  update(cam, force) {
    const p = cam.position, q = this.q, f = cam.getWorldDirection(new V()), key = [Math.round(p.x / 3), Math.round(p.y / 3), Math.round(p.z / 3), Math.round(f.x * 10), Math.round(f.y * 10), Math.round(f.z * 10), Math.round(cam.fov)].join(); if (key === this.key && !force && !this.pending) return false; this.key = key;
    const T = this.types, S = this.C, R = q.far, n = Math.ceil(R / S), cx = Math.floor(p.x / S), cz = Math.floor(p.z / S), list = []; for (const t of T) for (const l of t.lod) l.n = 0; let ic = 0, budget = force ? 1e9 : q.gen; this.pending = false;
    if (this.chunks.size > 4 * n * n) {
      for (const [id, c] of this.chunks) {
        if (Math.hypot(c.cx - p.x, c.cz - p.z) > R + 2 * S) this.chunks.delete(id);
      }
    }
    const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.hypot(1, cam.aspect)) + .16, cosH = Math.cos(Math.min(half, 3)), [IA, IB, IC] = this.ia.map(a => a.array), r0 = q.r0, r1 = q.r1;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const x = (cx + i + .5) * S, z = (cz + j + .5) * S, d = Math.hypot(x - p.x, z - p.z); if (d < R + S) list.push([d, cx + i, cz + j, x, z]); } list.sort((a, b) => a[0] - b[0]);
    for (const [d, a, b, x, z] of list) {
      const has = this.chunks.has(a + ',' + b); if (!has && budget-- <= 0) { this.pending = true; continue; }
      const c = this.chunk(a, b, d < 330); let vis = true;
      if (d > 230) { const dx = x - p.x, dy = Math.min(c.hy, p.y) - 15 - p.y, dz = z - p.z, l = Math.hypot(dx, dy, dz), w = Math.asin(Math.min(1, 105 / l)), cs = (dx * f.x + dy * f.y + dz * f.z) / l; vis = Math.acos(clamp(cs, -1, 1)) < half + w; }
      if (!vis) continue; const put = (t, sg) => {
        const ty = T[t[7]], cy = ty.cy * t[3], D = Math.hypot(t[0] - p.x, t[1] + cy - p.y, t[2] - p.z);
        if (t[7] === 12 || t[7] === 13) { if (D > q.small) return; }
        const w = l => { const L = ty.lod[l]; if (L.n >= L.cap) return; const o = L.n++ * 4; const A = L.A.array; A[o] = t[0]; A[o + 1] = t[1]; A[o + 2] = t[2]; A[o + 3] = t[3]; L.B.array[o] = t[4]; L.B.array[o + 1] = t[5] * sg; L.B.array[o + 2] = t[6]; L.B.array[o + 3] = cy; };
        if (D < r0 * 1.05) w(0); if (D > r0 * .93 && D < r1 * 1.05) w(1); if (D > r1 * .93) { if (D < 520) w(2); if (ic < this.icap) { const o = ic++ * 4; IA[o] = t[0]; IA[o + 1] = t[1]; IA[o + 2] = t[2]; IA[o + 3] = t[3]; IB[o] = t[4]; IB[o + 1] = t[5] * sg; IB[o + 2] = t[6]; IB[o + 3] = cy; IC[o] = t[7]; } }
      }; for (const t of c.m) put(t, 1); if (d < 1150) for (const t of c.mid) put(t, 1); if (d < 330) for (const t of c.small) put(t, -1);
    }
    for (const t of T) for (const l of t.lod) { for (const g of l.gs) g.instanceCount = l.n; for (const a of [l.A, l.B]) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * 4); a.needsUpdate = l.n > 0; } }
    for (const a of this.ia) { a.clearUpdateRanges(); a.addUpdateRange(0, ic * 4); a.needsUpdate = true; } this.ig.instanceCount = ic; this.ic = ic; return true;
  }
}
