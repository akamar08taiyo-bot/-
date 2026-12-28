// the credits of a film, taken from the pictures it really uses: paste them into the description and add in plain words what each picture shows
//   node tools/credits.mjs <scene>
// Every entry of data/photos.json and data/clips.json names the author (by), the licence, the page and the day.  A picture of another day or another match must be named as such in the description.
import { execFileSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cr-')), scene = process.argv[2], list = f => JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8')), PH = list('photos.json'), CL = list('clips.json');
const LINK = { 'CC BY 4.0': 'by/4.0', 'CC BY-SA 4.0': 'by-sa/4.0', 'CC BY-SA 3.0': 'by-sa/3.0', 'CC BY 3.0': 'by/3.0', 'CC BY 3.0 BR': 'by/3.0/br', 'CC BY-SA 2.0': 'by-sa/2.0', 'CC BY 2.0': 'by/2.0', CC0: 'publicdomain/zero/1.0' };
const link = l => { const k = LINK[l]; return !k ? '(licence address: look it up)' : `https://creativecommons.org/${k.startsWith('public') ? '' : 'licenses/'}${k}/`; };
fs.writeFileSync(`${dir}/in.js`, `import S from '${root}/src/scenes/${scene}.js'; export { S };`);
execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [`${dir}/in.js`, '--bundle', '--format=esm', '--platform=node', `--outfile=${dir}/s.mjs`, '--log-level=error', '--loader:.json=json'], { cwd: root });
const { S } = await import(`${dir}/s.mjs`), seen = new Set(), out = { clips: [], photos: [] };
for (const [a, b, id] of S.photos || []) { const e = CL[id] || PH[id], kind = CL[id] ? 'clips' : 'photos'; if (!e) { console.error(`${id}: no entry in data/${kind}.json`); process.exitCode = 1; continue; } const key = e.source || e.page || e.file, old = out[kind].find(q => q.key === key); if (old) old.at.push(`${a.toFixed(1)}-${b.toFixed(1)}`); else out[kind].push({ key, e, at: [`${a.toFixed(1)}-${b.toFixed(1)}`] }); }
for (const [k, t] of [['clips', '■ 映像'], ['photos', '■ 写真']]) { if (!out[k].length) continue; console.log(t); for (const { e, at } of out[k]) { for (const f of ['by', 'licence', 'page', 'day']) if (!e[f]) { console.error(`${e.file}: "${f}" is missing`); process.exitCode = 1; } console.log(`${e.name ? e.name + '：' : ''}${e.by}   [${e.day}]   (film ${at.join(', ')} s)\n${e.page}\n${e.licence}  ${link(e.licence)}`); } console.log(''); }
fs.rmSync(dir, { recursive: true });
