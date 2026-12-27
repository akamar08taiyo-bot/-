// Motion clips (CMU mocap) -> poses
import * as THREE from 'three';
import { NJ, setTPose } from './figure.js';
import { clamp, lerp } from './util.js';

export const clips = {}; export let JN = [];
export async function loadMocap(base = 'fig/') {
  const meta = await (await fetch(base + 'mocap.json')).json(); const f = new Float32Array(await (await fetch(base + 'mocap.bin')).arrayBuffer());
  setTPose(meta.tdir); JN = meta.joints;
  for (const k in meta.clips) { const c = meta.clips[k]; clips[k] = { ...c, name: k, q: f.subarray(c.off, c.off + c.n * NJ * 4), r: f.subarray(c.off + c.n * NJ * 4, c.off + c.n * NJ * 4 + c.n * 3), legs: meta.legs }; }
}
export class Pose {
  constructor() { this.q = Array.from({ length: NJ }, () => new THREE.Quaternion()); this.root = new THREE.Vector3(0, .95, 0); }
  copy(p) { for (let i = 0; i < NJ; i++) this.q[i].copy(p.q[i]); this.root.copy(p.root); return this; }
  // blend toward p; optional joint mask (array of weights)
  mix(p, w, mask, root = true) { if (w <= 0) return this; for (let i = 0; i < NJ; i++) { const k = mask ? w * mask[i] : w; if (k > 0) this.q[i].slerp(p.q[i], Math.min(1, k)); } if (root) this.root.lerp(p.root, w); return this; }
}
const _a = new THREE.Quaternion(), _b = new THREE.Quaternion();
// sample a clip: u = phase 0..1 for loops, seconds for actions. legs = leg length of the figure (metres)
export function sample(clip, u, out, legs) {
  const n = clip.n; let x; if (clip.loop) { u -= Math.floor(u); x = u * n; } else x = clamp(u / clip.T) * (n - 1);
  const i = Math.floor(x) % n, j = clip.loop ? (i + 1) % n : Math.min(n - 1, i + 1), f = x - Math.floor(x); const q = clip.q, r = clip.r, a = i * NJ * 4, b = j * NJ * 4;
  for (let k = 0; k < NJ; k++) { _a.set(q[a + k * 4], q[a + k * 4 + 1], q[a + k * 4 + 2], q[a + k * 4 + 3]); _b.set(q[b + k * 4], q[b + k * 4 + 1], q[b + k * 4 + 2], q[b + k * 4 + 3]); out.q[k].copy(_a).slerp(_b, f); }
  const s = legs / clip.legs; out.root.set(lerp(r[i * 3], r[j * 3], f) * s, lerp(r[i * 3 + 1], r[j * 3 + 1], f) * s, lerp(r[i * 3 + 2], r[j * 3 + 2], f) * s); return out;
}
