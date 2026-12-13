import * as THREE from "three";
import { mulberry32 } from "../lib/math";
import { box, merge, roof, tree } from "./geo";

export type Zone = { x0: number; x1: number; z0: number; z1: number };

const WALLS = ["#f3ecdc", "#e9dfcb", "#f7f3ea", "#ded5c4", "#efe2cf", "#e6e9e6"];
const ROOFS = ["#b3553d", "#7b8894", "#5a616b", "#a66a4b", "#40688a", "#8a5a4a", "#6d7a55"];
const LEAVES = ["#4f8a45", "#5f9a4c", "#467a3f", "#6aa556"];

const overlaps = (z: Zone, x: number, zz: number, pad: number) =>
  x > z.x0 - pad && x < z.x1 + pad && zz > z.z0 - pad && zz < z.z1 + pad;

/**
 * 住宅地を作る。区画（16m × 15m）ごとに、家を建てるかどうかを乱数で決める。
 * avoid に入る場所（川・道路・施設の敷地）には建てない。
 */
export function buildTown(zones: Zone[], avoid: Zone[], seed: number, density = 0.72) {
  const rnd = mulberry32(seed);
  const houses: THREE.BufferGeometry[] = [];
  const greens: THREE.BufferGeometry[] = [];
  const LOT_X = 16;
  const LOT_Z = 15;

  for (const zone of zones) {
    for (let x = zone.x0 + LOT_X / 2; x < zone.x1 - LOT_X / 2 + 0.01; x += LOT_X) {
      for (let z = zone.z0 + LOT_Z / 2; z < zone.z1 - LOT_Z / 2 + 0.01; z += LOT_Z) {
        const r = rnd();
        const jx = (rnd() - 0.5) * 3;
        const jz = (rnd() - 0.5) * 3;
        const kind = rnd();
        const wall = WALLS[Math.floor(rnd() * WALLS.length)];
        const roofColor = ROOFS[Math.floor(rnd() * ROOFS.length)];
        const w = 7.5 + rnd() * 3;
        const d = 6.5 + rnd() * 2.5;
        const storeys = rnd() > 0.25 ? 2 : 1;
        const alongZ = rnd() > 0.6;
        const leaf = LEAVES[Math.floor(rnd() * LEAVES.length)];
        const treeSize = 0.8 + rnd() * 0.6;
        if (avoid.some((a) => overlaps(a, x, z, 9))) {
          continue;
        }
        if (r > density) {
          // 空き地には、ときどき木を植える
          if (r > 0.9) {
            greens.push(...tree(x + jx, z + jz, treeSize, leaf));
          }
          continue;
        }
        if (kind > 0.95) {
          // 集合住宅など、少し大きい建物
          const h = 9 + Math.floor(rnd() * 3) * 3;
          houses.push(box(13, h, 9.5, x, 0, z, "#e4e2dc"));
          houses.push(box(13.4, 0.5, 9.9, x, h, z, "#8d9299"));
          continue;
        }
        const h = storeys === 2 ? 5.6 : 3.2;
        const ww = alongZ ? d : w;
        const dd = alongZ ? w : d;
        houses.push(box(ww, h, dd, x + jx, 0, z + jz, wall));
        houses.push(roof(alongZ ? w + 0.8 : w + 0.8, 2.4, alongZ ? d + 0.8 : d + 0.8, x + jx, h, z + jz, roofColor, alongZ));
        if (treeSize > 1.25) {
          greens.push(...tree(x + jx + ww / 2 + 2, z + jz + dd / 2 - 1, 0.7, leaf));
        }
      }
    }
  }
  return { houses: merge(houses), greens: merge(greens) };
}

/** 線に沿って木を並べる（川の土手や、敷地の縁に使う） */
export function treeRow(x0: number, z0: number, x1: number, z1: number, step: number, seed: number) {
  const rnd = mulberry32(seed);
  const len = Math.hypot(x1 - x0, z1 - z0);
  const parts: THREE.BufferGeometry[] = [];
  for (let s = 0; s <= len; s += step) {
    const k = s / len;
    const leaf = LEAVES[Math.floor(rnd() * LEAVES.length)];
    parts.push(...tree(x0 + (x1 - x0) * k + (rnd() - 0.5) * 2, z0 + (z1 - z0) * k + (rnd() - 0.5) * 2, 0.9 + rnd() * 0.7, leaf));
  }
  return merge(parts);
}
