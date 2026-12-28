// Shared shader code, loaders and small helpers.
import * as THREE from 'three';
export { THREE };

export const MAP = 6144, MAPN = 1536, CELL = 4;
const az = 2.35, el = 47.9 * Math.PI / 180;            // sun direction; the sky photo is rotated to match
export const SUN = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
export const SKY_YAW = 214.19 * Math.PI / 180 - az;

// Uniform objects shared by reference between every world material.
export const U = {
  uSun: { value: SUN.clone() }, uSunC: { value: new THREE.Color(3.3, 3.0, 2.5) },
  uTime: { value: 0 }, uClipY: { value: -1e4 }, uEye: { value: new THREE.Vector3() }, uHaze: { value: 1 }, uFogShade: { value: 1 },
  uMap: { value: null }, uDetail: { value: null }, uNoise: { value: null }, uSky: { value: null }, uWave: { value: null },
  uSh0: { value: null }, uSh1: { value: null }, uShM0: { value: new THREE.Matrix4() }, uShM1: { value: new THREE.Matrix4() }, uShR: { value: new THREE.Vector2(70, 600) },
  uShOn: { value: 1 }, uFar: { value: 2400 }, uPass: { value: 0 }, uVDir: { value: new THREE.Vector4(0, 1, 0, 0) }, uSkyYaw: { value: SKY_YAW },
  uGrid: { value: new THREE.Vector2(9, 0) },
  // under water: on or off, absorption per metre, colour of the lit water, upper clip height, ripples (x, z, start time, strength)
  uUnder: { value: 0 }, uWK: { value: new THREE.Vector3(.3, .6, 1.4) }, uWS: { value: new THREE.Vector3(.2, .1, .03) }, uClipTop: { value: 1e4 }, uRing: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) }
};

