// Player figures: one skinned mesh per player, body + kit in a single draw call.
import * as THREE from 'three';

export const NJ = 23;
const cache = new Map();

// The shirt hangs in one piece: around its centre line the pull of the thighs is the average at that height,
// the same on both sides - otherwise the hem tears open behind whenever the legs stride.
function joinHem(meta, n, pos, si, sw, part) {
  const J = k => meta.joints.indexOf(k), NJ_ = meta.joints.length, mirror = meta.joints.map((k, i) => (k.startsWith('Left') ? J('Right' + k.slice(4)) : k.startsWith('Right') ? J('Left' + k.slice(5)) : i));
  const hip = meta.rest.Hips, bin = .01, B = 80, y0 = hip[1] - .45, acc = [0, 1].map(() => new Float32Array(B * NJ_)), at = i => [pos[i * 3 + 2] < hip[2] ? 0 : 1, (pos[i * 3 + 1] - y0) / bin];
  for (let i = 0; i < n; i++) if (part[i] === 1 && Math.abs(pos[i * 3]) < .06) { const [f, u] = at(i); for (let q = Math.max(0, Math.ceil(u - 2.5)); q <= Math.min(B - 1, u + 2.5); q++) for (let k = 0; k < 4; k++) { const j = si[i * 4 + k], w = sw[i * 4 + k] * (3 - Math.abs(q - u)); acc[f][q * NJ_ + j] += w; acc[f][q * NJ_ + mirror[j]] += w; } }
  for (let i = 0; i < n; i++) {
    if (part[i] !== 1) continue; const x = Math.min(1, Math.max(0, (Math.abs(pos[i * 3]) - .03) / .09)), [f, u] = at(i), q = Math.round(u), s = (1 - x * x * (3 - 2 * x)) * Math.min(1, Math.max(0, (B - 8 - u) / 12)); if (s <= 0 || q < 0 || q >= B) continue;
    const c = Math.floor(Math.min(B - 1.001, Math.max(0, u))), v = u - c, m = new Float32Array(NJ_); let t = 0; for (let j = 0; j < NJ_; j++) { m[j] = acc[f][c * NJ_ + j] * (1 - v) + acc[f][(c + 1) * NJ_ + j] * v; t += m[j]; } if (t <= 0) continue;
    let o = 0; for (let k = 0; k < 4; k++) o += sw[i * 4 + k]; for (let j = 0; j < NJ_; j++) m[j] *= s / t; for (let k = 0; k < 4; k++) m[si[i * 4 + k]] += sw[i * 4 + k] / o * (1 - s);
    const e = [...m.keys()].sort((a, b) => m[b] - m[a]).slice(0, 4), g = e.reduce((z, j) => z + m[j], 0); for (let k = 0; k < 4; k++) { si[i * 4 + k] = e[k]; sw[i * 4 + k] = Math.round(m[e[k]] / g * 255); }
  }
}

export async function loadFigure(name, base = 'fig/') {
  if (cache.has(name)) return cache.get(name);
  const p = (async () => {
    const meta = await (await fetch(`${base}${name}.json`)).json();
    const buf = await (await fetch(`${base}${name}.bin`)).arrayBuffer();
    const n = meta.verts, t = meta.tris; let o = 0;
    const take = (C, len) => { const a = new C(buf, o, len); o += a.byteLength; return a; };
    const pos = take(Float32Array, n * 3), nor = take(Float32Array, n * 3), si = take(Uint8Array, n * 4), sw = take(Uint8Array, n * 4), part = take(Uint8Array, n);
    o += (4 - (n % 4)) % 4;
    const paint = take(Uint8Array, n * 4), ref = take(Float32Array, n * 3), cut = take(Float32Array, n * 3), idx = take(Uint32Array, t * 3);
    joinHem(meta, n, pos, si, sw, part);
    const attrs = {
      position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3),
      aJoint: new THREE.BufferAttribute(si, 4), aWeight: new THREE.BufferAttribute(sw, 4, true),
      aPart: new THREE.BufferAttribute(part, 1), aPaint: new THREE.BufferAttribute(paint, 4, true), aRef: new THREE.BufferAttribute(ref, 3), aCut: new THREE.BufferAttribute(cut, 3),
    };
    const lod = [idx];
    for (const k of meta.lods || []) lod.push(new Uint32Array(await (await fetch(`${base}${name}.lod${k}.bin`)).arrayBuffer()));
    const geos = lod.map(ix => {
      const g = new THREE.BufferGeometry(); for (const a in attrs) g.setAttribute(a, attrs[a]);
      g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g;
    });
    return { meta, geos, skel: makeSkeleton(meta) };
  })();
  cache.set(name, p); return p;
}

