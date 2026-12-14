import { AbsoluteFill, Img, staticFile, useVideoConfig } from "remotion";
import { FONT, tint } from "../lib/brand";
import { easeOut, lerp, popIn, ramp } from "../lib/tl";
import outlineJson from "../data/chars_o.json";

/**
 * エピソードで使い回す画面の部品（第2話から）。
 * 第1話（ep01/Ep01.tsx）は、同じ部品を自分の中に持ったまま残してある。
 */

export const INK = "#16181d";
export const YELLOW = "#ffd84a";
export const RED = "#e0452c";
export const PINK = "#f06292";
export const MEDAL = { 1: "#e0a614", 2: "#9aa6b2", 3: "#c0763a" } as Record<number, string>;

/** 文字幅のめやす（全角=1、半角=0.58） */
export const em = (s: string) => [...s].reduce((a, ch) => a + (/[ -~]/.test(ch) ? 0.58 : 1), 0);
export const fit = (lines: string[], maxW: number, cap: number) =>
  Math.min(cap, Math.floor(maxW / Math.max(1, ...lines.map(em))));
export const pop = (t: number, at: number, dur = 0.2) => (t < at ? 0 : popIn(ramp(t, at, at + dur)));
export const edge = (px: number, color: string): React.CSSProperties => ({
  WebkitTextStroke: `${px}px ${color}`,
  paintOrder: "stroke fill",
});

/** 拍に合わせた小さな弾み（拍の頭で1、すぐ0へ） */
export type BeatTL = { grid0: number; bpm: number; segments: { jan?: number }[] };
export const beatPulse = (t: number, tl: BeatTL) => {
  const stop = tl.segments.find((s) => s.jan)?.jan ?? Infinity;
  if (t < tl.grid0 || t > stop) {
    return 0;
  }
  const ph = ((t - tl.grid0) / (60 / tl.bpm)) % 1;
  return Math.exp(-ph * 5);
};

// ---------------------------------------------------------------- キャラクターの動き
/**
 * 1枚絵のキャラクターを「生きて見せる」ための動き。すべて時刻 t から計算する（乱数なし）。
 * 返す transform は Cutout にそのまま渡す（回転・伸び縮みの中心は足もと）。
 *   呼吸・ゆらゆら（いつも）／拍に合わせて弾む／話す：声の区切りごとに跳ねて、しゃべる間は小刻みに揺れ、相手の方へ傾く
 *   跳ねる（ポーズが変わる時）／くるっと回って跳ぶ（発表）／ぶるぶる震える（驚き・ツッコミ）
 */
export type Talk = { start: number; end: number; phrases?: { start: number; end: number }[] };
export type Move = {
  seed?: number;
  beat?: BeatTL;
  talks?: (Talk | undefined)[];
  hops?: number[];
  spins?: number[];
  shakes?: [number, number][];
  /** 話すときに傾く向き（+1=右、-1=左） */
  lean?: number;
  /** 動きの大きさ（既定 1） */
  amp?: number;
};
const bell = (x: number) => (x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x));

/** ため → 伸びて上がる → 着地でつぶれる。y は 0〜1（上がる量）、sx・sy は伸び縮み */
export const jumpOf = (dt: number, air: number) => {
  const prep = 0.07;
  const land = 0.18;
  if (dt < 0 || dt > prep + air + land) {
    return { y: 0, sx: 1, sy: 1 };
  }
  if (dt < prep) {
    const c = Math.sin((Math.PI / 2) * (dt / prep));
    return { y: 0, sx: 1 + 0.07 * c, sy: 1 - 0.11 * c };
  }
  if (dt < prep + air) {
    const p = (dt - prep) / air;
    const st = Math.abs(Math.cos(Math.PI * p));
    return { y: Math.sin(Math.PI * p), sx: 1 - 0.05 * st, sy: 1 + 0.09 * st };
  }
  const q = (dt - prep - air) / land;
  const c = Math.sin(Math.PI * q) * (1 - 0.4 * q);
  return { y: 0, sx: 1 + 0.08 * c, sy: 1 - 0.12 * c };
};

export const beatPhase = (t: number, tl: BeatTL) => {
  const stop = tl.segments.find((s) => s.jan)?.jan ?? Infinity;
  if (t < tl.grid0 || t > stop) {
    return -1;
  }
  return ((t - tl.grid0) / (60 / tl.bpm)) % 1;
};

