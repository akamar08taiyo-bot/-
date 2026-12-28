// channel art, not a film: the ball lies in the net, the man who made it possible stands outside in the light.  node tools/brand.cjs draws icon and banner from it
import honda from './honda.js';
import { GOLD, dim, glow } from './common.js';
import { hide } from './helpers.js';
const P = 11.98;
export default { ...honda, name: '_brand', photos: [], whips: [], over: null, TL: [], shots: [{ key: 'art', a: -1e3, b: 1e3, play: () => P, mb: 1,
  look: c => { hide(c, 'ref', 'n3', 'n5', 'n6', 'n8', 'n15', 'nR', 'n9', 'n10', 'n11', 'lens', 'honda', 'osako', 'okazaki', 'yamaguchi', 'kagawa', 'endo'); dim(c.film, .7, ['uchida', 'gk']); glow(c.A.uchida, .16); },
  cam: () => ({ p: [22.0, 9.0, 1.7], l: [40, -1.6, 1.5], fov: 34, up: 0, sh: 30 }),
  fx: c => { const [x, y] = c.A.uchida.at(P); c.fx.ring(x, y, { r: 1.0, c: GOLD, dash: 5, w: .07 }); c.fx.pillar(x, y, { c: GOLD, h: 12, a: .9 }); c.fx.glow(c.ball, { r: .55, px: 22, a: .8, c: '#eef3ff' }); } }] };