export const GLSL = /* glsl */`
precision highp float; precision highp sampler2DArray; precision highp sampler2DShadow;
uniform vec3 uSun,uSunC,uEye; uniform float uTime,uClipY,uHaze,uFogShade,uShOn,uFar,uPass,uSkyYaw;
uniform sampler2D uMap,uDetail,uNoise,uSky,uWave; uniform sampler2DShadow uSh0,uSh1; uniform mat4 uShM0,uShM1; uniform vec2 uShR; uniform vec4 uVDir; uniform float uUnder,uClipTop; uniform vec3 uWK,uWS; uniform vec4 uRing[8];
#define PI 3.14159265
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;} // pow() is undefined for negative numbers
float gRel=0.; // set by foliage so a crown is judged against its own height, not the average canopy
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec4 mapAt(vec2 xz){return texture(uMap,xz/${MAP}.+.5);}
float biomeAmp(vec4 m){return .16+.42*m.y*(1.-m.z)*(1.-m.w)+.05*m.z;}
float ground(vec2 xz){vec4 m=mapAt(xz);return m.x+(texture(uDetail,xz/128.).r-.5)*2.6*biomeAmp(m)*smoothstep(-2.,.2,m.x);}
vec3 skyDir(vec3 d){float a=atan(d.z,d.x)+uSkyYaw;float v=(PI*.5-asin(clamp(d.y,-1.,1.)))/(PI*.53125);
  vec2 uv=vec2(a/(2.*PI),clamp(v,0.,.94));vec3 e=textureLod(uSky,uv,0.).rgb;e=pow(e,vec3(2.2));return e/max(1.-e,.004);}
vec3 hazeCol(vec3 d){float s=max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),normalize(vec3(uSun.x,0.,uSun.z))),0.);return mix(vec3(.41,.51,.66),vec3(.68,.70,.70),s*s*.7);}
vec3 skyFull(vec3 d){vec3 c=skyDir(vec3(d.x,max(d.y,.012),d.z));return mix(c*vec3(.96,1.,1.05),hazeCol(d),exp(-max(d.y,0.)*13.)*.85);}
float canopyH(vec4 m){return 34.-16.*m.z-18.*m.w;}
float occl(vec3 p){vec4 m=mapAt(p.xz);float r=(p.y-m.x)/canopyH(m);return m.y*(1.-smoothstep(.22,.95,max(r,gRel)));}
vec3 ambient(vec3 n){vec3 c=mix(vec3(.19,.222,.32),vec3(.45,.51,.70),sat(n.y*.5+.5));c*=1.+.32*dot(n.xz,normalize(uSun.xz));return mix(c,vec3(.075,.10,.04),sat(-n.y)*.7);}
float shTap(sampler2DShadow s,vec3 c,float t){float a=ign(gl_FragCoord.xy)*6.283;vec2 r=vec2(cos(a),sin(a))*t;vec2 q=vec2(-r.y,r.x);
  return .2*(texture(s,c)+texture(s,c+vec3(r*1.4,0.))+texture(s,c-vec3(r*1.4,0.))+texture(s,c+vec3(q*1.4,0.))+texture(s,c-vec3(q*1.4,0.)));}
float shadow(vec3 p,vec3 n,out float cov){cov=0.;if(uShOn<.5)return 1.;
  vec3 a=(uShM0*vec4(p+n*.06,1.)).xyz;vec3 d=abs(a-.5);float s=1.;float e0=max(d.x,d.y);
  vec3 b=(uShM1*vec4(p+n*.5,1.)).xyz;vec3 g=abs(b-.5);float e1=max(g.x,g.y);
  if(e1<.49&&g.z<.5){cov=1.-smoothstep(.40,.49,e1);s=shTap(uSh1,b-vec3(0.,0.,.0006),1./2048.);}
  if(e0<.49&&d.z<.5){float k=1.-smoothstep(.40,.49,e0);s=mix(s,shTap(uSh0,a-vec3(0.,0.,.00025),1./2048.),k);cov=max(cov,k);}
  return s;}
vec4 fogOf(vec3 p){vec3 r=p-cameraPosition;float d=length(r);vec3 v=r/max(d,1e-4);
  float y0=max(cameraPosition.y,0.),y1=max(p.y,0.),dy=y1-y0;
  float k=1./420.,a=abs(dy)<.5?exp(-y0*k):(exp(-y0*k)-exp(-y1*k))/(dy*k);
  float k2=1./26.,b=abs(dy)<.5?exp(-y0*k2):(exp(-y0*k2)-exp(-y1*k2))/(dy*k2);
  vec2 q=p.xz*.0011+vec2(uTime*.0009,0.);float m=texture(uNoise,q).b*1.5+texture(uNoise,q*3.1).b*.8-.75;
  float od=d*(a*.00021+b*.00034*max(m,.06))*uHaze;od*=smoothstep(0.,60.,d);
  float f=1.-exp(-od);vec3 c=hazeCol(v);c*=mix(uFogShade,1.,smoothstep(120.,900.,d));return vec4(c,f);}
vec3 waterK(vec4 m){vec3 riv=vec3(1.7,1.55,2.3),sw=vec3(.75,1.7,4.2),se=vec3(.55,.42,.6);vec3 k=mix(riv,sw,m.z);return mix(k,se,smoothstep(-5.,-8.,m.x)*(1.-m.z));}
vec3 waterS(vec4 m){vec3 riv=vec3(.052,.056,.026),sw=vec3(.0058,.0037,.0014),se=vec3(.020,.050,.046);vec3 k=mix(riv,sw,smoothstep(.05,.5,m.z));k=mix(k,vec3(.058,.06,.032),m.w*.8);return mix(k,se,smoothstep(-5.,-8.,m.x)*(1.-m.z));}
// the moving net of light that a rippled surface throws on the bed
float caustic(vec3 p){vec2 w=p.xz-uSun.xz/uSun.y*.75*p.y;float t=uTime*.55+23.;vec2 q=mod(w*6.3,6.28318)-250.,i=q;float c=1.;for(int n=0;n<4;n++){float a=t*(1.-3.5/float(n+1));i=q+vec2(cos(a-i.x)+sin(a+i.y),sin(a-i.y)+cos(a+i.x));c+=1./length(vec2(q.x/(sin(i.x+a)/.005),q.y/(cos(i.y+a)/.005)));}c=1.17-pow(c/4.,1.4);return mix(.75,.58+pow(abs(c),6.)*1.05*smoothstep(.2,.7,texture(uNoise,w*.11+t*.01).b),smoothstep(0.,-.35,p.y));}
vec3 waterBack(vec3 d){float s=max(dot(d,normalize(vec3(uSun.x*.75,uSun.y,uSun.z*.75))),0.);return uWS*(.30+.95*smoothstep(-.7,.75,d.y)+.75*pow(s,5.))*exp(-uWK*min(abs(cameraPosition.y),4.)*.45);}
vec2 rings(vec2 x){vec2 g=vec2(0.);for(int i=0;i<8;i++){vec4 r=uRing[i];float a=uTime-r.z;if(a<0.||a>4.)continue;vec2 c=x-r.xy;float q=length(c),w=exp(-sq((q-a*.42)*(7.-a)))*exp(-a*.9)*r.w;g+=c/max(q,.01)*sin((q-a*.42)*38.)*w*.22;}return g;}
// light a surface: albedo, normal, view vector, position, ambient occlusion, light through the leaf, roughness, specular strength
vec3 lit(vec3 al,vec3 n,vec3 v,vec3 p,float ao,float tr,float ro,float sp){
  float cov;float s=shadow(p,n,cov);float o=occl(p);s*=mix(mix(1.,.06,smoothstep(.15,.8,o)),1.,cov);
  float ndl=dot(n,uSun);vec3 am=ambient(n)*ao*mix(vec3(1.),vec3(.30,.36,.20),o);
  vec3 c=al*(uSunC*max(ndl,0.)*s*(.35+.65*ao)+am);
  c+=al*vec3(1.35,1.75,.45)*tr*(uSunC*sat(-ndl*.75+.25)*s*(.3+.7*ao)+am*.35);
  vec3 h=normalize(uSun+v);float a=ro*ro,a2=a*a,nh=max(dot(n,h),0.),q=nh*nh*(a2-1.)+1.;
  float D=a2/(PI*q*q),F=.04+.96*pow(sat(1.-dot(h,v)),5.);
  float vis=.25/mix(max(dot(n,v),.05),1.,.4);
  c+=uSunC*PI*min(D,40.)*F*vis*max(ndl,0.)*s*sp*ao;
  float fr=.04+.5*pow(sat(1.-dot(n,v)),5.)*(1.-ro);vec3 rr=reflect(-v,n);
  c+=mix(vec3(.10,.14,.06),vec3(.50,.56,.70),sat(rr.y*.6+.55))*fr*sp*ao*mix(1.,.14,o);
  if(uUnder>.5&&p.y<0.)c*=exp(uWK*p.y*.8)*caustic(p)*mix(vec3(1.),uWS/max(uWS.r,max(uWS.g,uWS.b)),.68);
  return c;}
vec3 finish(vec3 c,vec3 p){
  if(!(c.r+c.g+c.b<1e5))c=vec3(0.); // one invalid pixel would spread through blurred reflections and bloom
  if(uUnder>.5){vec3 r=p-cameraPosition;float d=length(r);return mix(waterBack(r/max(d,1e-4)),c,exp(-uWK*d));}
  if(p.y<0.&&cameraPosition.y>0.){ // seen through water: absorbed and scattered along the refracted path
    vec4 m=mapAt(p.xz);vec3 r=normalize(p-cameraPosition);float vy=sqrt(1.-(1.-r.y*r.y)/1.77);vec3 q=vec3(p.x,0.,p.z)-vec3(r.x,0.,r.z)/max(-r.y,.08)*p.y*.0;
    float o=occl(q),cv;float sh=shadow(q,vec3(0.,1.,0.),cv);sh*=mix(mix(1.,.06,smoothstep(.15,.8,o)),1.,cv);
    float op=smoothstep(.5,3.6,-m.x)*(1.-m.z*.9);float silt=texture(uNoise,p.xz*mat2(.0031,.0011,-.0013,.0021)+uTime*.0004).b*op;
    vec3 T=exp(-waterK(m)*(-p.y)*(1./vy+1.1));c=c*T+waterS(m)*(1.+silt*.5-.2*op)*(uSunC*.62*sh+vec3(.45,.51,.7)*mix(1.,.2,o))*(1.-T);}
  vec4 f=fogOf(p);return mix(c,f.rgb,f.a);}
vec3 windAt(vec3 w,float flex,float seed){float t=uTime;float g=.55+.45*sin(t*.31+w.x*.013+w.z*.017);
  vec3 o=vec3(sin(t*.9+w.x*.05+seed*6.),0.,cos(t*.7+w.z*.06+seed*9.))*.10*flex*g;
  o+=vec3(sin(t*2.3+w.y*1.7+w.x*1.1),sin(t*2.9+w.z*1.9+w.x)*.6,cos(t*2.1+w.z*1.3+w.y))*.022*flex*g;return o;}
`;

