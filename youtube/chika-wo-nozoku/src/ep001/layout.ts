import type { VoidRect } from "../world/cap";
import type { Zone } from "../world/town";

/**
 * 第1話「首都圏外郭放水路」の 3D 模型の寸法と配置。単位はすべてメートル。
 * 地表が y = 0、地下はマイナス。手前（カメラ側）が +z、切り口は z = 0。
 *
 * 寸法は公式の数値（sources.md 参照）。ただし次の 2 点は見やすさのための模式化：
 *   - 立坑どうしの間隔（実際は全長 6.3km。ここでは 62m に縮めている）
 *   - 柱の並べ方、ポンプ・流入施設の細部
 */
export const TANK = { x0: -88.5, x1: 88.5, yFloor: -22, yCeil: -4, zHalf: 39 }; // 長さ177m × 幅78m × 高さ18m、床は地下22m
export const PILLAR = { len: 7, wid: 2, h: 18, rows: [-29.25, -9.75, 9.75, 29.25], cols: 15, count: 59 };
export const SHAFT = { r: 15, yTop: -2, yBottom: -70 }; // 内径約30m、深さ約70m
export const SHAFT_SPACING = 62;
export const SHAFT_XS = [0, 1, 2, 3, 4].map((i) => -100.5 - i * SHAFT_SPACING);
export const TUNNEL = { y: -50, r: 5 }; // 地下50m、内径約10m
export const PUMP = { x0: 88.5, x1: 126, yBottom: -26 };
export const CULVERT = { x0: 126, x1: 172, y0: -9, y1: -5 };
export const EDO = { x0: 172, x1: 256, bed: -7, level: -2.4 };
export const SMALL_RIVERS = SHAFT_XS.slice(1).map((xs) => ({ x0: xs + 24, x1: xs + 38, bed: -4, level: -3 }));
export const WEIR_CREST = -2.5; // 越流堤の高さ（これを超えた水だけが流れ込む）
/** 流入施設（川 → 越流堤 → 流入水路 → 立坑）の寸法。立坑の中心 xs からの距離で表す。細部は模式。 */
export const INLET = {
  /** 流入水路（暗渠）の範囲と、床・天井の高さ */
  ch0: SHAFT.r,
  ch1: 22.5,
  floor: -4.8,
  ceil: -1.4,
  /** 越流堤の範囲 */
  weir0: 22.5,
  weir1: 24,
  /** 越流堤が川に沿って続く長さ（奥行き） */
  len: 40,
  /** 流入水路に水が入ったときの水深 */
  depth: 1.3,
  /** スクリーン（ゴミを止める格子）の位置 */
  screen: 18.3,
};
export const WORLD = { x0: -600, x1: 420, capBottom: -130, zBack: -480, zFront: 250, far: 3200 };
export const ROAD = { z0: -69, z1: -55 };
export const PITCH = { w: 105, d: 68 };

export const VOIDS: VoidRect[] = [
  ...SHAFT_XS.map((xs) => ({ x0: xs - SHAFT.r, x1: xs + SHAFT.r, y0: SHAFT.yBottom, y1: SHAFT.yTop, wall: 2.5 })),
  { x0: SHAFT_XS[4], x1: SHAFT_XS[0], y0: TUNNEL.y - TUNNEL.r, y1: TUNNEL.y + TUNNEL.r, wall: 1.2 },
  { x0: TANK.x0, x1: TANK.x1, y0: TANK.yFloor, y1: TANK.yCeil, wall: 2.5 },
  { x0: PUMP.x0, x1: PUMP.x1, y0: PUMP.yBottom, y1: TANK.yCeil, wall: 2.5 },
  { x0: CULVERT.x0, x1: CULVERT.x1, y0: CULVERT.y0, y1: CULVERT.y1, wall: 1 },
  { x0: EDO.x0, x1: EDO.x1, y0: EDO.bed, y1: 0, wall: 0 },
  ...SMALL_RIVERS.map((r) => ({ x0: r.x0, x1: r.x1, y0: r.bed, y1: 0, wall: 0 })),
  // 川から立坑への流入口（越流堤つき）
  ...SHAFT_XS.slice(1).flatMap((xs) => [
    { x0: xs + SHAFT.r, x1: xs + 22.5, y0: -4.8, y1: -1.4, wall: 0.8 },
    // 越流堤の上は、空に向かって開いている（堤防のこの部分だけが低い）
    { x0: xs + 22.5, x1: xs + 24, y0: WEIR_CREST, y1: 0, wall: 0.8 },
  ]),
];

const riverStrips: Zone[] = [
  ...SMALL_RIVERS.map((r) => ({ x0: r.x0 - 6, x1: r.x1 + 6, z0: -9999, z1: 9999 })),
  { x0: EDO.x0 - 22, x1: EDO.x1 + 22, z0: -9999, z1: 9999 },
];
const shaftPads: Zone[] = SHAFT_XS.map((xs) => ({ x0: xs - 20, x1: xs + 20, z0: -22, z1: 22 }));
const facility: Zone = { x0: -84, x1: 138, z0: -52, z1: 52 };
const road: Zone = { x0: -9999, x1: 9999, z0: ROAD.z0 - 4, z1: ROAD.z1 + 4 };

export const AVOID: Zone[] = [...riverStrips, ...shaftPads, facility, road];

export const TOWN_BACK: Zone[] = [
  { x0: WORLD.x0, x1: EDO.x0 - 24, z0: WORLD.zBack, z1: ROAD.z0 - 8 },
  { x0: WORLD.x0, x1: EDO.x0 - 24, z0: ROAD.z1 + 6, z1: -6 },
  { x0: EDO.x1 + 24, x1: WORLD.x1, z0: WORLD.zBack, z1: -6 },
];
export const TOWN_FRONT: Zone[] = [
  { x0: WORLD.x0, x1: EDO.x0 - 24, z0: 6, z1: WORLD.zFront },
  { x0: EDO.x1 + 24, x1: WORLD.x1, z0: 6, z1: WORLD.zFront },
];

/** 柱の位置（底面の中心）。half = true のときは、切り口より奥（z < 0）の柱だけ。 */
export function pillarPositions(half: boolean) {
  const out: [number, number, number][] = [];
  const pitch = (TANK.x1 - TANK.x0) / PILLAR.cols;
  for (const z of PILLAR.rows) {
    for (let k = 0; k < PILLAR.cols; k++) {
      // 4列 × 15本 = 60本から 1 本を抜いて 59 本にしている（並べ方は模式）
      if (z === PILLAR.rows[3] && k === 0) {
        continue;
      }
      if (half && z > 0) {
        continue;
      }
      out.push([TANK.x0 + pitch * (k + 0.5), TANK.yFloor, z]);
    }
  }
  return out;
}
