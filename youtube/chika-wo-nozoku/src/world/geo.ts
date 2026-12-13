import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** 形に 1 色を塗る（まとめて 1 つの物体にするため、頂点ごとに色を持たせる） */
export function colored(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute("uv");
  return g;
}

/** 箱。底面の中心が (x, y, z) に来る。 */
export function box(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.ColorRepresentation) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y + h / 2, z);
  return colored(g, color);
}

/** 切妻屋根（棟が x 方向）。底面の中心が (x, y, z)。alongZ を true にすると棟が z 方向になる。 */
export function roof(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color: THREE.ColorRepresentation,
  alongZ = false,
) {
  const a = w / 2;
  const b = d / 2;
  const A1 = [-a, 0, -b];
  const A2 = [-a, 0, b];
  const A3 = [-a, h, 0];
  const B1 = [a, 0, -b];
  const B2 = [a, 0, b];
  const B3 = [a, h, 0];
  const tris = [
    A2, B2, B3, A2, B3, A3, // 手前の斜面
    B1, A1, A3, B1, A3, B3, // 奥の斜面
    A1, A2, A3, // 左の妻面
    B2, B1, B3, // 右の妻面
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tris.flat()), 3));
  g.computeVertexNormals();
  if (alongZ) {
    g.rotateY(Math.PI / 2);
  }
  g.translate(x, y, z);
  return colored(g, color);
}

/** 木（幹と、角ばった葉のかたまり） */
export function tree(x: number, z: number, s: number, leaf: THREE.ColorRepresentation) {
  const trunk = new THREE.CylinderGeometry(0.28 * s, 0.36 * s, 2.2 * s, 5);
  trunk.translate(x, 1.1 * s, z);
  const crown = new THREE.IcosahedronGeometry(2.3 * s, 0);
  crown.scale(1, 1.15, 1);
  crown.translate(x, 3.9 * s, z);
  return [colored(trunk, "#6b4f38"), colored(crown, leaf)];
}

export function merge(parts: THREE.BufferGeometry[]) {
  if (parts.length === 0) {
    return new THREE.BufferGeometry();
  }
  const g = mergeGeometries(parts, false);
  if (!g) {
    throw new Error("mergeGeometries failed");
  }
  return g;
}

/** 長円形（陸上トラック形）の柱。len × wid の断面で、高さ h。底面の中心が原点。 */
export function stadiumPillar(len: number, wid: number, h: number) {
  const r = wid / 2;
  const a = len / 2 - r;
  const s = new THREE.Shape();
  s.moveTo(-a, -r);
  s.lineTo(a, -r);
  s.absarc(a, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-a, r);
  s.absarc(-a, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10, steps: 1 });
  g.rotateX(-Math.PI / 2); // 押し出し方向（+z）を上（+y）に向ける
  return g;
}

/** 世界の座標（m）をそのまま模様の座標に使う平面。上向き。 */
export function groundPlane(x0: number, x1: number, z0: number, z1: number, y: number, tile: number) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0]);
  const uv = new Float32Array([
    x0 / tile, z1 / tile, x1 / tile, z1 / tile, x1 / tile, z0 / tile,
    x0 / tile, z1 / tile, x1 / tile, z0 / tile, x0 / tile, z0 / tile,
  ]);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** x 方向にのびる垂直の面（z が一定）。模様の座標は世界の座標（m）を tile で割ったもの。 */
export function wallX(x0: number, x1: number, y0: number, y1: number, z: number, tile: number) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z]);
  const uv = new Float32Array([
    x0 / tile, y0 / tile, x1 / tile, y0 / tile, x1 / tile, y1 / tile,
    x0 / tile, y0 / tile, x1 / tile, y1 / tile, x0 / tile, y1 / tile,
  ]);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** z 方向にのびる垂直の面（x が一定） */
export function wallZ(z0: number, z1: number, y0: number, y1: number, x: number, tile: number) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([x, y0, z1, x, y0, z0, x, y1, z0, x, y0, z1, x, y1, z0, x, y1, z1]);
  const uv = new Float32Array([
    z1 / tile, y0 / tile, z0 / tile, y0 / tile, z0 / tile, y1 / tile,
    z1 / tile, y0 / tile, z0 / tile, y1 / tile, z1 / tile, y1 / tile,
  ]);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** 水平な長方形に、絵の一部（u0〜u1, v0〜v1）を貼る */
export function texturedRect(x0: number, x1: number, z0: number, z1: number, y: number, u0: number, u1: number, v0: number, v1: number) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0]);
  // z0（奥）が v1、z1（手前）が v0
  const uv = new Float32Array([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
