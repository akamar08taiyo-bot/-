import { Audio } from "@remotion/media";
import { AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CHANNEL, FONT, TYPE_INFO, TYPE_ORDER, tint, type TypeCode } from "../../lib/brand";
import { CharCrop } from "../../lib/chars";
import { useFonts } from "../../lib/fonts";
import { easeInOut, easeOut, lerp, ramp } from "../../lib/tl";
import {
  Balloon,
  beatPhase,
  beatPulse,
  Confetti,
  Crown,
  Cutout,
  edge,
  em,
  fit,
  headOf,
  Follow,
  hopIn,
  INK,
  MEDAL,
  moveCss,
  moveOf,
  moveParts,
  NoteChip,
  PINK,
  pop,
  QMark,
  RED,
  Shade,
  Stage,
  Sunburst,
  Telop,
  YELLOW,
} from "../parts";
import scriptJson from "./script.json";
import tlShort1 from "./timeline.short1.json";
import tlShort2 from "./timeline.short2.json";
import tlShort3 from "./timeline.short3.json";
import tlWide from "./timeline.wide.json";

/**
 * 第2話「全16タイプを『察してほしい度』でランキング」
 *
 * 横長の本編（wide）と、縦の切り抜き3本（short1: TOP4／short2: ぜんぶ言っちゃう度TOP4／short3: 相性）。
 * 写真は使わず、16人のイラストだけで描く。
 * 1つの順位は「第○位（シルエット）→ 発表 → キャラのひとこと → ツッコミ」。上位3つは、発表の前にヒントとドラムロール。
 * 時刻はすべて timeline.<名前>.json（tools/build_rank.py が声から作る）から取る。秒は直書きしない。
 *
 * だれの言葉かは形で分ける（音を消していても分かるように）:
 *   キャラのひとこと … 白い吹き出し（フチはタイプの色）
 *   ナレーター … 画面下（または上）の大きな白い明朝体
 *   ヒント … 黄色いカード
 */

// ---------------------------------------------------------------- 型
type SegKind = "hook" | "title" | "tier" | "rank" | "match" | "tip" | "recap";
type Seg = {
  key: string;
  kind: SegKind;
  start: number;
  end: number;
  lines: string[];
  type?: TypeCode;
  rank?: number;
  mode?: "quick" | "normal" | "top";
  poses?: string[];
  ranks?: number[];
  roll?: number[];
  reveal?: number;
  jan?: number;
  first?: boolean;
  last?: boolean;
};
type TLine = {
  start: number;
  onset: number;
  end: number;
  role: string;
  seg: string;
  phrases: { kana: string; start: number; end: number }[];
};
export type TL = {
  program: string;
  layout: "wide" | "tall";
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  duration: number;
  bpm: number;
  grid0: number;
  segments: Seg[];
  lines: Record<string, TLine>;
};
type SLine = { role: string; text: string; disp: string[]; hl?: string; cue?: string };
type Prog = { layout: string; theme: string; board: TypeCode[] | null };

const script = scriptJson as unknown as {
  title: string;
  rank: TypeCode[];
  lines: Record<string, SLine>;
  programs: Record<string, Prog>;
};
const S = script.lines;

export const TIMELINES: Record<string, TL> = {
  wide: tlWide as unknown as TL,
  short1: tlShort1 as unknown as TL,
  short2: tlShort2 as unknown as TL,
  short3: tlShort3 as unknown as TL,
};

// ---------------------------------------------------------------- 画面の言葉
const TXT = {
  hint: "ヒント",
  note: "※16タイプのイメージで作った創作ランキング",
  noteLong: "※16タイプのイメージで作った創作ランキングです。人をタイプで決めつけません。",
  dai: "第",
  i: "位",
  hidden: "？？？？",
  stamp: "まさかの最下位！",
  top1: "察してほしい度1位",
  tipChip: "ワンポイント",
  tipNote: "※伝わり方は人それぞれ。ひとつの例です。",
  thumbMain: "察してほしい度",
  thumbRank: "ランキング",
  thumbSub: "全16タイプ",
  thumbQ: "1位は…？",
};

const ALL_TEXT =
  JSON.stringify(Object.values(S).map((l) => [l.disp, l.cue])) +
  JSON.stringify(Object.values(script.programs).map((p) => p.theme)) +
  Object.values(TXT).join("") +
  Object.values(TYPE_INFO)
    .map((i) => i.nick)
    .join("") +
  CHANNEL.name +
  "？！…—〜／・「」0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/";

const PRE = 0.1; // 絵は声より少し先に出す

// ---------------------------------------------------------------- 小さな道具
const lineOf = (tl: TL, seg: Seg, pre: string) => {
  const id = seg.lines.find((x) => x.startsWith(pre));
  return id ? { id, ...tl.lines[id] } : undefined;
};

/** まとめの一覧の顔：拍に合わせて、上から順に波のように弾む */
const faceBob = (t: number, tl: TL, i: number) => {
  const b = beatPhase(t, tl);
  if (b < 0) {
    return undefined;
  }
  const ph = (b + 1 - (i % 8) * 0.06) % 1;
  const up = ph < 0.5 ? Math.sin(Math.PI * ph * 2) : 0;
  return `translateY(${(-9 * up).toFixed(2)}px) rotate(${(4 * Math.sin(t * 2.4 + i)).toFixed(2)}deg)`;
};

/** 長い1行を、読点などのいちばん釣り合う位置で2行に分ける */
const splitLine = (s: string, maxEm: number): string[] => {
  if (em(s) <= maxEm) {
    return [s];
  }
  let best: string[] = [s];
  let score = Infinity;
  [...s].forEach((ch, i) => {
    const next = s[i + 1];
    const ok = "、。？！".includes(ch) || (ch === "」" && next === "と") || (ch === "と" && s[i - 1] === "」");
    if (!ok || i >= s.length - 1) {
      return;
    }
    const a = s.slice(0, i + 1);
    const b = s.slice(i + 1);
    const sc = Math.max(em(a), em(b));
    if (sc < score && em(b) > 1) {
      score = sc;
      best = [a, b];
    }
  });
  if (best.length === 1) {
    // 句読点で分けられないときは、まん中に近い「だけ・は・が・を・に・で・も」のあとで分ける
    const mid = em(s) / 2;
    let bd = Infinity;
    [...s].forEach((ch, i) => {
      const two = s.slice(i - 1, i + 1);
      const ok = two === "だけ" || ("はがをにでも".includes(ch) && i > 1 && i < s.length - 2);
      if (!ok) {
        return;
      }
      const a = s.slice(0, i + 1);
      const d = Math.abs(em(a) - mid);
      if (d < bd) {
        bd = d;
        best = [a, s.slice(i + 1)];
      }
    });
  }
  return best;
};
const splitAll = (lines: string[], maxEm: number) => lines.flatMap((l) => splitLine(l, maxEm));

/** タイプ名（4文字）を呼ぶ声の、1文字ごとの時刻 */
const letterTimes = (call: TLine) => {
  const ph = call.phrases;
  if (ph.length === 4) {
    return ph.map((p) => p.start);
  }
  if (ph.length === 2) {
    return ph.flatMap((p) => [p.start, (p.start + p.end) / 2]);
  }
  return [0, 1, 2, 3].map((i) => lerp(call.onset, call.end - 0.1, i / 4));
};

const revealOf = (tl: TL, r: number) =>
  tl.segments.find((s) => s.kind === "rank" && s.rank === r)?.reveal ?? Infinity;

const partnerOf = (tl: TL): TypeCode => {
  const m = tl.segments.find((s) => s.kind === "match");
  const id = m?.lines.find((x) => x.startsWith("K2_"));
  return (id ? id.slice(3) : script.rank[script.rank.length - 1]) as TypeCode;
};

// ---------------------------------------------------------------- 顔の丸、テーマの札
const Face: React.FC<{ type: TypeCode; size: number; ring?: number; ringColor?: string }> = ({
  type,
  size,
  ring = 3,
  ringColor = "#fff",
}) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: "50%",
      overflow: "hidden",
      background: tint(TYPE_INFO[type].color, 38),
      border: `${ring}px solid ${ringColor}`,
      boxSizing: "border-box",
      position: "relative",
      flexShrink: 0,
    }}
  >
    <CharCrop id={`${type}_01`} kind="face" width={size} style={{ position: "absolute", left: -ring, top: -ring }} />
  </div>
);

const Unknown: React.FC<{ size: number }> = ({ size }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: "50%",
      background: "#3a3d47",
      color: "#fff",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: FONT.ui,
      fontWeight: 900,
      fontSize: size * 0.6,
      lineHeight: 1,
      flexShrink: 0,
    }}
  >
    ？
  </div>
);

const Badge: React.FC<{ r: number; size: number }> = ({ r, size }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: "50%",
      background: MEDAL[r] ?? INK,
      color: "#fff",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: FONT.ui,
      fontWeight: 900,
      fontSize: size * (r >= 10 ? 0.5 : 0.6),
      lineHeight: 1,
      flexShrink: 0,
      boxShadow: MEDAL[r] ? "inset 0 -4px 0 rgba(0,0,0,0.18)" : undefined,
    }}
  >
    {r}
  </div>
);

