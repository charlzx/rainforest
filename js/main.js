import { setupMap } from './map.js';
import { home, move, stick, snapshot, restore, altitude, heading } from './explore.js';
// Camera, zoom, places, labels and the frame loop.
import { THREE, U, mat, bin, json, onProgress, setTotal, clamp, smooth, mix } from './common.js';
import { World } from './world.js';
import { Post } from './post.js';
let MU, scienceTask;
import { STAGES, PLACES } from './text.js';
import { TOTAL, LOW } from './sizes.js';

const $ = i => document.getElementById(i), V = THREE.Vector3, D = Math.PI / 180, FOV = 45, TAN = Math.tan(FOV * D / 2), XMAX = 3, XMIN = -10.4;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { } } };
const S = { mode: 'zoom', x: 2.35, tx: 2.35, az: 0, el: 0, taz: 0, tel: 0, place: null, pos: new V(), yaw: 0, pitch: 0, tyaw: 0, tpitch: 0, vel: new V(), fly: null, labels: store.get('labels') !== '0', t: 40, scale: 1 };
const mobile = matchMedia('(pointer: coarse)').matches, QN = store.get('quality') || (mobile ? 'low' : 'medium');
let R, W, P, micro, rtW, rtA, rtB, back, cam, mcam, vw, vh, dirty = 9;

// heading and elevation of the camera along the zoom, keyed by log10 of the view height in metres
const KEY = [[3, 15, -62], [2, 23, -62], [1, 34, -56], [0, 46, -50], [-1, 58, -46], [-2, 52, -44], [-2.6, 36, -44], [-3.1, 24, 0], [-3.8, 9, 0], [-5, 9, 0], [-5.4, 20, 8], [-6.3, 24, 10], [-6.6, 24, 12], [-7.6, 15, 10], [-8.1, 12, 24], [-8.7, 14, 40], [-9.2, 30, 60], [-10.4, 26, 70]];
const key = (x, k) => { for (let i = 0; i < KEY.length - 1; i++) if (x <= KEY[i][0] && x >= KEY[i + 1][0]) return mix(KEY[i][k], KEY[i + 1][k], smooth(KEY[i][0], KEY[i + 1][0], x)); return x > KEY[0][0] ? KEY[0][k] : KEY.at(-1)[k]; };
const aim = (x, az0) => { const az = (az0 ?? key(x, 2)) * D + S.az, el = clamp(key(x, 1) * D + S.el, x > .8 ? .13 : x > -2.4 ? -.5 : -1.35, 1.5); return new V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); };

function sizes() {
  const w = innerWidth, h = innerHeight, q = W.q, dpr = Math.min(devicePixelRatio || 1, q.dpr) * S.scale; R.setPixelRatio(1); vw = Math.max(2, Math.round(w * dpr)); vh = Math.max(2, Math.round(h * dpr)); R.setSize(vw, vh, false);
  for (const t of [rtW, rtA, rtB]) { t?.depthTexture?.dispose(); t?.dispose(); } const mk = (s, dt) => new THREE.WebGLRenderTarget(vw, vh, { type: THREE.HalfFloatType, samples: s, ...(dt ? { depthTexture: new THREE.DepthTexture(vw, vh, THREE.FloatType) } : {}), generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  rtW = mk(q.msaa, true); rtA = mk(q.msaa, true); rtB = mk(q.msaa, false); P.size(vw, vh); cam.aspect = mcam.aspect = vw / vh; dirty = 9; layout();
}
const quad = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; })();
function makeBack() {
  back = { s: new THREE.Scene(), c: new THREE.Camera() }; back.m = mat('varying vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}', `varying vec2 vU; uniform sampler2D t; uniform float uB,uMix; uniform vec2 px; uniform vec3 uCol; void main(){vec3 c=vec3(0.);if(uMix>0.){if(uB<.3)c=texture(t,vU).rgb;else{float w=0.;for(int i=0;i<40;i++){float a=float(i)*2.39996+ign(gl_FragCoord.xy)*.6,r=sqrt((float(i)+.5)/40.);vec3 s=textureLod(t,vU+vec2(cos(a),sin(a))*r*px*uB,max(log2(uB*.2),0.)).rgb;float k=1.+min(s.g*2.,6.);c+=s*k;w+=k;}c/=w;}}
    vec2 q=vU-vec2(.5,.56);q.x*=px.y/px.x;vec3 g=uCol*(1.75*exp(-dot(q,q)*3.2)+.28);gl_FragColor=vec4(mix(g,c,uMix),1.);}`, { uniforms: { t: { value: null }, uB: { value: 0 }, uMix: { value: 1 }, px: { value: new THREE.Vector2() }, uCol: { value: new THREE.Vector3() } }, depthTest: false, depthWrite: false }); const m = new THREE.Mesh(quad, back.m); m.frustumCulled = false; back.s.add(m);
}

