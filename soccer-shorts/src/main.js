import { Film, FPS, orbit } from './engine/film.js';
import { EN, MISS } from './engine/en.js';
import rostov from './scenes/rostov.js';
import kamada from './scenes/kamada.js';
import brazil from './scenes/brazil.js';
import doan from './scenes/doan.js';
import honda from './scenes/honda.js';
import norway from './scenes/norway.js';
import neves from './scenes/neves.js';
import mitoma from './scenes/mitoma.js';
import ferran from './scenes/ferran.js';
import wirtz from './scenes/wirtz.js';
import rostov_full from './scenes/rostov_full.js';
import rostov_cine from './scenes/rostov_cine.js';
import kamada_full from './scenes/kamada_full.js';
import brazil_full from './scenes/brazil_full.js';
import doan_full from './scenes/doan_full.js';
import honda_full from './scenes/honda_full.js';
import norway_full from './scenes/norway_full.js';
import neves_full from './scenes/neves_full.js';
import wirtz_full from './scenes/wirtz_full.js';
import mitoma_full from './scenes/mitoma_full.js';
import ferran_full from './scenes/ferran_full.js';
import _brand from './scenes/_brand.js';
import _template from './scenes/_template.js';
const SC = { rostov, kamada, brazil, doan, honda, norway, neves, wirtz, mitoma, ferran, rostov_full, rostov_cine, kamada_full, brazil_full, doan_full, honda_full, norway_full, neves_full, wirtz_full, mitoma_full, ferran_full, _brand, _template };
const q = new URLSearchParams(location.search), W = +q.get('w') || 1080, H = +q.get('h') || 1920; const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
let film, hud, cv; const px = new Uint8Array(4);
window.init = async () => { cv = mk(); hud = mk(); document.body.appendChild(hud); film = new Film(cv, hud, SC[q.get('scene')]); film.preview = q.get('preview') === '1'; if (q.get('mb')) film.mbMax = +q.get('mb'); if (q.get('gain')) film.gain = +q.get('gain'); if (q.get('en')) EN.mode = +q.get('en'); // pose check: ?dbg=<player>&az=&el=&d=&z=&fov=  -> the times given to the render tool are play times, the camera circles that player (hide=a,b leaves players out)
  if (q.get('dbg')) { const k = q.get('dbg'), n = (a, b) => +(q.get(a) ?? b), hide = (q.get('hide') || '').split(','); film.dbg = { a: -1e3, b: 1e3, play: tt => tt - 1e3, look: c => { for (const h of hide) if (c.A[h]) c.A[h].visible = false; if (q.get('only')) for (const a of c.film.list) a.visible = q.get('only').split(',').includes(a.key); }, cam: (c, P) => { const [x, y] = c.A[k].at(P); return orbit([x, y, n('z', .95)], n('az', -60), n('el', 8), n('d', 4.4), { fov: n('fov', 34), up: 0 }); } }; }
  await film.init({ samples: +(q.get('s') ?? 4), lod: +(q.get('lod') || 1) }); return { dur: film.dur, frames: Math.round(film.dur * FPS) }; };
window.renderAt = async (t, type = 'image/jpeg', qual = .94) => { film.draw(t); return hud.toDataURL(type, qual).split(',')[1]; };
// where does everybody stand on the pitch and in the picture?  (film times; picture position in px of a 1080 x 1920 page)
window.whereAt = (t, names) => { const c = film.draw(t), P = c.P ?? 0, px = p => { const q = film.hud.proj(p, film.cam); return q.ok ? [q.x, q.y].map(Math.round) : null; }, b = film.ball.pos(P), men = {}; for (const k of names) { const a = film.A[k]; if (a) { const [x, y] = a.at(P); men[k] = { x, y, v: a.visible, head: px([x, y, 1.75]), foot: px([x, y, 0]) }; } } return { t, P, men, ball: { p: b, px: px(b) } }; };
// texts drawn since the last call that have no English line: [text, level]
window.noEnglish = () => { const L = [...MISS]; MISS.clear(); return L; };
window.film = () => film;