const ThemeChip: React.FC<{ x: number; y: number; size: number; text: string }> = ({ x, y, size, text }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      background: INK,
      color: "#fff",
      fontFamily: FONT.ui,
      fontWeight: 900,
      fontSize: size,
      lineHeight: 1,
      padding: `${Math.round(size * 0.42)}px ${Math.round(size * 0.6)}px ${Math.round(size * 0.46)}px`,
      borderRadius: Math.round(size * 0.5),
      whiteSpace: "nowrap",
      boxShadow: "0 6px 14px rgba(0,0,0,0.22)",
    }}
  >
    {text}
  </div>
);

const SmallNote: React.FC<{ x: number; y: number; size: number; text: string; align?: "left" | "right" | "center"; o?: number }> = ({
  x,
  y,
  size,
  text,
  align = "left",
  o = 1,
}) => (
  <div
    style={{
      position: "absolute",
      left: align === "left" ? x : undefined,
      right: align === "right" ? x : undefined,
      top: y,
      width: align === "center" ? "100%" : undefined,
      textAlign: align,
      fontFamily: FONT.ui,
      fontWeight: 700,
      fontSize: size,
      lineHeight: 1.2,
      color: INK,
      whiteSpace: "nowrap",
      opacity: o,
      ...edge(Math.round(size * 0.22), "rgba(255,255,255,0.92)"),
    }}
  >
    {text}
  </div>
);

