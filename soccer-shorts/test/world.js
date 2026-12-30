import * as THREE from 'three';
import { loadFigure, Figure } from '../src/engine/figure.js';
import { loadMocap, clips, Pose, sample } from '../src/engine/mocap.js';
import { Stage } from '../src/engine/stage.js';
const q = new URLSearchParams(location.search); const W = +q.get('w'), H = +q.get('h'); const cv = document.createElement('canvas'); document.body.appendChild(cv);
const KJ = { skin: '#d2a37e', hair: '#14100d', shirt: '#0c1f5c', shirt2: '#e6ebf7', shorts: '#0c1f5c', socks: '#0c1f5c', socks2: '#e6ebf7', boots: '#e4e8ee', num: '#ffffff', beard: .1 }, KB = { skin: '#d9ad8c', hair: '#4a3420', shirt: '#b3121d', shirt2: '#e8b21c', shorts: '#b3121d', socks: '#b3121d', socks2: '#e8b21c', boots: '#2bd0c4', num: '#f2c22c', beard: .3 };
window.go = async () => {
  await Promise.all(['700 100px "Barlow Condensed"', '42px "Zen Kaku Gothic New"'].map(f => document.fonts.load(f, 'ボ15'))); await loadMocap(); const T0 = performance.now(); const st = new Stage(cv, W, H, { samples: +(q.get('s') ?? 4) }); const n = +q.get('n') || 12; const names = ['jpn_std', 'eur_std', 'jpn_small', 'afr_big', 'jpn_tall', 'eur_tall'];
  for (let i = 0; i < n; i++) { const fd = await loadFigure(names[i % 6]); const f = new Figure(fd, { ...(i % 2 ? KB : KJ), no: i + 2 }, st.S); st.addFigure(f); const p = new Pose(), c = clips[i % 3 ? 'sprint' : 'run']; sample(c, i * .17, p, fd.skel.legLen); f.setPose(p, new THREE.Vector3(-41 + (i % 4) * 2.6 - 3, 0, -4 + Math.floor(i / 4) * 3.1), -Math.PI / 2 + .3 * Math.sin(i * 3)); }
  st.ball.position.set(-42, .11, 1.2); const v = s => (q.get(s) || '').split(',').map(Number); const cam = new THREE.PerspectiveCamera(+q.get('fov') || 40, W / H, .1, 600); cam.position.set(...v('from')); cam.lookAt(...v('look')); cam.updateMatrixWorld(); const F = new THREE.Vector3(...v('look')); F.y = 0;
  if (q.get('grass')) { st.world.blades.visible = true; st.world.blades.material.uniforms.uFocus.value.set(+q.get('grass').split(',')[0], +q.get('grass').split(',')[1]); }
  const T1 = performance.now(); let t2 = 0; for (let k = 0; k < (+q.get('reps') || 1); k++) { const a = performance.now(); st.shadows(F, 30); st.scenePass([{ cam }]); st.finish({ cam, t: k, dof: q.get('dof') ? v('dof') : null }); const px = new Uint8Array(4); st.r.getContext().readPixels(0, 0, 1, 1, 6408, 5121, px); t2 = performance.now() - a; } console.log('setup', Math.round(T1 - T0), 'last frame', Math.round(t2), 'tris', st.r.info.render.triangles, 'people', st.world.people); return true;
};
