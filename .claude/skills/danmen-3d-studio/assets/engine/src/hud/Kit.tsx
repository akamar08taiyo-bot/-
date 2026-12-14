import React from "react";
import { clamp } from "../lib/math";
import { C, FONT } from "../theme";
import { Num, P2 } from "./Callout";
import { shadowText } from "./anim";

/**
 * 本編（1章からあと）でくり返し使う、画面の部品。
 * 札・矢印・流れを表す点・章の札など。どれも k（0〜1）で出かたを決める。
 */
export const W = 1920;
export const H = 1080;

/** 画面いっぱいの作図面。矢印や線はこの中に描く。 */
export const Svg: React.FC<{ children: React.ReactNode; opacity?: number }> = ({ children, opacity = 1 }) => (
  <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", opacity }}>
    {children}
  </svg>
);

/** 大きな文字（白・影つき） */
export const big = (size: number): React.CSSProperties => ({
  fontFamily: FONT.jp,
  fontWeight: 900,
  fontSize: size,
  color: "#fff",
  textShadow: shadowText,
  whiteSpace: "nowrap",
  lineHeight: 1.2,
});

// ---------- 線と矢印 ----------

/** 折れ線の長さ（区間ごとの累計つき） */
function measure(points: P2[]) {
  const acc = [0];
  for (let i = 1; i < points.length; i++) {
    acc.push(acc[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  return { acc, total: acc[acc.length - 1] };
}

/** 折れ線の上の、始点から dist だけ進んだ点と、その向き */
export function pointAt(points: P2[], dist: number) {
  const { acc, total } = measure(points);
  const d = clamp(dist, 0, total);
  let i = 1;
  while (i < points.length - 1 && acc[i] < d) {
    i++;
  }
  const seg = acc[i] - acc[i - 1] || 1;
  const t = (d - acc[i - 1]) / seg;
  const a = points[i - 1];
  const b = points[i];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ang: Math.atan2(b.y - a.y, b.x - a.x), total };
}

/** 折れ線を、始点から k（0〜1）のところまでで切る */
export function cutPath(points: P2[], k: number): P2[] {
  if (points.length < 2) {
    return points;
  }
  const { acc, total } = measure(points);
  const d = clamp(k) * total;
  const out: P2[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    if (acc[i] <= d) {
      out.push(points[i]);
    } else {
      const seg = acc[i] - acc[i - 1] || 1;
      const t = (d - acc[i - 1]) / seg;
      out.push({ x: points[i - 1].x + (points[i].x - points[i - 1].x) * t, y: points[i - 1].y + (points[i].y - points[i - 1].y) * t });
      break;
    }
  }
  return out;
}

export const pathD = (points: P2[], close = false) =>
  points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") + (close ? " Z" : "");

/** 折れ線（黒いふちどりつき）。k で伸びる。head を指定すると先に矢じりがつく。Svg の中で使う。 */
export const Line: React.FC<{
  points: P2[];
  k?: number;
  color?: string;
  width?: number;
  dash?: string;
  dashOffset?: number;
  head?: number;
  opacity?: number;
  outline?: boolean;
}> = ({ points, k = 1, color = C.yellow, width = 5, dash, dashOffset = 0, head = 0, opacity = 1, outline = true }) => {
  if (k <= 0.001 || opacity <= 0.001 || points.length < 2) {
    return null;
  }
  const pts = cutPath(points, k);
  if (pts.length < 2) {
    return null;
  }
  const tip = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
  // 矢じりのぶんだけ、線を手前で止める
  const body = head > 0 ? [...pts.slice(0, -1), { x: tip.x - Math.cos(ang) * head * 0.8, y: tip.y - Math.sin(ang) * head * 0.8 }] : pts;
  const d = pathD(body);
  const wing = (s: number) => `${(tip.x - Math.cos(ang) * head + Math.sin(ang) * head * 0.62 * s).toFixed(1)},${(tip.y - Math.sin(ang) * head - Math.cos(ang) * head * 0.62 * s).toFixed(1)}`;
  const headPts = `${tip.x.toFixed(1)},${tip.y.toFixed(1)} ${wing(1)} ${wing(-1)}`;
  return (
    <g opacity={opacity}>
      {outline ? <path d={d} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={width + 5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} strokeDashoffset={dashOffset} /> : null}
      <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} strokeDashoffset={dashOffset} />
      {head > 0 ? <polygon points={headPts} fill={color} stroke={outline ? "rgba(0,0,0,0.55)" : "none"} strokeWidth={outline ? 2.5 : 0} strokeLinejoin="round" /> : null}
    </g>
  );
};

/** まっすぐな矢印。Svg の中で使う。 */
export const Arrow: React.FC<{ a: P2; b: P2; k?: number; color?: string; width?: number; head?: number; dash?: string; opacity?: number }> = ({
  a,
  b,
  k = 1,
  color = C.yellow,
  width = 7,
  head = 26,
  dash,
  opacity = 1,
}) => <Line points={[a, b]} k={k} color={color} width={width} head={head} dash={dash} opacity={opacity} />;

/**
 * 流れを表す点の列。折れ線に沿って、speed（px/秒）で進む。Svg の中で使う。
 * speed を変えれば「速い流れ」「ゆるやかな流れ」を描き分けられる。
 */
export const FlowDots: React.FC<{
  points: P2[];
  time: number;
  speed: number;
  gap?: number;
  r?: number;
  color?: string;
  k?: number;
  /** 点を進行方向に引きのばす倍率（速さの表現） */
  stretch?: number;
  /** 先頭がここ（0〜1）まで来ている、という進み具合。流れはじめの表現 */
  front?: number;
}> = ({ points, time, speed, gap = 46, r = 6, color = "#bfe9ff", k = 1, stretch = 1, front = 1 }) => {
  if (k <= 0.001 || points.length < 2) {
    return null;
  }
  const { total } = measure(points);
  const n = Math.floor(total / gap);
  const offset = (((time * speed) % gap) + gap) % gap;
  const out: React.ReactNode[] = [];
  for (let i = 0; i <= n; i++) {
    const dist = i * gap + offset;
    if (dist > total * front || dist > total) {
      continue;
    }
    const p = pointAt(points, dist);
    // 両端では小さくして、出入りを目立たせない
    const edge = Math.min(1, dist / 30, (total * front - dist) / 30);
    out.push(
      <ellipse
        key={i}
        cx={p.x}
        cy={p.y}
        rx={r * stretch * Math.max(0.2, edge)}
        ry={r * Math.max(0.2, edge)}
        transform={`rotate(${(p.ang * 180) / Math.PI} ${p.x} ${p.y})`}
        fill={color}
        stroke="rgba(6,40,70,0.75)"
        strokeWidth={2}
      />,
    );
  }
  return <g opacity={Math.min(1, k)}>{out}</g>;
};

// ---------- 札 ----------

/** 暗い地の板。図や数字をのせる。x, y は anchor で決めた基準点の位置。 */
export const Board: React.FC<{
  x: number;
  y: number;
  w?: number;
  k: number;
  anchor?: "tl" | "tr" | "tc" | "c" | "bl" | "br";
  title?: string;
  pad?: string;
  children?: React.ReactNode;
  from?: "up" | "down" | "left" | "right";
}> = ({ x, y, w, k, anchor = "tl", title, pad = "20px 30px 24px", children, from = "down" }) => {
  if (k <= 0.001) {
    return null;
  }
  const kk = Math.min(1, k);
  const tx = anchor === "tr" || anchor === "br" ? "-100%" : anchor === "tc" || anchor === "c" ? "-50%" : "0%";
  const ty = anchor === "c" ? "-50%" : anchor === "bl" || anchor === "br" ? "-100%" : "0%";
  const off = (1 - kk) * 22;
  const dx = from === "left" ? -off : from === "right" ? off : 0;
  const dy = from === "down" ? off : from === "up" ? -off : 0;
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `translate(${tx}, ${ty}) translate(${dx}px, ${dy}px)`, opacity: kk }}>
      <div
        style={{
          width: w,
          boxSizing: "border-box",
          padding: pad,
          borderRadius: 20,
          background: "rgba(8,11,14,0.88)",
          border: "2px solid rgba(255,255,255,0.14)",
          boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
          fontFamily: FONT.jp,
          color: "#fff",
        }}
      >
        {title ? <div style={{ fontWeight: 900, fontSize: 28, letterSpacing: "0.06em", color: "rgba(255,255,255,0.8)", marginBottom: 8, whiteSpace: "nowrap" }}>{title}</div> : null}
        {children}
      </div>
    </div>
  );
};