// ---------------------------------------------------------------- skeleton
// mocap T-pose directions (from the BVH offsets) are given to setTPose(); A[j] turns the rest bone onto it
let TDIR = null;
export function setTPose(dirs) { TDIR = dirs; }
const AIM = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftHand: 'LeftHandEnd', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase',
  RightArm: 'RightForeArm', RightForeArm: 'RightHand', RightHand: 'RightHandEnd', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase' };

function makeSkeleton(meta) {
  const J = meta.joints, V = k => new THREE.Vector3(...meta.rest[k]);
  const rest = J.map(V), par = meta.parent, A = J.map(() => new THREE.Quaternion());
  // two-axis alignment: bone direction -> T-pose direction, plus a second axis that fixes the twist (elbow hinge, palm)
  const frame = (d, s) => { const x = d.clone().normalize(), y = s.clone().addScaledVector(x, -s.dot(x)).normalize(), z = new THREE.Vector3().crossVectors(x, y); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
  J.forEach((n, i) => {
    if (!AIM[n] || !TDIR || !TDIR[n]) return;
    const d = V(AIM[n]).sub(rest[i]).normalize(), t = new THREE.Vector3(...TDIR[n]).normalize(); const S = n.startsWith('Left') ? 'Left' : 'Right', sg = S === 'Left' ? 1 : -1;
    if (/Arm$|Hand$/.test(n)) {
      let s, st; const upper = n === S + 'Arm';
      if (upper) { s = new THREE.Vector3().crossVectors(d, V(S + 'Hand').sub(V(S + 'ForeArm'))); st = new THREE.Vector3(0, -sg, 0); } else { s = V(S + 'Pinky').sub(V(S + 'Index')); st = new THREE.Vector3(0, 0, -1); }
      A[i].copy(frame(t, st)).multiply(frame(d, s).invert());
    } else A[i].setFromUnitVectors(d, t);
  });
  // toes follow the foot
  for (const s of ['Left', 'Right']) A[J.indexOf(s + 'ToeBase')].copy(A[J.indexOf(s + 'Foot')]);
  const off = J.map((n, i) => (par[i] < 0 ? rest[i].clone() : rest[i].clone().sub(rest[par[i]]).applyQuaternion(A[par[i]])));
  const legLen = off[J.indexOf('LeftLeg')].length() + off[J.indexOf('LeftFoot')].length();
  return { J, rest, par, A, off, legLen, hipY: rest[0].y, footY: rest[J.indexOf('LeftFoot')].y, toeY: rest[J.indexOf('LeftToeBase')].y };
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
export class Rig {
  constructor(skel) {
    this.s = skel; this.G = skel.J.map(() => new THREE.Quaternion()); this.P = skel.J.map(() => new THREE.Vector3());
    this.bones = new Float32Array(NJ * 12);
  }
  // pose: {q: Quaternion[NJ] local rotations (T-pose frame), root: Vector3 hips position (local), }, placed at world matrix (pos, yaw)
  // pitch / roll tip the whole body about the point it stands on
  solve(pose, pos, yaw, scale = 1, pitch = 0, roll = 0) {
    const { par, off } = this.s; const { G, P } = this; this.scale = scale;
    _q.setFromAxisAngle(_w.set(0, 1, 0), yaw); if (pitch) _q.multiply(_q2.setFromAxisAngle(_w.set(1, 0, 0), pitch)); if (roll) _q.multiply(_q2.setFromAxisAngle(_w.set(0, 0, 1), roll));
    for (let i = 0; i < NJ; i++) {
      const p = par[i];
      if (p < 0) { G[i].copy(_q).multiply(pose.q[i]); P[i].copy(pose.root).multiplyScalar(scale).applyQuaternion(_q).add(pos); } else {
        G[i].copy(G[p]).multiply(pose.q[i]); P[i].copy(off[i]).multiplyScalar(scale).applyQuaternion(G[p]).add(P[p]);
      }
    }
    return this;
  }
  bake(scale = 1) {
    const b = this.bones, { A, rest } = this.s;
    for (let i = 0; i < NJ; i++) {
      _q.copy(this.G[i]).multiply(A[i]); const { x, y, z, w } = _q, P = this.P[i], r = rest[i], o = i * 12;
      const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
      const m = [1 - 2 * (yy + zz), 2 * (xy - wz), 2 * (xz + wy), 2 * (xy + wz), 1 - 2 * (xx + zz), 2 * (yz - wx), 2 * (xz - wy), 2 * (yz + wx), 1 - 2 * (xx + yy)];
      for (let k = 0; k < 3; k++) {
        const a = m[k * 3] * scale, c = m[k * 3 + 1] * scale, d = m[k * 3 + 2] * scale; b[o + k * 4] = a; b[o + k * 4 + 1] = c; b[o + k * 4 + 2] = d;
        b[o + k * 4 + 3] = P.getComponent(k) - (a * r.x + c * r.y + d * r.z);
      }
    }
    return b;
  }
  joint(name) { return this.P[this.s.J.indexOf(name)]; }
  jointQ(name) { return this.G[this.s.J.indexOf(name)]; }
}

// ---------------------------------------------------------------- shaders
export const SKIN_VERT = /* glsl */`
in vec4 aJoint; in vec4 aWeight; in float aPart; in vec4 aPaint; in vec3 aRef; in vec3 aCut;
uniform vec4 uBones[${NJ * 3}];
void skin(out vec3 wp, out vec3 wn){
  vec4 r0=vec4(0.),r1=vec4(0.),r2=vec4(0.);
  float ws=1./max(dot(aWeight,vec4(1.)),1e-4); // stored as bytes: renormalise, or every rounding error moves the vertex by centimetres
  for(int k=0;k<4;k++){ float w=aWeight[k]*ws; if(w<=0.) continue; int j=int(aJoint[k]+.5)*3; r0+=w*uBones[j]; r1+=w*uBones[j+1]; r2+=w*uBones[j+2]; }
  vec4 p=vec4(position,1.); wp=vec3(dot(r0,p),dot(r1,p),dot(r2,p)); wn=normalize(vec3(dot(r0.xyz,normal),dot(r1.xyz,normal),dot(r2.xyz,normal)));
}`;

const VERT = /* glsl */`
${SKIN_VERT}
out vec3 vW; out vec3 vN; out vec3 vB; out vec3 vBN; out vec4 vPaint; out vec3 vCut; flat out float vPart;
uniform vec3 uWrist, uWristD; uniform float uGloveOn;
void main(){ vec3 wp,wn; skin(wp,wn);
  if(uGloveOn>.5&&aPart<.5){ vec3 q=vec3(abs(aRef.x),aRef.yz)-uWrist; if(length(q)<.28){ float d=dot(q,uWristD); wp+=wn*(.0065*smoothstep(-.060,-.048,d)+.0035*smoothstep(-.02,-.05,d)*step(-.058,d)); } } // a goalkeeper's glove: thicker than the hand, with a wide cuff
  vW=wp; vN=wn; vB=aRef; vBN=normal; vPaint=aPaint; vCut=aCut; vPart=aPart;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`;

export const LIGHT_GLSL = /* glsl */`
uniform vec3 uL[4]; uniform vec3 uLC[4]; uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uRim; uniform float uExpo;
uniform sampler2D uShadow; uniform mat4 uShadowM; uniform float uShadowOn;
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float shadowAt(vec3 w, vec3 n, vec2 fc){
  if(uShadowOn<.5) return 1.;
  vec4 s=uShadowM*vec4(w+n*.018,1.); vec3 c=s.xyz/s.w*.5+.5; if(c.x<.002||c.y<.002||c.x>.998||c.y>.998||c.z>1.) return 1.;
  float a=hash12(fc)*6.2832; float sh=0.; vec2 px=vec2(1./2048.);
  for(int i=0;i<6;i++){ float r=sqrt((float(i)+.5)/6.)*2.6; float th=a+float(i)*2.399963; vec2 o=vec2(cos(th),sin(th))*r*px; sh+=step(c.z-.0012,texture(uShadow,c.xy+o).r); }
  return sh/6.; }`;

const FRAG = /* glsl */`
precision highp float; precision highp int;
in vec3 vW; in vec3 vN; in vec3 vB; in vec3 vBN; in vec4 vPaint; in vec3 vCut; flat in float vPart;
layout(location=0) out vec4 outColor;
${LIGHT_GLSL}
uniform vec3 uSkin, uHairC, uShirt, uShirt2, uShorts, uSocks, uSocks2, uBoots, uNumC, uGlove; uniform float uBeard; uniform vec3 uWrist, uWristD; uniform float uGloveOn;
uniform sampler2D uNum; uniform sampler2D uNoise; uniform float uHem, uCollar, uKnee, uUnit; uniform vec3 uEye; uniform float uPattern;
uniform vec4 uHaze; uniform float uCalm; uniform vec4 uGhost; // rgb + amount (hologram look)
uniform float uDim; uniform float uHairLod; uniform vec3 uNumS; uniform vec3 uGlow; uniform float uAlpha; uniform float uTime; uniform vec4 uFlash;
// folds of the cloth as a height field (metres), in the coordinates of the resting body
float tx(vec2 p){ return texture(uNoise,p).r; }
float folds(vec3 b,int part){
  float g=clamp(b.x/.07,-1.,1.), ax=abs(b.x), a=atan(b.x,b.z+.02); // whole numbers of repeats around the body, so no seam shows
  if(part==1){
    float r=(b.y-uHem)/(uCollar-uHem); vec2 w=vec2(tx(b.xy*.9),tx(b.zy*.9+.4))-.5;
    vec2 p=vec2(a*.31831+(b.y-uHem-.42)*.58*g,b.y*.42)+w*.16; float h=tx(p)*.62+tx(p*vec2(2.,1.7)+.31)*.38; h=smoothstep(.22,.80,h);
    float k=exp(-pow((r-.24)/.17,2.)); h=mix(h,smoothstep(.25,.75,tx(vec2(a*.159155+b.y*.25*g,b.y*2.3)+w*.14)),.55*k); h*=mix(1.,.45,smoothstep(.55,.95,r));
    float s=smoothstep(.165,.225,ax); vec2 q=vec2(b.z*1.5+(ax*.66-b.y*.75)*.9,(ax*.66-b.y*.75)*1.5+b.z*.5)+w*.12; return .0135*mix(h,.75*smoothstep(.25,.78,tx(q)),s); }
  float a2=atan(ax-.12,b.z+.01); vec2 w=vec2(tx(b.xy*1.1+.2),tx(b.zy*1.1))-.5; vec2 p=vec2((a2*.159155+(b.y-uKnee)*.42)*(b.x<0.?-1.:1.),b.y*.55)+w*.15; return .0135*smoothstep(.22,.80,tx(p)*.65+tx(p*2.+.4)*.35);
}
vec3 bump(vec3 N,float h){ vec3 dx=dFdx(vW),dy=dFdy(vW),r1=cross(dy,N),r2=cross(N,dx); float d=dot(dx,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N-g); }
float n3(vec3 p){ return (texture(uNoise,p.xy).r+texture(uNoise,p.yz+.37).r+texture(uNoise,p.zx+.71).r)/3.; }
void main(){
  int part=int(vPart+.5); float hair=0., vHs=.5;
  if(part>=1&&part<=4){ if(min(vCut.x,min(vCut.y,vCut.z))<0.) discard; }
  if(part==5){ hair=vCut.y; vec3 hb=abs(normalize(vBN)); hb*=hb; hb/=hb.x+hb.y+hb.z; // strands: noise stretched along the way the hair lies
    float st=texture(uNoise,vec2(vB.z*5.,vB.x*21.+vB.z*2.)).r*hb.y+texture(uNoise,vec2(vB.y*5.,vB.z*21.)).r*hb.x+texture(uNoise,vec2(vB.y*5.,vB.x*21.)).r*hb.z; vHs=st;
    float edge=smoothstep(-.004,.012,vCut.x+(st-.5)*.03); if(uHairLod<.5){ if(hair<.01){ if(edge<.35) discard; } else if(st<.30+.30*hair||edge<.5) discard; } else if(edge<.5) discard; }
  vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW);
  bool back=!gl_FrontFacing; if(back) N=-N;
  vec3 alb; float rough=.9, spec=.02, sheen=0., sss=0.; vec3 b=vB;
  float ao=mix(1.,vPaint.a,.85);
  if(part==0){ // skin
    alb=uSkin; float m=n3(b*3.1); alb*=.93+.14*m;
    alb=mix(alb,uHairC*.8,clamp(vPaint.r*.92,0.,1.));
    if(b.z>uEye.z-.02){ vec2 e=vec2((abs(b.x)-uEye.x)/uUnit,(b.y-uEye.y)/uUnit); float ar=.205+.050*cos(clamp((e.x-.06)/.34,-1.5,1.5)*1.35),th=.058*(1.-.60*smoothstep(.0,.34,e.x)); // eyebrows: short strokes, thick inside, thin outside
      float br=smoothstep(th,th*.25,abs(e.y-ar))*smoothstep(-.31,-.17,e.x)*(1.-smoothstep(.20,.37,e.x)); br*=.55+.85*tx(vec2(abs(b.x)*52.+b.y*30.,b.y*9.)); alb=mix(alb,uHairC*.75+vec3(.010,.006,.004),clamp(br*1.05,0.,.84));
      float li=smoothstep(.030,.006,abs(e.y-.075-.02*cos(e.x*5.)))*(1.-smoothstep(.10,.17,abs(e.x))); alb*=1.-.45*li; } // the fold of the upper lid
    alb=mix(alb,alb*vec3(.86,.55,.52),vPaint.g*.75);
    alb=mix(alb,mix(alb,uHairC*.7+.02,.75),vPaint.b*uBeard*(.6+.6*n3(b*22.)));
    rough=.52; spec=.045; sss=1.; ao=mix(1.,vPaint.a,.62);
    if(uGloveOn>.5){ vec3 q=vec3(abs(b.x),b.yz)-uWrist; float d=dot(q,uWristD),g=length(q)<.28?smoothstep(-.058,-.056,d):0.; if(g>0.){ // glove: pale foam, a dark strap round the wrist, seams
      float st=smoothstep(-.036,-.034,d)*smoothstep(-.004,-.006,d),se=smoothstep(.0016,.0004,abs(d-.052))*.45; vec3 gc=uGlove*(.86+.20*n3(b*9.))*(1.-se); gc=mix(gc,uShirt2*.9+.01,st); alb=mix(alb,gc,g); rough=mix(rough,.8,g); spec=mix(spec,.015,g); sss*=1.-g; } }
  } else if(part==1){ // shirt
    alb=uShirt;
    if(uPattern>.5&&uPattern<1.5){ float s=smoothstep(.42,.58,fract(b.x*7.2+.25*sin(b.y*9.))); alb=mix(uShirt,uShirt2,s*.35); }
    else if(uPattern>4.5){ float s=smoothstep(.44,.52,abs(fract(b.x*6.4+.25)-.5)*2.); alb=mix(uShirt,uShirt2,s); } // 5 = broad upright stripes
    else if(uPattern>3.5){ float s=smoothstep(.055,.030,abs(fract(b.x*16.)-.5)); alb=mix(uShirt,uShirt2,s*.55); } // 4 = thin pinstripes
    else if(uPattern>2.5){ if(vBN.z>0.){ vec2 q=abs(vec2(b.x+.052,b.y-(uCollar-.165)))-vec2(.026,.030); float d=min(q.x,q.y); alb=mix(alb,vec3(.80),smoothstep(.0135,.0115,d)); alb=mix(alb,uShirt2,smoothstep(.001,-.001,d)); } } // 3 = a Nordic cross on the chest, edged in white
    else if(uPattern>1.5){ float s=smoothstep(.46,.54,fract(b.y*9.)); alb=mix(uShirt,uShirt2,s*.25); }
    // collar and cuffs
    alb=mix(alb,uShirt2,smoothstep(.0105,.0095,vCut.y)); alb=mix(alb,uShirt2,smoothstep(.0125,.0115,vCut.z)); if(back) alb=mix(alb,mix(uShirt2,uShirt,.2)*1.25,smoothstep(.05,.04,vCut.y)); // lining of the collar
    // numbers: large on the back, small on the chest
    vec3 bn=normalize(vBN);
    if(bn.z<-.12&&abs(b.x)<.2){ vec2 uv=vec2(.5-b.x/.40,(b.y-(uCollar-.52))/.40); if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){ float a=texture(uNum,vec2(uv.x,uv.y)).r; alb=mix(alb,uNumC*.80,a); } }
    bool pc=uPattern>2.5&&uPattern<3.5; float nx=pc?.072:0.; if(bn.z>.15&&abs(b.x-nx)<.10){ vec2 uv=vec2(.5+(b.x-nx)/(pc?.12:.17),(b.y-(uCollar-(pc?.345:.32)))/(pc?.12:.17)); if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){ float a=texture(uNum,uv).r; alb=mix(alb,uNumC*.80,a); } }
    sheen=.35;
  } else if(part==2){ alb=uShorts; sheen=.3;
    vec3 bn=normalize(vBN); if(bn.z>.1&&b.x>.03){ vec2 uv=vec2(.5+(b.x-.125)/.12,(b.y-(uKnee+.13))/.12); if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) alb=mix(alb,uNumS,texture(uNum,uv).r); }
  } else if(part==3){ alb=mix(uSocks,uSocks2,smoothstep(.010,.011,vCut.x)*smoothstep(.034,.033,vCut.x)); sheen=.2; }
  else if(part==4){ alb=uBoots; float so=smoothstep(.022,.014,b.y); alb=mix(alb,vec3(.85),so*.8); rough=.35; spec=.05; }
  else if(part==5){ alb=uHairC*(.40+.80*hair)*(.55+.9*vHs); rough=.5; spec=.035*hair*smoothstep(.45,.7,vHs); ao=.35+.65*hair; }
  else if(part==6){ alb=mix(vec3(.60,.58,.56),vec3(.060,.032,.018),vPaint.r); alb=mix(alb,vec3(.004),vPaint.g); rough=.10; spec=.03; ao=.70; }
  else { alb=uGlove; rough=.7; }
  // cloth folds: fade out where a fold gets smaller than a pixel
  if(part==1||part==2){ float px=length(fwidth(vW)),k=1.-smoothstep(.007,.024,px),h=folds(b,part); N=bump(N,h*k); ao*=mix(1.,.76+.34*h/.0135,k); float hm=min(vCut.x,vCut.z); alb*=1.-.22*smoothstep(.0016,.0,abs(hm-.012)); }
  if(back){ alb*=.62; ao*=.62; } // the inside of a sleeve is shaded cloth, not a black hole
  float sh=shadowAt(vW,normalize(vN),gl_FragCoord.xy);
  vec3 col=vec3(0.); float lit=0.;
  float w=sss>.5?.28:(part==1||part==2?.24:.16);
  for(int i=0;i<4;i++){
    float nl=dot(N,uL[i]); float d=clamp((nl+w)/(1.+w),0.,1.); d*=d>0.?1.:0.; float s=i==0?mix(.12,1.,sh):1.; lit+=dot(uLC[i],vec3(.333))*s*d;
    vec3 dif=vec3(d); if(sss>.5) dif=mix(vec3(d),vec3(d)+vec3(.10,.025,.012)*smoothstep(.0,.25,d)*smoothstep(.55,.2,d),1.);
    vec3 H=normalize(uL[i]+V); float nh=max(dot(N,H),0.); float a=rough*rough; float D=a*a/(3.1416*pow(nh*nh*(a*a-1.)+1.,2.)); float sp=min(D,8.)*spec*max(nl,0.);
    float fr=pow(1.-max(dot(H,V),0.),5.);
    col+=uLC[i]*s*(alb*dif+vec3(sp*(1.+4.*fr)));
  }
  float up=N.y*.5+.5; vec3 gr=sss>.5?vec3(1.2,1.,.86)*dot(uGround,vec3(.5,.9,.3)):uGround; col+=alb*mix(gr,uSky,up)*ao;
  // soft light from the camera's side: a face that looks down at the ball must not turn black
  col+=alb*vec3(.200,.176,.160)*(.3+.7*max(dot(N,V),0.))*(sss>.5?1.:.3)*mix(.6,1.,ao)*smoothstep(.62,.12,lit);
  float fz=pow(1.-max(dot(N,V),0.),3.); float upr=smoothstep(-.4,.6,N.y);
  col+=uRim*fz*upr*(.35+alb*1.5)*ao; col+=alb*sheen*fz*.35*(uSky*2.+uLC[0]*.25);
  col*=mix(.55,1.,ao);
  col*=uDim; col+=uGlow*(.035+1.25*fz);
  col=mix(col,uFlash.rgb,uFlash.a);
  float alpha=1.;
  if(uGhost.a>0.){ float line=.72+.28*sin(vW.y*150.-uTime*5.); vec3 gh=uGhost.rgb*(.16+1.7*pow(1.-max(dot(normalize(vN),V),0.),1.6))*line; col=mix(col,gh+uGhost.rgb*.05,uGhost.a); alpha=mix(1.,clamp(.22+.9*fz,0.,1.),uGhost.a); }
  col=mix(uHaze.rgb,col,exp(-length(cameraPosition-vW)*uHaze.w));
  outColor=vec4(col*uExpo,alpha*uAlpha);
}`;

const DEPTH_FRAG = `precision highp float; layout(location=0) out vec4 o; void main(){ o=vec4(gl_FragCoord.z,0.,0.,1.); }`;
const DEPTH_VERT = /* glsl */`${SKIN_VERT} uniform mat4 uVP; void main(){ vec3 a,b; skin(a,b); gl_Position=uVP*vec4(a,1.); }`;
export const GROUND_VERT_I = /* glsl */`${SKIN_VERT} uniform vec3 uDirs[4]; uniform vec4 uArea; flat out vec4 vC; out float vH; void main(){ vec3 a,b; skin(a,b); vec3 d=uDirs[gl_InstanceID]; vec2 g=a.xz-d.xz/d.y*max(a.y,0.); vH=a.y; vC=vec4(gl_InstanceID==0,gl_InstanceID==1,gl_InstanceID==2,gl_InstanceID==3); gl_Position=vec4((g-uArea.xy)/uArea.zw,0.,1.); }`;
export const GROUND_FRAG = `precision highp float; flat in vec4 vC; in float vH; layout(location=0) out vec4 o; void main(){ o=vC*mix(1.,.55,clamp(vH/2.,0.,1.)); }`;

export function numberTexture(num, font = '700 200px "Barlow Condensed"') {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff'; g.font = font.replace('200px', '250px'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), 128, 140);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

const C = (h) => new THREE.Color(h).convertSRGBToLinear ? new THREE.Color(h) : new THREE.Color(h);
export class Figure {
  constructor(fig, kit, shared) {
    this.fig = fig; this.rig = new Rig(fig.skel); this.kit = kit; this.scale = kit.scale || 1;
    const bones = []; for (let i = 0; i < NJ * 3; i++) bones.push(new THREE.Vector4());
    this.boneU = { value: bones };
    const c = (h) => ({ value: new THREE.Color(h) }), m = fig.meta;
    this.u = {
      ...shared, uBones: this.boneU, uSkin: c(kit.skin), uHairC: c(kit.hair), uShirt: c(kit.shirt), uShirt2: c(kit.shirt2 || kit.shirt), uShorts: c(kit.shorts), uSocks: c(kit.socks), uSocks2: c(kit.socks2 || kit.socks),
      uBoots: c(kit.boots || '#e8e8e8'), uNumC: c(kit.num || '#fff'), uNumS: c(kit.numS || kit.num || '#fff'), uHairLod: { value: 0 }, uGlove: c(kit.glove || '#eee'), uGloveOn: { value: kit.glove ? 1 : 0 }, uWrist: { value: new THREE.Vector3(...m.rest.LeftHand) }, uWristD: { value: new THREE.Vector3(...m.rest.LeftHand.map((v, i) => v - m.rest.LeftForeArm[i])).normalize() }, uBeard: { value: kit.beard || 0 }, uNum: { value: numberTexture(kit.no ?? '') },
      uHem: { value: m.meta.hem }, uCollar: { value: m.meta.collar }, uKnee: { value: m.rest.LeftLeg[1] }, uUnit: { value: m.unit }, uEye: { value: new THREE.Vector3(...m.meta.eye) }, uPattern: { value: kit.pattern || 0 },
      uGhost: { value: new THREE.Vector4(0, 0, 0, 0) }, uDim: { value: 1 }, uGlow: { value: new THREE.Color(0, 0, 0) }, uAlpha: { value: 1 }, uFlash: { value: new THREE.Vector4(0, 0, 0, 0) },
    };
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(fig.geos[0], this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.depthMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: DEPTH_VERT, fragmentShader: DEPTH_FRAG, uniforms: { uBones: this.boneU, uVP: shared.uShadowM }, side: THREE.DoubleSide });
  }
  setPose(pose, pos, yaw) {
    this.rig.solve(pose, pos, yaw, this.scale); this.sync();
  }
  sync() {
    const b = this.rig.bake(this.scale), v = this.boneU.value; for (let i = 0; i < v.length; i++) v[i].set(b[i * 4], b[i * 4 + 1], b[i * 4 + 2], b[i * 4 + 3]);
  }
  lod(k) { k = Math.min(k, this.fig.geos.length - 1); this.level = k; this.mesh.geometry = this.fig.geos[k]; this.u.uHairLod.value = k > 1 ? 1 : 0; }
}