const LX = s => Math.log10(s), stageAt = x => { let i = -1; micro.forEach((m, k) => { if (x < m.X0) i = k; }); return i; };
let worldKey = '';
function drawMicro(i, x, target, dimWorld) {
  const m = micro[i], w = 10 ** x / m.unit, dist = w / (2 * TAN), d = aim(x, i === 0 ? undefined : key(x, 2)), c = mcam; c.fov = FOV; c.position.copy(d).multiplyScalar(dist); c.near = dist * (i === 0 ? .03 : .04); c.far = dist * (i === 0 ? 400 : 40); c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.updateProjectionMatrix(); c.updateMatrixWorld();
  const b = back.m.uniforms; b.uCol.value.set(...m.bg); b.uMix.value = i === 0 ? 1 : 0; b.t.value = rtW.texture; b.uB.value = i === 0 ? dimWorld : 0; b.px.value.set(1 / vw, 1 / vh); R.setRenderTarget(target); R.clear(true, true, false); R.render(back.s, back.c);
  MU.uBg.value.setRGB(...m.bg.map(v => v * .8)); MU.uFog.value.set(m.fog[0] * dist, m.fog[1] * dist); MU.uW.value = w; m.w = w; m.cam = c;
  if (m.peel) m.peel.value = 24 * smooth(95, 34, w) - 9 * smooth(30, 16, w); if (m.grow) { m.grow.value = mix(1, .0, smooth(4.6, 2.0, w)); m.cloud.value = smooth(5.2, 2.6, w); m.cloudMesh.visible = m.cloud.value > .003; m.sticks.visible = w > 3.0; }
  R.clearDepth(); R.render(m.scene, c); return c;
}
async function prepareScience() {
  if (!scienceTask) scienceTask = Promise.all([
    import('./micro.js'), bin('assets/lhcii.bin'), json('assets/chl.json')
  ]).then(([module, protein, chlorophyll]) => {
    MU = module.MU;
    micro = module.buildMicro(protein, chlorophyll);
    for (const m of micro) {
      m.X0 = LX(m.w0 * m.unit);
      m.X1 = LX(m.w1 * m.unit);
    }
    dirty = 9;
  });
  return scienceTask;
}
function frame(dt) {
  const t = S.t; U.uTime.value = t; let A = null, B = null, k = 0, rays = 0, exp = 1, lab = null;
  if (S.mode === 'zoom') {
    const x = S.x, i = micro ? stageAt(x) : -1; let world = i <= 0 || (i === 1 && x > micro[0].X1);
    if (world) {
      const d = aim(x), w = 10 ** x, dist = Math.max(w / (2 * TAN), .02); cam.fov = FOV; cam.position.copy(W.top).addScaledVector(d, dist); const g = W.land.height(cam.position.x, cam.position.z); if (x > .6) cam.position.y = Math.max(cam.position.y, g + 47); cam.near = clamp(dist * .02, .12, 3); cam.far = 14000; cam.up.set(0, 1, 0); cam.lookAt(W.top); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const kk = [S.az.toFixed(3), S.el.toFixed(3), vw, vh, x < -.9 ? '' : x.toFixed(4), x < -.9 ? Math.floor(t * 4) : t].join(); if (kk !== worldKey || dirty) { W.render(cam, rtW, vw, vh, t); worldKey = kk; }
      exp = mix(1.18, .92, smooth(1.6, -1, x)); A = rtW; lab = [cam, null];
    } else worldKey = '';
    if (i >= 0) { // the leaf is drawn over the living forest; deeper stages stand alone
      const blur = clamp(Math.pow(10, -x * .62) * 2.2 - 2.2, 0, 46) * vh / 900;
      if (i === 0) { drawMicro(0, x, rtA, blur); A = rtA; lab = [mcam, micro[0]]; }
      else { const prev = micro[i - 1]; k = smooth(micro[i].X0, prev.X1, x); if (k < 1) { drawMicro(i - 1, x, rtA, blur); A = rtA; } drawMicro(i, x, k < 1 ? rtB : rtA, 0); if (k < 1) B = rtB; else { A = rtA; k = 0; } exp = mix(.92, .70, k > 0 && i === 1 ? k : 1); lab = [mcam, micro[k < .5 && B ? i - 1 : i]]; }
    }
  } else {
    S.fov = mix(S.fov || 60, S.place?.fov || 60, dirty && !S.fly ? 1 : clamp(dt * 1.5)); cam.fov = S.fov + (innerWidth < innerHeight ? 12 : 0); const g = Math.max(W.land.base(S.pos.x, S.pos.z), 0), under = S.pos.y < 0 && W.land.height(S.pos.x, S.pos.z) < -.3; cam.position.copy(S.pos); if (Math.abs(S.pos.y) < .07 && W.land.height(S.pos.x, S.pos.z) < 0) cam.position.y = under ? -.07 : .07; cam.near = under ? .03 : S.pos.y - g < .8 ? .04 : clamp((S.pos.y - g) * .03, .10, 2); cam.far = under ? 60 : 14000; cam.up.set(0, 1, 0); cam.lookAt(S.pos.x + Math.sin(S.yaw) * Math.cos(S.pitch), S.pos.y + Math.sin(S.pitch), S.pos.z + Math.cos(S.yaw) * Math.cos(S.pitch)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    W.life.update(dt, cam); W.render(cam, rtW, vw, vh, t); A = rtW; S.exp = mix(S.exp || 1, under ? 5.6 : 1 + 1.6 * W.occ + 1.5 * smooth(.45, 1, W.occ), dirty ? 1 : clamp(dt * 1.6)); exp = S.exp; U.uUnder.value = under ? 1 : 0; rays = W.q.rays ? under ? 1 : Math.min(1, W.occ * 1.2) * (S.place?.low ? .4 : 1) : 0; lab = [cam, null];
  }
  P.run(A, B, { mix: k, rays, cam, exposure: exp }); U.uUnder.value = 0; if (dirty) dirty--; labels(lab);
}

// ---- labels and text
const LB = $('labels'), pool = []; const sv = new V();
function labels([c, st]) {
  const L = !S.labels || S.fly ? [] : st ? st.labels : S.mode === 'place' && S.place ? S.place.lab : S.x > .75 && S.x < 2.0 ? [{ t: 'Your leaf is at the top of this okoumé', p: W.top, w0: 0, w1: 1e9 }] : []; let n = 0; const pr = $('panel').getBoundingClientRect(), used = [], w = innerWidth, h = innerHeight; c.updateMatrixWorld();
  for (const l of L) {
    if (st && (st.w < l.w0 || st.w > l.w1)) continue; sv.copy(l.p).project(c); if (sv.z > 1 || Math.abs(sv.x) > .93 || Math.abs(sv.y) > .86) continue; const x = (sv.x * .5 + .5) * w, y = (.5 - sv.y * .5) * h; let e = pool[n]; if (!e) { e = document.createElement('div'); e.className = 'lab'; e.innerHTML = '<i></i><button type="button"></button>';
      e.lastChild.onclick = () => {
        $('fact').textContent = e._t;
        $('context').textContent = $('body').textContent;
        $('detail').showModal();
      }; LB.append(e); pool.push(e); }
    e._point = l.p; e.style.display = ''; if (e._t !== l.t) { e._t = l.t; e.lastChild.textContent = l.t; e._w = e.lastChild.offsetWidth; e._h = e.lastChild.offsetHeight; } const right = x < w * .62, X0 = right ? x + 46 : x - 46 - e._w; let Y = y - 34; const x0 = clamp(X0, 12, w - e._w - (w > 760 ? 150 : 12)); for (let q = 0; q < 9; q++) if (used.some(u => x0 < u[0] + u[2] + 8 && x0 + e._w + 8 > u[0] && Y < u[1] + u[3] + 6 && Y + e._h + 6 > u[1])) Y -= e._h + 9; if (Y < 118 || Y > h - 60 || (x0 < pr.right - 40 && Y + e._h > pr.top + 44)) { e.style.display = 'none'; continue; } used.push([x0, Y, e._w, e._h]);
    const ax = right ? x0 : x0 + e._w, ay = Y + e._h / 2, dx = ax - x, dy = ay - y, len = Math.hypot(dx, dy); e.style.display = ''; e.lastChild.style.transform = `translate(${x0}px,${Y}px)`; e.firstChild.style.cssText = `width:${len}px;transform:translate(${x}px,${y}px) rotate(${Math.atan2(dy, dx)}rad)`; n++;
  } for (let i = n; i < pool.length; i++) pool[i].style.display = 'none';
}
const fmt = m => { const u = [[1e3, 'km'], [1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm'], [1e-12, 'pm']]; for (const [s, n] of u) if (m >= s * .995) { const v = m / s; return (v >= 100 ? Math.round(v / 10) * 10 : v >= 10 ? Math.round(v) : v.toFixed(1)) + ' ' + n; } return (m * 1e12).toFixed(0) + ' pm'; };
let shown = '', ruler, thumb, stops = [];
function display(id, value) {
  const node = $(id);
  if (node.textContent !== value) node.textContent = value;
}
function text() {
  let T; if (S.mode === 'place') T = S.place; else T = STAGES.find(s => S.x >= s.x1) || STAGES.at(-1);
  if (T.title !== shown) { shown = T.title; $('title').textContent = T.title; $('body').textContent = T.body; $('panel').scrollTop = 0; document.querySelectorAll('#places button').forEach(b => { const on = S.mode === 'zoom' ? b.dataset.p === 'zoom' : b.dataset.p === S.place?.id, n = b.parentNode; b.setAttribute('aria-pressed', on); if (on) n.scrollLeft += b.getBoundingClientRect().left - n.getBoundingClientRect().left - (n.clientWidth - b.offsetWidth) / 2; }); stops.forEach(b => b.classList.toggle('on', S.mode === 'zoom' && b._s === T)); $('hint').textContent = S.mode === 'zoom' ? (mobile ? 'Pinch or drag the scale to zoom. Drag to turn.' : 'Scroll to zoom. Drag to turn.') : (mobile ? 'Drag to look. Pinch to move.' : 'Drag to look. Scroll or W A S D to move, Q and E for height.'); document.body.dataset.mode = S.mode; }
  const roaming = S.mode === 'place';
  $('explore').setAttribute('aria-pressed', roaming);
  $('science').setAttribute('aria-pressed', !roaming);
  const leaf = $('leaf');
  let visible = false;
  if (roaming) {
    if (!S.fly && S.labels && S.pos.distanceTo(W.top) < 240 && S.pos.y > W.top.y-6) {
      sv.copy(W.top).project(cam);
      if (Math.abs(sv.x)<.55 && Math.abs(sv.y)<.44 && Math.abs(sv.z)<1) {
        leaf.style.left = (50+sv.x*50)+'%';
        leaf.style.top = (50-sv.y*50)+'%';
        visible = true;
      }
    }
    const h = altitude(S,W.land);
    display('walk', S.pos.y < 0 ? 'Swim' : S.walk ? 'Walk' : 'Fly');
    $('walk').setAttribute('aria-pressed', !!S.walk);
    display('meters', h.toFixed(1) + ' m');
    display('bearing', heading(S) + '°');
    $('height').value = 1000*Math.log1p(Math.max(0,h))/Math.log(621);
    $('height').setAttribute('aria-valuetext', $('meters').textContent);
  } else if ($('stage').value !== T.id) $('stage').value = T.id;
  if (leaf.hidden === visible) leaf.hidden = !visible;
  display('scale', S.mode === 'zoom' ? fmt(10 ** S.x) + ' from top to bottom of the view' : (S.pos.y < 0 ? 'Swimming' : S.walk ? 'On foot' : T === home ? 'Free flight' : T.sub));
  if (roaming) return;
  const f = (XMAX - S.x) / (XMAX - XMIN); ruler.style.setProperty('--f', f); ruler.setAttribute('aria-valuenow', (-S.x).toFixed(1)); ruler.setAttribute('aria-valuetext', fmt(10 ** S.x));
}
function layout() {
  const row = $('qualityRow'), quality = $('quality');
  if (innerWidth <= 760 && quality.parentNode !== row) {
    row.textContent = 'Picture quality ';
    row.append(quality);
  } else if (innerWidth > 760 && quality.parentNode === row) {
    $('tools').append(quality);
    row.textContent = '';
  }
  for (const entry of pool) entry._t = null;
  $('ruler').setAttribute('aria-orientation', innerWidth <= 760 ? 'horizontal' : 'vertical');
}
function goZoom(x) {
  if (!micro && !scienceTask) {
    $('tip').textContent = 'Preparing the leaf…';
    $('tip').hidden = false;
    prepareScience().then(() => {
      $('tip').hidden = true;
      $('tip').textContent = 'Low detail will be smoother.';
    }).catch(() => {
      scienceTask = null;
      $('tip').textContent = 'Leaf unavailable. Select Science to retry.';
      if (S.mode === 'zoom') resume();
    });
  }
  if (S.mode !== 'zoom') { previous = snapshot(S); S.fly = null; S.vel.set(0,0,0); worldKey = ''; S.mode = 'zoom'; S.x = x > 1.2 ? x : 2.35; dirty = 9; } S.tx = clamp(x, XMIN, XMAX); hash(); }
function hash() { const h = S.mode === 'place' ? S.place.id : (STAGES.find(s => S.tx >= s.x1) || STAGES.at(-1)).id; if (location.hash.slice(1) !== h) try { history.replaceState(null, '', '#' + h); } catch { } }
function anchor(pl) { // tie each label to the nearest matching tree in front of the viewer
  if (pl.lab) return; const f = new V(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)), F = W.forest, p = new V(...pl.pos), out = []; const taken = new Set();
  for (const l of pl.tags) { let b = null, bs = 1e9; if (l.at) { out.push({ t: l.t, p: new V(...l.at) }); continue; } if (l.life) { out.push({ t: l.t, p: W.life[l.life[0]][l.life[1]].p }); continue; } for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = F.chunk(Math.floor(p.x / F.C) + i, Math.floor(p.z / F.C) + j, true); for (const t of [...c.m, ...(c.small || [])]) { if (!l.ty.includes(t[7]) || taken.has(t)) continue; const dx = t[0] - p.x, dz = t[2] - p.z, d = Math.hypot(dx, dz), cs = (dx * f.x + dz * f.z) / d; if (d < (l.min || 4) || d > 70 || cs < .86) continue; const s = d + (1 - cs) * 60; if (s < bs) { bs = s; b = t; } } } if (b) { taken.add(b); out.push({ t: l.t, p: new V(b[0], b[1] + l.h * b[3], b[2]) }); } } pl.lab = out;
}
const destinations = [home, ...PLACES];
let previous;
function resume(data = previous) {
  if (!restore(S,data,destinations)) return goPlace('explore',true);
  anchor(S.place);
  dirty = 9;
  hash();
}
function goPlace(id, cut) {
  const pl = destinations.find(p => p.id === id); if (!pl) return; const a = S.mode === 'place' ? S.pos.clone() : cam.position.clone(), dd = cam.getWorldDirection(new V()); if (S.mode !== 'place') { if (S.x < .7) { a.copy(W.top).add(new V(30, 45, -40)); } S.pos.copy(a); S.yaw = S.tyaw = Math.atan2(dd.x, dd.z); S.pitch = S.tpitch = Math.asin(clamp(dd.y, -1, 1)); } S.mode = 'place'; S.place = pl; S.walk = false; anchor(pl); S.vel.set(0, 0, 0);
  let y = pl.yaw; while (y - S.yaw > Math.PI) y -= 2 * Math.PI; while (y - S.yaw < -Math.PI) y += 2 * Math.PI; const to = new V(...pl.pos);
  const tilt = innerWidth < innerHeight ? pl.tall ?? pl.pitch : pl.pitch; // the text panel covers the lower part of a tall screen
  if (calm || cut) { S.pos.copy(to); S.yaw = S.tyaw = y; S.pitch = S.tpitch = tilt; S.fly = null; dirty = 9; } else S.fly = { a, b: to, y0: S.yaw, y1: y, p0: S.pitch, p1: tilt, u: 0, T: clamp(a.distanceTo(to) / 170, 3.2, 8.5) }; hash();
}
const keys = new Set();
function step(dt) {
  const e = 1 - Math.exp(-dt * 5.5); if (S.mode === 'zoom') { if (!micro) return; S.x += (S.tx - S.x) * (calm ? 1 : 1 - Math.exp(-dt * 3.6)); if (Math.abs(S.tx - S.x) < 1e-4) S.x = S.tx; S.az += (S.taz - S.az) * e; S.el += (S.tel - S.el) * e; const z = (keys.has('ArrowDown') || keys.has('s') ? -1 : 0) + (keys.has('ArrowUp') || keys.has('w') ? 1 : 0); if (z) { S.tx = clamp(S.tx - z * dt * .9, XMIN, XMAX); hash(); } const y = (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0) - (keys.has('ArrowRight') || keys.has('d') ? 1 : 0); S.taz += y * dt * .8; return; }
  if (S.fly) { const f = S.fly; f.u += dt / f.T; const u = clamp(f.u), s = u * u * u * (u * (u * 6 - 15) + 10); S.pos.lerpVectors(f.a, f.b, s); const g = Math.max(W.land.base(S.pos.x, S.pos.z), 0), lift = Math.min(1, f.a.distanceTo(f.b) / 120), low = Math.min(f.a.y, f.b.y) < 60; S.pos.y += (low ? 85 : 30) * lift * Math.pow(Math.sin(Math.PI * clamp(s)), .7); if (lift > .5) S.pos.y = Math.max(S.pos.y, s < .5 ? mix(f.a.y, g + 62, smooth(0, .14, s)) : mix(f.b.y, g + 62, smooth(1, .86, s))); S.yaw = mix(f.y0, f.y1, s); S.pitch = mix(mix(f.p0, f.p1, s), -.30, Math.sin(Math.PI * s) * lift); S.tyaw = S.yaw; S.tpitch = S.pitch; if (u >= 1) S.fly = null; return; }
  S.yaw += (S.tyaw - S.yaw) * e * 1.6; S.pitch += (S.tpitch - S.pitch) * e * 1.6;
  move(S, W, keys, dt);
}
function toggleWalk() {
  S.fly = null;
  S.walk = !S.walk;
  S.vel.set(0,0,0);
  dirty = 2;
}
function clean() {
  $('restore').hidden = !document.body.classList.toggle('clean');
}
let openMap;
function showMap() {
  keys.clear();
  openMap ??= setupMap($('map'),W.land,destinations,goPlace,save,readSave,resume);
  openMap(S);
}
// Select a projected label anchor, or turn toward the point under the cursor.
function focusAt(x,y) {
  if (S.mode !== 'place') return;
  let near = 42, hit;
  for (const e of pool) {
    if (e.style.display === 'none') continue;
    sv.copy(e._point).project(cam);
    const distance = Math.hypot((1+sv.x)*innerWidth/2-x,(1-sv.y)*innerHeight/2-y);
    if (distance < near) { near = distance; hit = e; }
  }
  const direction = hit ? sv.copy(hit._point) :
    sv.set(2*x/innerWidth-1,1-2*y/innerHeight,.5).unproject(cam);
  direction.sub(cam.position).normalize();
  const delta = Math.atan2(direction.x,direction.z) - S.yaw;
  S.tyaw = S.yaw + Math.atan2(Math.sin(delta),Math.cos(delta));
  S.tpitch = clamp(Math.asin(direction.y),-1.35,1.35);
  S.fly = null;
  S.vel.set(0,0,0);
  dirty = 2;
}
function controls() {
  $('mb').onclick = showMap;
  $('restore').onclick = clean;
  $('hide').onclick = () => { $('notes').close(); clean(); };
  $('full').hidden = !document.fullscreenEnabled;
  $('full').onclick = async () => {
    $('notes').close();
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  };
  $('leaf').onclick = () => $('field').showModal();
  $('inside').onclick = () => { $('field').close(); goZoom(-.72); };
  $('welcome').onclick = () => { $('welcome').hidden = true; $('notes').showModal(); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.onclose = () => { dirty = 2; };

  $('explore').onclick = () => { if (S.mode !== 'place') resume(); };
  $('science').onclick = () => goZoom(2.35);
  $('walk').onclick = toggleWalk;
  $('height').oninput = e => {
    S.fly = null;
    S.walk = false;
    S.vel.set(0,0,0);
    S.pos.y = Math.max(0,W.land.height(S.pos.x,S.pos.z)) + Math.expm1(+e.target.value * Math.log(621)/1000);
    dirty = 2;
  };
  for (const s of STAGES) $('stage').add(new Option(s.nav,s.id));
  $('stage').onchange = e => goZoom(STAGES.find(s => s.id === e.target.value).x);
  function hold(id,change,release) {
    const el = $(id);
    let active = null;
    el.onpointerdown = e => {
      if (active !== null) return;
      S.fly = null;
      active = e.pointerId;
      el.setPointerCapture(active);
      change(e);
    };
    el.onpointermove = e => { if (active === e.pointerId) change(e); };
    el.onlostpointercapture = el.onpointercancel = el.onpointerup = e => {
      if (e.pointerId === active) { active = null; release(); }
    };
    addEventListener('blur', () => { active = null; release(); });
  }
  const knob = $('stick').firstElementChild;
  hold('stick', e => {
    const b = $('stick').getBoundingClientRect();
    const x = e.clientX-b.left-b.width/2, y = e.clientY-b.top-b.height/2;
    const radius = Math.max(32,Math.hypot(x,y));
    stick.x = x/radius;
    stick.y = -y/radius;
    knob.style.transform = 'translate('+stick.x*30+'px,'+(-stick.y*30)+'px)';
  }, () => { stick.x = stick.y = 0; knob.style.transform = ''; });
  for (const [id,sign] of [['up',1],['down',-1]]) {
    hold(id, () => stick.lift = sign, () => stick.lift = 0);
  }
}
function input() {
  controls();
  const c = $('view'), pts = new Map(); let pd = 0; const zoomBy = d => { if (S.mode === 'zoom') { S.tx = clamp(S.tx + d, XMIN, XMAX); hash(); } else { S.fly = null; const h = Math.max(1.5, S.pos.y - Math.max(0, W.land.base(S.pos.x, S.pos.z))); S.vel.addScaledVector(new V(Math.sin(S.yaw) * Math.cos(S.pitch), Math.sin(S.pitch), Math.cos(S.yaw) * Math.cos(S.pitch)), -d * (S.pos.y < 0 || (S.place?.low && S.pos.y < 1) ? 3 : clamp(h * 1.6, 9, 160))); } };
  let tap, down;
  c.addEventListener('pointerdown', e => { down = pts.size ? null : e; });
  c.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)>8) return;
    if (tap && e.timeStamp-tap.timeStamp < 360 && Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<32) {
      focusAt(e.clientX,e.clientY);
      tap = null;
    } else tap = e;
  });
  c.addEventListener('wheel', e => { e.preventDefault(); const u = e.deltaMode === 1 ? 32 : 1; zoomBy(clamp(e.deltaY * u, -160, 160) * .00125); }, { passive: false });
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; pd = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  c.addEventListener('pointermove', e => { const o = pts.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd > 0) zoomBy(Math.log10(pd / d) * (S.mode === 'zoom' ? 1.6 : 1.2)); pd = d; return; } const k = 2.4 / Math.min(innerWidth, 900); if (S.mode === 'zoom') { S.taz -= dx * k; S.tel = clamp(S.tel + dy * k * .7, -1.5, 1.5); } else { S.fly = null; S.tyaw += dx * k * .7; S.tpitch = clamp(S.tpitch + dy * k * .7, -1.35, 1.35); } });
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => { pts.delete(e.pointerId); pd = 0; });
  addEventListener('keydown', e => { if (document.querySelector('dialog[open]') || e.metaKey || e.altKey || (e.ctrlKey && e.key !== 'Control')) return;
    if (e.target.tagName === 'SELECT' || (e.target.tagName === 'INPUT' && e.key.startsWith('Arrow'))) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (!e.repeat && k === 'm') showMap();
    if (!e.repeat && k === 'h') clean();
    if (!e.repeat && k === 'f' && S.mode === 'place') toggleWalk();
    if (k === 'r') goPlace('explore',true);
    if (k === ' ' && e.target.tagName === 'BUTTON' && e.target.matches(':focus-visible')) return;
    if (/^(Arrow|[wasdqe ]$|Shift$|Control$)/.test(k)) { if (e.target === ruler && k.startsWith('Arrow')) return; if (S.mode === 'place' && k !== 'Shift') S.fly = null; keys.add(k); e.preventDefault(); } if (k === 'l') toggle(); if (k === 'Escape') $('notes').close(); }); addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)); addEventListener('blur', () => keys.clear());
  ruler = $('ruler'); const set = e => { const b = $('track').getBoundingClientRect(), f = b.height > b.width ? (e.clientY - b.top) / b.height : (e.clientX - b.left) / b.width; goZoom(XMAX - clamp(f) * (XMAX - XMIN)); }; let on = false; ruler.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; on = true; ruler.setPointerCapture(e.pointerId); set(e); }); ruler.addEventListener('pointermove', e => on && set(e)); ruler.addEventListener('pointerup', () => on = false); ruler.addEventListener('pointercancel', () => on = false);
  ruler.addEventListener('keydown', e => { const d = { ArrowDown: -.25, ArrowRight: -.25, ArrowUp: .25, ArrowLeft: .25, PageDown: -1, PageUp: 1, Home: 99, End: -99 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); goZoom(S.tx + d); } }); ruler.addEventListener('wheel', e => { e.preventDefault(); zoomBy(clamp(e.deltaY, -160, 160) * .00125); }, { passive: false });
  for (const s of STAGES) { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<span></span>'; b.firstChild.textContent = s.nav; b.setAttribute('aria-label', 'Zoom to ' + s.nav); b.style.setProperty('--f', (XMAX - s.x) / (XMAX - XMIN)); b._s = s; b.onclick = () => goZoom(s.x); $('track').append(b); stops.push(b); }
  for (const p of destinations) { const b = document.createElement('button'); b.type = 'button'; b.textContent = p.nav; b.dataset.p = p.id; b.onclick = () => goPlace(p.id); $('places').append(b); }
  const toggle = () => { dirty = 1; S.labels = !S.labels; store.set('labels', S.labels ? '1' : '0'); $('lb').setAttribute('aria-pressed', S.labels); }; $('lb').onclick = toggle; $('lb').setAttribute('aria-pressed', S.labels); $('nb').onclick = () => $('notes').showModal(); $('nc').onclick = () => $('notes').close(); $('quality').value = QN; $('quality').onchange = e => { store.set('quality', e.target.value); try { sessionStorage.setItem('at', location.hash.slice(1)); } catch { } location.reload(); };
  addEventListener('hashchange', route); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(sizes, 120); });
}
function readSave(key) {
  try { return JSON.parse(store.get('forest.'+key)); } catch { return null; }
}
function save(key) {
  const data = S.mode === 'place' ? snapshot(S) : previous;
  if (data) store.set('forest.'+key,JSON.stringify(data));
}
function route(first) { const h = location.hash.slice(1), s = STAGES.find(q => q.id === h); if (destinations.some(p => p.id === h)) goPlace(h, first === true); else if (s) { goZoom(s.x); if (first === true) S.x = S.tx; } else resume(first === true ? readSave('last') : previous); }

