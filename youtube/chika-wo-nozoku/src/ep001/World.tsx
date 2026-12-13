import React, { useMemo } from "react";
import * as THREE from "three";
import { C } from "../theme";
import { buildCap } from "../world/cap";
import { box, colored, groundPlane, merge, stadiumPillar, texturedRect, wallX, wallZ } from "../world/geo";
import {
  makeConcreteTexture,
  makeGrassTexture,
  makeHatchTexture,
  makePitchTexture,
  makeRoadTexture,
  makeSkyTexture,
  makeStrataTexture,
} from "../world/textures";
import { buildTown, treeRow } from "../world/town";
import {
  AVOID,
  CULVERT,
  EDO,
  INLET,
  PILLAR,
  PITCH,
  PUMP,
  ROAD,
  SHAFT,
  SHAFT_XS,
  SMALL_RIVERS,
  TANK,
  TOWN_BACK,
  TOWN_FRONT,
  TUNNEL,
  VOIDS,
  WEIR_CREST,
  WORLD,
  pillarPositions,
} from "./layout";
import type { Fx, View, Water } from "./types";

export type { View } from "./types";

export type WorldProps = {
  /** surface = 地上の街 / cut = 地面を切った断面 / inside = 調圧水槽の中 */
  view: View;
  /** 手前の地面の取り払い具合。0 = 閉じている、1 = 完全に取り払った */
  lid: number;
  /** 地面に引く「切り取り線」の光り具合 0〜1 */
  cutGlow: number;
  /** 水の状態（どこに、どれだけ水があるか） */
  water: Water;
  /** 章ごとの小道具への指示 */
  fx?: Fx;
  /** 経過秒（車の動きなどに使う） */
  time: number;
  /** 水槽の照明の強さ */
  hallLight: number;
  /** 追加で立たせる人の位置（床の上の x, z）。サムネイルで大きさを伝えるために使う */
  extraPeople?: [number, number][];
};

const FAR = WORLD.far;

/** 川の区切りで地面を帯に分ける（川の部分には地面を張らない）。weir = true のときは、越流堤の上にも張らない。 */
function groundStrips(weir = false) {
  const rivers = [...SMALL_RIVERS.map((r) => [r.x0 - (weir ? INLET.weir1 - INLET.weir0 : 0), r.x1]), [EDO.x0, EDO.x1]].sort((a, b) => a[0] - b[0]);
  const strips: [number, number][] = [];
  let x = -FAR;
  for (const [a, b] of rivers) {
    strips.push([x, a]);
    x = b;
  }
  strips.push([x, FAR]);
  return strips;
}

function repeatTex(base: THREE.Texture, u: number, v: number) {
  const t = base.clone();
  t.repeat.set(u, v);
  t.needsUpdate = true;
  return t;
}

