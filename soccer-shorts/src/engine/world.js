// Night stadium: pitch, 3D grass, goals with nets, stands with a crowd, LED boards, floodlights.
import * as THREE from 'three';
import { rng } from './util.js';
import { LIGHT_GLSL } from './figure.js';

export const PITCH = { L: 105, W: 68 };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function noiseTexture() {
  const n = 256, d = new Uint8Array(n * n * 4), R = rng(7), lay = [8, 16, 32, 64].map(k => ({ k, v: Float32Array.from({ length: k * k }, R) }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0, a = .5; for (const { k, v: t } of lay) { const fx = x / n * k, fy = y / n * k, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, w = fy - j; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w); const T = (p, q) => t[((q % k) * k) + (p % k)]; v += a * ((T(i, j) * (1 - u) + T(i + 1, j) * u) * (1 - w) + (T(i, j + 1) * (1 - u) + T(i + 1, j + 1) * u) * w); a *= .5; }
    const o = (y * n + x) * 4; d[o] = v / .9375 * 255; d[o + 1] = R() * 255; d[o + 2] = R() * 255; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 1; t.needsUpdate = true; return t;
}

// ------------------------------------------------------------------ shared uniforms (lights, shadows, haze)
export function sharedUniforms() {
  const L = (x, y, z) => V3(x, y, z).normalize(), c = (h, k) => new THREE.Color(h).multiplyScalar(k);
  return {
    uNoise: { value: noiseTexture() },
    uL: { value: [L(.62, .80, .52), L(-.66, .74, .50), L(-.60, .74, -.62), L(.64, .74, -.58)] },
    uLC: { value: [c('#fff1dc', 1.25), c('#dfe9ff', .62), c('#dfe9ff', .55), c('#f4f1ff', .58)] },
    uSky: { value: c('#6f8fc4', .30) }, uGround: { value: c('#3f7a3a', .22) }, uRim: { value: c('#cfe0ff', .55) }, uExpo: { value: 1 },
    uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 1 }, uTime: { value: 0 },
    uArea: { value: new THREE.Vector4(0, 0, 40, 40) }, uGS: { value: null }, uHaze: { value: new THREE.Vector4(.030, .045, .085, .0042) },
    uCalm: { value: 1 }, // 1 = normal picture, <1 = everything that is not the story is dimmed
  };
}

const PITCH_GLSL = /* glsl */`
uniform sampler2D uNoise;
float aal(float d,float w,float px){ return 1.-smoothstep(w-px*.5,w+px*.5,abs(d)); }
float sdBox2(vec2 p,vec2 b){ vec2 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
float lines(vec2 p,float px){ // pitch markings: p in metres, x along the length
  const float w=.06; float m=0.; vec2 a=abs(p); float inside=step(a.x,52.5+w)*step(a.y,34.+w);
  m=max(m,aal(a.y-34.,w,px)); m=max(m,aal(a.x-52.5,w,px)); m=max(m,aal(p.x,w,px)); m=max(m,aal(length(p)-9.15,w,px));
  vec2 g=vec2(52.5-a.x,a.y);
  m=max(m,aal(sdBox2(vec2(g.x-8.25,g.y),vec2(8.25,20.16)),w,px)); m=max(m,aal(sdBox2(vec2(g.x-2.75,g.y),vec2(2.75,9.16)),w,px));
  m=max(m,aal(length(g-vec2(11.,0.))-9.15,w,px)*step(16.5,g.x)); m=max(m,aal(length(vec2(52.5,34.)-a)-1.,w,px));
  m=max(m,1.-smoothstep(.11-px*.5,.11+px*.5,length(g-vec2(11.,0.)))); m=max(m,1.-smoothstep(.11-px*.5,.11+px*.5,length(p)));
  return m*inside*min(1.,.12/max(px,.12)*1.05); }
vec3 grass(vec2 p,vec3 V,float px,out float paint){
  float s=sin(p.x*3.14159/5.25)*4.; s=clamp(s,-1.,1.); vec2 a=abs(p); float onp=step(a.x,56.)*step(a.y,37.5);
  float n1=texture(uNoise,p*.013).r, n2=texture(uNoise,p*.11).r, n3=texture(uNoise,p*.9).r; float near=1.-smoothstep(.004,.03,px);
  vec3 lo=vec3(.024,.062,.022), hi=vec3(.058,.118,.040); float k=.5+.5*s;
  vec3 c=mix(lo,hi,mix(.5,k,.88)); c*=.93+.14*n1; c*=.93+.14*n2; float fb=texture(uNoise,p*vec2(3.1,4.3)).g*.5+texture(uNoise,p*vec2(1.7,1.3)+.2).b*.5; c*=1.+((n3-.5)*.45+(fb-.5)*1.1)*near; c=mix(c,c*vec3(1.35,1.12,.8),smoothstep(.55,.85,n2)*.22);
  c*=mix(.55,1.,onp); paint=lines(p,px)*(.80+.25*n3); return mix(c,vec3(.62,.65,.62),paint); }`;
