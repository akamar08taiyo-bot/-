// English under the Japanese text.  data/en.json: s = words and names, v = captions (line id -> one string per page, '|' between the phrases as in captions.json).
// mode 0 = none, 1 = what a viewer abroad needs (captions, titles, big words, names, score), 2 = every piece of text
import D from '../../data/en.json';
export const EN = { mode: 1 };
// an entry may carry its own level: ["TOUCHES", 1]
export const en = (s, level = 1) => { const e = D.s[s]; return !e ? '' : Array.isArray(e) ? (EN.mode >= e[1] ? e[0] : '') : EN.mode >= level ? e : ''; };
export const enCap = (id, page) => (EN.mode && D.v[id] && D.v[id][page]) || '';
