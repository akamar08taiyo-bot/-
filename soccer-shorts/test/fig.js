import * as THREE from 'three';
import { loadFigure, Figure } from '../src/engine/figure.js';
import { loadMocap, clips, Pose, sample } from '../src/engine/mocap.js';
const q = new URLSearchParams(location.search);
const W = +q.get('w') || 1400, H = +q.get('h') || 900;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); document.body.appendChild(r.domElement); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
const noise = (() => { const n = 256, d = new Uint8Array(n * n * 4); const g = []; let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; const lay = [8, 16, 32, 64].map(k => ({ k, v: Float32Array.from({ length: k * k }, R) }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, a = .5; for (const { k, v: t } of lay) { const fx = x / n * k, fy = y / n * k, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, w = fy - j; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w); const T = (a, b) => t[((b % k) * k) + (a % k)]; v += a * ((T(i, j) * (1 - u) + T(i + 1, j) * u) * (1 - w) + (T(i, j + 1) * (1 - u) + T(i + 1, j + 1) * u) * w); a *= .5; } const c = v / .9375 * 255; d.set([c, c, c, 255], (y * n + x) * 4); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
const L = (x, y, z) => new THREE.Vector3(x, y, z).normalize(), c = (h, k) => new THREE.Color(h).multiplyScalar(k);
export const shared = { uNoise: { value: noise }, uL: { value: [L(.6, .9, .8), L(-.8, .8, .5), L(.7, .7, -.9), L(-.6, .8, -.8)] }, uLC: { value: [c('#fff3e0', .95), c('#dfeaff', .5), c('#dfeaff', .45), c('#fff', .4)] }, uSky: { value: c('#5a78a8', .35) }, uGround: { value: c('#2f5a2f', .35) }, uRim: { value: c('#bcd4ff', .8) }, uExpo: { value: 1.25 }, uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uTime: { value: 0 }, uArea: { value: new THREE.Vector4() } };
const KIT = { skin: '#c99a76', hair: '#17110d', shirt: '#0d2a78', shirt2: '#e9eefc', shorts: '#e8ecf6', socks: '#0d2a78', socks2: '#e9eefc', boots: '#e4442e', num: '#ffffff', no: 15, beard: .15 };
window.go = async () => {
  await document.fonts.load('700 100px "Barlow Condensed"'); await loadMocap(); const sc = new THREE.Scene(); sc.background = new THREE.Color('#33404c');
  const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: '#2c5a34' })); g.rotation.x = -Math.PI / 2; sc.add(g);
  const names = (q.get('f') || 'jpn_std').split(','), mode = q.get('m') || 'turn', out = [];
  const cam = new THREE.PerspectiveCamera(+q.get('fov') || 24, W / H, .1, 100);
  const N = +q.get('n') || 5; let k = 0;
  for (let i = 0; i < N; i++) {
    const fd = await loadFigure(names[i % names.length]); const f = new Figure(fd, { ...KIT, ...(JSON.parse(q.get('kit') || '{}')) }, shared); sc.add(f.mesh); const p = new Pose(); const x = (i - (N - 1) / 2) * (+q.get('dx') || 1.05);
    if (mode === 'turn') { sample(clips.idle, 1, p, fd.skel.legLen); f.setPose(p, new THREE.Vector3(x, 0, 0), i / N * Math.PI * 2); }
    else if (mode === 'rest') { p.root.y = fd.skel.hipY; f.setPose(p, new THREE.Vector3(x, 0, 0), i / N * Math.PI * 2); }
    else { const c = clips[mode]; const u = c.loop ? i / N : c.T * (i + (+q.get('o') || 0)) / N; sample(c, u, p, fd.skel.legLen); if (!c.loop && q.get('inplace') !== '0') { p.root.x = 0; p.root.z = 0; } f.setPose(p, new THREE.Vector3(x, 0, 0), (+q.get('yaw') || 90) * Math.PI / 180); }
    out.push(f);
  }
  const look = (q.get('look') || '0,.9,0').split(',').map(Number), from = (q.get('from') || '0,1.3,12').split(',').map(Number);
  cam.position.set(...from); cam.lookAt(...look);
  const rt = new THREE.WebGLRenderTarget(W * 2, H * 2, { type: THREE.HalfFloatType, samples: 0 }); r.setRenderTarget(rt); r.render(sc, cam); r.setRenderTarget(null);
  const q2 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { t: { value: rt.texture } }, vertexShader: 'out vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `precision highp float; in vec2 u; out vec4 o; uniform sampler2D t; vec3 f(vec3 x){ x*=.8; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); } void main(){ vec2 p=.25/vec2(textureSize(t,0))*2.; vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)-.5; c+=f(texture(t,u+d*2./vec2(textureSize(t,0))).rgb); } o=vec4(pow(c/4.,vec3(1./2.2)),1.); }`, depthTest: false }));
  q2.frustumCulled = false; const s2 = new THREE.Scene(); s2.add(q2); r.toneMapping = THREE.NoToneMapping; r.render(s2, cam); return true;
};