export type MoveParts = { x: number; y: number; rot: number; sx: number; sy: number; turn: number };
export const moveParts = (t: number, h: number, m: Move): MoveParts => {
  const k = (h / 860) * (m.amp ?? 1);
  const s = m.seed ?? 0;
  let x = 0;
  let y = 0;
  let rot = 0;
  let sx = 1;
  let sy = 1;
  let turn = 1;
  // 呼吸とゆらゆら
  const br = Math.sin(t * 2.7 + s * 1.3);
  sy *= 1 + 0.014 * br;
  sx *= 1 - 0.007 * br;
  rot += 1.4 * Math.sin(t * 1.8 + s * 2.1) * (m.amp ?? 1);
  // 話す
  let talkEnv = 0;
  for (const tk of m.talks ?? []) {
    if (!tk || t < tk.start - 0.1 || t > tk.end + 0.35) {
      continue;
    }
    const env = ramp(t, tk.start - 0.08, tk.start + 0.06) * (1 - ramp(t, tk.end - 0.05, tk.end + 0.3));
    talkEnv = Math.max(talkEnv, env);
    const ph = tk.phrases?.length ? tk.phrases : [{ start: tk.start, end: tk.end }];
    ph.forEach((p, i) => {
      const j = jumpOf(t - (p.start - 0.06), 0.2);
      y -= 30 * k * j.y;
      sx *= j.sx;
      sy *= j.sy;
      if (t >= p.start && t <= p.end) {
        const pe = ramp(t, p.start, p.start + 0.05) * (1 - ramp(t, p.end - 0.06, p.end));
        y -= 7 * k * Math.abs(Math.sin((t - p.start) * Math.PI * 6.2)) * pe;
        rot += (i % 2 ? -1.6 : 1.6) * pe * (m.amp ?? 1);
      }
    });
    rot += (m.lean ?? 0) * 3.2 * env * (m.amp ?? 1);
    sx *= 1 + 0.025 * env;
    sy *= 1 + 0.025 * env;
  }
  // 拍に合わせて弾む（話している間は控えめ）
  if (m.beat) {
    const b = beatPhase(t, m.beat);
    if (b >= 0) {
      const w = 1 - 0.7 * talkEnv;
      const ph = (b + (s % 1) * 0.15) % 1;
      y -= 9 * k * bell(ph < 0.5 ? ph * 2 : 0) * w;
      const dip = Math.exp(-b * 9);
      sy *= 1 - 0.03 * dip * w;
      sx *= 1 + 0.015 * dip * w;
    }
  }
  // 跳ねる
  for (const at of m.hops ?? []) {
    const j = jumpOf(t - at, 0.24);
    y -= 42 * k * j.y;
    sx *= j.sx;
    sy *= j.sy;
  }
  // くるっと回って跳ぶ
  for (const at of m.spins ?? []) {
    const j = jumpOf(t - at, 0.44);
    y -= 130 * k * j.y;
    sx *= j.sx;
    sy *= j.sy;
    const p = ramp(t, at + 0.07, at + 0.07 + 0.44);
    if (p > 0 && p < 1) {
      turn = Math.cos(2 * Math.PI * easeOut(p));
      if (Math.abs(turn) < 0.08) {
        turn = turn < 0 ? -0.08 : 0.08;
      }
    }
  }
  // 震える
  for (const [a, b] of m.shakes ?? []) {
    if (t >= a && t <= b + 0.2) {
      const e = ramp(t, a, a + 0.04) * (1 - ramp(t, b - 0.1, b + 0.2));
      x += Math.sin((t - a) * 80) * 9 * k * e;
      rot += Math.sin((t - a) * 55) * 1.5 * e;
    }
  }
  return { x, y, rot, sx, sy, turn };
};
export const moveCss = (m: MoveParts) =>
  `translate(${m.x.toFixed(2)}px, ${m.y.toFixed(2)}px) rotate(${m.rot.toFixed(3)}deg) scale(${(m.sx * m.turn).toFixed(4)}, ${m.sy.toFixed(4)})`;