// ---------------------------------------------------------------- ランキング表
/** 横長: 右の列に16段。下から順に埋まる */
const BoardWide: React.FC<{ t: number; tl: TL; board: TypeCode[]; cur?: number; range?: number[] }> = ({
  t,
  tl,
  board,
  cur,
  range,
}) => {
  const x = 1588;
  const y0 = 86;
  const w = 306;
  const rh = 56;
  const gap = 4;
  const bump = beatPulse(t, tl);
  return (
    <>
      {board.map((ty, i) => {
        const r = i + 1;
        const at = revealOf(tl, r) - 0.04;
        const shown = t >= at;
        const now = cur === r;
        const inRange = range ? r <= range[0] && r >= range[1] : false;
        const flip = shown ? easeOut(ramp(t, at, at + 0.22)) : 1;
        const info = TYPE_INFO[ty];
        const border = now ? (shown ? info.color : YELLOW) : inRange ? YELLOW : "rgba(255,255,255,0)";
        return (
          <div
            key={ty}
            style={{
              position: "absolute",
              left: x,
              top: y0 + i * (rh + gap),
              width: w,
              height: rh,
              boxSizing: "border-box",
              borderRadius: 14,
              background: shown ? "#fff" : "rgba(255,255,255,0.62)",
              border: `4px solid ${border}`,
              boxShadow: now ? `0 0 0 3px #fff, 0 8px 16px rgba(0,0,0,0.28)` : "0 3px 8px rgba(0,0,0,0.12)",
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "0 10px",
              transform: `translateX(${now ? -26 - bump * 4 : 0}px) scale(${now ? 1.05 : 1})`,
              transformOrigin: "100% 50%",
              zIndex: now ? 2 : 1,
            }}
          >
            <Badge r={r} size={40} />
            <div style={{ display: "flex", alignItems: "center", gap: 10, transform: `scaleY(${flip})` }}>
              {shown ? <Face type={ty} size={44} ring={3} ringColor={info.color} /> : <Unknown size={44} />}
              <div
                style={{
                  fontFamily: FONT.ui,
                  fontWeight: 900,
                  fontSize: 34,
                  lineHeight: 1,
                  color: shown ? info.color : "#8a8d96",
                  letterSpacing: shown ? "0.02em" : "-0.08em",
                }}
              >
                {shown ? ty : TXT.hidden}
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
};

/** 縦: 上に4つの枠（左が1位） */
const BoardTall: React.FC<{ t: number; tl: TL; board: TypeCode[]; cur?: number }> = ({ t, tl, board, cur }) => {
  const x0 = 60;
  const y = 316;
  const n = board.length;
  const gap = 12;
  const sw = (860 - gap * (n - 1)) / n;
  const sh = 92;
  const bump = beatPulse(t, tl);
  return (
    <>
      {board.map((ty, i) => {
        const r = i + 1;
        const at = revealOf(tl, r) - 0.04;
        const shown = t >= at;
        const now = cur === r;
        const flip = shown ? easeOut(ramp(t, at, at + 0.22)) : 1;
        const info = TYPE_INFO[ty];
        return (
          <div
            key={ty}
            style={{
              position: "absolute",
              left: x0 + i * (sw + gap),
              top: y,
              width: sw,
              height: sh,
              boxSizing: "border-box",
              borderRadius: 18,
              background: shown ? "#fff" : "rgba(255,255,255,0.62)",
              border: `5px solid ${now ? (shown ? info.color : YELLOW) : "rgba(255,255,255,0)"}`,
              boxShadow: now ? "0 0 0 3px #fff, 0 8px 16px rgba(0,0,0,0.28)" : "0 3px 8px rgba(0,0,0,0.12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              transform: `translateY(${now ? 6 + bump * 3 : 0}px) scale(${now ? 1.06 : 1})`,
              zIndex: now ? 2 : 1,
            }}
          >
            <div
              style={{
                position: "absolute",
                left: -6,
                top: -22,
                background: MEDAL[r] ?? INK,
                color: "#fff",
                fontFamily: FONT.ui,
                fontWeight: 900,
                fontSize: 26,
                lineHeight: 1,
                padding: "6px 12px 7px",
                borderRadius: 999,
                border: "3px solid #fff",
                whiteSpace: "nowrap",
              }}
            >
              {r}
              {TXT.i}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, transform: `scaleY(${flip})` }}>
              {shown ? <Face type={ty} size={58} ring={3} ringColor={info.color} /> : <Unknown size={58} />}
              <div
                style={{
                  fontFamily: FONT.ui,
                  fontWeight: 900,
                  fontSize: 32,
                  lineHeight: 1,
                  color: shown ? info.color : "#8a8d96",
                  letterSpacing: shown ? "0" : "-0.1em",
                }}
              >
                {shown ? ty : "？？"}
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------- 順位の見出し・タイプ名・ヒント・ハンコ
const RankTitle: React.FC<{ t: number; at: number; r: number; size: number }> = ({ t, at, r, size }) => {
  const s = pop(t, at, 0.22);
  const medal = MEDAL[r];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-end",
        transform: `scale(${s})`,
        transformOrigin: "0% 80%",
        opacity: s > 0 ? 1 : 0,
        filter: "drop-shadow(0 8px 0 rgba(0,0,0,0.16))",
      }}
    >
      {medal ? (
        <div style={{ position: "relative", width: size * 0.95, height: size * 0.8, marginRight: size * 0.06, marginBottom: size * 0.1 }}>
          <Crown x={0} y={0} w={size * 0.95} color={medal} rot={-10} />
        </div>
      ) : null}
      <div
        style={{
          fontFamily: FONT.ui,
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1,
          color: medal ?? INK,
          whiteSpace: "nowrap",
          ...edge(Math.round(size * 0.12), "#fff"),
        }}
      >
        <span style={{ fontSize: size * 0.62 }}>{TXT.dai}</span>
        {r}
        <span style={{ fontSize: size * 0.62 }}>{TXT.i}</span>
      </div>
    </div>
  );
};

const TypeLabel: React.FC<{ t: number; type: TypeCode; call: TLine; size: number; nickBelow?: boolean; align?: "left" | "right" }> = ({
  t,
  type,
  call,
  size,
  nickBelow = false,
  align = "left",
}) => {
  const info = TYPE_INFO[type];
  const times = letterTimes(call);
  const nick = (
    <div
      style={{
        marginLeft: nickBelow ? 0 : size * 0.12,
        marginTop: nickBelow ? size * 0.06 : 0,
        background: info.color,
        color: "#fff",
        fontFamily: FONT.ui,
        fontWeight: 900,
        fontSize: Math.min(size * 0.3, (size * 2.2) / Math.max(4, info.nick.length)),
        lineHeight: 1,
        padding: `${size * 0.08}px ${size * 0.15}px ${size * 0.095}px`,
        borderRadius: 999,
        whiteSpace: "nowrap",
        border: "5px solid #fff",
        opacity: ramp(t, call.end - 0.25, call.end - 0.1),
        transform: `translateX(${(1 - easeOut(ramp(t, call.end - 0.25, call.end - 0.05))) * -24}px)`,
        boxShadow: "0 6px 12px rgba(0,0,0,0.2)",
      }}
    >
      {info.nick}
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: nickBelow ? "column" : "row", alignItems: nickBelow ? (align === "right" ? "flex-end" : "flex-start") : "center" }}>
      <div style={{ display: "flex" }}>
        {[...type].map((ch, i) => {
          const s = pop(t, times[i] - 0.06, 0.16);
          return (
            <span
              key={i}
              style={{
                display: "inline-block",
                fontFamily: FONT.ui,
                fontWeight: 900,
                fontSize: size,
                lineHeight: 1,
                color: info.color,
                transform: `scale(${s}) translateY(${(1 - Math.min(1, s)) * 30}px)`,
                opacity: s > 0 ? 1 : 0,
                marginRight: size * 0.02,
                ...edge(Math.round(size * 0.11), "#fff"),
                filter: "drop-shadow(0 8px 0 rgba(0,0,0,0.16))",
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>
      {nick}
    </div>
  );
};

const HintCard: React.FC<{
  t: number;
  at: number;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  lines: string[];
  cap: number;
  o?: number;
}> = ({ t, at, x, y, w, h, label, lines, cap, o = 1 }) => {
  if (t < at) {
    return null;
  }
  const s = 0.75 + 0.25 * pop(t, at, 0.2);
  const size = fit(lines, w - 90, cap);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: h,
        boxSizing: "border-box",
        background: "#fff7c9",
        border: `7px solid ${INK}`,
        borderRadius: 30,
        boxShadow: "0 10px 0 rgba(0,0,0,0.16)",
        transform: `scale(${s}) rotate(${-1.2}deg)`,
        opacity: ramp(t, at, at + 0.06) * o,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        paddingTop: 22,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 28,
          top: -34,
          background: INK,
          color: YELLOW,
          fontFamily: FONT.ui,
          fontWeight: 900,
          fontSize: 38,
          lineHeight: 1,
          padding: "10px 22px 12px",
          borderRadius: 999,
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </div>
      {lines.map((ln, i) => (
        <div key={i} style={{ fontFamily: FONT.ui, fontWeight: 900, fontSize: size, lineHeight: 1.25, color: INK, whiteSpace: "nowrap" }}>
          {ln}
        </div>
      ))}
    </div>
  );
};

const Stamp: React.FC<{ t: number; at: number; cx: number; cy: number; size: number; text: string; o?: number }> = ({
  t,
  at,
  cx,
  cy,
  size,
  text,
  o = 1,
}) => {
  if (t < at) {
    return null;
  }
  const p = easeOut(ramp(t, at, at + 0.12));
  const w = em(text) * size + size * 1.2;
  return (
    <div
      style={{
        position: "absolute",
        left: cx - w / 2,
        top: cy - size,
        width: w,
        height: size * 2,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxSizing: "border-box",
        border: `${Math.round(size * 0.1)}px solid ${RED}`,
        borderRadius: size * 0.3,
        background: "rgba(255,255,255,0.94)",
        color: RED,
        fontFamily: FONT.ui,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1,
        whiteSpace: "nowrap",
        transform: `scale(${lerp(2.3, 1, p)}) rotate(-8deg)`,
        opacity: ramp(t, at, at + 0.05) * o,
        boxShadow: "0 10px 0 rgba(0,0,0,0.16)",
      }}
    >
      {text}
    </div>
  );
};

const Heart: React.FC<{ t: number; cx: number; cy: number; size: number; full: number; o?: number }> = ({ t, cx, cy, size, full, o = 1 }) => {
  const beat = full > 0 ? 1 + 0.08 * Math.max(0, Math.sin(t * Math.PI * 4)) : 1 + 0.04 * Math.sin(t * 5);
  return (
    <div
      style={{
        position: "absolute",
        left: cx - size / 2,
        top: cy - size * 0.46,
        width: size,
        height: size * 0.92,
        transform: `scale(${beat})`,
        opacity: o,
      }}
    >
      <svg width={size} height={size * 0.92} viewBox="0 0 100 92" style={{ overflow: "visible", filter: "drop-shadow(0 8px 0 rgba(0,0,0,0.15))" }}>
        <path
          d="M50 88 C20 66 4 48 4 30 C4 16 15 6 28 6 C38 6 46 12 50 20 C54 12 62 6 72 6 C85 6 96 16 96 30 C96 48 80 66 50 88 Z"
          fill={full > 0 ? PINK : "#fff"}
          fillOpacity={full > 0 ? 0.35 + 0.65 * full : 1}
          stroke={PINK}
          strokeWidth={7}
          strokeLinejoin="round"
        />
      </svg>
      {full < 1 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: FONT.ui,
            fontWeight: 900,
            fontSize: size * 0.5,
            color: PINK,
            opacity: 1 - full,
            paddingBottom: size * 0.08,
          }}
        >
          ？
        </div>
      ) : null}
    </div>
  );
};

/** 発表前の暗がり（キャラのまわりだけ明るい） */
const Spot: React.FC<{ cx: number; cy: number; rx: number; ry: number; o: number }> = ({ cx, cy, rx, ry, o }) =>
  o <= 0 ? null : (
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse ${rx}px ${ry}px at ${cx}px ${cy}px, rgba(8,10,18,0) 0%, rgba(8,10,18,0) 55%, rgba(8,10,18,0.82) 100%)`,
        opacity: o,
      }}
    />
  );

/** ナレーターの言葉（いま話している行を表示する） */
const Narr: React.FC<{
  t: number;
  tl: TL;
  ids: string[];
  cx: number;
  bottom?: number;
  top?: number;
  maxW: number;
  cap: number;
  maxEm: number;
  slam?: boolean;
  from?: number;
  until?: number;
}> = ({ t, tl, ids, cx, bottom, top, maxW, cap, maxEm, slam = false, from = -Infinity, until = Infinity }) => {
  let cur: string | undefined;
  for (const id of ids) {
    if (t >= tl.lines[id].start - PRE) {
      cur = id;
    }
  }
  if (!cur || t < from || t >= until) {
    return null;
  }
  const lines = splitAll(S[cur].disp, maxEm);
  return (
    <Telop
      key={cur}
      t={t}
      at={Math.max(from, tl.lines[cur].start - PRE)}
      lines={lines}
      cx={cx}
      bottom={bottom}
      top={top}
      maxW={maxW}
      cap={cap}
      slam={slam}
    />
  );
};

// ---------------------------------------------------------------- 冒頭（1位のシルエット）
const HookScene: React.FC<{ t: number; tl: TL; seg: Seg; prog: Prog }> = ({ t, tl, seg, prog }) => {
  const wide = tl.layout === "wide";
  const v0 = seg.start - PRE;
  const no1 = (prog.board ?? script.rank)[0];
  const id2 = seg.lines[1];
  const t2 = id2 ? tl.lines[id2].start - PRE : Infinity;
  const partner = partnerOf(tl);
  const split = easeInOut(ramp(t, t2, t2 + 0.35));
  const c1 = wide ? { cx: lerp(960, 600, split), feetY: 1000, h: 820 } : { cx: 490, feetY: 1350, h: 880 };
  const c2 = { cx: 1320, feetY: 1000, h: 820 };
  const enter = pop(t, v0, 0.25);
  const h1 = headOf(`${no1}_01`, c1.cx, c1.feetY, c1.h);
  const h2 = headOf(`${partner}_01`, c2.cx, c2.feetY, c2.h);
  const m1 = moveParts(t, c1.h, { seed: 1, beat: tl, hops: [v0 + 0.35, t2], amp: 0.9 });
  const m2 = moveParts(t, c2.h, { seed: 5, beat: tl, hops: [t2 + 0.45], amp: 0.9 });
  return (
    <AbsoluteFill>
      <Stage t={t} color={wide && t >= t2 ? PINK : YELLOW} glowX={0.5} glowY={0.55} glow={0.55} />
      <Spot cx={wide ? 960 : 490} cy={wide ? 560 : 1000} rx={wide ? 900 : 620} ry={wide ? 560 : 820} o={0.75} />
      <Cutout
        id={`${no1}_01`}
        cx={c1.cx}
        feetY={c1.feetY}
        h={c1.h}
        dark={1}
        opacity={enter > 0 ? 1 : 0}
        transform={`${moveCss(m1)} scale(${0.7 + 0.3 * enter})`}
      />
      <Follow m={m1} feetY={c1.feetY} x={h1.x} y0={h1.y}>
        <div style={{ position: "absolute", left: h1.x - (wide ? 95 : 105), top: h1.y - (wide ? 150 : 170), opacity: pop(t, v0 + 0.25, 0.2) }}>
          <Crown x={0} y={0} w={wide ? 190 : 210} color={MEDAL[1]} rot={-8} />
        </div>
      </Follow>
      <Follow m={m1} feetY={c1.feetY} x={c1.cx} y0={c1.feetY - c1.h * 0.5}>
        <QMark t={t} x={c1.cx} y={c1.feetY - c1.h * 0.5} size={wide ? 300 : 330} o={pop(t, v0 + 0.12, 0.2) > 0 ? 1 : 0} />
      </Follow>
      {wide && t >= t2 ? (
        <>
          <Cutout id={`${partner}_01`} cx={c2.cx} feetY={c2.feetY} h={c2.h} dark={1} transform={`${moveCss(m2)} scale(${0.7 + 0.3 * pop(t, t2 + 0.15, 0.25)})`} />
          <Follow m={m2} feetY={c2.feetY} x={c2.cx} y0={c2.feetY - c2.h * 0.5}>
            <QMark t={t + 0.7} x={c2.cx} y={c2.feetY - c2.h * 0.5} size={300} o={pop(t, t2 + 0.3, 0.2) > 0 ? 1 : 0} />
          </Follow>
          <Heart t={t} cx={(c1.cx + c2.cx) / 2} cy={(h1.y + h2.y) / 2 + 170} size={190} full={0} o={pop(t, t2 + 0.25, 0.2)} />
        </>
      ) : null}
      <Shade from={wide ? 58 : 62} />
      <Narr
        t={t}
        tl={tl}
        ids={seg.lines}
        cx={wide ? 960 : 490}
        bottom={wide ? 36 : 1920 - 1470}
        maxW={wide ? 1700 : 840}
        cap={wide ? 120 : 118}
        maxEm={wide ? 14 : 9}
        slam
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- タイトル
const CROWD_WIDE = (types: TypeCode[]) =>
  types.map((ty, i) =>
    i < 8
      ? { ty, cx: 200 + i * 217, feetY: 730, h: 500, row: 0 }
      : { ty, cx: 120 + (i - 8) * 240, feetY: 1050, h: 620, row: 1 },
  );

const TitleScene: React.FC<{ t: number; tl: TL; seg: Seg; prog: Prog }> = ({ t, tl, seg, prog }) => {
  const wide = tl.layout === "wide";
  const v0 = seg.start - PRE;
  if (wide) {
    const t1 = tl.lines[seg.lines[0]];
    const id2 = seg.lines[1];
    const askAt = id2 ? tl.lines[id2].start - PRE : Infinity;
    const slamAt = (t1.phrases.find((p) => p.kana.startsWith("サッ"))?.start ?? t1.start + 1) - 0.08;
    const spots = CROWD_WIDE([...TYPE_ORDER]);
    const d1 = S[seg.lines[0]].disp;
    return (
      <AbsoluteFill>
        <Stage t={t} />
        {spots
          .map((s, i) => ({ ...s, i }))
          .sort((a, b) => a.row - b.row)
          .map((s) => {
            const p = pop(t, v0 + s.i * 0.045, 0.24);
            const wave = t >= askAt ? Math.max(0, Math.sin(t * 5 - s.i * 0.7)) * 16 : 0;
            return (
              <Cutout
                key={s.ty}
                id={`${s.ty}_02`}
                cx={s.cx}
                feetY={s.feetY}
                h={s.h}
                opacity={p > 0 ? 1 : 0}
                transform={`translateY(${(1 - Math.min(1, p)) * 60 - wave}px) ${moveOf(t, s.h, { seed: s.i, beat: tl, hops: [v0 + s.i * 0.045 + 0.3] })} scale(${0.6 + 0.4 * p})`}
              />
            );
          })}
        <Shade from={40} />
        <Telop t={t} at={slamAt} lines={[TXT.thumbMain + TXT.thumbRank + "！"]} cx={960} bottom={40} maxW={1760} cap={150} sub={d1[0]} subSize={70} />
        <NoteChip t={t} at={v0 + 0.4} x={960} y={30} size={30} text={TXT.note} />
        {id2 ? <NoteChip t={t} at={askAt} x={960} y={100} size={64} text={S[id2].disp.join("")} bg={YELLOW} rot={-2} /> : null}
      </AbsoluteFill>
    );
  }
  // 縦: TOP4 のシルエットが並ぶ
  const board = prog.board ?? script.rank.slice(0, 4);
  const lines = splitAll(S[seg.lines[0]].disp, 9).flatMap((l) => (l.includes(" ") ? l.split(" ") : [l]));
  return (
    <AbsoluteFill>
      <Stage t={t} color={YELLOW} glowX={0.45} glowY={0.6} glow={0.5} />
      {board.map((ty, i) => {
        const cx = 160 + i * 220;
        const p = pop(t, v0 + i * 0.08, 0.24);
        return (
          <div key={ty}>
            <Cutout id={`${ty}_01`} cx={cx} feetY={1250} h={470} dark={1} opacity={p > 0 ? 1 : 0} transform={`${moveOf(t, 470, { seed: i * 3, beat: tl, hops: [v0 + i * 0.08 + 0.3] })} scale(${0.6 + 0.4 * p})`} />
            <QMark t={t + i} x={cx} y={1250 - 235} size={130} o={p > 0 ? 1 : 0} />
          </div>
        );
      })}
      <Shade from={58} />
      <Telop t={t} at={v0 + 0.1} lines={lines} cx={490} bottom={1920 - 1470} maxW={840} cap={136} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 区切り（○位から／TOP3）
const TierScene: React.FC<{ t: number; tl: TL; seg: Seg; prog: Prog }> = ({ t, tl, seg, prog }) => {
  const v0 = seg.start - PRE;
  const [hi, lo] = seg.ranks as number[];
  const board = prog.board ?? script.rank;
  const rs: number[] = [];
  for (let r = hi; r >= lo; r--) {
    rs.push(r);
  }
  const podium = lo === 1;
  const narr = (
    <Narr t={t} tl={tl} ids={seg.lines} cx={785} top={podium ? 112 : 120} maxW={1400} cap={116} maxEm={14} slam />
  );
  if (podium) {
    const spots = [
      { r: 2, cx: 455, top: 770, h: 470 },
      { r: 1, cx: 785, top: 700, h: 520 },
      { r: 3, cx: 1115, top: 820, h: 450 },
    ];
    return (
      <AbsoluteFill>
        <Stage t={t} color={MEDAL[1]} glowX={0.41} glowY={0.6} glow={0.6} />
        {spots.map((s, i) => {
          const p = pop(t, v0 + 0.15 + i * 0.1, 0.24);
          const ty = board[s.r - 1];
          return (
            <div key={s.r}>
              <div
                style={{
                  position: "absolute",
                  left: s.cx - 160,
                  top: s.top + (1 - easeOut(ramp(t, v0, v0 + 0.3))) * 400,
                  width: 320,
                  height: 1080 - s.top,
                  background: `linear-gradient(180deg, ${MEDAL[s.r]} 0%, ${tint(MEDAL[s.r], 70)} 100%)`,
                  borderRadius: "18px 18px 0 0",
                  border: "6px solid #fff",
                  boxSizing: "border-box",
                  display: "flex",
                  justifyContent: "center",
                  fontFamily: FONT.ui,
                  fontWeight: 900,
                  fontSize: 130,
                  lineHeight: 1.1,
                  color: "#fff",
                  boxShadow: "0 -6px 20px rgba(0,0,0,0.18)",
                }}
              >
                {s.r}
              </div>
              <Cutout id={`${ty}_01`} cx={s.cx} feetY={s.top + 8} h={s.h} dark={1} opacity={p > 0 ? 1 : 0} transform={`${moveOf(t, s.h, { seed: i * 3, beat: tl, hops: [v0 + 0.15 + i * 0.1 + 0.3] })} scale(${0.6 + 0.4 * p})`} />
              <QMark t={t + i} x={s.cx} y={s.top - s.h * 0.48} size={170} o={p > 0 ? 1 : 0} />
            </div>
          );
        })}
        <Shade top from={66} o={0.85} />
        {narr}
      </AbsoluteFill>
    );
  }
  const n = rs.length;
  const step = 1480 / n;
  const h = n <= 6 ? 470 : 420;
  return (
    <AbsoluteFill>
      <Stage t={t} color={YELLOW} glowX={0.41} glowY={0.62} glow={0.5} />
      {rs.map((r, i) => {
        const cx = 50 + step * (i + 0.5);
        const p = pop(t, v0 + 0.1 + i * 0.06, 0.24);
        const ty = board[r - 1];
        return (
          <div key={r}>
            <Cutout id={`${ty}_01`} cx={cx} feetY={840} h={h} dark={1} opacity={p > 0 ? 1 : 0} transform={`${moveOf(t, h, { seed: i * 3, beat: tl, hops: [v0 + 0.1 + i * 0.06 + 0.3] })} scale(${0.6 + 0.4 * p})`} />
            <QMark t={t + i} x={cx} y={840 - h * 0.5} size={130} o={p > 0 ? 1 : 0} />
            <div
              style={{
                position: "absolute",
                left: cx - 80,
                width: 160,
                top: 870,
                textAlign: "center",
                opacity: p > 0 ? 1 : 0,
                transform: `scale(${Math.max(0, p)})`,
              }}
            >
              <span
                style={{
                  display: "inline-block",
                  background: INK,
                  color: "#fff",
                  fontFamily: FONT.ui,
                  fontWeight: 900,
                  fontSize: 44,
                  lineHeight: 1,
                  padding: "10px 20px 12px",
                  borderRadius: 999,
                  border: "4px solid #fff",
                }}
              >
                {r}
                {TXT.i}
              </span>
            </div>
          </div>
        );
      })}
      <Shade top from={66} o={0.85} />
      {narr}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 1つの順位（第○位 → 発表 → ひとこと → ツッコミ）
const RankScene: React.FC<{ t: number; tl: TL; seg: Seg }> = ({ t, tl, seg }) => {
  const wide = tl.layout === "wide";
  const type = seg.type as TypeCode;
  const info = TYPE_INFO[type];
  const rk = seg.rank as number;
  const top = seg.mode === "top";
  const R = lineOf(tl, seg, "R")!;
  const Hn = lineOf(tl, seg, "HINT_");
  const K = lineOf(tl, seg, "K_")!;
  const Ln = lineOf(tl, seg, "L_")!;
  const P = lineOf(tl, seg, "P_");
  const poses = seg.poses as string[];
  const v0 = seg.start - PRE;
  const rv = (seg.reveal ?? K.onset) - 0.04;
  const revealed = t >= rv;
  const tLine = Ln.start - 0.1;
  const tPunch = P ? P.onset - 0.06 : Infinity;
  const pose = !revealed ? "01" : t < tLine ? poses[0] : t < tPunch ? poses[1] : poses[2];
  const roll = seg.roll;
  const rolling = !!roll && t >= roll[0] && !revealed;
  const rollP = roll ? ramp(t, roll[0], roll[1]) : 0;
  const jitter = rolling ? Math.sin(t * 95) * (2 + 8 * rollP) : 0;
  const seed = TYPE_ORDER.indexOf(type);
  const quick = seg.mode === "quick";
  const troubled = poses[2] === "04";
  const mv = moveParts(t, wide ? 860 : 680, {
    seed,
    beat: tl,
    talks: [Ln],
    spins: revealed && !quick ? [rv] : [],
    hops: [...(revealed && quick ? [rv] : []), ...(quick ? [] : [tLine]), ...(P && !troubled ? [tPunch] : [])],
    shakes: P && troubled ? [[P.onset, P.onset + 0.6]] : [],
    lean: wide ? 1 : 0.6,
    amp: rolling ? 0.6 : 1,
  });
  const shake = P && t >= P.onset ? Math.sin((t - P.onset) * 75) * 11 * Math.exp(-(t - P.onset) * 9) : 0;
  const flashIn = (1 - ramp(t, v0, v0 + 0.12)) * 0.45;
  const flashRv = revealed ? (1 - ramp(t, rv, rv + (top ? 0.3 : 0.2))) * (top ? 0.95 : 0.7) : 0;
  const popRv = revealed ? 1 + (top ? 0.18 : 0.1) * Math.exp(-(t - rv) * 7) : 1;
  const medal = MEDAL[rk];

  const L = wide
    ? {
        char: { cx: 470, feetY: 1062, h: 860 },
        title: { x: 860, y: 44, size: 142 },
        code: { x: 860, y: 226, size: 150 },
        bubble: { x: 852, y: 410, w: 700, h: 280, cap: 88 },
        telop: { cx: 785, bottom: 30, maxW: 1460, cap: 138, maxEm: 11 },
        glow: [0.25, 0.6],
        q: 300,
        shade: 60,
        burst: 760,
      }
    : {
        char: { cx: 490, feetY: 1478, h: 680 },
        title: { x: 60, y: 432, size: 124 },
        code: { x: 920, y: 432, size: 118 },
        bubble: { x: 60, y: 640, w: 860, h: 216, cap: 80 },
        telop: { cx: 490, bottom: 1920 - 1470, maxW: 840, cap: 124, maxEm: 8 },
        glow: [0.45, 0.66],
        q: 250,
        shade: 60,
        burst: 640,
      };
  const chest = L.char.feetY - L.char.h * 0.52;
  const head = headOf(`${type}_${poses[1]}`, L.char.cx, L.char.feetY, L.char.h);
  const k = L.char.h / 1074;
  const tail = wide
    ? {
        side: "left" as const,
        tipX: head.x + 200 * k,
        tipY: Math.min(head.y + 190 * k, L.bubble.y + L.bubble.h + 50),
        at: Math.min(L.bubble.h - 60, Math.max(60, head.y + 190 * k - L.bubble.y)),
        base: 62,
      }
    : { side: "bottom" as const, at: Math.min(L.bubble.w - 80, Math.max(80, head.x - L.bubble.x)), tipX: head.x, tipY: Math.max(L.bubble.y + L.bubble.h + 28, head.y - 4), base: 56 };
  const said = S[Ln.id];
  const punch = P ? splitAll(S[P.id].disp, L.telop.maxEm) : [];
  const hintO = Hn ? 1 - ramp(t, tLine - 0.1, tLine + 0.05) : 0;
  const spot = revealed ? 1 - ramp(t, rv, rv + 0.15) : top ? 0.62 + 0.3 * rollP : 0.45;

  return (
    <AbsoluteFill>
      <Stage t={t} color={revealed ? info.color : undefined} glowX={L.glow[0]} glowY={L.glow[1]} />
      {revealed ? (
        <Sunburst
          t={t}
          cx={L.char.cx}
          cy={chest}
          r={L.burst}
          color={medal ?? info.color}
          o={(top ? 0.95 : 0.5) * ramp(t, rv, rv + 0.25) * (1 - 0.6 * ramp(t, tPunch, tPunch + 0.2))}
        />
      ) : null}
      <Spot cx={L.char.cx} cy={chest} rx={wide ? 520 : 470} ry={wide ? 620 : 640} o={spot} />
      <AbsoluteFill style={{ transform: `translate(${shake}px, ${shake * 0.4}px)` }}>
        <Cutout
          id={`${type}_${pose}`}
          cx={L.char.cx + jitter}
          feetY={L.char.feetY}
          h={L.char.h}
          dark={revealed ? 0 : 1}
          opacity={ramp(t, v0, v0 + 0.06)}
          transform={`${moveCss(mv)} scale(${popRv * (0.85 + 0.15 * easeOut(ramp(t, v0, v0 + 0.2)))})`}
        />
        {!revealed ? (
          <Follow m={mv} feetY={L.char.feetY} x={L.char.cx} y0={chest}>
            <QMark t={t} x={L.char.cx + jitter} y={chest} size={L.q * (1 + (rolling ? 0.12 * Math.abs(Math.sin((t - (roll?.[0] ?? 0)) * Math.PI * 8)) : 0))} />
          </Follow>
        ) : null}

        {/* 第○位 とタイプ名 */}
        {wide ? (
          <>
            <div style={{ position: "absolute", left: L.title.x, top: L.title.y }}>
              <RankTitle t={t} at={R.start - 0.12} r={rk} size={L.title.size} />
            </div>
            {revealed ? (
              <div style={{ position: "absolute", left: L.code.x, top: L.code.y }}>
                <TypeLabel t={t} type={type} call={K} size={L.code.size} />
              </div>
            ) : null}
          </>
        ) : (
          <div style={{ position: "absolute", left: 60, top: L.title.y, width: 860, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <RankTitle t={t} at={R.start - 0.12} r={rk} size={L.title.size} />
            {revealed ? <TypeLabel t={t} type={type} call={K} size={L.code.size} nickBelow align="right" /> : null}
          </div>
        )}

        <Shade o={P ? ramp(t, tPunch - 0.02, tPunch + 0.1) : 0} from={L.shade} />

        {Hn && hintO > 0 ? (
          <HintCard
            t={t}
            at={Hn.start - 0.1}
            x={L.bubble.x}
            y={L.bubble.y}
            w={L.bubble.w}
            h={L.bubble.h - 10}
            label={TXT.hint}
            lines={S[Hn.id].disp}
            cap={wide ? 84 : 78}
            o={hintO}
          />
        ) : null}
        <Balloon
          t={t}
          at={tLine}
          x={L.bubble.x}
          y={L.bubble.y}
          w={L.bubble.w}
          h={L.bubble.h}
          fill="#fff"
          stroke={info.color}
          color={INK}
          lines={said.disp}
          cap={L.bubble.cap}
          hl={said.hl}
          tail={tail}
        />
        {P ? <Telop t={t} at={tPunch} lines={punch} cx={L.telop.cx} bottom={L.telop.bottom} maxW={L.telop.maxW} cap={punch.length > 1 ? L.telop.cap * 0.86 : L.telop.cap} /> : null}
      </AbsoluteFill>
      {rk === 1 && top ? <Confetti t={t} at={rv} W={wide ? 1560 : 1080} H={wide ? 1080 : 1920} n={wide ? 80 : 70} /> : null}
      <AbsoluteFill style={{ background: "#fff", opacity: Math.max(flashIn, flashRv), pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 相性（1位と相性がいいのは？）
const MatchScene: React.FC<{ t: number; tl: TL; seg: Seg }> = ({ t, tl, seg }) => {
  const wide = tl.layout === "wide";
  const a = script.rank[0];
  const b = partnerOf(tl);
  const bRank = script.rank.indexOf(b) + 1;
  const ai = TYPE_INFO[a];
  const bi = TYPE_INFO[b];
  const v0 = seg.start - PRE;
  const opener = seg.lines[0];
  const mh1 = tl.lines.MH1;
  const mh2 = tl.lines.MH2;
  const m2 = tl.lines.M2;
  const k2 = tl.lines[`K2_${b}`];
  const ml1 = tl.lines.ML1;
  const ml2 = tl.lines.ML2;
  const m3 = tl.lines.M3;
  const rv = (seg.reveal ?? m2.onset) - 0.04;
  const revealed = t >= rv;
  const roll = seg.roll;
  const rolling = !!roll && t >= roll[0] && !revealed;
  const rollP = roll ? ramp(t, roll[0], roll[1]) : 0;
  const jitter = rolling ? Math.sin(t * 95) * (2 + 8 * rollP) : 0;
  const tL1 = ml1.start - 0.1;
  const tL2 = ml2.start - 0.1;
  const tM3 = m3.start - PRE;
  const flashRv = revealed ? (1 - ramp(t, rv, rv + 0.3)) * 0.9 : 0;

  const L = wide
    ? {
        A: { cx: 360, feetY: 1062, h: 740 },
        B: { cx: 1540, feetY: 1062, h: 740 },
        heart: { cx: 950, cy: 650, size: 210 },
        hint: { x: 570, y: 110, w: 760, h: 186, gap: 216, cap: 56 },
        stamp: { cx: 1010, cy: 420, size: 78 },
        code: { x: 1250, y: 140, size: 120 },
        b1: { x: 960, y: 90, w: 920, h: 240, cap: 80 },
        b2: { x: 40, y: 90, w: 900, h: 240, cap: 80 },
        chipY: 960,
        narr: { cx: 960, bottom: 36, maxW: 1700, cap: 116, maxEm: 13 },
        shade: 56,
      }
    : {
        A: { cx: 280, feetY: 1478, h: 660 },
        B: { cx: 705, feetY: 1478, h: 660 },
        heart: { cx: 492, cy: 1060, size: 150 },
        hint: { x: 60, y: 330, w: 860, h: 176, gap: 206, cap: 58 },
        stamp: { cx: 490, cy: 650, size: 70 },
        code: { x: 60, y: 350, size: 120 },
        b1: { x: 60, y: 600, w: 860, h: 230, cap: 72 },
        b2: { x: 60, y: 600, w: 860, h: 230, cap: 72 },
        chipY: 1380,
        narr: { cx: 490, bottom: 1920 - 1470, maxW: 840, cap: 112, maxEm: 9 },
        shade: 60,
      };
  const kA = L.A.h / 1074;
  const kB = L.B.h / 1074;
  const poseA = t >= tL2 ? "03" : "02";
  const poseB = !revealed ? "01" : t >= tL1 ? "05" : "02";
  const hA = headOf(`${a}_${poseA}`, L.A.cx, L.A.feetY, L.A.h);
  const hB = headOf(`${b}_${poseB}`, L.B.cx, L.B.feetY, L.B.h);
  const hintO = 1 - ramp(t, rv - 0.02, rv + 0.1);
  const stampO = 1 - ramp(t, tL1 - 0.15, tL1);
  const openerShade = 1 - ramp(t, rv - 0.1, rv + 0.1);
  const tail1 = wide
    ? { side: "bottom" as const, at: hB.x - L.b1.x - 60, tipX: hB.x - 40 * kB, tipY: hB.y + 30 * kB, base: 56 }
    : { side: "bottom" as const, at: Math.min(L.b1.w - 70, hB.x - L.b1.x), tipX: hB.x, tipY: hB.y - 4, base: 54 };
  const tail2 = wide
    ? { side: "bottom" as const, at: hA.x - L.b2.x + 60, tipX: hA.x + 40 * kA, tipY: hA.y + 30 * kA, base: 56 }
    : { side: "bottom" as const, at: Math.max(70, hA.x - L.b2.x), tipX: hA.x, tipY: hA.y - 4, base: 54 };
  const mA = moveParts(t, L.A.h, {
    seed: 3,
    beat: tl,
    talks: [ml2],
    hops: [v0 + 0.3, tL2, tM3 + 0.05],
    shakes: [[rv, rv + 0.55]],
    lean: 1,
  });
  const mB = moveParts(t, L.B.h, {
    seed: 7,
    beat: tl,
    talks: [ml1],
    spins: revealed ? [rv] : [],
    hops: [tL1, tM3 + 0.12],
    lean: -1,
    amp: rolling ? 0.6 : 1,
  });
  const popB = revealed ? 1 + 0.15 * Math.exp(-(t - rv) * 7) : 1;
  const chip = (x: number, text: string, bg: string, at: number) =>
    t < at ? null : (
      <div
        style={{
          position: "absolute",
          left: x - 160,
          width: 320,
          top: L.chipY,
          textAlign: "center",
          transform: `scale(${pop(t, at, 0.2)})`,
          opacity: 1 - ramp(t, tM3, tM3 + 0.1),
        }}
      >
        <span
          style={{
            display: "inline-block",
            background: bg,
            color: "#fff",
            fontFamily: FONT.ui,
            fontWeight: 900,
            fontSize: wide ? 40 : 34,
            lineHeight: 1,
            padding: "10px 20px 12px",
            borderRadius: 999,
            border: "4px solid #fff",
            whiteSpace: "nowrap",
            boxShadow: "0 6px 12px rgba(0,0,0,0.2)",
          }}
        >
          {text}
        </span>
      </div>
    );

  return (
    <AbsoluteFill>
      <Stage t={t} color={revealed ? PINK : undefined} glowX={0.5} glowY={0.6} glow={0.6} />
      {revealed ? <Sunburst t={t} cx={L.B.cx} cy={L.B.feetY - L.B.h * 0.52} r={wide ? 560 : 420} color={bi.color} o={0.6 * ramp(t, rv, rv + 0.25) * (1 - ramp(t, tL1, tL1 + 0.3))} /> : null}
      <Spot cx={L.B.cx} cy={L.B.feetY - L.B.h * 0.5} rx={wide ? 460 : 360} ry={wide ? 600 : 520} o={revealed ? 1 - ramp(t, rv, rv + 0.15) : rolling ? 0.35 + 0.35 * rollP : 0.2} />
      <Cutout id={`${a}_${poseA}`} cx={L.A.cx} feetY={L.A.feetY} h={L.A.h} opacity={ramp(t, v0, v0 + 0.06)} transform={moveCss(mA)} />
      <Cutout
        id={`${b}_${poseB}`}
        cx={L.B.cx + jitter}
        feetY={L.B.feetY}
        h={L.B.h}
        dark={revealed ? 0 : 1}
        opacity={ramp(t, v0, v0 + 0.06)}
        transform={`${moveCss(mB)} scale(${popB})`}
      />
      {!revealed ? (
        <Follow m={mB} feetY={L.B.feetY} x={L.B.cx} y0={L.B.feetY - L.B.h * 0.52}>
          <QMark t={t} x={L.B.cx + jitter} y={L.B.feetY - L.B.h * 0.52} size={wide ? 260 : 200} />
        </Follow>
      ) : null}
      <Heart t={t} cx={L.heart.cx} cy={L.heart.cy} size={L.heart.size} full={ramp(t, rv, rv + 0.3)} />
      <Follow m={mA} feetY={L.A.feetY} x={hA.x} y0={hA.y}>
        <div style={{ position: "absolute", left: hA.x - (wide ? 70 : 60), top: hA.y - (wide ? 112 : 96), opacity: pop(t, v0 + 0.2, 0.2) * (1 - ramp(t, tL2 - 0.1, tL2)) }}>
          <Crown x={0} y={0} w={wide ? 140 : 120} color={MEDAL[1]} rot={-8} />
        </div>
      </Follow>
      {chip(L.A.cx, TXT.top1, MEDAL[1], rv + 0.5)}
      {chip(L.B.cx, `${bRank}${TXT.i}`, RED, rv + 0.6)}

      <HintCard t={t} at={mh1.start - 0.1} x={L.hint.x} y={L.hint.y} w={L.hint.w} h={L.hint.h} label={`${TXT.hint}1`} lines={S.MH1.disp} cap={L.hint.cap} o={hintO} />
      <HintCard t={t} at={mh2.start - 0.1} x={L.hint.x} y={L.hint.y + L.hint.gap} w={L.hint.w} h={L.hint.h} label={`${TXT.hint}2`} lines={S.MH2.disp} cap={L.hint.cap} o={hintO} />

      {revealed && t < tL1 ? (
        <div style={{ position: "absolute", left: L.code.x, top: L.code.y }}>
          <TypeLabel t={t} type={b} call={k2} size={L.code.size} nickBelow={!wide} />
        </div>
      ) : null}
      <Stamp t={t} at={rv} cx={L.stamp.cx} cy={L.stamp.cy} size={L.stamp.size} text={TXT.stamp} o={stampO} />

      <Shade o={Math.max(openerShade * 0.85, ramp(t, tM3 - 0.02, tM3 + 0.1))} from={L.shade} />
      <Balloon
        t={t}
        at={tL1}
        x={L.b1.x}
        y={L.b1.y}
        w={L.b1.w}
        h={L.b1.h}
        fill="#fff"
        stroke={bi.color}
        color={INK}
        lines={S.ML1.disp}
        cap={L.b1.cap}
        hl={S.ML1.hl}
        tail={tail1}
        o={wide ? 1 : 1 - ramp(t, tL2 - 0.08, tL2)}
      />
      <Balloon
        t={t}
        at={tL2}
        x={L.b2.x}
        y={L.b2.y}
        w={L.b2.w}
        h={L.b2.h}
        fill="#fff"
        stroke={ai.color}
        color={INK}
        lines={S.ML2.disp}
        cap={L.b2.cap}
        hl={S.ML2.hl}
        tail={tail2}
      />
      <Narr
        t={t}
        tl={tl}
        ids={[opener, "M3"]}
        cx={L.narr.cx}
        bottom={L.narr.bottom}
        maxW={L.narr.maxW}
        cap={L.narr.cap}
        maxEm={L.narr.maxEm}
        until={t >= tM3 ? Infinity : rv}
      />
      <AbsoluteFill style={{ background: "#fff", opacity: flashRv, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- ワンポイント（言いかえの例）
const TipScene: React.FC<{ t: number; tl: TL; seg: Seg }> = ({ t, tl, seg }) => {
  const wide = tl.layout === "wide";
  const a = script.rank[0];
  const b = partnerOf(tl);
  const v0 = seg.start - PRE;
  const tp1 = tl.lines.TP1;
  const tp2 = tl.lines.TP2;
  const tp3 = tl.lines.TP3;
  const t1 = tp1.start - 0.1;
  const t2 = tp2.start - 0.1;
  const t3 = tp3.start - PRE;
  const L = wide
    ? {
        A: { cx: 330, feetY: 1062, h: 760 },
        B: { cx: 1590, feetY: 1062, h: 760 },
        chip: { x: 960, y: 22, size: 44 },
        note: { y: 34 },
        b1: { x: 560, y: 120, w: 820, h: 330, cap: 82 },
        b2: { x: 660, y: 486, w: 680, h: 200, cap: 78 },
        narr: { cx: 960, bottom: 36, maxW: 1700, cap: 112, maxEm: 15 },
      }
    : {
        A: { cx: 280, feetY: 1478, h: 540 },
        B: { cx: 700, feetY: 1478, h: 540 },
        chip: { x: 490, y: 292, size: 40 },
        note: { y: 362 },
        b1: { x: 60, y: 420, w: 860, h: 300, cap: 74 },
        b2: { x: 60, y: 748, w: 860, h: 180, cap: 72 },
        narr: { cx: 490, bottom: 1920 - 1470, maxW: 840, cap: 108, maxEm: 9 },
      };
  const poseA = t >= t2 ? "02" : "03";
  const poseB = t >= t2 ? "05" : "01";
  const hA = headOf(`${a}_${poseA}`, L.A.cx, L.A.feetY, L.A.h);
  const hB = headOf(`${b}_${poseB}`, L.B.cx, L.B.feetY, L.B.h);
  const kA = L.A.h / 1074;
  const tail1 = wide
    ? { side: "left" as const, at: Math.min(L.b1.h - 60, Math.max(60, hA.y + 160 * kA - L.b1.y)), tipX: hA.x + 190 * kA, tipY: hA.y + 160 * kA, base: 60 }
    : { side: "bottom" as const, at: Math.max(70, hA.x - L.b1.x), tipX: hA.x, tipY: Math.max(L.b1.y + L.b1.h + 30, hA.y - 4), base: 54 };
  const tail2 = wide
    ? { side: "right" as const, at: L.b2.h / 2, tipX: hB.x - 150 * kA, tipY: hB.y + 170 * kA, base: 56 }
    : { side: "bottom" as const, at: Math.min(L.b2.w - 70, hB.x - L.b2.x), tipX: hB.x, tipY: Math.max(L.b2.y + L.b2.h + 28, hB.y - 4), base: 50 };
  const inA = hopIn(t, v0, 0.6, -320);
  const inB = hopIn(t, v0 + 0.08, 0.6, 320);
  const moveA = moveOf(t, L.A.h, { seed: 3, beat: tl, talks: [tp1], hops: [t2, t3 + 0.05], lean: wide ? 1 : 0.6 });
  const moveB = moveOf(t, L.B.h, { seed: 7, beat: tl, talks: [tp2], hops: [t2, t3 + 0.15], lean: wide ? -1 : -0.6 });
  return (
    <AbsoluteFill>
      <Stage t={t} color={YELLOW} glowX={0.5} glowY={0.55} glow={0.55} />
      <Cutout id={`${a}_${poseA}`} cx={L.A.cx + inA.dx} feetY={L.A.feetY} h={L.A.h} opacity={inA.o} transform={`translateY(${inA.dy}px) ${moveA}`} />
      <Cutout id={`${b}_${poseB}`} cx={L.B.cx + inB.dx} feetY={L.B.feetY} h={L.B.h} opacity={inB.o} transform={`translateY(${inB.dy}px) ${moveB}`} />
      <NoteChip t={t} at={v0 + 0.05} x={L.chip.x} y={L.chip.y} size={L.chip.size} text={TXT.tipChip} bg={YELLOW} rot={-2} />
      {wide ? (
        <SmallNote x={36} y={L.note.y} size={26} text={TXT.tipNote} align="right" />
      ) : (
        <SmallNote x={0} y={L.note.y} size={26} text={TXT.tipNote} align="center" />
      )}
      <Shade o={ramp(t, t3 - 0.02, t3 + 0.1)} from={wide ? 58 : 60} />
      <Balloon t={t} at={t1} x={L.b1.x} y={L.b1.y} w={L.b1.w} h={L.b1.h} fill="#fff" stroke={TYPE_INFO[a].color} color={INK} lines={S.TP1.disp} cap={L.b1.cap} hl={S.TP1.hl} tail={tail1} />
      <Balloon t={t} at={t2} x={L.b2.x} y={L.b2.y} w={L.b2.w} h={L.b2.h} fill="#fff" stroke={TYPE_INFO[b].color} color={INK} lines={S.TP2.disp} cap={L.b2.cap} hl={S.TP2.hl} tail={tail2} />
      <Narr t={t} tl={tl} ids={["TP3"]} cx={L.narr.cx} bottom={L.narr.bottom} maxW={L.narr.maxW} cap={L.narr.cap} maxEm={L.narr.maxEm} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- まとめ（ランキング表の全体）
const RecapScene: React.FC<{ t: number; tl: TL; seg: Seg; prog: Prog }> = ({ t, tl, seg, prog }) => {
  const wide = tl.layout === "wide";
  const v0 = seg.start - PRE;
  const board = prog.board;
  const jan = seg.jan ?? Infinity;
  const hop = t >= jan ? Math.sin(ramp(t, jan, jan + 0.35) * Math.PI) * 26 : 0;
  const narr = (
    <Narr
      t={t}
      tl={tl}
      ids={seg.lines}
      cx={wide ? 960 : 490}
      bottom={wide ? 26 : 1920 - 1470}
      maxW={wide ? 1700 : 840}
      cap={wide ? 96 : 104}
      maxEm={wide ? 14 : 9}
    />
  );
  if (!board) {
    // 相性の切り抜き: 2人が並んで終わる
    const a = script.rank[0];
    const b = partnerOf(tl);
    const inA = hopIn(t, v0, 0.55, -260);
    const inB = hopIn(t, v0 + 0.08, 0.55, 260);
    const hops = Number.isFinite(jan) ? [jan - 0.07] : [];
    const moveA = moveOf(t, 700, { seed: 3, beat: tl, hops: [...hops, v0 + 0.9], lean: 0.6 });
    const moveB = moveOf(t, 700, { seed: 7, beat: tl, hops: [...hops, v0 + 1.1], lean: -0.6 });
    return (
      <AbsoluteFill>
        <Stage t={t} color={PINK} glowX={0.45} glowY={0.6} glow={0.6} />
        <Cutout id={`${a}_02`} cx={280 + inA.dx} feetY={1190} h={700} opacity={inA.o} transform={`translateY(${inA.dy}px) ${moveA}`} />
        <Cutout id={`${b}_02`} cx={705 + inB.dx} feetY={1190} h={700} opacity={inB.o} transform={`translateY(${inB.dy}px) ${moveB}`} />
        <Heart t={t} cx={492} cy={760} size={160} full={1} />
        <SmallNote x={0} y={310} size={26} text={TXT.note} align="center" />
        <Shade from={62} />
        {narr}
      </AbsoluteFill>
    );
  }
  if (wide) {
    const colX = [150, 990];
    const rh = 84;
    const gap = 6;
    return (
      <AbsoluteFill>
        <Stage t={t} color={MEDAL[1]} glowX={0.5} glowY={0.3} glow={0.4} />
        <SmallNote x={0} y={30} size={28} text={TXT.noteLong} align="center" />
        {board.map((ty, i) => {
          const r = i + 1;
          const col = i < 8 ? 0 : 1;
          const row = i % 8;
          const p = pop(t, v0 + (15 - i) * 0.035, 0.2);
          const info = TYPE_INFO[ty];
          const first = r === 1;
          return (
            <div
              key={ty}
              style={{
                position: "absolute",
                left: colX[col],
                top: 92 + row * (rh + gap),
                width: 780,
                height: rh,
                boxSizing: "border-box",
                borderRadius: 20,
                background: "#fff",
                border: `5px solid ${MEDAL[r] ?? "#fff"}`,
                boxShadow: "0 4px 10px rgba(0,0,0,0.14)",
                display: "flex",
                alignItems: "center",
                gap: 18,
                padding: "0 18px",
                transform: `scale(${p}) translateY(${first ? -hop * 0.5 : 0}px)`,
                opacity: p > 0 ? 1 : 0,
              }}
            >
              <Badge r={r} size={58} />
              <div style={{ transform: faceBob(t, tl, i) }}>
                <Face type={ty} size={66} ring={4} ringColor={info.color} />
              </div>
              <div style={{ fontFamily: FONT.ui, fontWeight: 900, fontSize: 50, lineHeight: 1, color: info.color }}>{ty}</div>
              <div style={{ fontFamily: FONT.ui, fontWeight: 900, fontSize: 32, lineHeight: 1, color: INK, whiteSpace: "nowrap" }}>{info.nick}</div>
              {first ? <div style={{ marginLeft: "auto", position: "relative", width: 80, height: 58 }}><Crown x={0} y={0} w={80} color={MEDAL[1]} rot={8} /></div> : null}
            </div>
          );
        })}
        <Shade from={74} />
        {narr}
      </AbsoluteFill>
    );
  }
  // 縦: 4段
  return (
    <AbsoluteFill>
      <Stage t={t} color={MEDAL[1]} glowX={0.45} glowY={0.4} glow={0.4} />
      {board.map((ty, i) => {
        const r = i + 1;
        const p = pop(t, v0 + (board.length - 1 - i) * 0.07, 0.22);
        const info = TYPE_INFO[ty];
        return (
          <div
            key={ty}
            style={{
              position: "absolute",
              left: 60,
              top: 332 + i * 194,
              width: 860,
              height: 178,
              boxSizing: "border-box",
              borderRadius: 26,
              background: "#fff",
              border: `6px solid ${MEDAL[r] ?? "#fff"}`,
              boxShadow: "0 6px 12px rgba(0,0,0,0.16)",
              display: "flex",
              alignItems: "center",
              gap: 22,
              padding: "0 24px",
              transform: `scale(${p}) translateY(${r === 1 ? -hop * 0.5 : 0}px)`,
              opacity: p > 0 ? 1 : 0,
            }}
          >
            <Badge r={r} size={92} />
            <div style={{ transform: faceBob(t, tl, i) }}>
              <Face type={ty} size={138} ring={5} ringColor={info.color} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontFamily: FONT.ui, fontWeight: 900, fontSize: 84, lineHeight: 1, color: info.color }}>{ty}</div>
              <div style={{ fontFamily: FONT.ui, fontWeight: 900, fontSize: 40, lineHeight: 1, color: INK, whiteSpace: "nowrap" }}>{info.nick}</div>
            </div>
            {r === 1 ? <div style={{ marginLeft: "auto", position: "relative", width: 110, height: 80 }}><Crown x={0} y={0} w={110} color={MEDAL[1]} rot={8} /></div> : null}
          </div>
        );
      })}
      <SmallNote x={0} y={290} size={24} text={TXT.note} align="center" />
      <Shade from={60} />
      {narr}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 本体
export const Ep02: React.FC<{ program: string }> = ({ program }) => {
  const tl = TIMELINES[program];
  const prog = script.programs[program];
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  useFonts(ALL_TEXT);
  const wide = tl.layout === "wide";

  let cur = tl.segments[0];
  for (const s of tl.segments) {
    if (t >= s.start - PRE) {
      cur = s;
    }
  }
  const showBoard = !!prog.board && (wide ? cur.kind === "rank" || cur.kind === "tier" : cur.kind === "rank" || cur.kind === "title");
  const themeEm = em(prog.theme);

  return (
    <AbsoluteFill style={{ background: "#101116" }}>
      {cur.kind === "hook" ? <HookScene t={t} tl={tl} seg={cur} prog={prog} /> : null}
      {cur.kind === "title" ? <TitleScene t={t} tl={tl} seg={cur} prog={prog} /> : null}
      {cur.kind === "tier" ? <TierScene t={t} tl={tl} seg={cur} prog={prog} /> : null}
      {cur.kind === "rank" ? <RankScene t={t} tl={tl} seg={cur} /> : null}
      {cur.kind === "match" ? <MatchScene t={t} tl={tl} seg={cur} /> : null}
      {cur.kind === "tip" ? <TipScene t={t} tl={tl} seg={cur} /> : null}
      {cur.kind === "recap" ? <RecapScene t={t} tl={tl} seg={cur} prog={prog} /> : null}

      {/* 上の札とランキング表 */}
      {cur.kind !== "title" || !wide ? (
        wide ? (
          cur.kind === "rank" || cur.kind === "tier" ? (
            <>
              <ThemeChip x={30} y={22} size={30} text={prog.theme} />
              <SmallNote x={36} y={86} size={22} text={TXT.note} />
            </>
          ) : cur.kind === "recap" || cur.kind === "tip" ? null : (
            <ThemeChip x={30} y={22} size={30} text={prog.theme} />
          )
        ) : (
          <>
            <ThemeChip x={60} y={228} size={32} text={prog.theme} />
            {cur.kind === "rank" || cur.kind === "title" ? (
              themeEm <= 12 ? (
                <SmallNote x={160} y={244} size={22} text={TXT.note.replace("16タイプの", "")} align="right" />
              ) : null
            ) : null}
          </>
        )
      ) : null}
      {showBoard && prog.board ? (
        wide ? (
          <BoardWide t={t} tl={tl} board={prog.board} cur={cur.kind === "rank" ? cur.rank : undefined} range={cur.kind === "tier" ? cur.ranks : undefined} />
        ) : (
          <BoardTall t={t} tl={tl} board={prog.board} cur={cur.kind === "rank" ? cur.rank : undefined} />
        )
      ) : null}
      <Audio src={staticFile(`audio/ep02/${program}.wav`)} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- サムネイル（静止画・1920×1080）
export const Ep02Thumb: React.FC = () => {
  useFonts(ALL_TEXT);
  const no1 = script.rank[0];
  const others: TypeCode[] = ["INFP", "ESTJ", "ENFP", "ISTP"];
  const sil = { cx: 1500, feetY: 1120, h: 1020 };
  const hd = headOf(`${no1}_01`, sil.cx, sil.feetY, sil.h);
  return (
    <AbsoluteFill>
      <Stage t={0.5} color={YELLOW} glowX={0.75} glowY={0.5} glow={0.8} />
      <Sunburst t={0.3} cx={sil.cx} cy={sil.feetY - sil.h * 0.5} r={760} color={MEDAL[1]} o={0.9} />
      {others.map((ty, i) => (
        <Cutout key={ty} id={`${ty}_02`} cx={110 + i * 250} feetY={1150} h={430} />
      ))}
      <Cutout id={`${no1}_01`} cx={sil.cx} feetY={sil.feetY} h={sil.h} dark={1} />
      <QMark t={0} x={sil.cx} y={sil.feetY - sil.h * 0.5} size={380} />
      <div style={{ position: "absolute", left: hd.x - 130, top: hd.y - 200 }}>
        <Crown x={0} y={0} w={260} color={MEDAL[1]} rot={-8} />
      </div>
      <div style={{ position: "absolute", left: 60, top: 70, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
        <div
          style={{
            background: INK,
            color: "#fff",
            fontFamily: FONT.ui,
            fontWeight: 900,
            fontSize: 64,
            lineHeight: 1,
            padding: "16px 30px 18px",
            borderRadius: 999,
            transform: "rotate(-3deg)",
            marginBottom: 10,
          }}
        >
          {TXT.thumbSub}
        </div>
        {[TXT.thumbMain, TXT.thumbRank].map((s, i) => (
          <div
            key={s}
            style={{
              fontFamily: FONT.mincho,
              fontWeight: 900,
              fontSize: i === 0 ? 150 : 180,
              lineHeight: 1.12,
              color: i === 0 ? "#fff" : YELLOW,
              whiteSpace: "nowrap",
              ...edge(i === 0 ? 30 : 32, INK),
              filter: "drop-shadow(0 10px 0 rgba(0,0,0,0.25))",
            }}
          >
            {s}
          </div>
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          left: 1050,
          top: 880,
          fontFamily: FONT.ui,
          fontWeight: 900,
          fontSize: 120,
          lineHeight: 1,
          color: MEDAL[1],
          transform: "rotate(-6deg)",
          ...edge(22, "#fff"),
          filter: "drop-shadow(0 8px 0 rgba(0,0,0,0.25))",
        }}
      >
        {TXT.thumbQ}
      </div>
    </AbsoluteFill>
  );
};