export function mat(vs, fs, o = {}) {
  const { uniforms = {}, defines = {}, ...rest } = o;
  return new THREE.ShaderMaterial({ vertexShader: GLSL.replaceAll('gl_FragCoord', 'vec4(0.)') + vs, fragmentShader: GLSL + fs, uniforms: { ...U, ...uniforms }, defines, ...rest });
}

let done = 0, total = 0, cb = () => {};
export const onProgress = f => { cb = f; };
export function setTotal(b) { total = b; }
async function bytes(u) {
  const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status);
  if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); done += b.length; cb(done, total); return b; }
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done: d, value } = await rd.read(); if (d) break; parts.push(value); n += value.length; done += value.length; cb(done, total); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
// binary data travels as base64 inside JSON, so it is served inline everywhere
export const bin = async u => { const t = atob((await json(u.replace(/\.bin$/, '.b64.json')))), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a.buffer; };
export const json = async u => JSON.parse(new TextDecoder().decode(await bytes(u)));
export async function bitmap(u) {
  const t = u.endsWith('png') ? 'image/png' : 'image/webp';
  return createImageBitmap(new Blob([await bytes(u)], { type: t }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}
export async function tex(u, { srgb = false, wrap = THREE.RepeatWrapping, aniso = 8, mip = true } = {}) {
  const t = new THREE.Texture(await bitmap(u)); t.flipY = false; t.premultiplyAlpha = false; t.wrapS = t.wrapT = wrap; t.anisotropy = aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; return t;
}
// a vertical strip of square tiles becomes an array texture
export async function texArray(u, srgb, size) {
  const b = await bitmap(u), n = b.height / b.width, s = size, c = new OffscreenCanvas(s, s), x = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(s * s * 4 * n);
  for (let i = 0; i < n; i++) { x.drawImage(b, 0, i * b.width, b.width, b.width, 0, 0, s, s); out.set(x.getImageData(0, 0, s, s).data, i * s * s * 4); }
  const t = new THREE.DataArrayTexture(out, s, s, n); t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export async function gunzip(buf) { return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }

export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;

// Ground data readable from both JS and shaders
export class Land {
  async load() {
    const z = await gunzip(await bin('assets/map.bin')), det = new Uint8Array(await bin('assets/detail.bin')), N = MAPN, n2 = N * N, h = new Float32Array(n2), Q = N / 2, q2 = Q * Q;
    for (let r = 0; r < N; r++) { let a = 0; for (let c = 0; c < N; c++) { const i = r * N + c; let d = z[i] | z[n2 + i] << 8; a = a + d << 16 >> 16; const v = a / 800; h[i] = v * Math.abs(v); } }
    const m = []; for (let k = 0; k < 3; k++) { const o = new Uint8Array(q2); for (let r = 0; r < Q; r++) { let a = 0; for (let c = 0; c < Q; c++) { const i = r * Q + c; a = a + z[2 * n2 + k * q2 + i] & 255; o[i] = a; } } m.push(o); }
    this.h = h; this.det = det; const D = new Uint16Array(n2 * 4), H = THREE.DataUtils.toHalfFloat; this.m = m; this.Q = Q;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const i = r * N + c, j = (r >> 1) * Q + (c >> 1); D[i * 4] = H(h[i]); for (let k = 0; k < 3; k++) D[i * 4 + 1 + k] = H(m[k][j] / 255); }
    const t = new THREE.DataTexture(D, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.needsUpdate = true; U.uMap.value = t;
    const dt = new THREE.DataTexture(det, 512, 512, THREE.RedFormat, THREE.UnsignedByteType); dt.unpackAlignment = 1; dt.magFilter = THREE.LinearFilter; dt.minFilter = THREE.LinearFilter; dt.wrapS = dt.wrapT = THREE.RepeatWrapping; dt.needsUpdate = true; U.uDetail.value = dt;
  }
  idx(i) { const N = MAPN; i = ((i % (2 * N)) + 2 * N) % (2 * N); return i < N ? i : 2 * N - 1 - i; }
  base(x, z) {
    const fx = x / CELL + MAPN / 2 - .5, fz = z / CELL + MAPN / 2 - .5, ix = Math.floor(fx), iz = Math.floor(fz), a = fx - ix, b = fz - iz, h = this.h;
    const x0 = this.idx(ix), x1 = this.idx(ix + 1), z0 = this.idx(iz) * MAPN, z1 = this.idx(iz + 1) * MAPN;
    return (h[z0 + x0] * (1 - a) + h[z0 + x1] * a) * (1 - b) + (h[z1 + x0] * (1 - a) + h[z1 + x1] * a) * b;
  }
  mask(k, x, z) { const c = this.idx(Math.floor(x / CELL + MAPN / 2)) >> 1, r = this.idx(Math.floor(z / CELL + MAPN / 2)) >> 1; return this.m[k][r * this.Q + c] / 255; }
  detail(x, z) { const f = v => ((v % 512) + 512) % 512, u = x * 4 - .5, w = z * 4 - .5, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, d = this.det, g = (p, q) => d[f(q) * 512 + f(p)]; return ((g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b) / 255; }
  height(x, z) { const h = this.base(x, z), f = this.mask(0, x, z), s = this.mask(1, x, z), g = this.mask(2, x, z); return h + (this.detail(x, z) - .5) * 2.6 * (.16 + .42 * f * (1 - s) * (1 - g) + .05 * s) * smooth(-2, .2, h); }
}