export const moveOf = (t: number, h: number, m: Move) => moveCss(moveParts(t, h, m));
/** 体にくっつけた物（王冠・？など）を、体と一緒に動かす。feetY=足もと、y0=くっつけた高さ */
export const follow = (m: MoveParts, feetY: number, y0: number) => {
  const d = feetY - y0;
  const r = (m.rot * Math.PI) / 180;
  return `translate(${(m.x + d * Math.sin(r)).toFixed(2)}px, ${(m.y + d * (1 - m.sy * Math.cos(r))).toFixed(2)}px) rotate(${m.rot.toFixed(2)}deg)`;
};

/** 体にくっつけた物を包む。x・y0=くっつけた位置 */
export const Follow: React.FC<{ m: MoveParts; feetY: number; x: number; y0: number; children: React.ReactNode }> = ({ m, feetY, x, y0, children }) => (
  <AbsoluteFill style={{ transform: follow(m, feetY, y0), transformOrigin: `${x}px ${y0}px` }}>{children}</AbsoluteFill>
);

/** 弾みながら横から入ってくる（dx は残りの距離、dy は弾み） */
export const hopIn = (t: number, at: number, dur: number, dist: number, hops = 3) => {
  const p = ramp(t, at, at + dur);
  return { dx: (1 - easeOut(p)) * dist, dy: p < 1 ? -Math.abs(Math.sin(Math.PI * hops * p)) * 46 * (1 - p * 0.5) : 0, o: ramp(t, at, at + 0.08) };
};

// ---------------------------------------------------------------- キャラクター（白フチつきの切り抜き）
export const CH = { w: outlineJson.width, h: outlineJson.height, pad: outlineJson.pad, feet: 1021, head: 45 };
const BOXES = outlineJson.images as Record<string, { box: number[] }>;

/** cx=体の中心、feetY=足もと、h=元の絵の高さを画面で何pxにするか。dark=1 で真っ黒（シルエット） */
export const Cutout: React.FC<{
  id: string;
  cx: number;
  feetY: number;
  h: number;
  transform?: string;
  opacity?: number;
  dark?: number;
  flip?: boolean;
}> = ({ id, cx, feetY, h, transform, opacity, dark = 0, flip = false }) => {
  const k = h / CH.h;
  return (
    <div
      style={{
        position: "absolute",
        left: cx - (CH.w * k) / 2,
        top: feetY - CH.feet * k,
        width: CH.w * k,
        height: h,
        transform: `${transform ?? ""}${flip ? " scaleX(-1)" : ""}`,
        transformOrigin: `50% ${(CH.feet / CH.h) * 100}%`,
        opacity,
        filter: `drop-shadow(0 14px 12px rgba(0,0,0,${0.22 * (1 - dark * 0.5)}))`,
      }}
    >
      <Img
        src={staticFile(`chars_o/${id}.webp`)}
        style={{
          position: "absolute",
          left: -CH.pad * k,
          top: -CH.pad * k,
          width: (CH.w + 2 * CH.pad) * k,
          height: (CH.h + 2 * CH.pad) * k,
          maxWidth: "none",
          filter: dark > 0 ? `brightness(${(1 - dark) ** 2})` : undefined,
        }}
      />
    </div>
  );
};

/** 絵の中の頭のてっぺん（画面の座標）。吹き出しのしっぽの向け先に使う */
export const headOf = (id: string, cx: number, feetY: number, h: number) => {
  const box = BOXES[id]?.box ?? [100, 45, 600, 1020];
  const k = h / CH.h;
  return { x: cx + ((box[0] + box[2]) / 2 - CH.w / 2) * k, y: feetY - (CH.feet - box[1]) * k, w: (box[2] - box[0]) * k };
};

// ---------------------------------------------------------------- 舞台（明るいグレー＋光のすじ）
const STREAKS = [
  { x: 0.05, w: 0.075, o: 0.55 },
  { x: 0.19, w: 0.035, o: 0.4 },
  { x: 0.31, w: 0.1, o: 0.5 },
  { x: 0.5, w: 0.05, o: 0.36 },
  { x: 0.64, w: 0.12, o: 0.5 },
  { x: 0.82, w: 0.045, o: 0.4 },
  { x: 0.92, w: 0.085, o: 0.46 },
];

