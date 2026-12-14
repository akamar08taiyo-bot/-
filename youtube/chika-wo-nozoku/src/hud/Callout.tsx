import React from "react";
import { C, FONT } from "../theme";

export type P2 = { x: number; y: number };

/** 文の中の数字だけを、黄色の太い数字にする */
export const Num: React.FC<{ text: string; size: number; color?: string }> = ({ text, size, color = C.yellow }) => {
  const parts = text.split(/(\d+(?:\.\d+)?)/);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: size * 1.3, color, margin: "0 2px", lineHeight: 1 }}>
            {p}
          </span>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        ),
      )}
    </>
  );
};

const boxStyle = (size: number, accent: string): React.CSSProperties => ({
  padding: `${Math.round(size * 0.22)}px ${Math.round(size * 0.55)}px ${Math.round(size * 0.3)}px`,
  borderRadius: 12,
  background: "rgba(8,11,14,0.86)",
  borderLeft: `7px solid ${accent}`,
  boxShadow: "0 6px 20px rgba(0,0,0,0.35)",
  color: "#fff",
  fontFamily: FONT.jp,
  fontWeight: 900,
  fontSize: size,
  lineHeight: 1.25,
  whiteSpace: "nowrap",
});

/**
 * 3D の物を指す札。anchor（画面上の点）から線を引き、その先に札を置く。
 * k は出かたの進み具合（0〜1）。
 */
export const Callout: React.FC<{
  anchor: P2;
  dx: number;
  dy: number;
  text: string;
  sub?: string;
  k: number;
  size?: number;
  accent?: string;
  align?: "center" | "left" | "right";
}> = ({ anchor, dx, dy, text, sub, k, size = 36, accent = C.yellow, align = "center" }) => {
  if (k <= 0.001) {
    return null;
  }
  const lx = anchor.x + dx;
  const ly = anchor.y + dy;
  const kk = Math.min(1, k);
  const ex = anchor.x + dx * kk;
  const ey = anchor.y + dy * kk;
  const tx = align === "center" ? "-50%" : align === "left" ? "0%" : "-100%";
  const ty = dy < 0 ? "-100%" : "0%";
  return (
    <>
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <line x1={anchor.x} y1={anchor.y} x2={ex} y2={ey} stroke="rgba(0,0,0,0.55)" strokeWidth={7} strokeLinecap="round" />
        <line x1={anchor.x} y1={anchor.y} x2={ex} y2={ey} stroke="#fff" strokeWidth={3} strokeLinecap="round" />
        <circle cx={anchor.x} cy={anchor.y} r={9 * kk} fill={accent} stroke="#11161a" strokeWidth={3} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: lx,
          top: ly,
          transform: `translate(${tx}, ${ty}) scale(${0.85 + 0.15 * kk})`,
          transformOrigin: dy < 0 ? "50% 100%" : "50% 0%",
          opacity: kk,
        }}
      >
        <div style={boxStyle(size, accent)}>
          <div>
            <Num text={text} size={size} />
          </div>
          {sub ? (
            <div style={{ fontSize: size * 0.62, fontWeight: 700, color: "rgba(255,255,255,0.82)", marginTop: 2 }}>
              <Num text={sub} size={size * 0.62} color="#fff" />
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
};

/** 寸法線。a から b まで線を引き、まんなかに寸法を書く。k は線が伸びる進み具合。 */
export const DimLine: React.FC<{ a: P2; b: P2; text: string; k: number; size?: number; side?: 1 | -1; offset?: number }> = ({
  a,
  b,
  text,
  k,
  size = 40,
  side = 1,
  offset = 46,
}) => {
  if (k <= 0.001) {
    return null;
  }
  const kk = Math.min(1, k);
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const hx = ((b.x - a.x) / 2) * kk;
  const hy = ((b.y - a.y) / 2) * kk;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  // 線に直角な向き
  const nx = (-(b.y - a.y) / len) * side;
  const ny = ((b.x - a.x) / len) * side;
  const p0 = { x: mx - hx, y: my - hy };
  const p1 = { x: mx + hx, y: my + hy };
  const cap = 15;
  const stroke = (w: number, color: string) => (
    <g stroke={color} strokeWidth={w} strokeLinecap="round" fill="none">
      <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} />
      <line x1={p0.x - nx * cap} y1={p0.y - ny * cap} x2={p0.x + nx * cap} y2={p0.y + ny * cap} />
      <line x1={p1.x - nx * cap} y1={p1.y - ny * cap} x2={p1.x + nx * cap} y2={p1.y + ny * cap} />
    </g>
  );
  return (
    <>
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {stroke(9, "rgba(0,0,0,0.6)")}
        {stroke(4, C.yellow)}
      </svg>
      <div
        style={{
          position: "absolute",
          left: mx + nx * offset,
          top: my + ny * offset,
          transform: "translate(-50%, -50%)",
          opacity: Math.min(1, kk * 1.6),
          padding: `${Math.round(size * 0.12)}px ${Math.round(size * 0.45)}px ${Math.round(size * 0.2)}px`,
          borderRadius: 10,
          background: "rgba(8,11,14,0.86)",
          color: "#fff",
          fontFamily: FONT.jp,
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1.2,
          whiteSpace: "nowrap",
        }}
      >
        <Num text={text} size={size} />
      </div>
    </>
  );
};

/** 物に貼る小さな名札（線なし）。 */
export const Tag: React.FC<{ at: P2; text: string; k: number; size?: number; color?: string; bg?: string }> = ({
  at,
  text,
  k,
  size = 28,
  color = "#fff",
  bg = "rgba(8,11,14,0.82)",
}) => {
  if (k <= 0.001) {
    return null;
  }
  const kk = Math.min(1.08, k);
  return (
    <div
      style={{
        position: "absolute",
        left: at.x,
        top: at.y,
        transform: `translate(-50%, -50%) scale(${kk})`,
        opacity: Math.min(1, k),
        padding: `${Math.round(size * 0.14)}px ${Math.round(size * 0.5)}px ${Math.round(size * 0.22)}px`,
        borderRadius: 999,
        background: bg,
        color,
        fontFamily: FONT.jp,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.2,
        whiteSpace: "nowrap",
        boxShadow: "0 4px 14px rgba(0,0,0,0.3)",
      }}
    >
      <Num text={text} size={size} color={color} />
    </div>
  );
};