/** 黄色の丸い札（「答え①」など） */
export const Badge: React.FC<{ text: string; size?: number; bg?: string; color?: string; style?: React.CSSProperties }> = ({ text, size = 40, bg = C.yellow, color = C.ink, style }) => (
  <span
    style={{
      display: "inline-block",
      padding: `${Math.round(size * 0.1)}px ${Math.round(size * 0.55)}px ${Math.round(size * 0.18)}px`,
      borderRadius: 999,
      background: bg,
      color,
      fontFamily: FONT.jp,
      fontWeight: 900,
      fontSize: size,
      lineHeight: 1.25,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    <Num text={text} size={size} color={color} />
  </span>
);

/** 大きな一文（暗い地・左に黄色の帯）。問いや答えを出すときに使う。 */
export const Headline: React.FC<{
  text: React.ReactNode;
  x: number;
  y: number;
  k: number;
  size?: number;
  anchor?: "l" | "c" | "r";
  accent?: string;
  from?: "left" | "right" | "down";
}> = ({ text, x, y, k, size = 84, anchor = "c", accent = C.yellow, from = "down" }) => {
  if (k <= 0.001) {
    return null;
  }
  const kk = Math.min(1, k);
  const tx = anchor === "c" ? "-50%" : anchor === "r" ? "-100%" : "0%";
  const off = (1 - kk) * 40;
  const dx = from === "left" ? -off : from === "right" ? off : 0;
  const dy = from === "down" ? off * 0.5 : 0;
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `translate(${tx}, -50%) translate(${dx}px, ${dy}px)`, opacity: kk }}>
      <div style={{ ...big(size), padding: `${Math.round(size * 0.06)}px ${Math.round(size * 0.42)}px ${Math.round(size * 0.16)}px`, borderRadius: 18, background: "rgba(8,11,14,0.8)", borderLeft: `10px solid ${accent}` }}>{text}</div>
    </div>
  );
};