export const Stage: React.FC<{ t: number; color?: string; glowX?: number; glowY?: number; glow?: number }> = ({
  t,
  color,
  glowX = 0.3,
  glowY = 0.58,
  glow = 0.8,
}) => {
  const { width: W, height: H } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "linear-gradient(180deg,#f5f5f8 0%,#e3e4ea 46%,#c8cad3 100%)", overflow: "hidden" }}>
      {STREAKS.map((s, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            top: -H * 0.1,
            height: H * 1.2,
            left: s.x * W + Math.sin(t * 0.4 + i * 1.7) * W * 0.012,
            width: s.w * W,
            transform: "skewX(-9deg)",
            background: "linear-gradient(90deg,rgba(255,255,255,0) 0%,rgba(255,255,255,0.95) 50%,rgba(255,255,255,0) 100%)",
            opacity: s.o,
          }}
        />
      ))}
      {color ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse 58% 62% at ${glowX * 100}% ${glowY * 100}%, ${tint(color, 62)} 0%, rgba(255,255,255,0) 72%)`,
            opacity: glow,
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};

/** 下（top=true なら上）の黒ぼかし。キャラクターより上、文字より下に重ねる */
export const Shade: React.FC<{ o?: number; from?: number; top?: boolean }> = ({ o = 1, from = 46, top = false }) => (
  <AbsoluteFill
    style={{
      background: `linear-gradient(${top ? 0 : 180}deg,rgba(0,0,0,0) ${from}%,rgba(0,0,0,0.62) ${from + (100 - from) * 0.5}%,rgba(0,0,0,0.93) 100%)`,
      opacity: o,
    }}
  />
);

/** 後ろでゆっくり回る光の放射（発表の瞬間） */
export const Sunburst: React.FC<{ t: number; cx: number; cy: number; r: number; color: string; o: number }> = ({ t, cx, cy, r, color, o }) => {
  const rays = 16;
  const d = Array.from({ length: rays }, (_, i) => {
    const a0 = ((i * 2) / (rays * 2)) * Math.PI * 2;
    const a1 = ((i * 2 + 1) / (rays * 2)) * Math.PI * 2;
    return `M 0 0 L ${Math.cos(a0) * r} ${Math.sin(a0) * r} L ${Math.cos(a1) * r} ${Math.sin(a1) * r} Z`;
  }).join(" ");
  return (
    <svg
      width={r * 2}
      height={r * 2}
      viewBox={`${-r} ${-r} ${r * 2} ${r * 2}`}
      style={{ position: "absolute", left: cx - r, top: cy - r, opacity: o, transform: `rotate(${t * 14}deg)` }}
    >
      <defs>
        <radialGradient id={`sb${Math.round(cx)}${Math.round(cy)}`}>
          <stop offset="0%" stopColor="#fff" stopOpacity={0.95} />
          <stop offset="35%" stopColor={tint(color, 55)} stopOpacity={0.8} />
          <stop offset="100%" stopColor={tint(color, 35)} stopOpacity={0} />
        </radialGradient>
      </defs>
      <path d={d} fill={`url(#sb${Math.round(cx)}${Math.round(cy)})`} />
    </svg>
  );
};

