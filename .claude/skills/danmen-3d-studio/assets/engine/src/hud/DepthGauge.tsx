import React from "react";
import { C, FONT } from "../theme";
import { Mole } from "./Mole";

/**
 * 深さメーター。画面の左に立つ物差しで、いま見ている深さを指す。
 * このチャンネルのすべての動画で使う「共通の目盛り」。
 */
export type Milestone = { depth: number; label: string; k: number };

export const GAUGE_TOP = 152;
const TOP = GAUGE_TOP;
const HEIGHT = 790;
const MAX = 80;
export const GAUGE_Y0 = 70; // 0m の位置（枠の上端から）
const Y0 = GAUGE_Y0;
export const GAUGE_PX = (HEIGHT - Y0 - 34) / MAX;
const PX = GAUGE_PX;
const LEFT = 40;
const BASE_W = 112;
/** 物差しの台の右端（画面の px）。この左側には札や文字を置かない */
export const GAUGE_RIGHT = LEFT + BASE_W;

export const DepthGauge: React.FC<{ depth: number; opacity: number; milestones?: Milestone[]; blink?: number }> = ({
  depth,
  opacity,
  milestones = [],
  blink = 0,
}) => {
  if (opacity <= 0.001) {
    return null;
  }
  const y = Y0 + depth * PX;
  const ticks: React.ReactNode[] = [];
  for (let d = 0; d <= MAX; d += 5) {
    const major = d % 10 === 0;
    const passed = d <= depth + 0.01;
    ticks.push(
      <div key={d} style={{ position: "absolute", top: Y0 + d * PX - 1.5, left: 0, width: 96, height: 3 }}>
        <div
          style={{
            position: "absolute",
            right: 0,
            width: major ? 30 : 14,
            height: 3,
            borderRadius: 2,
            background: passed ? C.yellow : "rgba(255,255,255,0.55)",
          }}
        />
        {major ? (
          <div
            style={{
              position: "absolute",
              right: 40,
              top: -15,
              fontFamily: FONT.num,
              fontWeight: 600,
              fontSize: 26,
              lineHeight: "32px",
              color: passed ? C.yellow : "rgba(255,255,255,0.78)",
            }}
          >
            {d}
          </div>
        ) : null}
      </div>,
    );
  }
  return (
    <div style={{ position: "absolute", left: LEFT, top: TOP, width: 420, height: HEIGHT, opacity, transform: `translateX(${(1 - opacity) * -60}px)` }}>
      {/* 物差しの台 */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: BASE_W,
          height: HEIGHT,
          borderRadius: 16,
          background: "rgba(10,13,16,0.80)",
          border: "2px solid rgba(255,255,255,0.14)",
          boxShadow: "0 8px 30px rgba(0,0,0,0.35)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 14,
          width: BASE_W,
          textAlign: "center",
          fontFamily: FONT.jp,
          fontWeight: 900,
          fontSize: 22,
          letterSpacing: "0.08em",
          color: "rgba(255,255,255,0.86)",
        }}
      >
        深さ<span style={{ fontFamily: FONT.num, fontWeight: 600, marginLeft: 4, fontSize: 20, color: "rgba(255,255,255,0.6)" }}>m</span>
      </div>
      {ticks}
      {/* 降りてきたぶんだけ色がつく帯 */}
      <div style={{ position: "absolute", left: 100, top: Y0, width: 6, height: Math.max(0, y - Y0), borderRadius: 3, background: C.yellow }} />

      {/* 通り道のしるし */}
      {milestones.map((m) =>
        m.k > 0.001 ? (
          <div
            key={m.depth}
            style={{
              position: "absolute",
              left: 348,
              top: Y0 + m.depth * PX - 26,
              height: 52,
              padding: "0 22px",
              display: "flex",
              alignItems: "center",
              borderRadius: 26,
              background: "rgba(10,13,16,0.82)",
              border: "2px solid rgba(255,255,255,0.22)",
              color: "#fff",
              fontFamily: FONT.jp,
              fontWeight: 900,
              fontSize: 28,
              whiteSpace: "nowrap",
              opacity: m.k,
              transform: `translateX(${(1 - m.k) * -24}px)`,
            }}
          >
            {m.label}
          </div>
        ) : null,
      )}

      {/* いまの深さを指す札 */}
      <div style={{ position: "absolute", left: 104, top: y - 40, height: 80, display: "flex", alignItems: "center" }}>
        <div style={{ width: 0, height: 0, borderTop: "13px solid transparent", borderBottom: "13px solid transparent", borderRight: `18px solid ${C.yellow}` }} />
        <div
          style={{
            height: 80,
            padding: "0 16px 0 6px",
            display: "flex",
            alignItems: "center",
            borderRadius: 14,
            background: C.yellow,
            color: C.ink,
            boxShadow: "0 6px 18px rgba(0,0,0,0.4)",
          }}
        >
          <Mole size={66} blink={blink} style={{ marginTop: -4 }} />
          <div style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 60, lineHeight: "80px", minWidth: 66, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
            {Math.round(depth)}
          </div>
          <div style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 30, marginLeft: 3, marginTop: 20 }}>m</div>
        </div>
      </div>
    </div>
  );
};
