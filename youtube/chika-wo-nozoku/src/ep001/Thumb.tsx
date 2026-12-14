import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, useVideoConfig } from "remotion";
import { fontsReady } from "../fonts";
import { Mole } from "../hud/Mole";
import type { CamPose } from "../lib/camera";
import { projectPolygon } from "../lib/project";
import { C, FONT } from "../theme";
import { PUMP, SHAFT, SHAFT_XS, TANK } from "./layout";
import { DRY } from "./types";
import { Stage } from "./Stage";

/**
 * 第1話のサムネイル（1280×720）。動画と同じ 3D の舞台を、別の位置から 1 枚だけ撮る。
 * 題名＝問い（なぜ柱は 500 トンもあるのか）、サムネイル＝答えのかけら（浮くから）。
 * 絵は「地下水にひたった箱を、下から水が押し上げている」断面の図。
 */

/** 撮る位置。地上の木が上に少し見え、床の下に矢印を置く余白が残る高さ。 */
const POSE: CamPose = { p: [-6, -6, 66], t: [-30, -16, 0], fov: 36 };

/** 地下水面の高さ（m）。台本の計算と同じ「底より 10m 上」という仮定で描く。 */
const WATER_TABLE = TANK.yFloor + 10;
const WALL = 2.5;

const stroke = (px: number, color = "#0a0d10"): React.CSSProperties => ({
  WebkitTextStroke: `${px}px ${color}`,
  paintOrder: "stroke fill",
});

/** 断面（z = 0 の面）の上に描く図：地下水の青と、押し上げる矢印 */
const Diagram: React.FC<{ pose: CamPose; width: number; height: number }> = ({ pose, width, height }) => {
  const poly = (pts: [number, number][]) => {
    const q = projectPolygon(
      pose,
      pts.map(([x, y]) => [x, y, 0.05]),
      width,
      height,
    );
    return q.length < 3 ? "" : `M${q.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" L")} Z`;
  };

  // 地下水にひたっている土。第1立坑・水槽・ポンプ室の中は塗らない（ひとつながりの穴として抜く）
  const left = SHAFT_XS[0] - SHAFT.r - WALL;
  const outer: [number, number][] = [
    [left, WATER_TABLE],
    [300, WATER_TABLE],
    [300, -130],
    [left, -130],
  ];
  const hole: [number, number][] = [
    [left, WATER_TABLE],
    [PUMP.x1 + WALL, WATER_TABLE],
    [PUMP.x1 + WALL, PUMP.yBottom - WALL],
    [PUMP.x0 - WALL, PUMP.yBottom - WALL],
    [PUMP.x0 - WALL, TANK.yFloor - WALL],
    [SHAFT_XS[0] + SHAFT.r + WALL, TANK.yFloor - WALL],
    [SHAFT_XS[0] + SHAFT.r + WALL, SHAFT.yBottom - WALL],
    [left, SHAFT.yBottom - WALL],
  ];

  // 押し上げる矢印
  const y0 = -39.5;
  const y1 = TANK.yFloor - WALL - 0.6;
  const head = 5;
  const hw = 4.1;
  const w = 1.7;
  // 文字とモグ主任にかからない、右側だけに置く
  const xs = [-24.5, -12.5, -0.5];
  const arrow = (x: number): [number, number][] => [
    [x - w, y0],
    [x - w, y1 - head],
    [x - hw, y1 - head],
    [x, y1],
    [x + hw, y1 - head],
    [x + w, y1 - head],
    [x + w, y0],
  ];

  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
      <path d={`${poly(outer)} ${poly(hole)}`} fillRule="evenodd" fill="rgba(30,150,245,0.6)" />
      {xs.map((x) => (
        <path key={x} d={poly(arrow(x))} fill="#ffffff" stroke="#0b3f73" strokeWidth={5} strokeLinejoin="round" />
      ))}
    </svg>
  );
};

export const Ep001Thumb: React.FC<{ overlay?: boolean }> = ({ overlay = true }) => {
  const { width, height } = useVideoConfig();
  const pose = POSE;

  const [handle] = useState(() => delayRender("fonts"));
  useEffect(() => {
    fontsReady.then(() => continueRender(handle)).catch(() => continueRender(handle));
  }, [handle]);

  return (
    <AbsoluteFill style={{ backgroundColor: C.dark }}>
      <Stage
        width={width}
        height={height}
        pose={pose}
        view="cut"
        lid={1}
        cutGlow={0}
        water={DRY}
        time={0}
        exposure={1}
        fog={{ color: "#dfe9ee", near: 900, far: 3000 }}
        hemi={1.15}
        sun={1.7}
        hall={300}
        extraPeople={[[-8, -3]]}
      />
      <Diagram pose={pose} width={width} height={height} />
      {overlay ? (
        <>
          {/* 文字の下地：左側だけ暗くして、文字と絵の両方を立てる */}
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to right, rgba(6,9,12,0.94) 0%, rgba(6,9,12,0.84) 30%, rgba(6,9,12,0) 58%)" }} />
          {/* 深さの札（毎回おなじ位置に出す、チャンネルの目印） */}
          <div
            style={{
              position: "absolute",
              left: 44,
              top: 38,
              height: 92,
              padding: "0 30px 0 26px",
              display: "flex",
              alignItems: "baseline",
              borderRadius: 14,
              background: C.yellow,
              color: C.ink,
              boxShadow: "0 6px 0 rgba(0,0,0,0.45)",
            }}
          >
            <span style={{ fontFamily: FONT.jp, fontWeight: 900, fontSize: 50, lineHeight: "92px" }}>地下</span>
            <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 82, lineHeight: "92px", marginLeft: 10 }}>22</span>
            <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 54, lineHeight: "92px", marginLeft: 4 }}>m</span>
          </div>
          {/* 主の言葉 */}
          <div style={{ position: "absolute", left: 40, top: 150, fontFamily: FONT.jp, fontWeight: 900, lineHeight: 1 }}>
            <div style={{ fontSize: 290, color: C.yellow, letterSpacing: "-0.02em", ...stroke(22), textShadow: "0 10px 0 rgba(0,0,0,0.55)" }}>浮く</div>
            <div style={{ fontSize: 168, color: "#fff", marginTop: 4, marginLeft: 6, ...stroke(18), textShadow: "0 8px 0 rgba(0,0,0,0.55)" }}>から。</div>
          </div>
          <Mole size={190} style={{ position: "absolute", left: 470, bottom: -34 }} />
        </>
      ) : null}
    </AbsoluteFill>
  );
};