/** 紙吹雪（乱数を使わず、番号から位置を決める） */
export const Confetti: React.FC<{ t: number; at: number; W: number; H: number; n?: number }> = ({ t, at, W, H, n = 70 }) => {
  if (t < at) {
    return null;
  }
  const s = t - at;
  const colors = ["#e0a614", "#f06292", "#4fc3f7", "#81c784", "#ffd84a", "#ba68c8"];
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: n }, (_, i) => {
        const h1 = Math.sin(i * 12.9898) * 43758.5453;
        const r1 = h1 - Math.floor(h1);
        const h2 = Math.sin(i * 78.233) * 12345.678;
        const r2 = h2 - Math.floor(h2);
        const x = r1 * W + Math.sin(s * 3 + i) * 30;
        const y = -40 + s * (H * (0.35 + r2 * 0.4)) - 60 * r2;
        const w = 14 + r2 * 14;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: w,
              height: w * 0.45,
              background: colors[i % colors.length],
              transform: `rotate(${s * 360 * (0.6 + r1) + i * 40}deg)`,
              opacity: Math.min(1, 3 - s),
              borderRadius: 2,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

/** 王冠（1〜3位） */
export const Crown: React.FC<{ x: number; y: number; w: number; color: string; rot?: number }> = ({ x, y, w, color, rot = -12 }) => (
  <svg width={w} height={w * 0.72} viewBox="0 0 100 72" style={{ position: "absolute", left: x, top: y, transform: `rotate(${rot}deg)`, overflow: "visible" }}>
    <path d="M6 62 L2 14 L28 36 L50 4 L72 36 L98 14 L94 62 Z" fill={color} stroke="#fff" strokeWidth={7} strokeLinejoin="round" />
    <path d="M6 62 L94 62" stroke="#fff" strokeWidth={7} />
    <circle cx="50" cy="40" r="7" fill="#fff" />
  </svg>
);

/** 大きな「？」（シルエットの上） */
export const QMark: React.FC<{ t: number; x: number; y: number; size: number; color?: string; o?: number }> = ({ t, x, y, size, color = "#fff", o = 1 }) => (
  <div
    style={{
      position: "absolute",
      left: x - size / 2,
      top: y - size / 2,
      width: size,
      height: size,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: FONT.ui,
      fontWeight: 900,
      fontSize: size,
      lineHeight: 1,
      color,
      opacity: o,
      transform: `translateY(${Math.sin(t * 4.2) * size * 0.04}px) rotate(${Math.sin(t * 2.1) * 6}deg)`,
      ...edge(Math.round(size * 0.08), INK),
      filter: "drop-shadow(0 8px 0 rgba(0,0,0,0.2))",
    }}
  >
    ？
  </div>
);

// ---------------------------------------------------------------- 吹き出し
export type Tail = { side: "left" | "right" | "top" | "bottom"; at: number; tipX: number; tipY: number; base?: number };

const balloonPath = (w: number, h: number, r: number, tail?: Tail) => {
  const b = (tail?.base ?? 56) / 2;
  const p: string[] = [`M ${r} 0`];
  if (tail?.side === "top") {
    p.push(`L ${tail.at - b} 0 L ${tail.tipX} ${tail.tipY} L ${tail.at + b} 0`);
  }
  p.push(`L ${w - r} 0 A ${r} ${r} 0 0 1 ${w} ${r}`);
  if (tail?.side === "right") {
    p.push(`L ${w} ${tail.at - b} L ${tail.tipX} ${tail.tipY} L ${w} ${tail.at + b}`);
  }
  p.push(`L ${w} ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h}`);
  if (tail?.side === "bottom") {
    p.push(`L ${tail.at + b} ${h} L ${tail.tipX} ${tail.tipY} L ${tail.at - b} ${h}`);
  }
  p.push(`L ${r} ${h} A ${r} ${r} 0 0 1 0 ${h - r}`);
  if (tail?.side === "left") {
    p.push(`L 0 ${tail.at + b} L ${tail.tipX} ${tail.tipY} L 0 ${tail.at - b}`);
  }
  p.push(`L 0 ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`);
  return p.join(" ");
};

/** しっぽの tipX/tipY は画面の座標、at は吹き出しの辺の上の位置（吹き出しの左上から） */
export const Balloon: React.FC<{
  t: number;
  at: number;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  stroke: string;
  color: string;
  lines: string[];
  cap: number;
  hl?: string;
  tail?: Tail;
  chip?: { text: string; bg: string; color: string };
  padX?: number;
  o?: number;
}> = ({ t, at, x, y, w, h, fill, stroke, color, lines, cap, hl, tail, chip, padX = 50, o = 1 }) => {
  if (t < at) {
    return null;
  }
  const s = 0.7 + 0.3 * pop(t, at, 0.2);
  const local = tail ? { ...tail, tipX: tail.tipX - x, tipY: tail.tipY - y } : undefined;
  const size = fit(lines, w - padX * 2, cap);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: h,
        transform: `scale(${s})`,
        transformOrigin: local ? `${local.tipX}px ${local.tipY}px` : "50% 50%",
        opacity: ramp(t, at, at + 0.06) * o,
      }}
    >
      <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", filter: "drop-shadow(0 12px 0 rgba(0,0,0,0.14))" }}>
        <path d={balloonPath(w, h, Math.min(56, h / 2.4), local)} fill={fill} stroke={stroke} strokeWidth={9} strokeLinejoin="round" />
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: FONT.ui,
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1.28,
          color,
          whiteSpace: "nowrap",
          letterSpacing: "0.01em",
        }}
      >
        {lines.map((ln, i) => {
          const k = hl ? ln.indexOf(hl) : -1;
          return (
            <div key={i}>
              {k < 0 || !hl ? (
                ln
              ) : (
                <>
                  {ln.slice(0, k)}
                  <span style={{ backgroundImage: `linear-gradient(transparent 66%, ${YELLOW} 66%, ${YELLOW} 94%, transparent 94%)` }}>{hl}</span>
                  {ln.slice(k + hl.length)}
                </>
              )}
            </div>
          );
        })}
      </div>
      {chip ? (
        <div
          style={{
            position: "absolute",
            left: 30,
            top: -30,
            background: chip.bg,
            color: chip.color,
            fontFamily: FONT.ui,
            fontWeight: 900,
            fontSize: 36,
            lineHeight: 1,
            padding: "10px 20px 12px",
            borderRadius: 999,
            border: "5px solid #fff",
            boxShadow: "0 4px 10px rgba(0,0,0,0.25)",
            whiteSpace: "nowrap",
          }}
        >
          {chip.text}
        </div>
      ) : null}
    </div>
  );
};

