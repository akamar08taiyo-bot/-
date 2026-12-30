// Plain team colours only: no crests, no makers' marks, no sponsor marks.  Hair colour is the only personal hint.
const sk = { jp: '#d3a47f', jp2: '#c99870', eu: '#dfb596', eu2: '#d2a380', br: '#a8744f', dk: '#5b3a28', dk2: '#6d4630', na: '#b98863' };
export const HAIR = { bk: '#120f0d', db: '#2a1c12', br: '#4a3320', lb: '#7a5a33', bl: '#b8924c', gi: '#a5672f', gy: '#6b655e' };
export const J18 = (no, hair = HAIR.bk, o = {}) => ({ skin: sk.jp, hair, shirt: '#10246a', shirt2: '#e9eef8', shorts: '#10246a', socks: '#10246a', socks2: '#e9eef8', boots: '#e9eef4', num: '#ffffff', beard: .06, no, ...o });
export const BEL = (no, hair = HAIR.br, o = {}) => ({ skin: sk.eu, hair, shirt: '#b5202a', shirt2: '#e8b83a', shorts: '#b5202a', socks: '#b5202a', socks2: '#e8b83a', boots: '#2b2f3a', num: '#f3c63c', beard: .25, no, ...o });
export const J26 = (no, hair = HAIR.bk, o = {}) => ({ skin: sk.jp, hair, shirt: '#2150c4', shirt2: '#f2f5fb', shorts: '#f1f3f7', socks: '#142a6b', socks2: '#f2f5fb', boots: '#e9eef4', num: '#ffffff', numS: '#142a6b', beard: .06, no, ...o });
export const NED = (no, hair = HAIR.br, o = {}) => ({ skin: sk.eu, hair, shirt: '#f26a1b', shirt2: '#14161c', shorts: '#f26a1b', socks: '#f26a1b', socks2: '#14161c', boots: '#f4f4f4', num: '#15171d', beard: .25, no, ...o });
export const J26W = (no, hair = HAIR.bk, o = {}) => ({ skin: sk.jp, hair, shirt: '#ecebee', shirt2: '#20222a', shorts: '#17181d', socks: '#17181d', socks2: '#ecebee', boots: '#e7502f', num: '#1b1c22', numS: '#ecebee', beard: .06, no, ...o });
export const BRA = (no, hair = HAIR.bk, o = {}) => ({ skin: sk.br, hair, shirt: '#f2cf1d', shirt2: '#1c8a4b', shorts: '#2356b8', socks: '#eef0f4', socks2: '#1c8a4b', boots: '#e84b8a', num: '#176b3a', numS: '#eef0f4', beard: .15, no, ...o });
export const J22 = (no, hair = HAIR.bk, o = {}) => ({ skin: sk.jp, hair, shirt: '#1d3f9c', shirt2: '#e8edf7', shorts: '#eef0f4', socks: '#1d3f9c', socks2: '#e8edf7', boots: '#ee4a5e', num: '#f4d64a', numS: '#1d3f9c', beard: .06, no, ...o });
export const ESP = (no, hair = HAIR.db, o = {}) => ({ skin: sk.eu2, hair, shirt: '#c2202b', shirt2: '#1b2446', shorts: '#8e1722', socks: '#b01c27', socks2: '#1b2446', boots: '#e9e9ea', num: '#f3cf3e', numS: '#f3cf3e', beard: .2, no, ...o });
export const J13 = (no, hair = HAIR.bk, o = {}) => ({ skin: sk.jp, hair, shirt: '#17358c', shirt2: '#ee6a8c', shorts: '#17358c', socks: '#17358c', socks2: '#ee6a8c', boots: '#ee4a62', num: '#ffffff', beard: .06, no, ...o });
export const N13 = (no, hair = HAIR.br, o = {}) => ({ skin: sk.eu, hair, shirt: '#f0621a', shirt2: '#c9470c', shorts: '#f0621a', socks: '#f0621a', socks2: '#c9470c', boots: '#d9e04a', num: '#17181d', numS: '#17181d', beard: .2, no, ...o });
export const NOR26 = (no, hair = HAIR.lb, o = {}) => ({ skin: sk.eu, hair, shirt: '#c9142a', shirt2: '#15234f', pattern: 3, shorts: '#f0f1f4', socks: '#16244f', socks2: '#f0f1f4', boots: '#ef4a78', num: '#ffffff', numS: '#c9142a', beard: .12, no, ...o });
export const BRA26 = (no, hair = HAIR.bk, o = {}) => BRA(no, hair, { shorts: '#2f86cf', socks: '#f1f2f5', socks2: '#dfe5ee', boots: '#ef4a78', ...o });
export const REF = c => ({ skin: sk.eu2, hair: HAIR.db, shirt: c, shirt2: '#14161c', shorts: '#14161c', socks: '#14161c', socks2: c, boots: '#111', num: c, no: '', beard: .1 });
export const GK = (no, c, hair, o = {}) => ({ skin: sk.eu, hair, shirt: c, shirt2: '#15181f', shorts: c, socks: c, socks2: '#15181f', boots: '#e8e8e8', num: '#15181f', glove: '#eef2f6', beard: .15, no, ...o });
export { sk };
