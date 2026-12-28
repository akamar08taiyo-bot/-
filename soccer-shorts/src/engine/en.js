// English under the Japanese text.  data/en.json: s = words and names, v = captions (line id -> one string per page, '|' between the phrases as in captions.json).
// mode 0 = none, 1 = what a viewer abroad needs (captions, titles, big words, names, score), 2 = every piece of text
import D from '../../data/en.json';
export const EN = { mode: 1 };
// an entry may carry its own level: ["TOUCHES", 1]
// what was drawn without English (tools/render.cjs <scene> english lists it): text -> lowest level it was asked for
export const MISS = new Map();
const miss = (k, level) => { if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(k) && !(MISS.get(k) <= level)) MISS.set(k, level); };
export const en = (s, level = 1) => { const e = D.s[s]; if (e === undefined) miss(String(s), level); return !e ? '' : Array.isArray(e) ? (EN.mode >= e[1] ? e[0] : '') : EN.mode >= level ? e : ''; };
export const enCap = (id, page) => { const e = D.v[id] && D.v[id][page]; if (!e) MISS.set(`字幕 ${id} ${page}`, 1); return (EN.mode && e) || ''; };