const BAKE_GLSL = /* glsl */`
float nearLine(vec2 p){ const float w=.8; vec2 a=abs(p), g=vec2(52.5-a.x,a.y); float d=min(abs(a.y-34.),abs(a.x-52.5)); d=min(d,abs(p.x)); d=min(d,abs(length(p)-9.15)); d=min(d,abs(sdBox2(vec2(g.x-8.25,g.y),vec2(8.25,20.16)))); d=min(d,abs(sdBox2(vec2(g.x-2.75,g.y),vec2(2.75,9.16)))); d=min(d,abs(length(g-vec2(11.,0.))-9.15)); d=min(d,abs(length(vec2(52.5,34.)-a)-1.)); d=min(d,length(g-vec2(11.,0.))); d=min(d,length(p)); return step(d,w)*step(a.x,53.6)*step(a.y,35.1); }
vec4 bakeGrass(vec2 p){ float s=clamp(sin(p.x*3.14159/5.25)*4.,-1.,1.); vec2 a=abs(p); float onp=step(a.x,56.)*step(a.y,37.5); float n1=texture(uNoise,p*.013).r,n2=texture(uNoise,p*.11).r; vec3 lo=vec3(.024,.062,.022),hi=vec3(.058,.118,.040); float k=.5+.5*s; vec3 c=mix(lo,hi,mix(.5,k,.88)); c*=.93+.14*n1; c*=.93+.14*n2; c=mix(c,c*vec3(1.35,1.12,.8),smoothstep(.55,.85,n2)*.22); c*=mix(.55,1.,onp); c*=.86+.22*texture(uNoise,p*.006+.3).r; return vec4(sqrt(c*4.),nearLine(p)); }`;
export const HAZE_GLSL = /* glsl */`uniform vec4 uHaze; vec3 haze(vec3 c,float d){ return mix(uHaze.rgb,c,exp(-d*uHaze.w)); }`;
const GSH = /* glsl */`uniform sampler2D uGS; uniform vec4 uArea; vec4 gsh(vec2 p){ vec2 u=(p-uArea.xy)/uArea.zw*.5+.5; vec2 e=min(u,1.-u); float f=smoothstep(0.,.04,min(e.x,e.y)); return texture(uGS,clamp(u,0.,1.))*f; }`;

