import React, { useMemo } from "react";
import * as THREE from "three";
import { clamp, mulberry32 } from "../lib/math";
import { C } from "../theme";
import { box, colored, merge, roof } from "../world/geo";
import { makeSkyTexture } from "../world/textures";
import { BIG, distBig, distInner, H, INNER, innerWaterY, insideBasin, REGION, regionHeight, RU } from "./regionMap";
import type { RegionFx } from "./types";

/**
 * 1章の「地域の模型」。大きな川に囲まれた、皿のような低い土地。
 * 机の上に置いた立体地図のように描き、手前を切り取って断面（皿の形）を見せられる。
 */
type Pt = [number, number];

const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const PADDY = ["#8fbf5a", "#9cc765", "#7fb04f", "#b6cf6a", "#a5c95f", "#88b858"];
const OUTSIDE = ["#a9b98a", "#9fb07f", "#b4c294"];

function groundColor(x: number, z: number): string {
  const d = distBig(x, z);
  if (d <= 1.9) {
    return "#b9a77e";
  }
  if (d <= 4.3) {
    return "#7ba653";
  }
  if (!insideBasin(x, z)) {
    return OUTSIDE[Math.floor(hash(Math.floor(x / 5), Math.floor(z / 4)) * OUTSIDE.length)];
  }
  if (d > 5 && distInner(x, z) < 0.4) {
    return "#8f8a6a";
  }
  return PADDY[Math.floor(hash(Math.floor(x / 3), Math.floor(z / 2.5)) * PADDY.length)];
}

