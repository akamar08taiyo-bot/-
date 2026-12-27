import { Film, FPS, orbit } from './engine/film.js';
import { EN } from './engine/en.js';
import rostov from './scenes/rostov.js';
import kamada from './scenes/kamada.js';
import brazil from './scenes/brazil.js';
import doan from './scenes/doan.js';
import _template from './scenes/_template.js';
const SC = { rostov, kamada, brazil, doan, _template };
const q = new URLSearchParams(location.search), W = +q.get('w') || 1080, H = +q.get('h') || 1920; const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
let film, hud, cv; const px = new Uint8Array(4);
window.init = async () => { cv = mk(); hud = mk(); document.body.appendChild(hud); film = new Film(cv, hud, SC[q.get('scene')]); film.preview = q.get('preview') === '1'; if (q.get('mb')) film.mbMax = +q.get('mb'); if (q.get('gain')) film.gain = +q.get('gain'); if (q.get('en')) EN.mode = +q.get('en'); // pose check: ?dbg=<player>&az=&el=&d=&z=&fov=  -> the times given to the render tool are play times, the camera circles that player (hide=a,b leaves players out)
  if (q.get('dbg')) { const k = q.get('dbg'), n = (a, b) => +(q.get(a) ?? b), hide = (q.get('hide') || '').split(','); film.dbg = { a: -1e3, b: 1e3, play: tt => tt - 1e3, look: c => { for (const h of hide) if (c.A[h]) c.A[h].visible = false; if (q.get('only')) for (const a of c.film.list) a.visible = q.get('only').split(',').includes(a.key); }, cam: (c, P) => { const [x, y] = c.A[k].at(P); return orbit([x, y, n('z', .95)], n('az', -60), n('el', 8), n('d', 4.4), { fov: n('fov', 34), up: 0 }); } }; }
  await film.init({ samples: +(q.get('s') ?? 4), lod: +(q.get('lod') || 1) }); return { dur: film.dur, frames: Math.round(film.dur * FPS) }; };
window.renderAt = async (t, type = 'image/jpeg', qual = .94) => { film.draw(t); return hud.toDataURL(type, qual).split(',')[1]; };
window.film = () => film;
