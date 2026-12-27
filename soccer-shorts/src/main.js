import { Film, FPS } from './engine/film.js';
import rostov from './scenes/rostov.js';
import kamada from './scenes/kamada.js';
const SC = { rostov, kamada };
const q = new URLSearchParams(location.search), W = +q.get('w') || 1080, H = +q.get('h') || 1920; const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
let film, hud, cv; const px = new Uint8Array(4);
window.init = async () => { cv = mk(); hud = mk(); document.body.appendChild(hud); film = new Film(cv, hud, SC[q.get('scene')]); film.preview = q.get('preview') === '1'; if (q.get('gain')) film.gain = +q.get('gain'); await film.init({ samples: +(q.get('s') ?? 4), lod: +(q.get('lod') || 1) }); return { dur: film.dur, frames: Math.round(film.dur * FPS) }; };
window.renderAt = async (t, type = 'image/jpeg', qual = .94) => { film.draw(t); return hud.toDataURL(type, qual).split(',')[1]; };
window.film = () => film;