/** 出典や但し書きの小さな札（右上、チャンネル名の下） */
export const Source: React.FC<{ text: string; k: number; top?: number }> = ({ text, k, top = 112 }) =>
  k <= 0.001 ? null : (
    <div
      style={{
        position: "absolute",
        right: 44,
        top,
        padding: "5px 16px 7px",
        borderRadius: 8,
        background: "rgba(8,11,14,0.62)",
        color: "rgba(255,255,255,0.92)",
        fontFamily: FONT.jp,
        fontWeight: 700,
        fontSize: 23,
        whiteSpace: "nowrap",
        opacity: Math.min(1, k),
      }}
    >
      {text}
    </div>
  );

/** 画面のどこにでも置ける文字の札（線なし・角丸）。数字は自動で黄色の太字になる。 */
export const Label: React.FC<{
  x: number;
  y: number;
  text: string;
  sub?: string;
  k: number;
  size?: number;
  color?: string;
  bg?: string;
  anchor?: "l" | "c" | "r";
  numColor?: string;
  border?: string;
}> = ({ x, y, text, sub, k, size = 34, color = "#fff", bg = "rgba(8,11,14,0.86)", anchor = "c", numColor = C.yellow, border }) => {
  if (k <= 0.001) {
    return null;
  }
  const kk = Math.min(1.06, k);
  const tx = anchor === "c" ? "-50%" : anchor === "r" ? "-100%" : "0%";
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(${tx}, -50%) scale(${0.85 + 0.15 * kk})`,
        transformOrigin: anchor === "c" ? "50% 50%" : anchor === "r" ? "100% 50%" : "0% 50%",
        opacity: Math.min(1, k),
        padding: `${Math.round(size * 0.16)}px ${Math.round(size * 0.5)}px ${Math.round(size * 0.24)}px`,
        borderRadius: 12,
        background: bg,
        border: border ? `3px solid ${border}` : undefined,
        color,
        fontFamily: FONT.jp,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.25,
        whiteSpace: "nowrap",
        boxShadow: "0 6px 20px rgba(0,0,0,0.35)",
        textAlign: anchor === "c" ? "center" : anchor === "r" ? "right" : "left",
      }}
    >
      <div>
        <Num text={text} size={size} color={numColor} />
      </div>
      {sub ? (
        <div style={{ fontSize: size * 0.62, fontWeight: 700, color: "rgba(255,255,255,0.84)", marginTop: 2 }}>
          <Num text={sub} size={size * 0.62} color="#fff" />
        </div>
      ) : null}
    </div>
  );
};

/** 3D の絵を暗くする幕（上に図や数字をのせるとき） */
export const Dim: React.FC<{ k: number }> = ({ k }) => (k <= 0.001 ? null : <div style={{ position: "absolute", inset: 0, background: `rgba(6,8,10,${0.82 * Math.min(1, k)})` }} />);

/** 章の始まりに出す札。「いま、どの深さの、何の話か」と、全体の中での位置を示す。 */
export const ChapterCard: React.FC<{ n: number; total: number; depth: string; name: string; title: string; k: number; out: number }> = ({ n, total, depth, name, title, k, out }) => {
  const a = Math.min(1, k) * (1 - out);
  if (a <= 0.001) {
    return null;
  }
  const slide = (1 - Math.min(1, k)) * 40 - out * 30;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 330,
        height: 380,
        background: `linear-gradient(to bottom, rgba(6,8,10,0), rgba(6,8,10,${0.84 * a}) 22%, rgba(6,8,10,${0.84 * a}) 78%, rgba(6,8,10,0))`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        opacity: a,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", transform: `translateX(${slide}px)` }}>
        <div style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 54, lineHeight: "76px", color: C.ink, background: C.yellow, borderRadius: 14, padding: "0 22px" }}>{n}</div>
        <div style={{ ...big(58), marginLeft: 22, letterSpacing: "0.06em" }}>{name}</div>
        {depth ? (
          <div style={{ marginLeft: 26, padding: "4px 20px 8px", borderRadius: 999, border: `3px solid ${C.yellow}`, color: C.yellow, fontFamily: FONT.jp, fontWeight: 900, fontSize: 32, whiteSpace: "nowrap" }}>
            深さ <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 40 }}>{depth}</span>
          </div>
        ) : null}
      </div>
      {title ? <div style={{ ...big(104), marginTop: 14, letterSpacing: "0.03em", transform: `translateX(${-slide}px)` }}>{title}</div> : null}
      <div style={{ display: "flex", marginTop: 26 }}>
        {Array.from({ length: total }).map((_, i) => (
          <div
            key={i}
            style={{
              width: i + 1 === n ? 64 : 18,
              height: 10,
              borderRadius: 5,
              margin: "0 6px",
              background: i + 1 === n ? C.yellow : i + 1 < n ? "rgba(255,210,63,0.5)" : "rgba(255,255,255,0.28)",
            }}
          />
        ))}
      </div>
    </div>
  );
};