// ---------------------------------------------------------------- 大きな白い明朝体（ツッコミ・見出し）
export const Telop: React.FC<{
  t: number;
  at: number;
  lines: string[];
  cx: number;
  bottom?: number;
  top?: number;
  maxW: number;
  cap: number;
  slam?: boolean;
  sub?: string;
  subSize?: number;
  color?: string;
  o?: number;
}> = ({ t, at, lines, cx, bottom, top, maxW, cap, slam = true, sub, subSize = 56, color = "#fff", o = 1 }) => {
  if (t < at) {
    return null;
  }
  const size = fit(lines, maxW, cap);
  const p = easeOut(ramp(t, at, at + 0.13));
  const scale = slam ? lerp(1.9, 1, p) : lerp(1.08, 1, p);
  return (
    <div
      style={{
        position: "absolute",
        left: cx - maxW / 2 - 100,
        width: maxW + 200,
        bottom,
        top,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        transform: `scale(${scale}) rotate(${slam ? -2 : 0}deg)`,
        transformOrigin: "50% 70%",
        opacity: ramp(t, at, at + 0.05) * o,
      }}
    >
      {sub ? (
        <div
          style={{
            fontFamily: FONT.ui,
            fontWeight: 900,
            fontSize: subSize,
            color: "#fff",
            lineHeight: 1.2,
            whiteSpace: "nowrap",
            marginBottom: subSize * 0.12,
            textShadow: "0 0 12px rgba(0,0,0,0.9), 0 3px 0 rgba(0,0,0,0.7)",
            ...edge(Math.round(subSize * 0.14), "rgba(0,0,0,0.72)"),
          }}
        >
          {sub}
        </div>
      ) : null}
      {lines.map((ln, i) => (
        <div
          key={i}
          style={{
            fontFamily: FONT.mincho,
            fontWeight: 900,
            fontSize: size,
            lineHeight: 1.14,
            color,
            whiteSpace: "nowrap",
            letterSpacing: "0.01em",
            textShadow: "0 0 18px rgba(0,0,0,0.85), 0 6px 0 rgba(0,0,0,0.6)",
            ...edge(Math.max(3, Math.round(size * 0.05)), "rgba(0,0,0,0.6)"),
          }}
        >
          {ln}
        </div>
      ))}
    </div>
  );
};

/** 白い札（注意書き・問いかけ） */
export const NoteChip: React.FC<{
  t: number;
  at: number;
  x: number;
  y: number;
  size: number;
  text: string;
  center?: boolean;
  bg?: string;
  color?: string;
  rot?: number;
}> = ({ t, at, x, y, size, text, center = true, bg = "#fff", color = INK, rot = 0 }) =>
  t < at ? null : (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `${center ? "translateX(-50%) " : ""}rotate(${rot}deg) scale(${0.8 + 0.2 * pop(t, at, 0.18)})`,
        background: bg,
        color,
        fontFamily: FONT.ui,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1,
        padding: `${size * 0.42}px ${size * 0.7}px ${size * 0.46}px`,
        borderRadius: 999,
        whiteSpace: "nowrap",
        border: `4px solid ${INK}`,
        boxShadow: "0 6px 0 rgba(0,0,0,0.16)",
      }}
    >
      {text}
    </div>
  );