export function buildWorld(shared, opt = {}) {
  const root = new THREE.Group(), W = { root }; const S = shared; const R = rng(11);
  const mat = (o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...o, uniforms: { ...S, ...(o.uniforms || {}) } });

  // ---------------------------------------------------------------- pitch
  const bakeT = new THREE.WebGLRenderTarget(2048, 1616, { depthBuffer: false, type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
  W.bake = r => { const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat({ vertexShader: 'out vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `precision highp float; in vec2 u; layout(location=0) out vec4 o; ${PITCH_GLSL} ${BAKE_GLSL} void main(){ o=bakeGrass((u-.5)*vec2(190.,150.)); }`, depthTest: false, depthWrite: false })); q.frustumCulled = false; sc.add(q); r.setRenderTarget(bakeT); r.setViewport(0, 0, 2048, 1616); r.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); r.setRenderTarget(null); q.geometry.dispose(); q.material.dispose(); };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 150), mat({
    uniforms: { uBake: { value: bakeT.texture } },
    vertexShader: `out vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: /* glsl */`precision highp float; in vec3 w; layout(location=0) out vec4 o; uniform vec3 uL[4]; uniform vec3 uLC[4]; uniform vec3 uSky; uniform float uExpo, uCalm; uniform sampler2D uBake;
      ${PITCH_GLSL} ${HAZE_GLSL} ${GSH}
      void main(){ vec3 V=cameraPosition-w; float d=length(V); V/=d; vec2 fw=fwidth(w.xz); float px=max(fw.x,fw.y); px=max(min(px,length(fw)),.004); vec2 p=w.xz; vec4 B=texture(uBake,p/vec2(190.,150.)+.5); vec3 a=B.rgb*B.rgb*.25; float n3=.5, near=1.-smoothstep(.004,.03,px);
        if(near>0.){ n3=texture(uNoise,p*.9).r; float fb=texture(uNoise,p*vec2(3.1,4.3)).g*.5+texture(uNoise,p*vec2(1.7,1.3)+.2).b*.5; a*=1.+((n3-.5)*.45+(fb-.5)*1.1)*near; }
        float paint=0.; if(B.a>0.){ paint=lines(p,px)*(.80+.25*n3); a=mix(a,vec3(.60,.63,.60),paint); }
        vec4 sh=gsh(w.xz); vec3 e=uSky*.9; for(int i=0;i<4;i++) e+=uLC[i]*uL[i].y*(1.-sh[i]*.92)*.55;
        vec3 c=a*e*1.9; float fr=1.-max(V.y,0.); fr*=fr; fr*=fr; c+=vec3(.05,.075,.06)*fr*e*.5*(1.-paint);
        vec2 q=abs(w.xz)-vec2(57.,39.); float ap=smoothstep(0.,.3,max(q.x,q.y)); c=mix(c,vec3(.012,.016,.026)*e*1.4,ap);
        o=vec4(haze(c*uCalm,d)*uExpo,1.); }`,
  }));
  ground.rotation.x = -Math.PI / 2; ground.renderOrder = -10; root.add(ground); W.ground = ground;

  // ---------------------------------------------------------------- grass blades around the focus (low shots only)
  {
    const N = opt.blades || 90000, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2]);
    const a = new Float32Array(N * 4); for (let i = 0; i < N; i++) { a[i * 4] = R(); a[i * 4 + 1] = R(); a[i * 4 + 2] = R(); a[i * 4 + 3] = R(); } g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = N;
    const m = mat({
      uniforms: { uFocus: { value: new THREE.Vector2() }, uSize: { value: 12 }, uH: { value: .038 } }, side: THREE.DoubleSide,
      vertexShader: /* glsl */`in vec4 aI; uniform vec2 uFocus; uniform float uSize, uH; uniform float uTime; out vec3 w; out float h; out float rr; void main(){ vec2 b=aI.xy*uSize; b+=floor((uFocus-b)/uSize+.5)*uSize; float an=aI.z*6.2832; float fade=1.-smoothstep(.34,.5,max(abs(b.x-uFocus.x),abs(b.y-uFocus.y))/uSize);
        float hh=uH*(.55+.75*aI.w)*fade; float wd=.0065*(.7+.6*aI.w)*step(.01,fade); vec2 dir=vec2(cos(an),sin(an)); vec2 lean=vec2(cos(an*3.1),sin(an*2.3))*.55+vec2(.12*sin(uTime*1.6+b.x*.7),0.); vec3 p=vec3(b.x,0.,b.y); p.xz+=dir*position.x*wd; p.y+=position.y*hh; p.xz+=lean*position.y*position.y*hh; w=p; h=position.y; rr=aI.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */`precision highp float; in vec3 w; in float h; in float rr; layout(location=0) out vec4 o; uniform vec3 uL[4]; uniform vec3 uLC[4]; uniform vec3 uSky; uniform float uExpo, uCalm; ${PITCH_GLSL} ${HAZE_GLSL} ${GSH}
        void main(){ vec3 V=cameraPosition-w; float d=length(V); float paint; vec3 a=grass(w.xz,V/d,.02,paint); a*=mix(.55,1.55,h)*(.75+.5*rr); vec4 sh=gsh(w.xz); vec3 e=uSky*.9; for(int i=0;i<4;i++) e+=uLC[i]*uL[i].y*(1.-sh[i]*.92)*.55; o=vec4(haze(a*e*1.9*uCalm,d)*uExpo,1.); }`,
    });
    const b = new THREE.Mesh(g, m); b.frustumCulled = false; b.visible = false; root.add(b); W.blades = b;
  }

  // ---------------------------------------------------------------- goals
  const postMat = mat({ vertexShader: `out vec3 n; out vec3 w; void main(){ n=mat3(modelMatrix)*normal; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `precision highp float; in vec3 n; in vec3 w; layout(location=0) out vec4 o; uniform vec3 uL[4]; uniform vec3 uLC[4]; uniform vec3 uSky; uniform float uExpo,uCalm; uniform vec3 uCol; ${HAZE_GLSL} void main(){ vec3 N=normalize(n); vec3 e=uSky*1.2; for(int i=0;i<4;i++) e+=uLC[i]*max(dot(N,uL[i]),0.); o=vec4(haze(uCol*e*mix(uCalm,1.,.5),length(cameraPosition-w))*uExpo,1.); }`, uniforms: { uCol: { value: new THREE.Color(.78, .80, .82) } } });
  W.nets = [];
  for (const sx of [-1, 1]) {
    const G = new THREE.Group(), X = sx * 52.5, hw = 3.66 + .06, H = 2.44 + .06; const cyl = (a, b, r, m = postMat) => { const d = b.clone().sub(a), c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 14), m); c.position.copy(a).addScaledVector(d, .5); c.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); G.add(c); return c; };
    cyl(V3(X, 0, -hw), V3(X, H, -hw), .06); cyl(V3(X, 0, hw), V3(X, H, hw), .06); cyl(V3(X, H, -hw - .06), V3(X, H, hw + .06), .06);
    const back = X + sx * 2.1, thin = postMat.clone(); thin.uniforms = { ...postMat.uniforms, uCol: { value: new THREE.Color(.20, .21, .23) } };
    for (const z of [-hw, hw]) { cyl(V3(X, H - .04, z), V3(back, H - .25, z), .018, thin); cyl(V3(back, 0, z), V3(back, H - .25, z), .025, thin); } cyl(V3(back, .03, -hw), V3(back, .03, hw), .025, thin);
    // net panels: u,v in metres so that the mesh pattern has a constant size
    const pan = (o, du, dv, nu, nv) => { const P = [], U = [], I = []; const lu = du.length(), lv = dv.length(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = o.clone().addScaledVector(du, i / nu).addScaledVector(dv, j / nv); P.push(p.x, p.y, p.z); U.push(i / nu * lu, j / nv * lv); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; I.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } return { P, U, I }; };
    const ps = [pan(V3(back, 0, -hw), V3(0, 0, 2 * hw), V3(0, H - .25, 0), 44, 14), pan(V3(X, H, -hw), V3(0, 0, 2 * hw), V3(back - X, -.25, 0), 44, 10), pan(V3(X, 0, -hw), V3(back - X, 0, 0), V3(0, H - .1, 0), 12, 14), pan(V3(X, 0, hw), V3(back - X, 0, 0), V3(0, H - .1, 0), 12, 14)];
    const P = [], U = [], I = []; for (const p of ps) { const o = P.length / 3; P.push(...p.P); U.push(...p.U); I.push(...p.I.map(i => i + o)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(V3(X + sx, 1, 0), 6);
    const m = mat({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uHit: { value: V3(0, 1, 0) }, uAmp: { value: 0 }, uSx: { value: sx }, uX0: { value: X } },
      vertexShader: /* glsl */`out vec2 u; out vec3 w; uniform vec3 uHit; uniform float uAmp,uSx,uX0; void main(){ u=uv; vec3 p=position; float dep=clamp((p.x-uX0)*uSx/2.1,0.,1.); float sag=.09*sin(uv.x*1.3)*sin(uv.y*1.9)*dep; p.x+=uSx*sag; p.y-=.05*dep*sin(uv.x*2.1)*step(1.5,p.y); vec3 q=p-uHit; float g=exp(-dot(q,q)/.55); p+=vec3(uSx,.12,0.)*g*uAmp*smoothstep(0.,.35,dep); w=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */`precision highp float; in vec2 u; in vec3 w; layout(location=0) out vec4 o; uniform float uExpo,uCalm; ${HAZE_GLSL} void main(){ vec2 q=u/.115; vec2 fw=max(fwidth(q),vec2(1e-4)); vec2 f=abs(fract(q)-.5); vec2 l=1.-smoothstep(.035-fw*.6,.035+fw*.6,.5-f); vec2 cov=vec2(.07); l=mix(l,cov,smoothstep(.35,.9,fw)); float a=max(l.x,l.y)*.85; if(a<.01) discard; float d=length(cameraPosition-w); o=vec4(haze(vec3(.62,.66,.70)*uCalm,d)*uExpo,a); }` });
    const net = new THREE.Mesh(g, m); net.renderOrder = 5; G.add(net); root.add(G); W.nets.push({ sx, mat: m, group: G });
  }

  // ---------------------------------------------------------------- stands
  // rounded-rectangle ring at distance d from the pitch border
  const ring = (d, step) => { const hx = 52.5, hy = 34, r = 6 + d, pts = [], cx = hx - 6, cy = hy - 6; const arc = r * Math.PI / 2, seg = [[2 * cx, 0], [arc, 1], [2 * cy, 0], [arc, 1], [2 * cx, 0], [arc, 1], [2 * cy, 0], [arc, 1]]; const per = seg.reduce((a, s) => a + s[0], 0), n = Math.max(8, Math.round(per / step)); for (let i = 0; i < n; i++) { let s = i / n * per, k = 0; while (s > seg[k][0]) { s -= seg[k][0]; k++; } let x, z, nx, nz; const f = [[-cx, cy + r, 1, 0, 0, 1], [cx + r, cy, 0, -1, 1, 0], [cx, -cy - r, -1, 0, 0, -1], [-cx - r, -cy, 0, 1, -1, 0]]; const q = k >> 1; if (!(k & 1)) { const [x0, z0, dx, dz, a, b] = f[q]; x = x0 + dx * s; z = z0 + dz * s; nx = a; nz = b; } else { const a0 = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][q], a = a0 - s / r, c = [[cx, cy], [cx, -cy], [-cx, -cy], [-cx, cy]][q]; nx = Math.cos(a); nz = Math.sin(a); x = c[0] + nx * r; z = c[1] + nz * r; } pts.push([x, z, nx, nz]); } return pts; };
  const rows = []; let d = 9, h = 1.3; for (let r = 0; r < 26; r++) { rows.push([d, h, 0]); d += .82; h += .40; } d += 2.4; h += 3.2; for (let r = 0; r < 26; r++) { rows.push([d, h, 1]); d += .80; h += .56; }
  const roofD = d + 3, roofH = h + 5; W.roof = { d: roofD, h: roofH };
  { // concrete steps as smooth strips
    const strip = (prof, col) => { const P = [], C = [], I = []; const A = prof.map(([dd]) => ring(dd, 4)); const n = 128; const smp = (a, t) => { const x = t * a.length, i = Math.floor(x) % a.length, j = (i + 1) % a.length, f = x - Math.floor(x); return [a[i][0] * (1 - f) + a[j][0] * f, a[i][1] * (1 - f) + a[j][1] * f]; }; prof.forEach(([, hh, br], k) => { for (let i = 0; i <= n; i++) { const p = smp(A[k], i / n); P.push(p[0], hh, p[1]); C.push(col[0] * br, col[1] * br, col[2] * br); } }); for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * (n + 1) + i; I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const m = mat({ side: THREE.DoubleSide, vertexShader: `in vec3 color; out vec3 c; out vec3 w; void main(){ c=color; w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: `precision highp float; in vec3 c; in vec3 w; layout(location=0) out vec4 o; uniform float uExpo,uCalm; uniform sampler2D uNoise; ${HAZE_GLSL} void main(){ float n=.8+.4*texture(uNoise,w.xz*.05+w.y*.1).r; o=vec4(haze(c*n*uCalm,length(cameraPosition-w))*uExpo,1.); }` }); const M = new THREE.Mesh(g, m); M.frustumCulled = false; root.add(M); return M; };
    const lo = rows.filter(r => !r[2]), up = rows.filter(r => r[2]); const l0 = lo[0], l1 = lo[25], u0 = up[0], u1 = up[25];
    strip([[l0[0] - .6, 0, .5], [l0[0] - .5, l0[1], .6], [l1[0] + .8, l1[1] + .3, .45], [l1[0] + 1.0, u0[1] - .4, .25], [u0[0] - .9, u0[1] - .2, 1.1], [u0[0] - .8, u0[1] + .7, 1.4], [u0[0] - .5, u0[1], .6], [u1[0] + .8, u1[1] + .4, .4], [u1[0] + 1, roofH, .16]], [.030, .036, .055]);
    strip([[u0[0] - 6, roofH + 2.2, .30], [u0[0] - 6, roofH + 1.2, 1.2], [roofD, roofH, .22]], [.05, .06, .09]);
  }
  // people: instanced cards, grouped into sectors so that hidden ones are culled
  {
    const secs = 28, buckets = Array.from({ length: secs }, () => []); const home = opt.home || ['#1c3fa8', '#24459f', '#e9edf6'], away = opt.away || ['#b3202a', '#d8a12a', '#e9edf6'], neutral = ['#20242e', '#3a3f4b', '#c9ccd4', '#5b2f2f', '#2f4a3a', '#8a8f9c', '#6b5a44'];
    rows.forEach(([dd, hh], ri) => { const pts = ring(dd, .56); pts.forEach(([x, z, nx, nz], i) => { const an = Math.atan2(z, x), sec = Math.floor((an + Math.PI) / (2 * Math.PI) * secs) % secs; const aisle = Math.floor((an + Math.PI) * 14.5) !== Math.floor((an + Math.PI + .006) * 14.5); if (aisle || R() > .93) return; const fan = Math.abs(x) > 30 ? (x < 0 ? home : away) : (R() < .30 ? (R() < .5 ? home : away) : neutral); const c = new THREE.Color(fan[Math.floor(R() * fan.length)]); const j = .75 + R() * .5; buckets[sec].push(x + (R() - .5) * .16, hh + .02, z + (R() - .5) * .16, Math.atan2(-nx, -nz), c.r * j, c.g * j, c.b * j, R(), x < 0 ? 0 : 1); }); });
    const base = new THREE.PlaneGeometry(.74, 1.18); base.translate(0, .56, 0); W.crowdU = { uCheer: { value: new THREE.Vector2(.15, .15) } }; let total = 0;
    const m = mat({ side: THREE.DoubleSide, uniforms: W.crowdU,
      vertexShader: /* glsl */`in vec4 aP; in vec4 aC; in float aS; out vec2 u; out vec3 c; out float rn; out float ch; out vec3 w; uniform float uTime; uniform vec2 uCheer; void main(){ u=uv; c=aC.rgb; rn=aC.a; float k=aS<.5?uCheer.x:uCheer.y; ch=smoothstep(rn-.12,rn+.12,k*1.15); float ca=cos(aP.w),sa=sin(aP.w); vec3 p=position; p.y+=ch*.20*abs(sin(uTime*(5.+2.*rn)+rn*40.))+.02*sin(uTime*1.3+rn*30.); p.x+=.03*sin(uTime*(1.+rn)+rn*50.); p.y*=1.+ch*.12; vec3 q=vec3(p.x*ca,p.y,-p.x*sa)+aP.xyz; w=q; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
      fragmentShader: /* glsl */`precision highp float; in vec2 u; in vec3 c; in float rn; in float ch; in vec3 w; layout(location=0) out vec4 o; uniform float uExpo,uCalm,uTime; ${HAZE_GLSL}
        float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,r=b-a; return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.)); }
        void main(){ vec2 p=vec2((u.x-.5)*.74,u.y*1.18); float hd=length((p-vec2(0.,.80))*vec2(1.12,1.))-.105; vec2 q=abs(p-vec2(0.,.34))-vec2(.155,.28); float bd=length(max(q,0.))+min(max(q.x,q.y),0.)-.05; float up=ch; float ar=min(seg(p,vec2(-.18,.56),mix(vec2(-.24,.22),vec2(-.27,1.04),up)),seg(p,vec2(.18,.56),mix(vec2(.24,.22),vec2(.27,1.04),up)))-.045;
          float d=min(min(hd,bd),ar); if(d>.0) discard; vec3 skin=mix(vec3(.60,.42,.30),vec3(.36,.22,.14),step(.72,fract(rn*7.3))); vec3 hair=vec3(.03,.025,.02); vec3 a=c; if(hd<=min(bd,ar)) a=p.y>.815+.03*sin(rn*50.)?hair:skin; else if(ar<bd&&ch>.4&&p.y>.86) a=skin;
          float l=.09+.11*u.y+.07*smoothstep(-.02,-.09,d); l*=.8+.4*fract(rn*13.); vec3 col=a*l; float ph=step(.988,fract(rn*91.7+floor(uTime*.35+rn*9.)*.137)); vec2 pp=p-vec2(.06,.55); col+=ph*vec3(1.1,1.25,1.6)*smoothstep(.055,.02,max(abs(pp.x)*1.6,abs(pp.y)));
          o=vec4(haze(col*uCalm,length(cameraPosition-w))*uExpo,1.); }` });
    for (const b of buckets) { const n = b.length / 9; if (!n) continue; total += n; const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); const P = new Float32Array(n * 4), C = new Float32Array(n * 4), S_ = new Float32Array(n); const box = new THREE.Box3(); for (let i = 0; i < n; i++) { const o = i * 9; P.set([b[o], b[o + 1], b[o + 2], b[o + 3]], i * 4); C.set([b[o + 4], b[o + 5], b[o + 6], b[o + 7]], i * 4); S_[i] = b[o + 8]; box.expandByPoint(V3(b[o], b[o + 1], b[o + 2])); } g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(S_, 1)); g.instanceCount = n; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 2; root.add(new THREE.Mesh(g, m)); }
    W.people = total;
  }

  // ---------------------------------------------------------------- LED boards
  {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 64; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 2048, 0); const A = opt.led || ['#07142e', '#0b2450']; gr.addColorStop(0, A[0]); gr.addColorStop(.5, A[1]); gr.addColorStop(1, A[0]); g.fillStyle = gr; g.fillRect(0, 0, 2048, 64); g.fillStyle = opt.ledText || '#bfe6ff'; g.font = '42px "Zen Kaku Gothic New", sans-serif'; g.textBaseline = 'middle'; const T = opt.ledWords || ['ゴールの裏側', 'BEHIND THE GOAL']; let x = 40; for (let k = 0; k < 4; k++) { g.fillText(T[k % T.length], x, 35); x += 512; g.fillRect(x - 70, 29, 12, 6); }
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    const m = mat({ side: THREE.DoubleSide, uniforms: { uT: { value: t }, uLed: { value: 1 } }, vertexShader: `out vec2 u; out vec3 w; void main(){ u=uv; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`, fragmentShader: `precision highp float; in vec2 u; in vec3 w; layout(location=0) out vec4 o; uniform sampler2D uT; uniform float uTime,uExpo,uCalm,uLed; ${HAZE_GLSL} void main(){ if(!gl_FrontFacing){ o=vec4(vec3(.01),1.); return; } vec3 c=texture(uT,u).rgb; vec2 f=abs(fract(u*vec2(2048.,64.)*.5)-.5); c*=1.05; o=vec4(haze(c*uLed*mix(uCalm,1.,.3),length(cameraPosition-w))*uExpo,1.); }` });
    W.led = m; const H = .92, add = (x, z, ry, len) => { const p = new THREE.PlaneGeometry(len, H); const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 32); const M = new THREE.Mesh(p, m); M.position.set(x, H / 2 + .02, z); M.rotation.y = ry; root.add(M); };
    add(0, -39.2, 0, 112); add(0, 39.2, Math.PI, 112); for (const s of [-1, 1]) { add(s * 57.8, -20.4, -s * Math.PI / 2, 32); add(s * 57.8, 20.4, -s * Math.PI / 2, 32); add(s * 57.8, 0, -s * Math.PI / 2, 8); }
  }

  // ---------------------------------------------------------------- floodlights: lamp rows under the roof edge, soft beams, sky
  {
    const lamps = [], dd = rows[26][0] - 5.4, H = roofH + .9; const rg = ring(dd, 1.55); rg.forEach(([x, z, nx, nz]) => { const an = Math.atan2(Math.abs(z), Math.abs(x)); const onLong = Math.abs(z) > Math.abs(34 + dd) - .5; if ((onLong && Math.floor((Math.abs(x) + 3) / 11) % 2 === 0) || (an > .42 && an < .72)) lamps.push([x, H, z, nx, nz]); });
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1.15, .8); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); const P = new Float32Array(lamps.length * 2 * 4); let i = 0; for (const [x, y, z, nx, nz] of lamps) for (let k = 0; k < 2; k++) P.set([x, y + k * 1.0, z, Math.atan2(-nx, -nz)], i++ * 4); g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.instanceCount = i;
    const lm = mat({ side: THREE.DoubleSide, uniforms: { uLamp: { value: 1 } }, vertexShader: `in vec4 aP; out vec2 u; out vec3 w; void main(){ u=uv; float c=cos(aP.w),s=sin(aP.w); vec3 p=vec3(position.x*c,position.y,-position.x*s)+aP.xyz; w=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: `precision highp float; in vec2 u; in vec3 w; layout(location=0) out vec4 o; uniform float uExpo,uLamp,uCalm; void main(){ vec2 q=abs(u-.5)*2.; float a=smoothstep(1.,.75,max(q.x,q.y)); vec3 V=normalize(cameraPosition-w); o=vec4(vec3(1.,.97,.90)*(.4+9.*a)*uLamp*mix(uCalm,1.,.5)*uExpo,1.); }` });
    const M = new THREE.Mesh(g, lm); M.frustumCulled = false; root.add(M); W.lampMat = lm;
    // beams
    const cols = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 2; k++) cols.push([sx * (16 + k * 26), sz * (34 + dd - .5), sx * (4 + k * 15), sz * 6]); const bp = [], bu = [], bi = []; cols.forEach(([x, z, tx, tz]) => { const o = bp.length / 3; const a = V3(x, H, z), t = V3(tx, 0, tz), n = V3(1, 0, 0); for (const [pt, w] of [[a, 3.5], [t, 15]]) for (const s of [-1, 1]) { const p = pt.clone().addScaledVector(n, s * w); bp.push(p.x, p.y, p.z); bu.push(s, pt === a ? 0 : 1); } bi.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }); const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2)); bg.setIndex(bi);
    const bm = mat({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uBeam: { value: .05 } }, vertexShader: `out vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: `precision highp float; in vec2 u; layout(location=0) out vec4 o; uniform float uBeam,uExpo,uCalm; void main(){ float a=pow(max(0.,1.-u.x*u.x),2.)*pow(1.-u.y,1.6)*smoothstep(0.,.04,u.y+.02); o=vec4(vec3(.75,.85,1.)*a*uBeam*uCalm*uExpo,1.); }` });
    const B = new THREE.Mesh(bg, bm); B.frustumCulled = false; B.renderOrder = 8; root.add(B); W.beam = bm;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), mat({ side: THREE.BackSide, depthWrite: false, vertexShader: `out vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }`, fragmentShader: `precision highp float; in vec3 d; layout(location=0) out vec4 o; uniform float uExpo,uCalm; void main(){ float h=normalize(d).y; o=vec4(mix(vec3(.030,.044,.085),vec3(.004,.007,.020),smoothstep(0.,.6,h))*uCalm*uExpo,1.); }` })); sky.frustumCulled = false; sky.renderOrder = -20; root.add(sky);
  }
  return W;
}