/** 地面（格子）。z0〜z1 の範囲だけを作る。 */
function terrain(z0: number, z1: number, step = 0.5) {
  const nx = Math.round((REGION.x1 - REGION.x0) / step);
  const nz = Math.round((z1 - z0) / step);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const col = new Float32Array((nx + 1) * (nz + 1) * 3);
  const c = new THREE.Color();
  let p = 0;
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = REGION.x0 + i * step;
      const z = z0 + j * step;
      pos[p] = x * RU;
      pos[p + 1] = regionHeight(x, z) * RU;
      pos[p + 2] = z * RU;
      c.set(groundColor(x, z));
      col[p] = c.r;
      col[p + 1] = c.g;
      col[p + 2] = c.b;
      p += 3;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const d = a + nx + 1;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 模型の側面（土の色）。a から b までの縁に沿って、底から地面の高さまでの壁を立てる。 */
function skirt(a: Pt, b: Pt, steps: number) {
  const pos: number[] = [];
  const col: number[] = [];
  const top = new THREE.Color("#a98258");
  const bottom = new THREE.Color("#5a4332");
  const at = (t: number): [number, number, number] => {
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[1] + (b[1] - a[1]) * t;
    return [x, regionHeight(x, z), z];
  };
  for (let i = 0; i < steps; i++) {
    const p = at(i / steps);
    const q = at((i + 1) / steps);
    const quad = [
      [p[0], REGION.base, p[2], 0],
      [q[0], REGION.base, q[2], 0],
      [q[0], q[1], q[2], 1],
      [p[0], REGION.base, p[2], 0],
      [q[0], q[1], q[2], 1],
      [p[0], p[1], p[2], 1],
    ];
    for (const v of quad) {
      pos.push(v[0] * RU, v[1] * RU, v[2] * RU);
      // 上のほうほど明るい土の色にする
      const k = clamp((v[1] - REGION.base) / (H.levee - REGION.base));
      const c = bottom.clone().lerp(top, v[3] === 1 ? 0.55 + 0.45 * k : 0);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return g;
}

/** 折れ線を、z が zMin〜zMax の範囲だけに切りつめる（切り口の位置で、きっちり止めるため） */
function clipZ(line: Pt[], zMin: number, zMax: number): Pt[] {
  const out: Pt[] = [];
  const inside = (p: Pt) => p[1] >= zMin && p[1] <= zMax;
  for (let i = 0; i < line.length; i++) {
    const p = line[i];
    if (i > 0) {
      const q = line[i - 1];
      for (const edge of [zMin, zMax]) {
        if ((q[1] - edge) * (p[1] - edge) < 0) {
          const t = (edge - q[1]) / (p[1] - q[1]);
          out.push([q[0] + (p[0] - q[0]) * t, edge]);
        }
      }
    }
    if (inside(p)) {
      out.push(p);
    }
  }
  return out;
}

/** 川の帯。line に沿って、中心から offset だけずらした位置に、幅 halfW × 2 の帯を作る。 */
function ribbon(line: Pt[], halfW: number, yAt: (x: number, z: number) => number, offset = 0, zMax = Infinity, zMin = -Infinity) {
  const pos: number[] = [];
  const pts = clipZ(line, zMin, zMax);
  for (let i = 0; i < pts.length - 1; i++) {
    const side = (k: number) => {
      const a = pts[Math.max(0, k - 1)];
      const b = pts[Math.min(pts.length - 1, k + 1)];
      const tx = b[0] - a[0];
      const tz = b[1] - a[1];
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;
      const cx = pts[k][0] + nx * offset;
      const cz = pts[k][1] + nz * offset;
      const y = yAt(pts[k][0], pts[k][1]);
      return [
        [cx + nx * halfW, y, cz + nz * halfW],
        [cx - nx * halfW, y, cz - nz * halfW],
      ];
    };
    const [l0, r0] = side(i);
    const [l1, r1] = side(i + 1);
    // 上から見て反時計回りに並べる（上向きの面にする）
    for (const v of [l0, r1, r0, l0, l1, r1]) {
      pos.push(v[0] * RU, v[1] * RU, v[2] * RU);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

/** 街の家を建てる場所。古い町のまわりから、順に広がっていく。 */
function houseSites() {
  const rnd = mulberry32(77);
  const seeds: Pt[] = [
    [8, 3],
    [22, 30],
    [-12, 20],
    [-26, -6],
    [6, -22],
    [30, -14],
  ];
  const out: { x: number; z: number; y: number; th: number; rot: number; tint: string }[] = [];
  const ROOFS = ["#b3553d", "#7b8894", "#5a616b", "#a66a4b", "#40688a", "#8a5a4a"];
  const step = 2.1;
  for (let x = REGION.x0 + 3; x < REGION.x1 - 3; x += step) {
    for (let z = REGION.z0 + 3; z < REGION.z1 - 1; z += step) {
      const r = rnd();
      const jx = (rnd() - 0.5) * 0.5;
      const jz = (rnd() - 0.5) * 0.5;
      const tint = ROOFS[Math.floor(rnd() * ROOFS.length)];
      const rot = rnd() > 0.5 ? 0 : Math.PI / 2;
      if (!insideBasin(x, z) || distBig(x, z) < 8.5 || distInner(x, z) < 1.7) {
        continue;
      }
      const near = Math.min(...seeds.map((s) => Math.hypot(x - s[0], z - s[1])));
      // 町から遠いところは、建つ割合を下げる（田畑を残す）
      if (r > 0.86 - clamp(near / 60) * 0.3) {
        continue;
      }
      const th = clamp(near / 26 + (r - 0.4) * 0.25, 0, 0.93);
      out.push({ x: x + jx, z: z + jz, y: regionHeight(x, z), th, rot, tint });
    }
  }
  return out;
}

export const Region: React.FC<{ fx?: RegionFx; time: number }> = ({ fx, time }) => {
  const f: RegionFx = fx ?? { tone: 0, edo: 0, ara: 0, inner: 0, swell: 0, cut: 0, rain: 0, pond: 0, town: 0 };

  const geo = useMemo(() => {
    const cz = REGION.cutZ;
    const bigY = () => H.bigWater;
    const crestY = () => H.levee + 0.12;
    const house = merge([box(1.95 * RU, 0.06 * RU, 1.95 * RU, 0, 0, 0, "#cfcac0"), box(1.05 * RU, 0.62 * RU, 0.8 * RU, 0, 0.06 * RU, 0, "#f3ecdc")]);
    const roofGeo = roof(1.2 * RU, 0.42 * RU, 0.95 * RU, 0, 0.68 * RU, 0, "#ffffff");
    const streak = colored(new THREE.BoxGeometry(0.07 * RU, 2.4 * RU, 0.07 * RU), "#ffffff");
    return {
      back: terrain(REGION.z0, cz),
      front: terrain(cz, REGION.z1),
      sidesBack: merge([skirt([REGION.x0, REGION.z0], [REGION.x0, cz], 116), skirt([REGION.x1, cz], [REGION.x1, REGION.z0], 116)]),
      cutFace: skirt([REGION.x0, cz], [REGION.x1, cz], 280),
      sidesFront: merge([
        skirt([REGION.x0, cz], [REGION.x0, REGION.z1], 84),
        skirt([REGION.x1, REGION.z1], [REGION.x1, cz], 84),
        skirt([REGION.x0, REGION.z1], [REGION.x1, REGION.z1], 280),
      ]),
      big: BIG.map((l) => ({ back: ribbon(l, 2.75, bigY, 0, cz), front: ribbon(l, 2.75, bigY, 0, Infinity, cz) })),
      // 堤防のてっぺんに沿う、光る線（川を目立たせるとき）
      bigGlow: BIG.map((l) => merge([ribbon(l, 0.42, crestY, 3.5, cz), ribbon(l, 0.42, crestY, -3.5, cz)])),
      inner: INNER.map((l) => ({ back: ribbon(l, 0.5, innerWaterY, 0, cz), front: ribbon(l, 0.5, innerWaterY, 0, Infinity, cz) })),
      innerWide: merge(INNER.map((l) => ribbon(l, 1.3, innerWaterY, 0, cz))),
      house,
      roof: roofGeo,
      streak,
    };
  }, []);

  const mat = useMemo(() => {
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...p });
    const river = () => std({ color: "#3f9fdc", roughness: 0.3, emissive: new THREE.Color("#2f8fd0"), emissiveIntensity: 0.15 });
    return {
      ground: std({ vertexColors: true }),
      groundLid: std({ vertexColors: true, transparent: true }),
      soil: std({ vertexColors: true, side: THREE.DoubleSide }),
      soilLid: std({ vertexColors: true, side: THREE.DoubleSide, transparent: true }),
      big: [river(), river(), river()],
      riverLid: std({ color: "#3f9fdc", roughness: 0.3, transparent: true }),
      inner: std({ color: "#4aa9e2", roughness: 0.3, emissive: new THREE.Color("#3aa0e0"), emissiveIntensity: 0.15 }),
      innerWide: std({ color: "#2f8fe0", roughness: 0.3, transparent: true, emissive: new THREE.Color("#1f7fd6"), emissiveIntensity: 0.5, depthWrite: false }),
      glow: [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: C.yellow, transparent: true, toneMapped: false })),
      pond: std({ color: "#3aa4ea", transparent: true, opacity: 0.72, roughness: 0.15, emissive: new THREE.Color("#0a4a78"), emissiveIntensity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
      house: std({ vertexColors: true }),
      roof: std({ vertexColors: true }),
      rain: new THREE.MeshBasicMaterial({ color: "#eaf6ff", transparent: true, toneMapped: false, depthWrite: false }),
      table: std({ color: "#eef2f3" }),
      sky: new THREE.MeshBasicMaterial({ map: makeSkyTexture(C.skyTop, C.skyHorizon), fog: false, toneMapped: false }),
    };
  }, []);

  const sites = useMemo(() => houseSites(), []);
  const town = useMemo(() => {
    const walls = new THREE.InstancedMesh(geo.house, mat.house, sites.length);
    const roofs = new THREE.InstancedMesh(geo.roof, mat.roof, sites.length);
    const c = new THREE.Color();
    sites.forEach((s, i) => roofs.setColorAt(i, c.set(s.tint)));
    walls.frustumCulled = false;
    roofs.frustumCulled = false;
    walls.castShadow = true;
    roofs.castShadow = true;
    return { walls, roofs };
  }, [geo, mat, sites]);

  const RAIN_N = 340;
  const rain = useMemo(() => {
    const m = new THREE.InstancedMesh(geo.streak, mat.rain, RAIN_N);
    m.frustumCulled = false;
    return m;
  }, [geo, mat]);

  // ---- このコマの状態を、材質と配置に写す ----
  const lid = clamp(f.cut);
  const lidOpacity = 1 - lid;
  mat.groundLid.opacity = lidOpacity;
  mat.soilLid.opacity = lidOpacity;
  mat.riverLid.opacity = lidOpacity;
  [f.tone, f.edo, f.ara].forEach((k, i) => {
    mat.glow[i].opacity = clamp(k);
    mat.big[i].emissiveIntensity = 0.15 + 0.75 * clamp(k);
  });
  mat.inner.emissiveIntensity = 0.15 + 0.9 * clamp(f.inner);
  mat.innerWide.opacity = clamp(f.swell) * 0.92;
  mat.rain.opacity = clamp(f.rain) * 0.6;

  // 家：広がり具合に合わせて、下から生えるように建つ
  {
    const dummy = new THREE.Object3D();
    sites.forEach((s, i) => {
      const k = clamp((f.town - s.th) / 0.07);
      const e = k <= 0 ? 0 : 1 - Math.pow(1 - k, 3);
      // 手前を切り取ったあとは、切り口より手前の家は出さない
      const hidden = s.z > REGION.cutZ - 0.9 && lid > 0.5;
      dummy.position.set(s.x * RU, s.y * RU, s.z * RU);
      dummy.rotation.set(0, s.rot, 0);
      dummy.scale.set(hidden ? 0 : e > 0 ? 1 : 0, hidden ? 0 : e, hidden ? 0 : e > 0 ? 1 : 0);
      dummy.updateMatrix();
      town.walls.setMatrixAt(i, dummy.matrix);
      town.roofs.setMatrixAt(i, dummy.matrix);
    });
    town.walls.instanceMatrix.needsUpdate = true;
    town.roofs.instanceMatrix.needsUpdate = true;
  }

  // 雨：決まった場所から、くり返し落ちてくる
  if (f.rain > 0.01) {
    const dummy = new THREE.Object3D();
    const zMax = lid > 0.5 ? REGION.cutZ - 1 : REGION.z1 - 4;
    for (let i = 0; i < RAIN_N; i++) {
      const x = -52 + hash(i, 1) * 104;
      const z = -34 + hash(i, 2) * (zMax + 34);
      const span = 30;
      const y = 32 - ((time * 26 + hash(i, 3) * span) % span);
      dummy.position.set((x + (32 - y) * 0.12) * RU, y * RU, z * RU);
      dummy.rotation.set(0, 0, 0.12);
      dummy.updateMatrix();
      rain.setMatrixAt(i, dummy.matrix);
    }
    rain.instanceMatrix.needsUpdate = true;
  }

  const pondY = H.floor - 0.2 + (H.pondMax - H.floor + 0.2) * clamp(f.pond);
  const pondZ1 = lid > 0.5 ? REGION.cutZ - 0.03 : REGION.z1 - 1;
  const swellLift = 0.34 * clamp(f.swell) * RU;

  return (
    <group>
      <mesh position={[0, 330, -2600]} material={mat.sky}>
        <planeGeometry args={[9000, 1500]} />
      </mesh>
      {/* 机 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, REGION.base * RU - 0.05, 0]} material={mat.table} receiveShadow>
        <planeGeometry args={[9000, 9000]} />
      </mesh>

      {/* ---------- 奥の半分（いつも見える） ---------- */}
      <mesh geometry={geo.back} material={mat.ground} receiveShadow castShadow />
      <mesh geometry={geo.sidesBack} material={mat.soil} />
      <mesh geometry={geo.cutFace} material={mat.soil} />
      {geo.big.map((g, i) => (
        <mesh key={`b${i}`} geometry={g.back} material={mat.big[i]} />
      ))}
      {geo.inner.map((g, i) => (
        <mesh key={`i${i}`} geometry={g.back} material={mat.inner} />
      ))}
      {f.swell > 0.01 ? <mesh geometry={geo.innerWide} material={mat.innerWide} position={[0, swellLift, 0]} renderOrder={2} /> : null}
      {geo.bigGlow.map((g, i) => ([f.tone, f.edo, f.ara][i] > 0.01 ? <mesh key={`g${i}`} geometry={g} material={mat.glow[i]} renderOrder={2} /> : null))}

      {/* ---------- 手前の半分（切り取るときに取り払う） ---------- */}
      {lid < 0.999 ? (
        <group position={[0, -60 * lid * lid, 0]}>
          <mesh geometry={geo.front} material={mat.groundLid} receiveShadow />
          <mesh geometry={geo.sidesFront} material={mat.soilLid} />
          {geo.big.map((g, i) => (
            <mesh key={`bf${i}`} geometry={g.front} material={mat.riverLid} />
          ))}
          {geo.inner.map((g, i) => (
            <mesh key={`if${i}`} geometry={g.front} material={mat.riverLid} />
          ))}
        </group>
      ) : null}

      {/* 街 */}
      <primitive object={town.walls} />
      <primitive object={town.roofs} />

      {/* たまった水（皿の低いところから満ちていく） */}
      {f.pond > 0.01 ? (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, pondY * RU, ((REGION.z0 + 6 + pondZ1) / 2) * RU]} material={mat.pond} renderOrder={3}>
            <planeGeometry args={[124 * RU, (pondZ1 - REGION.z0 - 6) * RU]} />
          </mesh>
          {lid > 0.5 ? (
            // 切り口に見える、水の断面
            <mesh position={[-2 * RU, ((H.floor - 0.6 + pondY) / 2) * RU, (REGION.cutZ - 0.02) * RU]} material={mat.pond} renderOrder={3}>
              <planeGeometry args={[70 * RU, (pondY - H.floor + 0.6) * RU]} />
            </mesh>
          ) : null}
        </group>
      ) : null}

      {f.rain > 0.01 ? <primitive object={rain} /> : null}
    </group>
  );
};

