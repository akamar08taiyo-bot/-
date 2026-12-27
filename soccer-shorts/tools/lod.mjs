// index buffers for distant figures:  node tools/lod.mjs <fig dir> [names...]
import { MeshoptSimplifier as S } from 'meshoptimizer'; import fs from 'fs';
await S.ready; const dir = process.argv[2]; const only = process.argv.slice(3);
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'mocap.json')) {
  const name = f.slice(0, -5); if (only.length && !only.includes(name)) continue; const m = JSON.parse(fs.readFileSync(`${dir}/${f}`)); const b = fs.readFileSync(`${dir}/${name}.bin`); const n = m.verts, t = m.tris;
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length); const pos = new Float32Array(ab, 0, n * 3); let o = n * 32; const part = new Uint8Array(ab, o, n); o += n + ((4 - (n % 4)) % 4) + n * 4 + n * 12; const cut = new Float32Array(ab, o, n * 3); o += n * 12; const idx = new Uint32Array(ab, o, t * 3);
  const by = {}; for (let i = 0; i < idx.length; i += 3) { const p = part[idx[i]]; const k = p === 5 ? 'h' + Math.round(cut[idx[i] * 3 + 1] * 100) : 'p' + p; (by[k] ||= []).push(idx[i], idx[i + 1], idx[i + 2]); }
  const hs = Object.keys(by).filter(k => k[0] === 'h').sort((a, b) => +a.slice(1) - +b.slice(1)); const out = [];
  const simp = (ix, r, e) => { const a = new Uint32Array(ix); const w = [40, 40, 40]; const [q] = S.simplifyWithAttributes(a, pos, 3, cut, 3, w, null, Math.floor(a.length * r / 3) * 3, e, []); return q; };
  // level 1: ~1/3, a few hair shells;  level 2: ~1/9 with one opaque hair shell;  level 3: ~1/25
  const sets = [[.36, .02, [0, .34, .67, 1], .5], [.12, .05, [.6], .3], [.045, .12, [.6], .12]];
  sets.forEach(([r, e, sh, hr], l) => { const parts = []; for (const k in by) if (k[0] === 'p') parts.push(simp(by[k], k === 'p6' ? Math.max(r, .4) : r, e)); if (hs.length) for (const s of sh) parts.push(simp(by[hs[Math.round(s * (hs.length - 1))]], hr, e)); const len = parts.reduce((a, p) => a + p.length, 0); const u = new Uint32Array(len); let q = 0; for (const p of parts) { u.set(p, q); q += p.length; } fs.writeFileSync(`${dir}/${name}.lod${l + 1}.bin`, Buffer.from(u.buffer)); out.push(len / 3); });
  m.lods = [1, 2, 3]; fs.writeFileSync(`${dir}/${f}`, JSON.stringify(m)); console.log(name, t, '->', out.join(' '));
}