// ------------------------------------------------------------------ ball
export function buildBall(shared) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...shared, uGlowB: { value: 0 }, uGlowC: { value: new THREE.Color('#fff') } },
    vertexShader: `out vec3 n; out vec3 l; out vec3 w; void main(){ l=normalize(position); n=mat3(modelMatrix)*normal; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: /* glsl */`precision highp float; in vec3 n; in vec3 l; in vec3 w; layout(location=0) out vec4 o; uniform vec3 uL[4]; uniform vec3 uLC[4]; uniform vec3 uSky; uniform float uExpo,uGlowB; uniform vec3 uGlowC;
      void main(){ const float a=.525731,b=.850651; vec3 v[12]=vec3[12](vec3(-a,b,0),vec3(a,b,0),vec3(-a,-b,0),vec3(a,-b,0),vec3(0,-a,b),vec3(0,a,b),vec3(0,-a,-b),vec3(0,a,-b),vec3(b,0,-a),vec3(b,0,a),vec3(-b,0,-a),vec3(-b,0,a)); float m1=-1.,m2=-1.; vec3 p=normalize(l); for(int i=0;i<12;i++){ float d=dot(p,v[i]); if(d>m1){ m2=m1; m1=d; } else if(d>m2) m2=d; }
        float pent=smoothstep(.925,.935,m1); float seam=smoothstep(.010,.004,abs(m1-m2))*(1.-pent); vec3 alb=mix(vec3(.80),vec3(.035,.04,.06),pent); alb=mix(alb,vec3(.28),seam*.7); vec3 N=normalize(n),V=normalize(cameraPosition-w); vec3 e=uSky*1.3; vec3 sp=vec3(0.); for(int i=0;i<4;i++){ e+=uLC[i]*max(dot(N,uL[i])*.8+.2,0.); sp+=uLC[i]*pow(max(dot(N,normalize(uL[i]+V)),0.),40.)*.25; } float fr=pow(1.-max(dot(N,V),0.),3.); o=vec4((alb*e+sp+uGlowC*uGlowB*(.25+fr))*uExpo,1.); }` });
  const g = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(.11, 128, 80), m); g.add(s); g.ball = s; g.mat = m; return g;
}
