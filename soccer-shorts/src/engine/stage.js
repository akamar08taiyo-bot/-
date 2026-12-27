// Renderer: shadow passes -> HDR scene -> bloom / depth of field -> grade.  One call per video frame.
import * as THREE from 'three';
import { GROUND_VERT_I, GROUND_FRAG, NJ } from './figure.js';
import { buildWorld, buildBall, sharedUniforms } from './world.js';

const FS = 'out vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS, fragmentShader: `precision highp float; in vec2 u; layout(location=0) out vec4 o;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, ...extra });

export class Stage {
  constructor(canvas, W, H, opt = {}) {
    this.W = W; this.H = H; this.opt = opt; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); r.setPixelRatio(1); r.setSize(W, H, false); r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
    this.S = sharedUniforms(); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.world = buildWorld(this.S, opt.world); this.world.bake(r); this.scene.add(this.world.root); this.ball = buildBall(this.S); this.scene.add(this.ball);
    this.fx = new THREE.Group(); this.scene.add(this.fx); this.figs = []; const rt = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, ...o }); this.mk = rt;
    this.hdr = rt(W, H, { depthBuffer: true, samples: opt.samples ?? 4 }); this.hdr.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    this.acc = rt(W, H, { type: THREE.FloatType }); this.half = rt(W >> 1, H >> 1); this.dofA = rt(W >> 1, H >> 1); this.dofB = rt(W >> 1, H >> 1); this.b = []; for (let k = 0, w = W >> 2, h = H >> 2; k < 5; k++) { this.b.push([rt(w, h), rt(w, h)]); w = Math.max(4, w >> 1); h = Math.max(4, h >> 1); }
    this.sm = rt(2048, 2048, { depthBuffer: true, type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.gs = rt(2048, 2048, { type: THREE.UnsignedByteType }); this.gsb = rt(2048, 2048, { type: THREE.UnsignedByteType });
    this.S.uShadow.value = this.sm.texture; this.S.uGS.value = this.gs.texture; this.smScene = new THREE.Scene(); this.gsScene = new THREE.Scene(); this.lightCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 160); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.q); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.gsDirs = { value: this.S.uL.value };
    this.ballShadow = this.makeBallShadow();
    const T = (v) => ({ value: v });
    this.mBright = quad('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; vec3 s=min(texture(t,u+d*px).rgb,vec3(24.)); c+=s; } c*=.25; float l=max(c.r,max(c.g,c.b)); o=vec4(c*smoothstep(.75,1.9,l),1.); }', { t: T(null), px: T(new THREE.Vector2()) });
    this.mDown = quad('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture(t,u).rgb*.25; for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; c+=texture(t,u+d*px).rgb*.1875; } o=vec4(c,1.); }', { t: T(null), px: T(new THREE.Vector2()) });
    this.mUp = quad('uniform sampler2D t, a; uniform vec2 px; uniform float k; void main(){ vec3 c=texture(t,u).rgb*.25; for(int i=0;i<8;i++){ float an=float(i)*.7854; c+=texture(t,u+vec2(cos(an),sin(an))*px*1.4).rgb*.09375; } o=vec4(c*k+texture(a,u).rgb,1.); }', { t: T(null), a: T(null), px: T(new THREE.Vector2()), k: T(.8) });
    const lin = 'uniform sampler2D tD; uniform vec2 nf; float lz(vec2 p){ float z=texture(tD,p).r*2.-1.; return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); }';
    this.mCoc = quad(`uniform sampler2D t; ${lin} uniform vec3 dof; uniform vec2 px; void main(){ vec3 c=vec3(0.); float m=0.; for(int i=0;i<4;i++){ vec2 p=u+(vec2(i&1,i>>1)*2.-1.)*px*.5; float z=lz(p); float k=clamp(dof.y*(1./dof.x-1./z)*dof.x,-1.,1.); c+=min(texture(t,p).rgb,vec3(12.)); m+=k; } o=vec4(c*.25,m*.25); }`, { t: T(null), tD: T(null), nf: T(new THREE.Vector2()), dof: T(new THREE.Vector3()), px: T(new THREE.Vector2()) });
    this.mDof = quad(`uniform sampler2D t; uniform vec2 px; uniform float R; void main(){ vec4 c=texture(t,u); vec3 s=c.rgb; float w=1.; float cr=abs(c.a)*R; for(int i=0;i<36;i++){ float r=sqrt((float(i)+.5)/36.)*R; float a=float(i)*2.399963; vec4 q=texture(t,u+vec2(cos(a),sin(a))*r*px); float qr=abs(q.a)*R; float k=q.a>c.a?min(qr,cr*2.):qr; float g=smoothstep(r-1.5,r+.5,k); s+=mix(s/w,q.rgb,g); w+=1.; } o=vec4(s/w,c.a); }`, { t: T(null), px: T(new THREE.Vector2()), R: T(9) });
    this.mAdd = quad('uniform sampler2D t; uniform float k; void main(){ o=vec4(texture(t,u).rgb*k,1.); }', { t: T(null), k: T(1) }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.mFinal = quad(/* glsl */`uniform sampler2D t, tb, td; uniform float uBloom, uT, uDofOn, uVig, uGrain, uFade, uCA, uSat, uGain; uniform vec3 uTint; uniform vec2 px;
      vec3 aces(vec3 x){ const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=A*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(B*x,0.,1.); }
      float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 src(vec2 p){ vec3 c=texture(t,p).rgb; if(uDofOn>.5){ vec4 d=texture(td,p); c=mix(c,d.rgb,smoothstep(.06,.30,abs(d.a))); } return c; }
      void main(){ vec2 q=u-.5; vec3 c; if(uCA>0.){ vec2 k=q*uCA*dot(q,q); c=vec3(src(u+k).r,src(u).g,src(u-k).b); } else c=src(u); c+=texture(tb,u).rgb*uBloom; float v=1.-uVig*smoothstep(.25,.95,length(q*vec2(.92,.78))*1.35); c*=v; c=aces(c*uGain*uTint); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uSat); c=mix(c,c*c*(3.-2.*c),.22); c=pow(max(c,0.),vec3(1./2.2)); c+=(h12(gl_FragCoord.xy+fract(uT)*517.)-.5)*uGrain; o=vec4(c*uFade,1.); }`,
      { t: T(null), tb: T(null), td: T(null), uBloom: T(.10), uT: T(0), uDofOn: T(0), uVig: T(.42), uGrain: T(.028), uFade: T(1), uCA: T(0), uSat: T(1.06), uGain: T(1.9), uTint: T(new THREE.Color(1, 1, 1)), px: T(new THREE.Vector2(1 / W, 1 / H)) });
  }
  addFigure(f) {
    this.figs.push(f); this.scene.add(f.mesh); const s = new THREE.Mesh(f.fig.geos[2] || f.fig.geos[0], f.depthMat); s.frustumCulled = false; this.smScene.add(s); f.sm = s;
    const src = f.fig.geos[3] || f.fig.geos[0]; const g = new THREE.InstancedBufferGeometry(); for (const a in src.attributes) g.setAttribute(a, src.attributes[a]); g.setIndex(src.index); g.instanceCount = 4;
    f.gm = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: GROUND_VERT_I, fragmentShader: GROUND_FRAG, uniforms: { uBones: f.boneU, uDirs: this.gsDirs, uArea: this.S.uArea }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor })); f.gm.frustumCulled = false; this.gsScene.add(f.gm); f.shadow = true; return f;
  }
  makeBallShadow() {
    const g = new THREE.InstancedBufferGeometry(), c = new THREE.CircleGeometry(1, 20); g.index = c.index; g.setAttribute('position', c.attributes.position); g.instanceCount = 4;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uDirs: this.gsDirs, uArea: this.S.uArea, uB: { value: new THREE.Vector4(0, .11, 0, .11) } }, vertexShader: 'uniform vec3 uDirs[4]; uniform vec4 uArea, uB; flat out vec4 vC; out vec2 q; void main(){ vec3 d=uDirs[gl_InstanceID]; vec2 g=uB.xz-d.xz/d.y*uB.y; vec2 ax=normalize(d.xz); q=position.xy; g+=ax*position.x*uB.w/d.y+vec2(-ax.y,ax.x)*position.y*uB.w; vC=vec4(gl_InstanceID==0,gl_InstanceID==1,gl_InstanceID==2,gl_InstanceID==3); gl_Position=vec4((g-uArea.xy)/uArea.zw,0.,1.); }', fragmentShader: 'precision highp float; flat in vec4 vC; in vec2 q; layout(location=0) out vec4 o; void main(){ o=vC*smoothstep(1.,.75,length(q))*.95; }', depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
    const M = new THREE.Mesh(g, m); M.frustumCulled = false; this.gsScene.add(M); return m;
  }
  pass(mat, target, rect) { const r = this.r; this.q.material = mat; r.setRenderTarget(target); if (rect) r.setViewport(...rect); r.render(this.qs, this.qc); }
  shadows(focus, half) {
    const r = this.r, S = this.S; S.uArea.value.set(focus.x, focus.z, half, half); const B = this.ball.position; this.ballShadow.uniforms.uB.value.set(B.x, B.y, B.z, .11);
    for (const f of this.figs) { const v = f.mesh.visible && f.shadow !== false; f.gm.visible = v; f.sm.visible = v && f.near !== false; }
    r.setRenderTarget(this.gs); r.setClearColor(0, 0); r.clear(); r.render(this.gsScene, this.qc);
    const L = S.uL.value[0], c = this.lightCam, R = this.keyR || 14; c.left = c.bottom = -R; c.right = c.top = R; c.position.copy(focus).addScaledVector(L, 70); c.lookAt(focus); c.near = 20; c.far = 120; c.updateProjectionMatrix(); c.updateMatrixWorld(); S.uShadowM.value.copy(c.projectionMatrix).multiply(c.matrixWorldInverse); r.setRenderTarget(this.sm); r.setClearColor(0xffffff, 1); r.clear(); r.render(this.smScene, c);
  }
  lods(cam, h) { const t = Math.tan(cam.fov * Math.PI / 360), b = this.lodBias || 1; for (const f of this.figs) { if (!f.mesh.visible) continue; const d = f.rig.P[0].distanceTo(cam.position); const px = 1.8 * h / (2 * Math.max(.3, d) * t) * b; f.lod(px > 620 ? 0 : px > 210 ? 1 : px > 78 ? 2 : 3); } }
  // views: [{cam, rect:[x,y,w,h] in pixels from the bottom left}]
  scenePass(views) { const r = this.r; r.setRenderTarget(this.hdr); r.setClearColor(0x000000, 1); r.setScissorTest(false); r.setViewport(0, 0, this.W, this.H); r.clear(); for (const v of views) { const q = v.rect || [0, 0, this.W, this.H]; this.lods(v.cam, q[3]); if (v.before) v.before(); this.hdr.viewport.set(...q); this.hdr.scissor.set(...q); this.hdr.scissorTest = true; r.setRenderTarget(this.hdr); r.render(this.scene, v.cam); if (v.after) v.after(); } this.hdr.viewport.set(0, 0, this.W, this.H); this.hdr.scissor.set(0, 0, this.W, this.H); this.hdr.scissorTest = false; }
  begin() { this.r.setRenderTarget(this.acc); this.r.setClearColor(0, 0); this.r.clear(); this.n = 0; }
  accumulate(w) { this.mAdd.uniforms.t.value = this.hdr.texture; this.mAdd.uniforms.k.value = w; this.pass(this.mAdd, this.acc); }
  finish(o = {}) {
    const r = this.r, src = o.src || this.hdr.texture, B = this.b; const px = (w, h) => new THREE.Vector2(1 / w, 1 / h); let tex = src;
    if (o.dof) { const m = this.mCoc.uniforms; m.t.value = src; m.tD.value = this.hdr.depthTexture; m.nf.value.set(o.cam.near, o.cam.far); m.dof.value.set(o.dof[0], o.dof[1], 0); m.px.value.set(1 / this.W, 1 / this.H); this.pass(this.mCoc, this.dofA); const d = this.mDof.uniforms; d.t.value = this.dofA.texture; d.px.value.set(2 / this.W, 2 / this.H); d.R.value = o.dof[2] || 9; this.pass(this.mDof, this.dofB); }
    this.mBright.uniforms.t.value = src; this.mBright.uniforms.px.value = px(this.W, this.H); this.pass(this.mBright, B[0][0]); for (let k = 1; k < B.length; k++) { this.mDown.uniforms.t.value = B[k - 1][0].texture; this.mDown.uniforms.px.value = px(B[k - 1][0].width, B[k - 1][0].height); this.pass(this.mDown, B[k][0]); }
    let last = B[B.length - 1][0]; for (let k = B.length - 2; k >= 0; k--) { const m = this.mUp.uniforms; m.t.value = last.texture; m.a.value = B[k][0].texture; m.px.value = px(last.width, last.height); m.k.value = .85; this.pass(this.mUp, B[k][1]); last = B[k][1]; }
    const f = this.mFinal.uniforms; f.t.value = tex; f.tb.value = last.texture; f.td.value = this.dofB.texture; f.uDofOn.value = o.dof ? 1 : 0; f.uT.value = o.t || 0; f.uBloom.value = o.bloom ?? .11; f.uVig.value = o.vig ?? .42; f.uGrain.value = o.grain ?? .026; f.uFade.value = o.fade ?? 1; f.uCA.value = o.ca ?? 0; f.uSat.value = o.sat ?? 1.06; f.uGain.value = 1.45 * (o.gain ?? 1); f.uTint.value.set(o.tint || '#ffffff'); r.setRenderTarget(null); r.setViewport(0, 0, this.W, this.H); this.pass(this.mFinal, null);
  }
}