/** 人（身長 1.7m）。大きさを伝えるために置く。 */
function personGeometry() {
  const legs = new THREE.CylinderGeometry(0.2, 0.18, 0.82, 6);
  legs.translate(0, 0.41, 0);
  const body = new THREE.CylinderGeometry(0.25, 0.22, 0.62, 6);
  body.translate(0, 1.13, 0);
  const head = new THREE.SphereGeometry(0.13, 8, 6);
  head.translate(0, 1.57, 0);
  const helmet = new THREE.SphereGeometry(0.16, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  helmet.translate(0, 1.6, 0);
  return merge([colored(legs, "#2c3e57"), colored(body, "#ff7a1a"), colored(head, "#f0c9a8"), colored(helmet, "#ffd23f")]);
}

/** ドロップシャフトの帯：1 周で下がる高さ、帯の太さ、周の数、いちばん上の高さ */
export const HELIX = { pitch: 20, band: 2.6, turns: 3, top: -5.2 };
/** 流れてくるゴミ（色と、止まる順番） */
const DEBRIS = ["#6b4f2a", "#3f7a3a", "#d9d2c0", "#8a6a3a", "#3f7a3a", "#6b4f2a"];

export const World: React.FC<WorldProps> = ({ view, lid, cutGlow, water, fx = {}, time, hallLight, extraPeople }) => {
  // ---- 模様と材質 ----
  const tex = useMemo(() => {
    const concrete = makeConcreteTexture();
    return {
      strata: makeStrataTexture(-WORLD.capBottom),
      grass: makeGrassTexture(),
      concrete,
      shaft: repeatTex(concrete, 3, 4.25),
      tunnel: repeatTex(concrete, 1, 4),
      hatch: makeHatchTexture(),
      road: makeRoadTexture(),
      pitch: makePitchTexture(),
      sky: makeSkyTexture(C.skyTop, C.skyHorizon),
    };
  }, []);

  const mat = useMemo(() => {
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...p });
    return {
      soil: std({ map: tex.strata }),
      hatch: std({ map: tex.hatch }),
      grass: std({ map: tex.grass }),
      grassLid: std({ map: tex.grass, transparent: true }),
      concreteLid: std({ map: tex.concrete, color: "#c9c3b8", transparent: true }),
      pitch: std({ map: tex.pitch }),
      pitchLid: std({ map: tex.pitch, transparent: true }),
      road: std({ map: tex.road }),
      town: std({ vertexColors: true }),
      townLid: std({ vertexColors: true, transparent: true }),
      concrete: std({ map: tex.concrete, color: "#c9c3b8", side: THREE.DoubleSide }),
      shaft: std({ map: tex.shaft, color: "#b9b3a8", side: THREE.DoubleSide }),
      tunnel: std({ map: tex.tunnel, color: "#b3ada2", side: THREE.DoubleSide }),
      pillar: std({ map: tex.concrete, color: "#d6d0c5" }),
      dark: std({ color: "#4d4a45", side: THREE.DoubleSide }),
      machine: std({ color: "#3f5d78", roughness: 0.6, metalness: 0.2 }),
      water: std({
        color: C.water,
        transparent: true,
        opacity: 0.62,
        roughness: 0.2,
        emissive: new THREE.Color("#0a4a78"),
        emissiveIntensity: 0.5,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      river: std({ color: "#55a9d8", roughness: 0.35 }),
      riverLid: std({ color: "#55a9d8", roughness: 0.35, transparent: true }),
      bank: std({ color: "#7c6248", side: THREE.DoubleSide }),
      steel: std({ color: "#2f363d", roughness: 0.5, metalness: 0.4 }),
      pumps: [0, 1, 2, 3].map(() => std({ color: "#3f5d78", roughness: 0.6, metalness: 0.2, emissive: new THREE.Color(C.yellow), emissiveIntensity: 0 })),
      foam: new THREE.MeshBasicMaterial({ color: "#d8f1ff", transparent: true, opacity: 0.9, toneMapped: false }),
      sky: new THREE.MeshBasicMaterial({ map: tex.sky, fog: false, toneMapped: false }),
      lamp: new THREE.MeshBasicMaterial({ color: "#fff0cf", toneMapped: false }),
      glow: new THREE.MeshBasicMaterial({ color: C.yellow, transparent: true, toneMapped: false }),
      outline: new THREE.LineBasicMaterial({ color: "#1c1814", transparent: true, opacity: 0.9 }),
      grid: new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.2 }),
      person: std({ vertexColors: true, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.06 }),
      deep: std({ color: "#090b0c" }),
      riverCut: std({ color: "#3d8fcc", roughness: 0.5, emissive: new THREE.Color("#0c3f6b"), emissiveIntensity: 0.35 }),
    };
  }, [tex]);

  // ---- 形 ----
  const geo = useMemo(() => {
    const cap = buildCap({ x0: WORLD.x0 - 400, x1: WORLD.x1 + 400, y0: WORLD.capBottom, y1: 0 }, VOIDS, {
      soilTile: 128,
      hatchTile: 4,
      gridStep: 10,
    });
    const strips = groundStrips();
    // 越流堤が続く区間（切り口から奥へ INLET.len）だけ、堤の上の地面を抜いておく
    const backGround = merge([
      ...strips.map(([a, b]) => groundPlane(a, b, -FAR, -INLET.len, 0, 16)),
      ...groundStrips(true).map(([a, b]) => groundPlane(a, b, -INLET.len, 0, 0, 16)),
    ]);
    const frontGround = merge(strips.map(([a, b]) => groundPlane(a, b, 0, FAR, 0, 16)));

    const townBack = buildTown(TOWN_BACK, AVOID, 101);
    const townFront = buildTown(TOWN_FRONT, AVOID, 202);

    // 川：水面と、両岸の土の壁
    const riverParts = (z0: number, z1: number) => {
      const water: THREE.BufferGeometry[] = [];
      const banks: THREE.BufferGeometry[] = [];
      for (const r of [...SMALL_RIVERS, EDO]) {
        const g = groundPlane(r.x0, r.x1, z0, z1, r.level, 16);
        g.deleteAttribute("uv");
        water.push(g);
        for (const x of [r.x0, r.x1]) {
          // 越流堤のある岸（小さな川の左岸、切り口から奥へ INLET.len）は、堤の高さまでしか壁がない
          const weirSide = r !== EDO && x === r.x0 && z1 <= 0;
          const parts = weirSide ? [wallZ(z0, -INLET.len, r.bed, 0, x, 16), wallZ(-INLET.len, z1, r.bed, WEIR_CREST, x, 16)] : [wallZ(z0, z1, r.bed, 0, x, 16)];
          for (const w of parts) {
            w.deleteAttribute("uv");
            banks.push(w);
          }
        }
      }
      return { water: merge(water), banks: merge(banks) };
    };

    // 越流堤の奥行き（川に沿って続く低い堤）と、その向こうの流入水路の口
    const weirXs = SHAFT_XS.slice(1);
    const weirBack = merge(
      weirXs.flatMap((xs) => [
        groundPlane(xs + INLET.weir0, xs + INLET.weir1, -INLET.len, 0, WEIR_CREST, 16),
        wallZ(-INLET.len, 0, INLET.ceil, 0, xs + INLET.weir0, 16),
        wallX(xs + INLET.weir0, xs + INLET.weir1, WEIR_CREST, 0, -INLET.len, 16),
      ]),
    );
    const weirMouth = merge(weirXs.map((xs) => wallZ(-INLET.len, 0, WEIR_CREST, INLET.ceil, xs + INLET.weir0 - 0.02, 16)));

    // 壁に沿って回りながら落ちる水（ドロップシャフト）。奥の半周ぶんの帯を、1 周ごとに 1 本ずつ作る
    const helixBand = () => {
      const R = SHAFT.r - 0.3;
      const seg = 36;
      const pos: number[] = [];
      for (let i = 0; i < seg; i++) {
        const at = (k: number, dy: number) => {
          const th = (k / seg) * Math.PI;
          return [R * Math.cos(th), -(HELIX.pitch / 2) * (k / seg) + dy, -R * Math.sin(th)];
        };
        const a = at(i, HELIX.band / 2);
        const b = at(i + 1, HELIX.band / 2);
        const c = at(i + 1, -HELIX.band / 2);
        const d = at(i, -HELIX.band / 2);
        pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.computeVertexNormals();
      return g;
    };

    // 江戸川の堤防
    const levees = (z0: number, z1: number) =>
      merge(
        [EDO.x0 - 16, EDO.x1 + 2].map((x) => box(14, 6, z1 - z0, x + 7, 0, (z0 + z1) / 2, "#86a85f")),
      );

    // 施設の建物（排水機場）と、立坑の上の小さな建物
    const buildings = merge([
      box(38, 14, 34, 108, 0, -28, "#e6e3dc"),
      box(40, 1.2, 36, 108, 14, -28, "#9aa0a6"),
      box(38, 3.2, 34.4, 108, 5, -28, "#b9c4cc"),
      box(12, 22, 12, 124, 0, -38, "#dcd8d0"),
      box(13, 1, 13, 124, 22, -38, "#8d9399"),
      ...SHAFT_XS.slice(1).flatMap((xs) => [box(14, 6, 10, xs - 4, 0, -14, "#dedad2"), box(15, 0.8, 11, xs - 4, 6, -14, "#8d9399")]),
    ]);

    // 立坑の地上の蓋（半円ずつ）
    const padHalf = (thetaStart: number) => {
      const g = new THREE.CircleGeometry(SHAFT.r + 2.5, 40, thetaStart, Math.PI);
      g.rotateX(-Math.PI / 2);
      return g;
    };

    const pillar = stadiumPillar(PILLAR.len, PILLAR.wid, PILLAR.h);
    {
      // 押し出しで作った形は模様の座標が m 単位なので、ほかの面と同じ 16m 単位にそろえる
      const uv = pillar.getAttribute("uv") as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) / 16, uv.getY(i) / 16);
      }
      uv.needsUpdate = true;
    }

    // 調圧水槽とポンプ室の内側の面。half = 切り口より奥だけ / full = 全体（中に入るとき）
    const tankShell = (z1: number) =>
      merge([
        groundPlane(TANK.x0, PUMP.x0, -TANK.zHalf, z1, TANK.yFloor, 16),
        groundPlane(PUMP.x0, PUMP.x1, -TANK.zHalf, z1, PUMP.yBottom, 16),
        groundPlane(TANK.x0, PUMP.x1, -TANK.zHalf, z1, TANK.yCeil, 16),
        wallZ(-TANK.zHalf, z1, PUMP.yBottom, TANK.yFloor, PUMP.x0, 16),
        wallZ(-TANK.zHalf, z1, PUMP.yBottom, TANK.yCeil, PUMP.x1, 16),
        wallX(TANK.x0, PUMP.x1, PUMP.yBottom, TANK.yCeil, -TANK.zHalf, 16),
        wallZ(-TANK.zHalf, -9, TANK.yFloor, TANK.yCeil, TANK.x0, 16),
        ...(z1 > 0
          ? [wallX(TANK.x0, PUMP.x1, PUMP.yBottom, TANK.yCeil, TANK.zHalf, 16), wallZ(9, TANK.zHalf, TANK.yFloor, TANK.yCeil, TANK.x0, 16)]
          : []),
      ]);

    return {
      cap,
      weirBack,
      weirMouth,
      helix: Array.from({ length: HELIX.turns }).map(helixBand),
      backGround,
      frontGround,
      townBack,
      townFront,
      riversBack: riverParts(-FAR, 0),
      riversFront: riverParts(0, FAR),
      leveesBack: levees(-900, 0),
      leveesFront: levees(0, 600),
      buildings,
      padBack: padHalf(0),
      padFront: padHalf(Math.PI),
      trees: merge([
        treeRow(-78, -50, 78, -50, 9, 5),
        treeRow(-80, -46, -80, -6, 9, 6),
        treeRow(EDO.x0 - 9, -400, EDO.x0 - 9, -4, 14, 7),
        treeRow(EDO.x1 + 9, -400, EDO.x1 + 9, -4, 14, 8),
      ]),
      treesFront: merge([treeRow(-80, 6, -80, 50, 9, 9), treeRow(-78, 52, 78, 52, 9, 10), treeRow(EDO.x0 - 9, 6, EDO.x0 - 9, 240, 14, 11)]),
      pitchBack: texturedRect(-PITCH.w / 2, PITCH.w / 2, -PITCH.d / 2, 0, 0.08, 0, 1, 0.5, 1),
      pitchFront: texturedRect(-PITCH.w / 2, PITCH.w / 2, 0, PITCH.d / 2, 0.08, 0, 1, 0, 0.5),
      road: texturedRect(-FAR, FAR, ROAD.z0, ROAD.z1, 0.12, -FAR / 32, FAR / 32, 0, 1),
      pillar,
      hallEnd: wallZ(-TANK.zHalf, TANK.zHalf, TANK.yFloor, TANK.yCeil, TANK.x1 - 0.5, 16),
      tankHalf: tankShell(0),
      tankFull: tankShell(TANK.zHalf),
      person: personGeometry(),
      shaftShell: new THREE.CylinderGeometry(SHAFT.r, SHAFT.r, SHAFT.yTop - SHAFT.yBottom, 56, 1, true, Math.PI / 2, Math.PI),
      shaftFull: new THREE.CylinderGeometry(SHAFT.r, SHAFT.r, SHAFT.yTop - SHAFT.yBottom, 56, 1, true),
      shaftBottom: padHalf(0),
      shaftWater: new THREE.CylinderGeometry(SHAFT.r - 0.15, SHAFT.r - 0.15, 1, 40, 1, false, Math.PI / 2, Math.PI),
      tunnelShell: (len: number) => {
        const g = new THREE.CylinderGeometry(TUNNEL.r, TUNNEL.r, len, 36, 1, true, Math.PI / 2, Math.PI);
        g.rotateZ(Math.PI / 2);
        return g;
      },
      tunnelWater: (len: number) => {
        const g = new THREE.CylinderGeometry(TUNNEL.r - 0.12, TUNNEL.r - 0.12, len, 28, 1, false, Math.PI / 2, Math.PI);
        g.rotateZ(Math.PI / 2);
        g.translate(len / 2, 0, 0); // 左端を原点にして、右へ伸ばせるようにする
        return g;
      },
    };
  }, []);

  // 柱はまとめて 1 つの物体として描く
  const pillars = useMemo(() => {
    const make = (half: boolean) => {
      const pos = pillarPositions(half);
      const m = new THREE.InstancedMesh(geo.pillar, mat.pillar, pos.length);
      const dummy = new THREE.Object3D();
      pos.forEach((p, i) => {
        dummy.position.set(p[0], p[1], p[2]);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      return m;
    };
    return { half: make(true), full: make(false) };
  }, [geo, mat]);

  // トンネルは、立坑と立坑のあいだの 4 区間
  const tunnelSegs = useMemo(() => {
    const segs: { x0: number; len: number; shell: THREE.BufferGeometry; water: THREE.BufferGeometry }[] = [];
    for (let i = 0; i < 4; i++) {
      const x0 = SHAFT_XS[i + 1] + SHAFT.r - 1;
      const x1 = SHAFT_XS[i] - SHAFT.r + 1;
      segs.push({ x0, len: x1 - x0, shell: geo.tunnelShell(x1 - x0), water: geo.tunnelWater(x1 - x0) });
    }
    return segs;
  }, [geo]);

  const inside = view === "inside";
  const showSurface = !inside;
  const lidOpacity = 1 - lid;
  mat.grassLid.opacity = lidOpacity;
  mat.pitchLid.opacity = lidOpacity;
  mat.townLid.opacity = lidOpacity;
  mat.riverLid.opacity = lidOpacity;
  mat.concreteLid.opacity = lidOpacity;
  mat.glow.opacity = cutGlow;

  // ---- 水の量（模式） ----
  const tunnelFill = (i: number) => water.tunnel[i] ?? 0;
  const tankDepth = water.tank;
  const riverRise = water.riverRise;
  const pumping = water.pump;
  const wob = Math.sin(time * 1.7) * 0.08;

  // 流入施設（川 → 越流堤 → 流入水路）の水
  const inflow = water.inflow;
  const smallLevel = SMALL_RIVERS[0].level + riverRise;
  const overH = Math.max(0, smallLevel - WEIR_CREST) * 0.75 * Math.min(1, inflow * 1.5);
  const chY = INLET.floor + INLET.depth * inflow;
  const helix = fx.helix ?? 0;
  (fx.pumpGlow ?? [0, 0, 0, 0]).forEach((k, i) => {
    mat.pumps[i].emissiveIntensity = 0.55 * k;
  });
  if (!fx.pumpGlow) {
    mat.pumps.forEach((m) => {
      m.emissiveIntensity = 0;
    });
  }
  geo.helix.forEach((g, b) => {
    g.setDrawRange(0, Math.round(36 * Math.min(1, Math.max(0, helix * HELIX.turns - b))) * 6);
  });

  const tankZ0 = -TANK.zHalf;
  const tankZ1 = inside ? TANK.zHalf : 0;
  const hallXs = [-80, -60, -40, -20, 0, 20, 40, 60, 80];

  return (
    <group>
      {/* 空 */}
      {showSurface ? (
        <mesh position={[0, 330, -2600]} material={mat.sky}>
          <planeGeometry args={[9000, 1500]} />
        </mesh>
      ) : null}

      {/* ---------- 地上（奥の半分。いつも見える） ---------- */}
      {showSurface ? (
        <group>
          <mesh geometry={geo.backGround} material={mat.grass} receiveShadow />
          <mesh geometry={geo.riversBack.water} material={mat.river} position={[0, riverRise, 0]} />
          <mesh geometry={geo.riversBack.banks} material={mat.bank} />
          <mesh geometry={geo.weirBack} material={mat.concrete} />
          <mesh geometry={geo.weirMouth} material={mat.dark} />
          <mesh geometry={geo.leveesBack} material={mat.town} />
          <mesh geometry={geo.road} material={mat.road} receiveShadow />
          <mesh geometry={geo.pitchBack} material={mat.pitch} receiveShadow />
          <mesh geometry={geo.townBack.houses} material={mat.town} castShadow />
          <mesh geometry={geo.townBack.greens} material={mat.town} castShadow />
          <mesh geometry={geo.trees} material={mat.town} castShadow />
          <mesh geometry={geo.buildings} material={mat.town} castShadow />
          {SHAFT_XS.map((xs) => (
            <mesh key={xs} geometry={geo.padBack} material={mat.concrete} position={[xs, 0.1, 0]} />
          ))}
          {/* 国道を走る車 */}
          {Array.from({ length: 16 }).map((_, i) => {
            const dir = i % 2 === 0 ? 1 : -1;
            const span = 1500;
            const speed = 14 + (i % 5) * 1.3;
            const x = ((((i * 97.3 + dir * speed * time) % span) + span) % span) - span / 2;
            const z = dir > 0 ? ROAD.z1 - 3.6 : ROAD.z0 + 3.6;
            const colors = ["#f4f1ea", "#c8372d", "#2f4f7f", "#e9b93a", "#3c3f44", "#dfe5ea"];
            return (
              <mesh key={i} position={[x, 0.95, z]}>
                <boxGeometry args={[i % 7 === 0 ? 9 : 4.4, i % 7 === 0 ? 2.8 : 1.5, 2]} />
                <meshStandardMaterial color={colors[i % colors.length]} roughness={0.6} />
              </mesh>
            );
          })}
        </group>
      ) : null}

      {/* ---------- 地上（手前の半分。地面を切るときに取り払う） ---------- */}
      {showSurface && lid < 0.999 ? (
        <group position={[0, -46 * lid * lid, 0]}>
          <mesh geometry={geo.frontGround} material={mat.grassLid} receiveShadow />
          <mesh geometry={geo.riversFront.water} material={mat.riverLid} position={[0, riverRise, 0]} />
          <mesh geometry={geo.leveesFront} material={mat.townLid} />
          <mesh geometry={geo.pitchFront} material={mat.pitchLid} receiveShadow />
          <mesh geometry={geo.townFront.houses} material={mat.townLid} castShadow={lid < 0.5} />
          <mesh geometry={geo.townFront.greens} material={mat.townLid} castShadow={lid < 0.5} />
          <mesh geometry={geo.treesFront} material={mat.townLid} castShadow={lid < 0.5} />
          {SHAFT_XS.map((xs) => (
            <mesh key={xs} geometry={geo.padFront} material={mat.concreteLid} position={[xs, 0.1, 0]} />
          ))}
        </group>
      ) : null}

      {/* 切り取り線 */}
      {showSurface && cutGlow > 0.01
        ? Array.from({ length: 44 }).map((_, i) => (
            <mesh key={i} position={[-258 + i * 12, 0.4, 0]} material={mat.glow}>
              <boxGeometry args={[7.5, 0.3, 1.5]} />
            </mesh>
          ))
        : null}

      {/* ---------- 断面（切り口） ---------- */}
      {showSurface ? (
        <group>
          <mesh geometry={geo.cap.soil} material={mat.soil} />
          <mesh geometry={geo.cap.concrete} material={mat.hatch} />
          <mesh material={mat.deep} position={[(WORLD.x0 + WORLD.x1) / 2, WORLD.capBottom - 400, -0.02]}>
            <planeGeometry args={[WORLD.x1 - WORLD.x0 + 800, 800.4]} />
          </mesh>
          <lineSegments geometry={geo.cap.grid} material={mat.grid} />
          <lineSegments geometry={geo.cap.outline} material={mat.outline} />
        </group>
      ) : null}

      {/* ---------- 立坑 ---------- */}
      {showSurface
        ? SHAFT_XS.map((xs, i) => (
            <group key={xs} position={[xs, 0, 0]}>
              <mesh geometry={geo.shaftShell} material={mat.shaft} position={[0, (SHAFT.yTop + SHAFT.yBottom) / 2, 0]} />
              <mesh geometry={geo.shaftBottom} material={mat.dark} position={[0, SHAFT.yBottom + 0.05, 0]} scale={[SHAFT.r / (SHAFT.r + 2.5), 1, SHAFT.r / (SHAFT.r + 2.5)]} />
              {(() => {
                const lv = water.shaft[i] ?? null;
                const shaftLevel = Math.max(SHAFT.yBottom, lv ?? SHAFT.yBottom);
                const shaftH = Math.max(0.01, shaftLevel - SHAFT.yBottom);
                // 壁に沿って落とす立坑（第3・第5）では、その方式に切り替わるにつれて、まっすぐ落ちる水が消える
                const spiral = i === 2 || i === 4 ? helix : 0;
                const fall = water.fall * (1 - spiral);
                const fallTop = inflow > 0.01 ? chY : -3;
                return (
                  <group>
                    {lv !== null ? <mesh geometry={geo.shaftWater} material={mat.water} position={[0, SHAFT.yBottom + shaftH / 2, 0]} scale={[1, shaftH, 1]} renderOrder={3} /> : null}
                    {/* 川から流れ落ちる水（第2〜第5立坑） */}
                    {i > 0 && fall > 0.01 ? (
                      <mesh material={mat.water} position={[SHAFT.r - 1.2, (shaftLevel + fallTop) / 2, -1.5]} scale={[fall, 1, fall]} renderOrder={3}>
                        <boxGeometry args={[1.6, Math.max(0.1, fallTop - shaftLevel), 3]} />
                      </mesh>
                    ) : null}
                    {/* 壁に沿って回りながら落ちる水（ドロップシャフト。模式図） */}
                    {spiral > 0.01
                      ? geo.helix.map((g, b) => {
                          const shown = Math.min(1, Math.max(0, spiral * HELIX.turns - b));
                          const y0 = HELIX.top - b * HELIX.pitch;
                          return (
                            <group key={b}>
                              <mesh geometry={g} material={mat.water} position={[0, y0, 0]} renderOrder={3} />
                              {[0, 1, 2].map((j) => {
                                const u = (time * 0.42 + j / 3 + b * 0.17) % 1;
                                if (u > shown) {
                                  return null;
                                }
                                const th = u * Math.PI;
                                const R = SHAFT.r - 0.9;
                                return (
                                  <mesh key={j} material={mat.foam} position={[R * Math.cos(th), y0 - (HELIX.pitch / 2) * u, -R * Math.sin(th)]} renderOrder={4}>
                                    <sphereGeometry args={[0.7, 10, 8]} />
                                  </mesh>
                                );
                              })}
                            </group>
                          );
                        })
                      : null}
                  </group>
                );
              })()}
            </group>
          ))
        : null}

      {/* ---------- トンネル ---------- */}
      {showSurface
        ? tunnelSegs.map((s, i) => (
            <group key={i}>
              <mesh geometry={s.shell} material={mat.tunnel} position={[s.x0 + s.len / 2, TUNNEL.y, 0]} />
              {tunnelFill(i) > 0.001 ? (
                <mesh geometry={s.water} material={mat.water} position={[s.x0, TUNNEL.y, 0]} scale={[tunnelFill(i), 1, 1]} renderOrder={3} />
              ) : null}
            </group>
          ))
        : null}

      {/* ---------- 調圧水槽 ---------- */}
      <group>
        <mesh geometry={inside ? geo.tankFull : geo.tankHalf} material={mat.concrete} />
        <primitive object={inside ? pillars.full : pillars.half} />
        {inside ? <mesh geometry={geo.hallEnd} material={mat.concrete} /> : null}

        {/* ポンプ（4台。配置は模式） */}
        {(inside ? [] : [0, 1, 2, 3]).map((i) => (
          <group key={i} position={[PUMP.x0 + 6 + i * 8.6, 0, -9 - (i % 2) * 14]}>
            <mesh material={mat.pumps[i]} position={[0, PUMP.yBottom + 7, 0]}>
              <cylinderGeometry args={[3, 3.6, 14, 20]} />
            </mesh>
            <mesh material={mat.pumps[i]} position={[0, PUMP.yBottom + 16.5, 0]}>
              <cylinderGeometry args={[1.5, 1.5, 6, 14]} />
            </mesh>
          </group>
        ))}

        {/* 照明（配置は模式） */}
        {hallXs.map((x) => (
          <group key={x}>
            <pointLight position={[x, TANK.yFloor + 9, inside ? 0 : -19.5]} color="#ffdcae" intensity={hallLight} distance={0} decay={2} />
            {(inside ? [-19.5, 0, 19.5] : [-19.5]).map((z) => (
              <mesh key={z} material={mat.lamp} position={[x, TANK.yCeil - 0.2, z]}>
                <boxGeometry args={[4, 0.25, 0.9]} />
              </mesh>
            ))}
          </group>
        ))}

        {/* 人 */}
        {[
          [-22, 0, 3.5],
          [-20.6, 0, 2.2],
          [34, 0, -6],
          [-58, 0, -16],
        ].map((p, i) => (
          <mesh key={i} geometry={geo.person} material={mat.person} position={[p[0], TANK.yFloor, inside ? p[2] : -Math.abs(p[2]) - 2]} />
        ))}
        {(extraPeople ?? []).map((p, i) => (
          <mesh key={`x${i}`} geometry={geo.person} material={mat.person} position={[p[0], TANK.yFloor, p[1]]} />
        ))}

        {/* 水槽の水 */}
        {tankDepth > 0.02 ? (
          <group>
            <mesh material={mat.water} position={[(TANK.x0 + PUMP.x1) / 2, TANK.yFloor + tankDepth / 2 + wob * 0.2, (tankZ0 + tankZ1) / 2]} renderOrder={3}>
              <boxGeometry args={[PUMP.x1 - TANK.x0 - 0.4, tankDepth, tankZ1 - tankZ0 - 0.4]} />
            </mesh>
            {/* ポンプ室は床が一段低いので、そのぶんも水で満ちる */}
            <mesh material={mat.water} position={[(PUMP.x0 + PUMP.x1) / 2, (PUMP.yBottom + TANK.yFloor) / 2, (tankZ0 + tankZ1) / 2]} renderOrder={3}>
              <boxGeometry args={[PUMP.x1 - PUMP.x0 - 0.4, TANK.yFloor - PUMP.yBottom, tankZ1 - tankZ0 - 0.4]} />
            </mesh>
          </group>
        ) : null}
      </group>

      {/* ---------- 排水（ポンプ → 江戸川） ---------- */}
      {showSurface ? (
        <group>
          <mesh material={mat.dark} position={[(CULVERT.x0 + CULVERT.x1) / 2, (CULVERT.y0 + CULVERT.y1) / 2, -4]}>
            <boxGeometry args={[CULVERT.x1 - CULVERT.x0, CULVERT.y1 - CULVERT.y0, 8]} />
          </mesh>
          {pumping > 0.01 ? (
            <mesh material={mat.water} position={[CULVERT.x0 + ((CULVERT.x1 - CULVERT.x0) * pumping) / 2, (CULVERT.y0 + CULVERT.y1) / 2 - 0.6, -3]} renderOrder={3}>
              <boxGeometry args={[(CULVERT.x1 - CULVERT.x0) * pumping, CULVERT.y1 - CULVERT.y0 - 1.4, 6]} />
            </mesh>
          ) : null}
          {/* 川の切り口（水の断面） */}
          {[...SMALL_RIVERS, EDO].map((r) => {
            const top = r.level + riverRise;
            return (
              <mesh key={r.x0} material={mat.riverCut} position={[(r.x0 + r.x1) / 2, (r.bed + top) / 2, -0.03]}>
                <planeGeometry args={[r.x1 - r.x0, top - r.bed]} />
              </mesh>
            );
          })}
          {/* 流入水路の奥の壁（空が透けて見えないようにする） */}
          {SHAFT_XS.slice(1).map((xs) => (
            <mesh key={xs} material={mat.dark} position={[xs + (INLET.ch0 + INLET.ch1) / 2, (INLET.floor + INLET.ceil) / 2, -3]}>
              <boxGeometry args={[INLET.ch1 - INLET.ch0, INLET.ceil - INLET.floor, 6]} />
            </mesh>
          ))}
          {/* 流入施設の水の断面：越流堤を越える水 → 流入水路 */}
          {inflow > 0.01
            ? SHAFT_XS.slice(1).map((xs) => (
                <group key={`in${xs}`}>
                  <mesh material={mat.riverCut} position={[xs + (INLET.ch0 + INLET.ch1) / 2, (INLET.floor + chY) / 2, 0.02]}>
                    <planeGeometry args={[INLET.ch1 - INLET.ch0, chY - INLET.floor]} />
                  </mesh>
                  {overH > 0.01 ? (
                    <group>
                      <mesh material={mat.riverCut} position={[xs + (INLET.weir0 + INLET.weir1) / 2, WEIR_CREST + overH / 2, 0.02]}>
                        <planeGeometry args={[INLET.weir1 - INLET.weir0, overH]} />
                      </mesh>
                      <mesh material={mat.riverCut} position={[xs + INLET.weir0 - 0.3, (chY + WEIR_CREST + overH) / 2, 0.02]}>
                        <planeGeometry args={[0.62, WEIR_CREST + overH - chY]} />
                      </mesh>
                    </group>
                  ) : null}
                </group>
              ))
            : null}
          {/* スクリーン（ゴミを止める格子）。細部は模式 */}
          {(fx.screen ?? 0) > 0.01
            ? SHAFT_XS.slice(1).flatMap((xs) =>
                [0, 1, 2, 3, 4, 5].map((j) => (
                  <mesh key={`sc${xs}-${j}`} material={mat.steel} position={[xs + INLET.screen + j * 0.34, (INLET.floor + INLET.ceil) / 2, 0.08]} rotation={[0, 0, -0.16]} scale={[1, fx.screen ?? 0, 1]}>
                    <boxGeometry args={[0.13, (INLET.ceil - INLET.floor) * 1.01, 0.12]} />
                  </mesh>
                )),
              )
            : null}
          {/* 流れてくるゴミ（第3立坑の入口だけ）。スクリーンで止まる */}
          {(fx.debris ?? 0) > 0.001
            ? DEBRIS.map((color, j) => {
                const xs = SHAFT_XS[2];
                const u = Math.min(1, Math.max(0, (fx.debris ?? 0) * 1.6 - j * 0.11));
                const stop = xs + INLET.screen + 2.5 + j * 0.46;
                const x = xs + 34 + (stop - (xs + 34)) * u;
                const d = x - xs;
                const y = d >= INLET.weir1 ? smallLevel : d >= INLET.weir0 ? WEIR_CREST + overH : d >= INLET.weir0 - 0.9 ? chY + ((WEIR_CREST + overH - chY) * (d - (INLET.weir0 - 0.9))) / 0.9 : chY;
                return (
                  <mesh key={`db${j}`} position={[x, y + 0.08, 0.12]} rotation={[0, 0, u < 1 ? Math.sin(time * 3 + j) * 0.25 : j * 0.5]}>
                    <boxGeometry args={[j % 2 === 0 ? 0.62 : 0.4, 0.24, 0.2]} />
                    <meshStandardMaterial color={color} roughness={0.9} />
                  </mesh>
                );
              })
            : null}
        </group>
      ) : null}
    </group>
  );
};
