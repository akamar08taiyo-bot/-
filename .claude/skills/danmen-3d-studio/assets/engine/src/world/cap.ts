import * as THREE from "three";

/**
 * 断面（切り口）を作る。
 *
 * 地面を z = 0 の面で切ったとき、その切り口に見えるものを 3 種類に分ける。
 *   - 空洞（立坑・トンネル・水槽など）… 何も描かない。奥にある構造物が見える
 *   - コンクリートの壁 … 空洞のまわり wall m ぶん
 *   - 土 … それ以外
 * 空洞は「x・y に平行な長方形」の集まりで表し、重なりは自動でつながる。
 */
export type VoidRect = { x0: number; x1: number; y0: number; y1: number; wall: number };
export type Bounds = { x0: number; x1: number; y0: number; y1: number };

const inside = (v: VoidRect, x: number, y: number, grow = 0) =>
  x > v.x0 - grow && x < v.x1 + grow && y > v.y0 - grow && y < v.y1 + grow;

export function buildCap(b: Bounds, voids: VoidRect[], opts: { soilTile: number; hatchTile: number; gridStep: number }) {
  const xsSet = new Set<number>([b.x0, b.x1]);
  const ysSet = new Set<number>([b.y0, b.y1]);
  for (const v of voids) {
    for (const x of [v.x0, v.x1, v.x0 - v.wall, v.x1 + v.wall]) {
      if (x > b.x0 && x < b.x1) {
        xsSet.add(x);
      }
    }
    for (const y of [v.y0, v.y1, v.y0 - v.wall, v.y1 + v.wall]) {
      if (y > b.y0 && y < b.y1) {
        ysSet.add(y);
      }
    }
  }
  const X = [...xsSet].sort((a, c) => a - c);
  const Y = [...ysSet].sort((a, c) => a - c);

  // 0 = 空洞, 1 = 土, 2 = コンクリート
  const classify = (x: number, y: number) => {
    for (const v of voids) {
      if (inside(v, x, y)) {
        return 0;
      }
    }
    for (const v of voids) {
      if (v.wall > 0 && inside(v, x, y, v.wall)) {
        return 2;
      }
    }
    return 1;
  };

  const nx = X.length - 1;
  const ny = Y.length - 1;
  const cls: number[][] = [];
  for (let i = 0; i < nx; i++) {
    cls.push([]);
    for (let j = 0; j < ny; j++) {
      cls[i].push(classify((X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2));
    }
  }

  const soilPos: number[] = [];
  const soilUv: number[] = [];
  const concPos: number[] = [];
  const concUv: number[] = [];
  const grid: number[] = [];
  const depth = b.y1 - b.y0;

  const quad = (pos: number[], uv: number[], x0: number, x1: number, y0: number, y1: number, u: (x: number) => number, v: (y: number) => number) => {
    pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0);
    uv.push(u(x0), v(y0), u(x1), v(y0), u(x1), v(y1), u(x0), v(y0), u(x1), v(y1), u(x0), v(y1));
  };

  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const k = cls[i][j];
      if (k === 1) {
        quad(soilPos, soilUv, X[i], X[i + 1], Y[j], Y[j + 1], (x) => x / opts.soilTile, (y) => (y - b.y0) / depth);
        // 深さの目盛り線（gridStep m ごと）
        const first = Math.ceil(Y[j] / opts.gridStep) * opts.gridStep;
        for (let y = first; y < Y[j + 1]; y += opts.gridStep) {
          if (y > b.y0 && y < b.y1 - 0.01) {
            grid.push(X[i], y, 0.04, X[i + 1], y, 0.04);
          }
        }
      } else if (k === 2) {
        quad(concPos, concUv, X[i], X[i + 1], Y[j], Y[j + 1], (x) => x / opts.hatchTile, (y) => y / opts.hatchTile);
      }
    }
  }

  // 種類の違う区画どうしの境目に、輪郭線を引く
  const outline: number[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      if (i + 1 < nx && cls[i][j] !== cls[i + 1][j]) {
        outline.push(X[i + 1], Y[j], 0.06, X[i + 1], Y[j + 1], 0.06);
      }
      if (j + 1 < ny && cls[i][j] !== cls[i][j + 1]) {
        outline.push(X[i], Y[j + 1], 0.06, X[i + 1], Y[j + 1], 0.06);
      }
    }
  }

  const make = (pos: number[], uv?: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
    if (uv) {
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
      const n = new Float32Array(pos.length);
      for (let i = 0; i < n.length; i += 3) {
        n[i + 2] = 1;
      }
      g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
    }
    return g;
  };

  return {
    soil: make(soilPos, soilUv),
    concrete: make(concPos, concUv),
    outline: make(outline),
    grid: make(grid),
  };
}
