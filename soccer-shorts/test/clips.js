import * as THREE from 'three';
import { loadFigure, Rig } from '../src/engine/figure.js';
import { loadMocap, clips, Pose, sample } from '../src/engine/mocap.js';
window.go = async () => {
  await loadMocap(); const fd = await loadFigure('eur_std'); const rig = new Rig(fd.skel), p = new Pose(), O = new THREE.Vector3(); const out = [];
  for (const k in clips) { const c = clips[k]; if (c.loop) { out.push(`${k} loop v=${c.v} stride=${c.stride} n=${c.n}`); continue; }
    const dt = 1 / 60, N = Math.floor(c.T / dt); let best = {}, prev = null; const top = [0, 0], hands = [0, 0], low = [9, 0];
    for (let i = 0; i <= N; i++) { sample(c, i * dt, p, fd.skel.legLen); rig.solve(p, O, 0); const f = {}; for (const s of ['Left', 'Right']) { f[s] = rig.joint(s + 'ToeBase').clone(); f[s + 'H'] = rig.joint(s + 'Hand').clone(); } const h = rig.joint('Head').y; if (h > top[0]) { top[0] = h; top[1] = i * dt; } if (h < low[0]) { low[0] = h; low[1] = i * dt; } const hh = Math.max(f.LeftH.y, f.RightH.y); if (hh > hands[0]) { hands[0] = hh; hands[1] = i * dt; }
      if (prev) for (const s of ['Left', 'Right']) { const v = f[s].distanceTo(prev[s]) / dt; if (!best[s] || v > best[s][0]) best[s] = [v, i * dt, f[s].x, f[s].y, f[s].z, p.root.x, p.root.z]; } prev = f; }
    sample(c, 0, p, fd.skel.legLen); const r0 = p.root.clone(); sample(c, c.T, p, fd.skel.legLen); const r1 = p.root.clone();
    out.push(`${k} T=${c.T.toFixed(2)} L:${best.Left.map(x => x.toFixed(2)).join(' ')} | R:${best.Right.map(x => x.toFixed(2)).join(' ')} | headTop ${top.map(x => x.toFixed(2))} low ${low.map(x => x.toFixed(2))} hands ${hands.map(x => x.toFixed(2))} root ${r0.toArray().map(x => x.toFixed(2))} -> ${r1.toArray().map(x => x.toFixed(2))}`); }
  console.log(out.join('\n').slice(0, 1490)); console.log(out.join('\n').slice(1490, 2970)); console.log(out.join('\n').slice(2970, 4450)); return true; };
