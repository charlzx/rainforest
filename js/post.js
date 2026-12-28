// Light shafts, bloom, tone mapping and stage cross-fades.
import { THREE, U, GLSL, mat } from './common.js';
const VS = `varying vec2 vU; void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
export class Post {
  constructor(r) {
    this.r = r; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera();
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.b = [0, 1, 2, 3, 4].map(rt); this.bu = [0, 1, 2, 3].map(rt); this.ray = rt();
    const m = (fs, u) => mat(VS, 'varying vec2 vU;' + fs, { uniforms: u, depthTest: false, depthWrite: false }); const T = () => ({ value: null });
    this.down = m(`uniform sampler2D t; uniform vec2 px; uniform float first; void main(){vec3 c=texture(t,vU).rgb*.25;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.);c+=texture(t,vU+o*px).rgb*.1875;} if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.7,2.2,l);c=min(c,vec3(8.));}gl_FragColor=vec4(c,1.);}`, { t: T(), px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = m(`uniform sampler2D t,t2; uniform vec2 px; void main(){vec3 c=vec3(0.);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)c+=texture(t,vU+vec2(i,j)*px).rgb*(i==0?2.:1.)*(j==0?2.:1.)/16.;gl_FragColor=vec4(c*.72+texture(t2,vU).rgb,1.);}`, { t: T(), t2: T(), px: { value: new THREE.Vector2() } });
    this.rays = m(`uniform sampler2D tD; uniform mat4 iVP; uniform vec3 cP; void main(){float z=texture(tD,vU).r;vec4 q=iVP*vec4(vU*2.-1.,z*2.-1.,1.);vec3 p=q.xyz/q.w,d=p-cP;float L=length(d);d/=L;if(uUnder>.5){float j=ign(gl_FragCoord.xy);L=min(L,5.);vec3 s=vec3(0.);for(int i=0;i<30;i++){float x=(float(i)+j)/30.*L;vec3 w=cP+d*x;if(w.y>0.)break;float cv,q=shadow(w,vec3(0.,1.,0.),cv);s+=q*pow(caustic(vec3(w.x,-.6,w.z)-vec3(uSun.x,0.,uSun.z)/uSun.y*.75*(w.y+.6)),2.)*exp(-uWK*(x-w.y));}gl_FragColor=vec4(uWS*uSunC*s*L/30.*.55*(.5+max(dot(d,uSun),0.)),1.);return;}L=min(L,62.);float j=ign(gl_FragCoord.xy);float s=0.;const int N=22;for(int i=0;i<N;i++){float x=(float(i)+j)/float(N);x*=x*.6+.4;vec3 w=cP+d*L*x;vec3 a=(uShM0*vec4(w,1.)).xyz;vec3 e=abs(a-.5);if(max(e.x,e.y)<.49)s+=texture(uSh0,a-vec3(0.,0.,.0003))*(.5+x)*(.55+.9*texture(uNoise,w.xz*.021+vec2(w.y*.02,uTime*.004)).b);}
      float mu=dot(d,uSun);float ph=.35+.65*pow(max(mu,0.),4.)*2.2;gl_FragColor=vec4(uSunC*s/float(N)*(1.-exp(-L*.0036))*ph*occl(cP),1.);}`, { tD: T(), iVP: { value: new THREE.Matrix4() }, cP: { value: new THREE.Vector3() } });
    this.fin = m(`uniform sampler2D tA,tB,tBl,tR; uniform vec4 uM; uniform vec2 px; uniform float uExp,uBlA;
      vec3 aces(vec3 x){ // fitted filmic curve (S. Hill), keeps bright foliage from turning neon
        mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(b*x,0.,1.);}
      vec3 soft(sampler2D t,float l){if(l<.05)return texture(t,vU).rgb;vec3 c=vec3(0.);float w=0.;for(int i=0;i<24;i++){float a=float(i)*2.39996,r=sqrt((float(i)+.5)/24.);vec2 o=vec2(cos(a),sin(a))*r*px*l;vec3 s=textureLod(t,vU+o,max(log2(l*.28),0.)).rgb;float k=1.+min(dot(s,vec3(.33)),3.);c+=s*k;w+=k;}return c/w;}
      void main(){vec3 a=soft(tA,uBlA)+(texture(tR,vU).rgb*.28+.18*(texture(tR,vU+px*vec2(2.,1.)).rgb+texture(tR,vU+px*vec2(-1.,2.)).rgb+texture(tR,vU+px*vec2(-2.,-1.)).rgb+texture(tR,vU+px*vec2(1.,-2.)).rgb))*uM.y;vec3 c=a;if(uM.x>0.){vec4 b=texture(tB,vU);c=mix(a,b.rgb,uM.x);}
       c=c*uExp+texture(tBl,vU).rgb*.075;vec2 q=vU-.5;c*=1.-dot(q,q)*uM.z;c=aces(c*1.45);c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.10);
       c=pow(max(c,0.),vec3(1./2.2));c+=(ign(gl_FragCoord.xy)-.5)/255.;gl_FragColor=vec4(c,1.);}`, { tA: T(), tB: T(), tBl: T(), tR: T(), uM: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, uExp: { value: 1 }, uBlA: { value: 0 } });
  }
  size(w, h) { this.w = w; this.h = h; this.b.forEach((b, i) => b.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); this.bu.forEach((b, i) => b.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); this.ray.setSize(w >> 1, h >> 1); }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.s, this.c); }
  run(A, B, o) {
    const { mix = 0, rays = 0, cam, exposure = 1, blurA = 0, vignette = .35, out = null } = o; const src = mix > .5 && B ? B : A;
    if (rays > 0) { const u = this.rays.uniforms; u.tD.value = A.depthTexture; u.cP.value.copy(cam.position); u.iVP.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert(); this.pass(this.rays, this.ray); }
    let t = src.texture, w = this.w, h = this.h; this.b.forEach((b, i) => { const u = this.down.uniforms; u.t.value = t; u.px.value.set(1 / w, 1 / h); u.first.value = i ? 0 : 1; this.pass(this.down, b); t = b.texture; w = b.width; h = b.height; });
    for (let i = 3; i >= 0; i--) { const u = this.up.uniforms; u.t.value = t; u.t2.value = this.b[i].texture; u.px.value.set(1 / w, 1 / h); this.pass(this.up, this.bu[i]); t = this.bu[i].texture; w = this.bu[i].width; h = this.bu[i].height; }
    const u = this.fin.uniforms; u.tA.value = A.texture; u.tB.value = B ? B.texture : A.texture; u.tBl.value = t; u.tR.value = this.ray.texture; u.uM.value.set(B ? mix : 0, rays, vignette, 0); u.px.value.set(1 / this.w, 1 / this.h); u.uExp.value = exposure; u.uBlA.value = blurA; this.pass(this.fin, out);
  }
}