const nap = () => new Promise(r => setTimeout(r, 0));
async function start(d = {}) {
  const bar = $('bar'), msg = $('msg'), prog = (f, m) => { bar.style.setProperty('--p', f); if (m) msg.textContent = m; };
  try {
    R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); R.autoClear = false; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.info.autoReset = true; if (!R.extensions.has('EXT_color_buffer_float') && !R.extensions.has('EXT_color_buffer_half_float')) throw new Error('float');
  } catch (e) { msg.textContent = 'This page needs WebGL 2 with floating-point colour. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration on.'; return; }
  try {
    R.debug.checkShaderErrors = !!window.__dev; setTotal(QN === 'low' ? LOW : TOTAL); onProgress((a, b) => prog(.7 * Math.min(1, a / b), 'Loading ' + (a / 1e6).toFixed(1) + ' of ' + (b / 1e6).toFixed(1) + ' MB')); W = new World(R, QN in { low: 1, medium: 1, high: 1 } ? QN : 'medium'); cam = new THREE.PerspectiveCamera(FOV, 1, .1, 14000); mcam = new THREE.PerspectiveCamera(FOV, 1, .1, 100); P = new Post(R); makeBack();
    await W.load(async (f, m) => { prog(.7 + .2 * f, m); await nap(); });
    onProgress(() => {});
    if (STAGES.some(stage => stage.id === location.hash.slice(1)) || d.x !== undefined) {
      prog(.92, 'Building the cell');
      await prepareScience();
    }
    input(); if (d.x !== undefined) { S.x = S.tx = d.x; S.az = S.taz = d.az || 0; } sizes(); let at = ''; try { at = sessionStorage.getItem('at') || ''; sessionStorage.removeItem('at'); } catch { } if (at && !location.hash) try { history.replaceState(null, '', '#' + at); } catch { } previous = readSave('last');
    addEventListener('pagehide', () => save('last'));
    if (previous && previous.id === location.hash.slice(1) && !d.place && performance.getEntriesByType('navigation')[0]?.type === 'reload') resume();
    else if (d.place) goPlace(d.place, true); else route(true);
    prog(.97, 'Opening the canopy'); await nap(); step(.016); frame(.016); text();
  } catch (e) { console.error(e); msg.textContent = 'The forest could not be built: ' + e.message; return; }
  document.body.classList.add('ready');
  if (!store.get('guided') && !location.hash.replace('#explore','')) {
    $('welcome').hidden = false;
    store.set('guided','1');
    setTimeout(() => $('welcome').hidden = true, 8000);
  }
  if (window.__dev) { window.S = S; window.frame = frame; window.W = W; window.text = text; window.micro = micro; window.goPlace = goPlace; window.goZoom = goZoom; window.stepT = step; window.ready = 1; if (window.__dev === 'still') return; }
  let last = performance.now(), acc = 0, n = 0, slow = 0; const loop = now => { requestAnimationFrame(loop); const ms = now - last; last = now; if (document.hidden || document.querySelector('dialog[open]')) return; const dt = Math.min(ms / 1000, .1), still = calm && !stick.x && !stick.y && !stick.lift && !W.forest.pending && (S.mode === 'place' || S.x === S.tx) && !S.fly && !keys.size && !dirty && Math.abs(S.taz - S.az) + Math.abs(S.tel - S.el) + Math.abs(S.tyaw - S.yaw) + Math.abs(S.tpitch - S.pitch) + S.vel.length() < 1e-3; if (still) return; if (!calm) S.t += dt; step(dt); frame(dt); text();
    if (ms < 400) { acc += ms; n++; } if (n >= 45) { const a = acc / n; acc = n = 0; if (a > 30 && S.scale > .5) { S.scale = Math.max(.5, S.scale * (a > 55 ? .72 : .86)); S.geo = Math.max(.45, (S.geo || 1) * .85); W.forest.detail(S.geo); sizes(); } else if (a > 60 && ++slow === 2 && QN !== 'low') $('tip').hidden = false; else if (a < 13 && S.scale < 1) { S.scale = Math.min(1, S.scale * 1.1); S.geo = Math.min(1, (S.geo || 1) * 1.1); W.forest.detail(S.geo); sizes(); } } }; requestAnimationFrame(loop);
  window.claude?.hot?.snapshot?.(() => ({ x: S.tx, az: S.taz, place: S.mode === 'place' ? S.place.id : null }));
}
if (window.claude?.hot?.ready) window.claude.hot.ready(d => start(d || {})); else start(window.claude?.hot?.data ?? {});
