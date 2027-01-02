// Assembles the landscape and renders it: shadows, reflection, main view.
import { THREE, U, mat, Land, bin, json, tex, texArray, clamp, smooth, SUN } from './common.js';
import { Forest } from './forest.js';
import { Ground, Water, Plants, sky } from './scenery.js';
import { Life } from './life.js';

export const QUALITY = {
  low: { r0: 14, r1: 48, small: 55, far: 1500, icap: 26000, fs: 128, gen: 60, plant: 14, sh: 1024, refl: .35, msaa: 2, dpr: 1, tex: 384, rays: 0, up: 384 },
  medium: { r0: 24, r1: 85, small: 85, far: 2200, icap: 60000, fs: 192, gen: 80, plant: 20, sh: 2048, refl: .5, msaa: 4, dpr: 1.25, tex: 1024, rays: 1, up: 640 },
  high: { r0: 36, r1: 125, small: 120, far: 2700, icap: 90000, fs: 256, gen: 120, plant: 26, sh: 2048, refl: .6, msaa: 4, dpr: 1.75, tex: 1024, rays: 1, up: 896 }
};

function flock(n) { // grey parrots crossing above the canopy
  const g = new THREE.InstancedBufferGeometry(), p = [], id = [], w = [];
  const tri = (...v) => { const b = p.length / 3; for (const q of v) { p.push(q[0], q[1], q[2]); w.push(q[3] || 0, q[4] || 0); } for (let i = 1; i < v.length - 1; i++) id.push(b, b + i, b + i + 1); };
  const ring = (z, r, y) => [0, 1, 2, 3, 4, 5].map(i => [Math.cos(i / 6 * 6.283) * r, y + Math.sin(i / 6 * 6.283) * r, z]); const R = [[.17, .004, .0], [.155, .022, .004], [.11, .034, .006], [.0, .045, 0], [-.10, .028, .004], [-.15, .012, .008]].map(a => ring(...a));
  for (let k = 0; k < 5; k++) for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; tri(R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]); }
  tri([-.012, .01, -.13, 0, 1], [.012, .01, -.13, 0, 1], [.035, .008, -.24, 0, 1], [-.035, .008, -.24, 0, 1]);
  for (const s of [-1, 1]) { tri([s * .03, .02, .06, .1], [s * .17, .02, .085, .5], [s * .17, .02, -.055, .5], [s * .03, .02, -.06, .1]); tri([s * .17, .02, .085, .5], [s * .33, .02, .01, 1], [s * .335, .02, -.03, 1], [s * .17, .02, -.055, .5]); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(w), 2)); g.setIndex(id); const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { o[i * 4] = (Math.sin(i * 7.7) * 9) + i * .7; o[i * 4 + 1] = Math.sin(i * 3.1) * 3; o[i * 4 + 2] = Math.cos(i * 5.3) * 13 - i * 1.9; o[i * 4 + 3] = i * 1.7; } g.setAttribute('iO', new THREE.InstancedBufferAttribute(o, 4));
  const m = new THREE.Mesh(g, mat(`attribute vec2 aW; attribute vec4 iO; varying vec3 vP; varying float vT; uniform vec4 uB; void main(){float f=sin(uTime*(17.+sin(iO.w))+iO.w);vec3 q=position;float a=aW.x;float th=f*.75*a+.12;float x=abs(q.x);if(a>0.){q.y+=sin(th)*x;q.x=sign(q.x)*cos(th)*x;}
    q*=1.12;float c=cos(uB.w),s=sin(uB.w);vec3 o=iO.xyz+vec3(sin(uTime*.7+iO.w)*1.2,sin(uTime*.9+iO.w*2.)*.6,0.);q+=o;q=vec3(c*q.x+s*q.z,q.y,-s*q.x+c*q.z)+uB.xyz;vP=q;vT=aW.y;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
    `varying vec3 vP; varying float vT; void main(){if(vP.y<uClipY)discard;vec3 v=normalize(cameraPosition-vP),n=cross(dFdx(vP),dFdy(vP));n/=max(length(n),1e-20);if(dot(n,v)<0.)n=-n;vec3 a=mix(vec3(.12,.125,.135),vec3(.38,.02,.02),vT);gl_FragColor=vec4(finish(lit(a,n,v,vP,1.,.1,.6,.3),vP),1.);}`, { uniforms: { uB: { value: new THREE.Vector4() } }, side: THREE.DoubleSide }));
  m.frustumCulled = false; return m;
}

export class World {
  constructor(renderer, qn) { this.r = renderer; this.qn = qn; this.q = { ...QUALITY[qn] }; this.scene = new THREE.Scene(); this.shScene = new THREE.Scene(); this.land = new Land(); this.lastSh = [null, null]; }
  async load(tick) {
    const q = this.q, A = 'assets/', image = this.qn === 'low' ? 'assets/low-' : A, a = this.r.capabilities.getMaxAnisotropy();
    const [tm, tb, pm, pb, ld, ln, pd, pn, sk, wv, nz, gd, gn, bd, bn] = await Promise.all([json(A + 'trees.json'), bin(A + 'trees.bin'), json(A + 'plants.json'), bin(A + 'plants.bin'), tex(image + 'leaf_d.webp', { srgb: true }), tex(image + 'leaf_n.webp'), tex(image + 'plant_d.webp', { srgb: true }), tex(image + 'plant_n.webp'), tex(image + 'sky.webp', { mip: false }), tex(image + 'wave.png', { aniso: a }), tex(image + 'noise.png'),
      texArray(image + 'ground_d.webp', true, q.tex), texArray(image + 'ground_n.webp', false, q.tex), texArray(image + 'bark_d.webp', true, q.tex), texArray(image + 'bark_n.webp', false, q.tex), this.land.load()]);
    U.uSky.value = sk; U.uWave.value = wv; U.uNoise.value = nz; const tx = this.tx = { ld, ln, pd, pn, gd, gn, bd, bn }; await tick(.1, 'Growing the trees');
    this.forest = new Forest(this.land, q); await this.forest.build(tm, tb, tx, this.r, f => tick(.1 + .7 * f, 'Growing the trees')); await tick(.85, 'Planting the understorey');
    this.ground = new Ground(tx); this.water = new Water(); this.plants = new Plants(this.land, pm, pb, tx, q); this.sky = sky(); this.birds = flock(17); this.life = new Life(this.land); this.life.woodU.uBd.value = bd; this.life.woodU.uBn.value = bn; this.scene.add(this.life.group, this.water.under, this.forest.main, this.ground.group, this.plants.group, this.birds, this.sky, this.water.mesh); this.shScene.add(this.life.shadow, this.forest.shadow, this.forest.far, this.plants.shadow);
    const sm = s => { const d = new THREE.DepthTexture(s, s, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return new THREE.WebGLRenderTarget(s, s, { depthTexture: d }); }; this.sh = [sm(q.sh), sm(q.sh)]; U.uSh0.value = this.sh[0].depthTexture; U.uSh1.value = this.sh[1].depthTexture; this.shCam = [new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 700), new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 3200)];
    this.refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.water.u.uRefl.value = this.refl.texture; this.up = new THREE.WebGLRenderTarget(q.up, q.up, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.water.u.uUp.value = this.up.texture; this.upCam = new THREE.PerspectiveCamera(2 * Math.atan(3.6) * 180 / Math.PI, 1, .1, 3000); this.upCam.up.set(0, 0, -1); this.top = this.heroTop();
  }
  heroTop() { const t = this.forest.types[0]; let b = null; for (const l of t.L) if (Math.hypot(l.p.x, l.p.z) < 6 && (!b || l.p.y > b.p.y)) b = l; return new THREE.Vector3(b.p.x, b.p.y + this.land.height(0, 0) - .15 + 1.15, b.p.z); }
  shadows(cam, force) {
    const p = cam.position, g = Math.max(0, this.land.base(p.x, p.z)), h = Math.max(p.y - g, 0), f = cam.getWorldDirection(new THREE.Vector3()); f.y = 0; f.normalize();
    const R = [clamp(24 + h * .9, 26, 190), clamp(260 + h * 1.6, 260, 1100)], fw = [R[0] * .55, R[1] * .7], X = new THREE.Vector3(-SUN.z, 0, SUN.x).normalize(), Y = new THREE.Vector3().crossVectors(SUN, X);
    for (let i = 0; i < 2; i++) {
      R[i] = 2 ** (Math.round(Math.log2(R[i]) * 4) / 4); const c = this.shCam[i], q = p.clone().addScaledVector(f, fw[i]); q.y = i ? 20 : Math.min(p.y, g + 34) * .5; const tx = 2 * R[i] / this.q.sh * (i ? 8 : 16), a = Math.round(q.dot(X) / tx) * tx, b = Math.round(q.dot(Y) / tx) * tx, k = [a, b, R[i]].join(); if (k === this.lastSh[i] && !force) continue; this.lastSh[i] = k;
      const D = i ? 1600 : 350, z = q.dot(SUN); c.left = c.bottom = -R[i]; c.right = c.top = R[i]; c.far = D * 2; c.updateProjectionMatrix(); c.position.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(SUN, z + D); c.up.copy(Y); c.lookAt(c.position.clone().sub(SUN)); c.updateMatrixWorld();
      U['uShM' + i].value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
      U.uPass.value = 1; U.uVDir.value.set(SUN.x, SUN.y, SUN.z, 1); this.forest.far.visible = i === 1; const so = U.uShOn.value, s0 = U.uSh0.value, s1 = U.uSh1.value; U.uSh0.value = U.uSh1.value = null; this.r.setRenderTarget(this.sh[i]); this.r.clear(true, true, false); this.r.render(this.shScene, c); U.uSh0.value = s0; U.uSh1.value = s1; U.uPass.value = 0;
    }
  }
  // Below the surface almost nothing is visible beyond a few metres, so only the bed, trunks and animals are drawn,
  // plus a view straight up through the surface that is refreshed every few frames.
  renderUnder(cam, target, w, h) {
    const p = cam.position, L = this.land, W = this.water, s = clamp((L.mask(1, p.x, p.z) - .05) / .45), sea = smooth(-5, -8, L.base(p.x, p.z)) * (1 - s), k = (a, b, c) => a * s + (1 - s) * (b * (1 - sea) + c * sea);
    U.uWK.value.set(k(.12, .42, .28), k(.225, .37, .17), k(.50, .57, .21)); U.uWS.value.set(k(.031, .052, .016), k(.0202, .062, .060), k(.0080, .026, .072));
    const f = this.forest, u = this.upCam; u.position.set(p.x, .05, p.z); u.lookAt(p.x, 9, p.z); u.updateMatrixWorld(); const ch = f.update(u, this.first !== false); this.first = false; this.ground.update(p); this.plants.update(p); this.life.pu.uH.value = h; this.shadows(cam, ch && f.settle-- > 0);
    if (ch) f.settle = f.pending ? 1 : 0;
    const wasUp = this.upAt, stale = !wasUp || ch || Math.hypot(wasUp[0] - p.x, wasUp[1] - p.z) > .12 || ++wasUp[2] > 4; W.mesh.visible = W.under.visible = false;
    if (stale) { this.upAt = [p.x, p.z, 0]; const a = this.life.group.visible; this.life.group.visible = false; U.uClipY.value = .02; U.uPass.value = 2; this.r.setRenderTarget(this.up); this.r.clear(true, true, false); this.r.render(this.scene, u); this.life.group.visible = a; U.uClipY.value = -1e4; U.uPass.value = 0; }
    const M = f.mats, hide = f.main.children.map(c => [c, c.visible]); for (const c of f.main.children) if (c.material !== M.Mw[0]) c.visible = false; this.birds.visible = false; U.uUnder.value = 1; W.setCam(cam);
    const rw = Math.max(64, Math.round(w * this.q.refl)), rh = Math.max(64, Math.round(h * this.q.refl)); if (this.refl.width !== rw || this.refl.height !== rh) this.refl.setSize(rw, rh); U.uClipTop.value = 0; this.life.water.visible = false; this.r.setRenderTarget(this.refl); this.r.clear(true, true, false); this.r.render(this.scene, W.cam); U.uClipTop.value = 1e4; this.life.water.visible = true;
    W.under.visible = true; this.r.setRenderTarget(target); this.r.clear(true, true, false); this.r.render(this.scene, cam); W.under.visible = false; W.mesh.visible = true; U.uUnder.value = 0; this.birds.visible = true; for (const [c, v] of hide) c.visible = v;
  }
  render(cam, target, w, h, t) {
    U.uTime.value = t; U.uEye.value.copy(cam.position); const L = this.land, p = cam.position, gy = L.base(p.x, p.z), o = L.mask(0, p.x, p.z) * (1 - smooth(.22, .95, (p.y - gy) / (34 - 16 * L.mask(1, p.x, p.z) - 18 * L.mask(2, p.x, p.z)))); this.occ = o; U.uFogShade.value = 1 - .86 * o;
    if (p.y < 0) return this.renderUnder(cam, target, w, h); const alt = p.y - Math.max(0, gy); this.forest.R2.y = 1e5; const ch = this.forest.update(cam, this.first !== false); this.first = false; U.uFar.value = this.q.far; this.ground.update(p); this.plants.update(p); this.shadows(cam, ch && this.forest.settle-- > 0);
    if (ch) this.forest.settle = this.forest.pending ? 1 : 0;
    const bt = (t * 11) % 1500; this.birds.material.uniforms.uB.value.set(430 - bt * .82, 74 + Math.sin(t * .05) * 5, 330 - bt * .57, Math.atan2(-.82, -.57));
    // reflection, only when water can be seen
    const see = alt < 700; this.water.u.uHasR.value = see ? 1 : 0;
    if (see) { const rw = Math.max(64, Math.round(w * this.q.refl)), rh = Math.max(64, Math.round(h * this.q.refl)); if (this.refl.width !== rw || this.refl.height !== rh) this.refl.setSize(rw, rh); this.water.setCam(cam); U.uClipY.value = .02; U.uPass.value = 2; this.water.mesh.visible = false; const pv = this.plants.group.visible; this.plants.group.visible = false; this.r.setRenderTarget(this.refl); this.r.clear(true, true, false); this.r.render(this.scene, this.water.cam); this.water.mesh.visible = true; this.plants.group.visible = pv; U.uClipY.value = -1e4; U.uPass.value = 0; }
    this.r.setRenderTarget(target); this.r.clear(true, true, false); this.r.render(this.scene, cam);
  }
}
