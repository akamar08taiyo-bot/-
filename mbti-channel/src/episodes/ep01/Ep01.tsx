import { Audio } from "@remotion/media";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CHANNEL, FONT, TYPE_INFO, TYPE_ORDER, tint, type TypeCode } from "../../lib/brand";
import { CharCrop } from "../../lib/chars";
import { useFonts } from "../../lib/fonts";
import { easeOut, lerp, popIn, ramp } from "../../lib/tl";
import outlineJson from "../../data/chars_o.json";
import scriptJson from "./script.json";
import tlShort1 from "./timeline.short1.json";
import tlShort2 from "./timeline.short2.json";
import tlShort3 from "./timeline.short3.json";
import tlShort4 from "./timeline.short4.json";
import tlWide from "./timeline.wide.json";

/**
 * 第1話「全16タイプの『言ってくれたら、やるよ』への返し」
 *
 * 横長の本編（wide）と、チームごとの縦の切り抜き（short1〜4）を、同じ部品で描く。
 * 1タイプは「呼びかけ → キャラのひとこと → ツッコミ（または夫の返事）」の3拍子。
 * 時刻はすべて timeline.<名前>.json（tools/build_ep.py が声から作る）から取る。秒は直書きしない。
 *
 * だれの言葉かは形で分ける（音を消していても分かるように）:
 *   キャラのひとこと … 白い吹き出し（フチはタイプの色）
 *   ナレーターのツッコミ … 画面下の大きな白い明朝体
 *   夫の言葉 … 紺の吹き出し＋「夫」の札
 */

// ---------------------------------------------------------------- 型
type SegKind = "cold" | "title" | "head" | "type" | "recap" | "more" | "tip" | "cta";
type Seg = {
  key: string;
  kind: SegKind;
  start: number;
  end: number;
  lines: string[];
  group?: number;
  type?: TypeCode;
  index?: number;
  call?: string;
  line?: string;
  third?: string;
  thirdKind?: "tsukkomi" | "react";
  poses?: string[];
  jan?: number;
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
  group: number | null;
  fps: number;
  durationInFrames: number;
  duration: number;
  bpm: number;
  grid0: number;
  segments: Seg[];
  lines: Record<string, TLine>;
};
type SLine = { role: string; text: string; disp: string[]; hl?: string; cue?: string };
type Group = { key: string; name: string; head: string; sintro: string; color: string; types: TypeCode[] };

const script = scriptJson as unknown as { title: string; lines: Record<string, SLine>; groups: Group[] };
const S = script.lines;
const GROUPS = script.groups;

export const TIMELINES: Record<string, TL> = {
  wide: tlWide as unknown as TL,
  short1: tlShort1 as unknown as TL,
  short2: tlShort2 as unknown as TL,
  short3: tlShort3 as unknown as TL,
  short4: tlShort4 as unknown as TL,
};

// ---------------------------------------------------------------- 画面の言葉
const TXT = {
  theme: "「言ってくれたら、やるよ」への返し",
  headline: "16タイプで違いすぎた",
  ask: "あなたに近いのは？",
  note: "※ぜんぶ創作のたとえ話です",
  noteLong: "※性格傾向からの創作例です。タイプで人を決めつけません。",
  scene: "夕食のあと",
  husband: "夫",
  wife: "私",
  team: "チーム",
  teamCase: "の場合！",
  intro: "この一言への返し、",
  lead: ["まずは", "つづいて", "お次は", "ラストは"],
  recap: "あなたに近いのは、どれだった？",
  tipChip: "ワンポイント",
  tipKey: "「どこまで」",
  tipNote: "※伝わり方は人それぞれ。ひとつの例です。",
  thumbSub: "「言ってくれたらやるよ」に",
  thumbMain: "16タイプの返し",
};

const ALL_TEXT =
  JSON.stringify(Object.values(S).map((l) => [l.disp, l.cue])) +
  JSON.stringify(GROUPS.map((g) => g.name)) +
  Object.values(TXT).flat().join("") +
  Object.values(TYPE_INFO)
    .map((i) => i.nick)
    .join("") +
  CHANNEL.name +
  "？！…—〜／・0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/";

// ---------------------------------------------------------------- 小道具
const PRE = 0.1; // 絵は声より少し先に出す
const INK = "#16181d";
const NAVY = "#1f3a5f";
const YELLOW = "#ffd84a";
const RED = "#e0452c";

/** 文字幅のめやす（全角=1、半角=0.58） */
const em = (s: string) => [...s].reduce((a, ch) => a + (/[ -~]/.test(ch) ? 0.58 : 1), 0);
const fit = (lines: string[], maxW: number, cap: number) =>
  Math.min(cap, Math.floor(maxW / Math.max(1, ...lines.map(em))));
const pop = (t: number, at: number, dur = 0.2) => (t < at ? 0 : popIn(ramp(t, at, at + dur)));
const edge = (px: number, color: string): React.CSSProperties => ({
  WebkitTextStroke: `${px}px ${color}`,
  paintOrder: "stroke fill",
});

/** 拍に合わせた小さな弾み（拍の頭で1、すぐ0へ） */
const beatPulse = (t: number, tl: TL) => {
  const stop = tl.segments.find((s) => s.jan)?.jan ?? Infinity;
  if (t < tl.grid0 || t > stop) {
    return 0;
  }
  const ph = ((t - tl.grid0) / (60 / tl.bpm)) % 1;
  return Math.exp(-ph * 5);
};

// ---------------------------------------------------------------- キャラクター（白フチつきの切り抜き）
const CH = { w: outlineJson.width, h: outlineJson.height, pad: outlineJson.pad, feet: 1021, head: 45 };

/** cx=体の中心、feetY=足もと、h=元の絵の高さを画面で何pxにするか */
const Cutout: React.FC<{
  id: string;
  cx: number;
  feetY: number;
  h: number;
  transform?: string;
  opacity?: number;
}> = ({ id, cx, feetY, h, transform, opacity }) => {
  const k = h / CH.h;
  return (
    <div
      style={{
        position: "absolute",
        left: cx - (CH.w * k) / 2,
        top: feetY - CH.feet * k,
        width: CH.w * k,
        height: h,
        transform,
        transformOrigin: `50% ${(CH.feet / CH.h) * 100}%`,
        opacity,
        filter: "drop-shadow(0 14px 12px rgba(0,0,0,0.22))",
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
        }}
      />
    </div>
  );
};

/** 夫婦の絵から顔のあたりを丸く切り出す（単位は絵の幅=1） */
const FACES = { husband: { x: 0.01, y: 0.1, s: 0.4 }, wife: { x: 0.56, y: 0.115, s: 0.4 } };
const Avatar: React.FC<{ who: "husband" | "wife"; x: number; y: number; d: number; ring: string; scale?: number }> = ({
  who,
  x,
  y,
  d,
  ring,
  scale = 1,
}) => {
  const f = FACES[who];
  const unit = d / f.s;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: d,
        height: d,
        borderRadius: "50%",
        overflow: "hidden",
        border: `${Math.round(d * 0.035)}px solid #fff`,
        boxShadow: `0 0 0 ${Math.round(d * 0.03)}px ${ring}, 0 10px 18px rgba(0,0,0,0.3)`,
        boxSizing: "border-box",
        transform: `scale(${scale})`,
        background: "#ddd",
      }}
    >
      <Img
        src={staticFile("art/p1.jpg")}
        style={{ position: "absolute", left: -f.x * unit, top: -f.y * unit, width: unit, height: unit, maxWidth: "none" }}
      />
    </div>
  );
};

// ---------------------------------------------------------------- 舞台（明るいグレー＋光のすじ＋下の黒ぼかし）
const STREAKS = [
  { x: 0.05, w: 0.075, o: 0.55 },
  { x: 0.19, w: 0.035, o: 0.4 },
  { x: 0.31, w: 0.1, o: 0.5 },
  { x: 0.5, w: 0.05, o: 0.36 },
  { x: 0.64, w: 0.12, o: 0.5 },
  { x: 0.82, w: 0.045, o: 0.4 },
  { x: 0.92, w: 0.085, o: 0.46 },
];

const Stage: React.FC<{ t: number; color?: string; glowX?: number; glowY?: number }> = ({
  t,
  color,
  glowX = 0.3,
  glowY = 0.58,
}) => {
  const { width: W, height: H } = useVideoConfig();
  return (
    <AbsoluteFill
      style={{ background: "linear-gradient(180deg,#f5f5f8 0%,#e3e4ea 46%,#c8cad3 100%)", overflow: "hidden" }}
    >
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
            background:
              "linear-gradient(90deg,rgba(255,255,255,0) 0%,rgba(255,255,255,0.95) 50%,rgba(255,255,255,0) 100%)",
            opacity: s.o,
          }}
        />
      ))}
      {color ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse 58% 62% at ${glowX * 100}% ${glowY * 100}%, ${tint(color, 62)} 0%, rgba(255,255,255,0) 72%)`,
            opacity: 0.8,
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};

/** 下の黒ぼかし。キャラクターより上、文字より下に重ねる（足もとが黒に溶けて、白い文字が読める） */
const Shade: React.FC<{ o?: number; from?: number }> = ({ o = 1, from = 46 }) => (
  <AbsoluteFill
    style={{
      background: `linear-gradient(180deg,rgba(0,0,0,0) ${from}%,rgba(0,0,0,0.62) ${from + (100 - from) * 0.5}%,rgba(0,0,0,0.93) 100%)`,
      opacity: o,
    }}
  />
);

// ---------------------------------------------------------------- 上の帯（お題・進みぐあい）
const ThemeBar: React.FC<{ x: number; y: number; size: number }> = ({ x, y, size }) => (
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
    {TXT.theme}
  </div>
);

const RailFace: React.FC<{ type: TypeCode; size: number; state: "done" | "now" | "next"; bump: number }> = ({
  type,
  size,
  state,
  bump,
}) => {
  const color = TYPE_INFO[type].color;
  const now = state === "now";
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        overflow: "hidden",
        background: tint(color, 38),
        boxSizing: "border-box",
        border: `${Math.max(3, Math.round(size * 0.07))}px solid ${now ? color : "#fff"}`,
        boxShadow: now ? `0 0 0 ${Math.round(size * 0.07)}px #fff, 0 6px 12px rgba(0,0,0,0.3)` : "0 3px 6px rgba(0,0,0,0.16)",
        transform: `scale(${now ? 1.42 + bump * 0.1 : 1})`,
        filter: state === "next" ? "grayscale(1) brightness(1.08)" : undefined,
        opacity: state === "next" ? 0.62 : 1,
        zIndex: now ? 2 : 1,
        flexShrink: 0,
        position: "relative",
      }}
    >
      <CharCrop id={`${type}_01`} kind="face" width={size} style={{ position: "absolute", left: -Math.max(3, Math.round(size * 0.07)), top: -Math.max(3, Math.round(size * 0.07)) }} />
    </div>
  );
};

const Header: React.FC<{ t: number; tl: TL; idx: number; rail: boolean }> = ({ t, tl, idx, rail }) => {
  const wide = tl.layout === "wide";
  const types = tl.segments.filter((s) => s.kind === "type").map((s) => s.type as TypeCode);
  const bump = beatPulse(t, tl);
  const faces = (size: number, gap: number, groupGap: number) => (
    <div style={{ display: "flex", alignItems: "center" }}>
      {types.map((ty, i) => (
        <div key={ty} style={{ marginLeft: i === 0 ? 0 : i % 4 === 0 ? groupGap : gap, zIndex: i === idx ? 2 : 1 }}>
          <RailFace type={ty} size={size} state={i < idx ? "done" : i === idx ? "now" : "next"} bump={bump} />
        </div>
      ))}
    </div>
  );
  const counter = (size: number) => (
    <div
      style={{
        fontFamily: FONT.ui,
        fontWeight: 900,
        color: INK,
        fontSize: size,
        lineHeight: 1,
        whiteSpace: "nowrap",
        ...edge(Math.round(size * 0.16), "#fff"),
      }}
    >
      {idx >= 0 ? idx + 1 : types.length}
      <span style={{ fontSize: size * 0.6 }}>/{types.length}</span>
    </div>
  );
  if (wide) {
    return (
      <>
        <ThemeBar x={36} y={26} size={34} />
        {rail ? (
          <div style={{ position: "absolute", right: 36, top: 22, display: "flex", alignItems: "center", gap: 26 }}>
            {faces(54, 5, 16)}
            {counter(58)}
          </div>
        ) : null}
      </>
    );
  }
  const g = GROUPS[tl.group ?? 0];
  return (
    <>
      <ThemeBar x={60} y={236} size={34} />
      {rail ? (
        <>
          <div style={{ position: "absolute", right: 1080 - 920, top: 240 }}>{counter(62)}</div>
          <div
            style={{
              position: "absolute",
              left: 60,
              top: 326,
              width: 860,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div
              style={{
                background: g.color,
                color: "#fff",
                fontFamily: FONT.ui,
                fontWeight: 900,
                fontSize: 32,
                lineHeight: 1,
                padding: "13px 22px 15px",
                borderRadius: 999,
                whiteSpace: "nowrap",
              }}
            >
              {g.name}
              {TXT.team}
            </div>
            {faces(66, 20, 20)}
          </div>
        </>
      ) : null}
    </>
  );
};

// ---------------------------------------------------------------- 吹き出し
type Tail = { side: "left" | "right" | "top" | "bottom"; at: number; tipX: number; tipY: number; base?: number };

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
const Balloon: React.FC<{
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
  hlColor?: string;
  tail?: Tail;
  chip?: { text: string; bg: string; color: string };
  padX?: number;
}> = ({ t, at, x, y, w, h, fill, stroke, color, lines, cap, hl, hlColor, tail, chip, padX = 54 }) => {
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
        opacity: ramp(t, at, at + 0.06),
      }}
    >
      <svg
        width={w}
        height={h}
        style={{ position: "absolute", left: 0, top: 0, overflow: "visible", filter: "drop-shadow(0 12px 0 rgba(0,0,0,0.14))" }}
      >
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
                  <span
                    style={{
                      color: hlColor,
                      backgroundImage: `linear-gradient(transparent 68%, ${YELLOW} 68%, ${YELLOW} 94%, transparent 94%)`,
                    }}
                  >
                    {hl}
                  </span>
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
          }}
        >
          {chip.text}
        </div>
      ) : null}
    </div>
  );
};

// ---------------------------------------------------------------- 画面下の大きな白い明朝体（ツッコミ・見出し）
const Telop: React.FC<{
  t: number;
  at: number;
  lines: string[];
  cx: number;
  bottom: number;
  maxW: number;
  cap: number;
  slam?: boolean;
  sub?: string;
  subSize?: number;
}> = ({ t, at, lines, cx, bottom, maxW, cap, slam = true, sub, subSize = 56 }) => {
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
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        transform: `scale(${scale}) rotate(${slam ? -2 : 0}deg)`,
        transformOrigin: "50% 70%",
        opacity: ramp(t, at, at + 0.05),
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
            color: "#fff",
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

/** 縦の画面では、長いツッコミを読点で2行に分ける */
const telopLines = (text: string, wide: boolean) => {
  const k = text.indexOf("、");
  if (!wide && em(text) > 8 && k > 0) {
    return [text.slice(0, k + 1), text.slice(k + 1)];
  }
  return [text];
};

// ---------------------------------------------------------------- 1タイプぶんの場面（呼びかけ→ひとこと→ツッコミ／夫の返事）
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

const TypeScene: React.FC<{ t: number; tl: TL; seg: Seg }> = ({ t, tl, seg }) => {
  const wide = tl.layout === "wide";
  const type = seg.type as TypeCode;
  const info = TYPE_INFO[type];
  const call = tl.lines[seg.call as string];
  const line = tl.lines[seg.line as string];
  const third = tl.lines[seg.third as string];
  const poses = seg.poses as string[];
  const v0 = seg.start - PRE;
  const tLine = line.start - 0.1;
  const tThird = third.onset - 0.06;
  const react = seg.thirdKind === "react";

  const pose = t < tLine ? poses[0] : t < tThird ? poses[1] : poses[2];
  const swapAt = t < tLine ? v0 : t < tThird ? tLine : tThird;
  const squash = 0.08 * Math.exp(-(t - swapAt) * 13);
  const enter = easeOut(ramp(t, v0, v0 + 0.2));
  const talking = t >= line.start && t <= line.end - 0.05;
  const bob = (talking ? Math.abs(Math.sin((t - line.start) * Math.PI * 3.4)) * 9 : 0) + beatPulse(t, tl) * 4;
  const shake =
    !react && t >= third.onset ? Math.sin((t - third.onset) * 75) * 11 * Math.exp(-(t - third.onset) * 9) : 0;
  const flash = (1 - ramp(t, v0, v0 + 0.14)) * 0.6;

  const L = wide
    ? {
        char: { cx: 470, feetY: 1052, h: 820 },
        code: { x: 70, y: 100, size: 164 },
        bubble: { x: 800, y: 240, w: 1040, h: 380, cap: 96 },
        tail: { side: "left" as const, at: 215, tipX: 672, tipY: 462, base: 64 },
        telop: { cx: 960, bottom: 40, maxW: 1740, cap: 172 },
        reply: { x: 850, y: 796, w: 740, h: 170, cap: 80 },
        avatar: { x: 1626, y: 760, d: 216 },
        replyTail: { side: "right" as const, at: 85, tipX: 1622, tipY: 880, base: 50 },
        glow: [0.25, 0.6],
      }
    : {
        char: { cx: 400, feetY: 1500, h: 690 },
        code: { x: 60, y: 396, size: 176 },
        bubble: { x: 60, y: 592, w: 860, h: 270, cap: 84 },
        tail: { side: "bottom" as const, at: 340, tipX: 400, tipY: 900, base: 60 },
        telop: { cx: 490, bottom: 1920 - 1466, maxW: 840, cap: 150 },
        reply: { x: 60, y: 1262, w: 860, h: 170, cap: 78 },
        avatar: { x: 716, y: 1046, d: 190 },
        replyTail: { side: "top" as const, at: 750, tipX: 811, tipY: 1238, base: 50 },
        glow: [0.38, 0.62],
      };
  const times = letterTimes(call);
  // 吹き出しのしっぽは、いまのポーズの頭のあたりに向ける（しゃがむポーズでもずれない）
  const box = (outlineJson.images as Record<string, { box: number[] }>)[`${type}_${poses[1]}`].box;
  const k = L.char.h / CH.h;
  const headX = L.char.cx + ((box[0] + box[2]) / 2 - CH.w / 2) * k;
  const headTop = L.char.feetY - (CH.feet - box[1]) * k;
  const tail = wide
    ? { ...L.tail, tipX: headX + 210 * k, tipY: Math.min(headTop + 200 * k, L.bubble.y + L.bubble.h + 60), at: Math.min(L.bubble.h - 70, Math.max(70, headTop + 200 * k - L.bubble.y)) }
    : { ...L.tail, tipX: headX, tipY: Math.max(L.bubble.y + L.bubble.h + 34, headTop - 6) };
  const shade = react ? 0.5 * ramp(t, tThird, tThird + 0.12) : ramp(t, tThird - 0.02, tThird + 0.1);
  const said = S[seg.line as string];
  const thirdText = S[seg.third as string].disp.join("");
  const tLines = telopLines(thirdText, wide);

  return (
    <AbsoluteFill>
      <Stage t={t} color={info.color} glowX={L.glow[0]} glowY={L.glow[1]} />
      <AbsoluteFill style={{ transform: `translate(${shake}px, ${shake * 0.4}px)` }}>
        {/* タイプ名（呼びかけに合わせて1文字ずつ） */}
        <div style={{ position: "absolute", left: L.code.x, top: L.code.y, display: "flex", alignItems: "center" }}>
          {[...type].map((ch, i) => {
            const s = pop(t, times[i] - 0.06, 0.16);
            return (
              <span
                key={i}
                style={{
                  display: "inline-block",
                  fontFamily: FONT.ui,
                  fontWeight: 900,
                  fontSize: L.code.size,
                  lineHeight: 1,
                  color: info.color,
                  transform: `scale(${s}) translateY(${(1 - Math.min(1, s)) * 30}px)`,
                  opacity: s > 0 ? 1 : 0,
                  marginRight: L.code.size * 0.02,
                  ...edge(Math.round(L.code.size * 0.11), "#fff"),
                  filter: "drop-shadow(0 8px 0 rgba(0,0,0,0.16))",
                }}
              >
                {ch}
              </span>
            );
          })}
          <div
            style={{
              marginLeft: L.code.size * 0.14,
              background: info.color,
              color: "#fff",
              fontFamily: FONT.ui,
              fontWeight: 900,
              fontSize: L.code.size * (info.nick.length >= 7 ? 0.21 : 0.25),
              lineHeight: 1,
              padding: `${L.code.size * 0.07}px ${L.code.size * 0.13}px ${L.code.size * 0.085}px`,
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
        </div>

        <Cutout
          id={`${type}_${pose}`}
          cx={L.char.cx}
          feetY={L.char.feetY}
          h={L.char.h}
          opacity={ramp(t, v0, v0 + 0.06)}
          transform={`translate(${(1 - enter) * -150}px, ${-bob}px) scale(${1 - squash * 0.6}, ${1 + squash})`}
        />

        <Shade o={shade} from={wide ? 56 : 58} />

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
          hlColor={info.color}
          tail={tail}
        />

        {react ? (
          <>
            {t >= tThird ? (
              <Avatar who="husband" x={L.avatar.x} y={L.avatar.y} d={L.avatar.d} ring={NAVY} scale={pop(t, tThird, 0.18)} />
            ) : null}
            <Balloon
              t={t}
              at={tThird + 0.03}
              x={L.reply.x}
              y={L.reply.y}
              w={L.reply.w}
              h={L.reply.h}
              fill={NAVY}
              stroke="#fff"
              color="#fff"
              lines={[thirdText]}
              cap={L.reply.cap}
              tail={L.replyTail}
              chip={{ text: TXT.husband, bg: YELLOW, color: NAVY }}
              padX={44}
            />
          </>
        ) : (
          <Telop t={t} at={tThird} lines={tLines} cx={L.telop.cx} bottom={L.telop.bottom} maxW={L.telop.maxW} cap={tLines.length > 1 ? 122 : L.telop.cap} />
        )}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#fff", opacity: flash }} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 16人（または1チーム4人）が並ぶ絵
const crowdSpots = (wide: boolean, types: TypeCode[], big = false) => {
  if (big) {
    // サムネイル用: 画面いっぱいに大きく
    return types.map((ty, i) =>
      i < 8
        ? { ty, cx: 200 + i * 217, feetY: 700, h: 580, row: 0 }
        : { ty, cx: 120 + (i - 8) * 240, feetY: 1130, h: 740, row: 1 },
    );
  }
  if (!wide) {
    return types.map((ty, i) => ({ ty, cx: 150 + i * 213, feetY: 1300, h: 640, row: 0 }));
  }
  return types.map((ty, i) =>
    i < 8
      ? { ty, cx: 200 + i * 217, feetY: 730, h: 500, row: 0 }
      : { ty, cx: 120 + (i - 8) * 240, feetY: 1050, h: 620, row: 1 },
  );
};

const Crowd: React.FC<{
  t: number;
  at: number;
  tl: TL;
  types: TypeCode[];
  pose?: string;
  hop?: boolean;
  big?: boolean;
}> = ({ t, at, tl, types, pose = "02", hop = false, big = false }) => {
  const wide = tl.layout === "wide";
  const spots = crowdSpots(wide, types, big);
  const bump = beatPulse(t, tl);
  return (
    <>
      {[...spots]
        .map((s, i) => ({ ...s, i }))
        .sort((a, b) => a.row - b.row)
        .map((s) => {
          const a = at + s.i * (wide ? 0.045 : 0.09);
          const p = pop(t, a, 0.24);
          const wave = hop ? Math.max(0, Math.sin(t * 5 - s.i * 0.7)) * 16 : 0;
          return (
            <Cutout
              key={s.ty}
              id={`${s.ty}_${pose}`}
              cx={s.cx}
              feetY={s.feetY}
              h={s.h}
              opacity={p > 0 ? 1 : 0}
              transform={`translateY(${(1 - Math.min(1, p)) * 60 - wave - bump * 5}px) scale(${0.6 + 0.4 * p})`}
            />
          );
        })}
    </>
  );
};

const NoteChip: React.FC<{ t: number; at: number; x: number; y: number; size: number; text: string; center?: boolean }> = ({
  t,
  at,
  x,
  y,
  size,
  text,
  center = true,
}) =>
  t < at ? null : (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `${center ? "translateX(-50%) " : ""}scale(${0.8 + 0.2 * pop(t, at, 0.18)})`,
        background: "#fff",
        color: INK,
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

// ---------------------------------------------------------------- 冒頭（夫のひとこと）
const ColdScene: React.FC<{ t: number; tl: TL }> = ({ t, tl }) => {
  const wide = tl.layout === "wide";
  const h0 = tl.lines.H0;
  const said = S.H0;
  const zoom = 1 + t * 0.018;
  const angerAt = h0.end - 0.06;
  const anger = pop(t, angerAt, 0.16);
  const jolt = t >= angerAt ? Math.sin((t - angerAt) * 60) * 7 * Math.exp(-(t - angerAt) * 8) : 0;
  const P = wide
    ? { x: 0, y: 0, d: 1080, bubble: { x: 1004, y: 250, w: 850, h: 340, cap: 98 }, tail: { side: "left" as const, at: 90, tipX: 928, tipY: 292, base: 60 }, scene: { x: 40, y: 40, size: 44 } }
    : { x: 0, y: 330, d: 1080, bubble: { x: 300, y: 236, w: 620, h: 236, cap: 72 }, tail: { side: "bottom" as const, at: 500, tipX: 868, tipY: 528, base: 54 }, scene: { x: 60, y: 1300, size: 40 } };
  const mark = { x: P.x + 0.615 * P.d, y: P.y + 0.175 * P.d, s: wide ? 170 : 160 };
  return (
    <AbsoluteFill style={{ background: "#101116", overflow: "hidden" }}>
      {/* 背景（同じ絵をぼかして敷く） */}
      <AbsoluteFill style={{ filter: "blur(36px) brightness(0.42)", transform: "scale(1.25)" }}>
        <Img src={staticFile("art/p0.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: P.x, top: P.y, width: P.d, height: P.d, overflow: "hidden", transform: `translateX(${jolt}px)` }}>
        <Img src={staticFile("art/p0.jpg")} style={{ width: "100%", height: "100%", transform: `scale(${zoom})`, transformOrigin: "62% 30%" }} />
      </div>
      <div
        style={{
          position: "absolute",
          left: P.scene.x,
          top: P.scene.y,
          background: "rgba(0,0,0,0.72)",
          color: "#fff",
          fontFamily: FONT.ui,
          fontWeight: 900,
          fontSize: P.scene.size,
          lineHeight: 1,
          padding: "14px 24px 16px",
          borderRadius: 14,
          opacity: ramp(t, 0.05, 0.2),
        }}
      >
        {TXT.scene}
      </div>
      <Balloon
        t={t}
        at={Math.max(0.12, h0.start - 0.12)}
        x={P.bubble.x}
        y={P.bubble.y}
        w={P.bubble.w}
        h={P.bubble.h}
        fill="#fff"
        stroke={NAVY}
        color={INK}
        lines={said.disp}
        cap={P.bubble.cap}
        tail={P.tail}
        chip={{ text: TXT.husband, bg: NAVY, color: "#fff" }}
      />
      {/* イラッ の印 */}
      {anger > 0 ? (
        <svg
          width={mark.s}
          height={mark.s}
          viewBox="-50 -50 100 100"
          style={{ position: "absolute", left: mark.x - mark.s / 2, top: mark.y - mark.s / 2, transform: `scale(${anger}) rotate(${-8 + jolt}deg)`, filter: "drop-shadow(0 4px 0 rgba(0,0,0,0.3))" }}
        >
          {[0, 90, 180, 270].map((r) => (
            <path key={r} d="M 9 -40 Q 12 -12 40 -9" fill="none" stroke="#fff" strokeWidth={17} strokeLinecap="round" transform={`rotate(${r})`} />
          ))}
          {[0, 90, 180, 270].map((r) => (
            <path key={r} d="M 9 -40 Q 12 -12 40 -9" fill="none" stroke={RED} strokeWidth={9} strokeLinecap="round" transform={`rotate(${r})`} />
          ))}
        </svg>
      ) : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- タイトル
const TitleScene: React.FC<{ t: number; tl: TL; seg: Seg }> = ({ t, tl, seg }) => {
  const wide = tl.layout === "wide";
  const v0 = seg.start - PRE;
  if (!wide) {
    const g = GROUPS[seg.group ?? 0];
    const ln = tl.lines[seg.lines[0]];
    const teamAt = (ln.phrases.find((p) => p.start > ln.start + 0.9)?.start ?? ln.start + 1.2) - 0.08;
    return (
      <AbsoluteFill>
        <Stage t={t} color={g.color} glowX={0.5} glowY={0.55} />
        <Crowd t={t} at={v0} tl={tl} types={g.types} hop />
        <Shade from={52} />
        <ThemeBar x={60} y={236} size={34} />
        <NoteChip t={t} at={v0 + 0.5} x={490} y={330} size={30} text={TXT.note} />
        <Telop
          t={t}
          at={teamAt}
          lines={[`${g.name}${TXT.team}`, TXT.teamCase]}
          cx={490}
          bottom={1920 - 1470}
          maxW={840}
          cap={132}
          sub={TXT.intro}
          subSize={58}
        />
      </AbsoluteFill>
    );
  }
  const n1 = tl.lines.N1;
  const n2 = tl.lines.N2;
  const slamAt = (n1.phrases.find((p) => p.kana.startsWith("ジュ"))?.start ?? n1.start + 1.3) - 0.08;
  const askAt = n2.start - 0.1;
  const noteAt = (n2.phrases.find((p) => p.kana.startsWith("ゼ"))?.start ?? n2.start + 2) - 0.1;
  return (
    <AbsoluteFill>
      <Stage t={t} />
      <Crowd t={t} at={v0} tl={tl} types={[...TYPE_ORDER]} hop={t >= askAt} />
      <Shade />
      {t < askAt ? (
        <Telop t={t} at={slamAt} lines={[TXT.headline]} cx={960} bottom={36} maxW={1760} cap={176} sub={TXT.theme} subSize={64} />
      ) : (
        <Telop t={t} at={askAt} lines={[TXT.ask]} cx={960} bottom={36} maxW={1760} cap={176} sub={TXT.theme} subSize={64} />
      )}
      {t < slamAt ? (
        <div
          style={{
            position: "absolute",
            left: 0,
            width: 1920,
            bottom: 70,
            textAlign: "center",
            fontFamily: FONT.ui,
            fontWeight: 900,
            fontSize: 84,
            color: "#fff",
            opacity: ramp(t, v0, v0 + 0.1),
            textShadow: "0 0 12px rgba(0,0,0,0.9), 0 3px 0 rgba(0,0,0,0.7)",
            ...edge(10, "rgba(0,0,0,0.72)"),
          }}
        >
          {TXT.theme}
        </div>
      ) : null}
      <NoteChip t={t} at={noteAt} x={960} y={40} size={44} text={TXT.note} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- チームの見出し（本編）
const HeadScene: React.FC<{ t: number; tl: TL; seg: Seg }> = ({ t, tl, seg }) => {
  const g = GROUPS[seg.group ?? 0];
  const gi = seg.group ?? 0;
  const v0 = seg.start - PRE;
  const vin = easeOut(ramp(t, v0, v0 + 0.2));
  const vout = easeOut(ramp(t, seg.end - PRE - 0.18, seg.end - PRE));
  const beat = 60 / tl.bpm;
  return (
    <AbsoluteFill>
      <Stage t={t} />
      <AbsoluteFill
        style={{
          background: `linear-gradient(115deg, ${g.color} 0%, color-mix(in srgb, ${g.color} 62%, black) 100%)`,
          transform: `translateX(${(1 - vin) * 100 - vout * 100}%)`,
          overflow: "hidden",
        }}
      >
        {/* 斜めの光 */}
        <div style={{ position: "absolute", left: -200, top: -200, width: 900, height: 1600, background: "rgba(255,255,255,0.08)", transform: "rotate(24deg)" }} />
        <div style={{ position: "absolute", left: 1150, top: -300, width: 320, height: 1800, background: "rgba(255,255,255,0.06)", transform: "rotate(24deg)" }} />
        <div
          style={{
            position: "absolute",
            left: 130,
            top: 150,
            fontFamily: FONT.ui,
            fontWeight: 900,
            fontSize: 70,
            color: INK,
            background: YELLOW,
            lineHeight: 1,
            padding: "16px 30px 20px",
            borderRadius: 18,
            transform: `scale(${pop(t, v0 + 0.08, 0.18)}) rotate(-3deg)`,
          }}
        >
          {TXT.lead[gi]}
        </div>
        <div
          style={{
            position: "absolute",
            left: 120,
            top: 280,
            fontFamily: FONT.mincho,
            fontWeight: 900,
            fontSize: 196,
            lineHeight: 1.1,
            color: "#fff",
            whiteSpace: "nowrap",
            textShadow: "0 8px 0 rgba(0,0,0,0.28)",
            transform: `translateX(${(1 - easeOut(ramp(t, v0 + 0.1, v0 + 0.34))) * 80}px)`,
            opacity: ramp(t, v0 + 0.1, v0 + 0.2),
          }}
        >
          {g.name}
          {TXT.team}
        </div>
        <div
          style={{
            position: "absolute",
            left: 132,
            top: 536,
            fontFamily: FONT.ui,
            fontWeight: 900,
            fontSize: 58,
            color: "rgba(255,255,255,0.92)",
            letterSpacing: "0.04em",
            opacity: ramp(t, v0 + 0.3, v0 + 0.45),
          }}
        >
          {g.types.join("・")}
        </div>
        {g.types.map((ty, i) => {
          const a = v0 + 0.2 + i * (beat / 2);
          const p = pop(t, a, 0.22);
          return (
            <Cutout
              key={ty}
              id={`${ty}_02`}
              cx={1104 + i * 222}
              feetY={1046}
              h={560}
              opacity={p > 0 ? 1 : 0}
              transform={`translateY(${(1 - Math.min(1, p)) * 70 - beatPulse(t, tl) * 6}px) scale(${0.6 + 0.4 * p})`}
            />
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- まとめ（本編・8タイプずつ2ページ）
const RecapScene: React.FC<{ t: number; tl: TL; seg: Seg }> = ({ t, tl, seg }) => {
  const v0 = seg.start - PRE;
  const half = (seg.start + seg.end) / 2;
  const page = t < half ? 0 : 1;
  const p0 = page === 0 ? v0 : half;
  const types = [...GROUPS[page * 2].types, ...GROUPS[page * 2 + 1].types];
  const cw = 446;
  const chh = 418;
  return (
    <AbsoluteFill>
      <Stage t={t} />
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 1920,
          height: 150,
          background: INK,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 36,
          fontFamily: FONT.mincho,
          fontWeight: 900,
          fontSize: 78,
          color: "#fff",
        }}
      >
        {TXT.recap}
        <span style={{ fontFamily: FONT.ui, fontSize: 40, color: YELLOW }}>{page + 1}/2</span>
      </div>
      {types.map((ty, i) => {
        const info = TYPE_INFO[ty];
        const col = i % 4;
        const row = Math.floor(i / 4);
        const seg2 = tl.segments.find((s) => s.type === ty) as Seg;
        const disp = S[seg2.line as string].disp;
        const a = p0 + 0.05 + (row * 4 + col) * 0.05;
        const p = pop(t, a, 0.2);
        const size = fit(disp, cw - 44, 40);
        return (
          <div
            key={ty}
            style={{
              position: "absolute",
              left: 34 + col * (cw + 22),
              top: 176 + row * (chh + 22),
              width: cw,
              height: chh,
              background: "#fff",
              borderRadius: 30,
              border: `7px solid ${info.color}`,
              boxSizing: "border-box",
              boxShadow: "0 10px 0 rgba(0,0,0,0.12)",
              transform: `scale(${0.7 + 0.3 * p})`,
              opacity: p > 0 ? 1 : 0,
              overflow: "hidden",
            }}
          >
            <div style={{ position: "absolute", left: 0, top: 0, width: "100%", height: 196, background: tint(info.color, 24) }} />
            <div style={{ position: "absolute", left: 22, top: 20, width: 156, height: 156, borderRadius: "50%", overflow: "hidden", background: tint(info.color, 45), border: "5px solid #fff", boxSizing: "border-box" }}>
              <CharCrop id={`${ty}_${(seg2.poses as string[])[1]}`} kind="face" width={156} style={{ position: "absolute", left: -5, top: -5 }} />
            </div>
            <div style={{ position: "absolute", left: 196, top: 44, fontFamily: FONT.ui, fontWeight: 900, fontSize: 68, lineHeight: 1, color: info.color }}>{ty}</div>
            <div style={{ position: "absolute", left: 198, top: 122, fontFamily: FONT.ui, fontWeight: 900, fontSize: 28, lineHeight: 1, color: INK, opacity: 0.75, whiteSpace: "nowrap" }}>
              {info.nick}
            </div>
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 196,
                width: "100%",
                height: chh - 196 - 14,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: FONT.ui,
                fontWeight: 900,
                fontSize: size,
                lineHeight: 1.32,
                color: INK,
                whiteSpace: "nowrap",
              }}
            >
              {disp.map((d, j) => (
                <div key={j}>{d}</div>
              ))}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- ほかのタイプは？（切り抜き）
const MoreScene: React.FC<{ t: number; tl: TL; seg: Seg }> = ({ t, tl, seg }) => {
  const v0 = seg.start - PRE;
  const mine = GROUPS[tl.group ?? 0].types;
  const others = TYPE_ORDER.filter((ty) => !mine.includes(ty));
  const d = 178;
  const gap = 34;
  const x0 = 490 - (4 * d + 3 * gap) / 2;
  return (
    <AbsoluteFill>
      <Stage t={t} />
      <Shade from={60} />
      <Header t={t} tl={tl} idx={-1} rail={false} />
      {others.map((ty, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const a = v0 + 0.04 + i * 0.035;
        const p = pop(t, a, 0.2);
        const color = TYPE_INFO[ty].color;
        return (
          <div key={ty} style={{ position: "absolute", left: x0 + col * (d + gap), top: 380 + row * (d + 64), width: d, transform: `scale(${p})`, opacity: p > 0 ? 1 : 0 }}>
            <div style={{ width: d, height: d, borderRadius: "50%", overflow: "hidden", background: tint(color, 40), border: `7px solid ${color}`, boxSizing: "border-box", boxShadow: "0 8px 0 rgba(0,0,0,0.14)" }}>
              <CharCrop id={`${ty}_03`} kind="face" width={d} style={{ position: "absolute", left: -7, top: -7 }} />
            </div>
            <div style={{ textAlign: "center", fontFamily: FONT.ui, fontWeight: 900, fontSize: 40, lineHeight: 1.25, color, ...edge(8, "#fff") }}>{ty}</div>
          </div>
        );
      })}
      <Telop t={t} at={v0 + 0.05} lines={S.SO1.disp} cx={490} bottom={1920 - 1466} maxW={840} cap={104} slam={false} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- ワンポイント（頼み方の例）
const TipScene: React.FC<{ t: number; tl: TL; seg: Seg }> = ({ t, tl, seg }) => {
  const wide = tl.layout === "wide";
  const v0 = seg.start - PRE;
  const n5 = tl.lines.N5;
  const h5 = tl.lines.H5;
  const tip = S.N4.disp;
  const P = wide
    ? {
        photo: { x: 96, y: 196, d: 730 },
        chip: { x: 890, y: 176, size: 40 },
        card: { x: 884, y: 252, w: 970, h: 236, cap: 60 },
        note: { x: 890, y: 500, size: 28 },
        wifeA: { x: 884, y: 566, d: 160 },
        wifeB: { x: 1072, y: 560, w: 780, h: 200, cap: 66 },
        wifeTail: { side: "left" as const, at: 96, tipX: 1050, tipY: 650, base: 48 },
        husA: { x: 1694, y: 800, d: 160 },
        husB: { x: 1180, y: 814, w: 480, h: 136, cap: 76 },
        husTail: { side: "right" as const, at: 66, tipX: 1688, tipY: 884, base: 44 },
      }
    : {
        photo: { x: 250, y: 650, d: 520 },
        chip: { x: 60, y: 326, size: 36 },
        card: { x: 60, y: 396, w: 860, h: 190, cap: 52 },
        note: { x: 64, y: 596, size: 25 },
        wifeA: { x: 60, y: 1150, d: 150 },
        wifeB: { x: 236, y: 1130, w: 684, h: 190, cap: 58 },
        wifeTail: { side: "left" as const, at: 96, tipX: 214, tipY: 1232, base: 46 },
        husA: { x: 772, y: 1336, d: 140 },
        husB: { x: 400, y: 1346, w: 350, h: 118, cap: 58 },
        husTail: { side: "right" as const, at: 58, tipX: 766, tipY: 1406, base: 40 },
      };
  const cardSize = fit(tip, P.card.w - 80, P.card.cap);
  const key = TXT.tipKey;
  return (
    <AbsoluteFill>
      <Stage t={t} color="#e9a23b" glowX={wide ? 0.24 : 0.5} glowY={wide ? 0.55 : 0.48} />
      <Header t={t} tl={tl} idx={-1} rail={false} />
      <div
        style={{
          position: "absolute",
          left: P.photo.x,
          top: P.photo.y,
          width: P.photo.d,
          height: P.photo.d,
          border: `${Math.round(P.photo.d * 0.02)}px solid #fff`,
          boxSizing: "border-box",
          borderRadius: 26,
          overflow: "hidden",
          boxShadow: "0 16px 30px rgba(0,0,0,0.28)",
          transform: `rotate(-2deg) scale(${0.9 + 0.1 * pop(t, v0, 0.24)})`,
          opacity: ramp(t, v0, v0 + 0.08),
        }}
      >
        <Img src={staticFile("art/p2.jpg")} style={{ width: "100%", height: "100%", transform: `scale(${1.02 + (t - v0) * 0.006})` }} />
      </div>
      <div
        style={{
          position: "absolute",
          left: P.chip.x,
          top: P.chip.y,
          background: YELLOW,
          color: INK,
          fontFamily: FONT.ui,
          fontWeight: 900,
          fontSize: P.chip.size,
          lineHeight: 1,
          padding: `${P.chip.size * 0.36}px ${P.chip.size * 0.7}px ${P.chip.size * 0.42}px`,
          borderRadius: 999,
          border: `4px solid ${INK}`,
          transform: `scale(${pop(t, v0 + 0.02, 0.18)}) rotate(-2deg)`,
        }}
      >
        {TXT.tipChip}
      </div>
      <div
        style={{
          position: "absolute",
          left: P.card.x,
          top: P.card.y,
          width: P.card.w,
          height: P.card.h,
          background: "#fff",
          borderRadius: 30,
          border: `6px solid ${INK}`,
          boxSizing: "border-box",
          boxShadow: "0 10px 0 rgba(0,0,0,0.14)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: FONT.ui,
          fontWeight: 900,
          fontSize: cardSize,
          lineHeight: 1.36,
          color: INK,
          whiteSpace: "nowrap",
          opacity: ramp(t, v0 + 0.06, v0 + 0.16),
          transform: `translateY(${(1 - easeOut(ramp(t, v0 + 0.06, v0 + 0.26))) * 24}px)`,
        }}
      >
        {tip.map((ln, i) => {
          const k = ln.indexOf(key);
          return (
            <div key={i}>
              {k < 0 ? (
                ln
              ) : (
                <>
                  {ln.slice(0, k)}
                  <span style={{ color: RED }}>{key}</span>
                  {ln.slice(k + key.length)}
                </>
              )}
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          left: P.note.x,
          top: P.note.y,
          fontFamily: FONT.ui,
          fontWeight: 700,
          fontSize: P.note.size,
          color: INK,
          opacity: 0.78 * ramp(t, v0 + 0.3, v0 + 0.5),
          whiteSpace: "nowrap",
        }}
      >
        {TXT.tipNote}
      </div>
      {t >= n5.start - 0.15 ? (
        <Avatar who="wife" x={P.wifeA.x} y={P.wifeA.y} d={P.wifeA.d} ring="#c9603f" scale={pop(t, n5.start - 0.15, 0.18)} />
      ) : null}
      <Balloon
        t={t}
        at={n5.start - 0.1}
        x={P.wifeB.x}
        y={P.wifeB.y}
        w={P.wifeB.w}
        h={P.wifeB.h}
        fill="#fff"
        stroke="#c9603f"
        color={INK}
        lines={S.N5.disp}
        cap={P.wifeB.cap}
        hl="しまうところまで"
        hlColor={RED}
        tail={P.wifeTail}
        padX={40}
      />
      {t >= h5.start - 0.15 ? (
        <Avatar who="husband" x={P.husA.x} y={P.husA.y} d={P.husA.d} ring={NAVY} scale={pop(t, h5.start - 0.15, 0.18)} />
      ) : null}
      <Balloon
        t={t}
        at={h5.start - 0.1}
        x={P.husB.x}
        y={P.husB.y}
        w={P.husB.w}
        h={P.husB.h}
        fill={NAVY}
        stroke="#fff"
        color="#fff"
        lines={S.H5.disp}
        cap={P.husB.cap}
        tail={P.husTail}
        padX={36}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 最後（コメントのお願い）
const CtaScene: React.FC<{ t: number; tl: TL; seg: Seg }> = ({ t, tl, seg }) => {
  const wide = tl.layout === "wide";
  const v0 = seg.start - PRE;
  const types = wide ? [...TYPE_ORDER] : GROUPS[tl.group ?? 0].types;
  const disp = S.N6.disp;
  return (
    <AbsoluteFill>
      <Stage t={t} glowX={0.5} color={wide ? undefined : GROUPS[tl.group ?? 0].color} />
      <Crowd t={t} at={v0 - 0.3} tl={tl} types={types} hop />
      <Shade from={wide ? 46 : 52} />
      <Telop
        t={t}
        at={v0 + 0.02}
        lines={disp}
        cx={wide ? 960 : 490}
        bottom={wide ? 40 : 1920 - 1462}
        maxW={wide ? 1700 : 840}
        cap={wide ? 136 : 96}
        slam={false}
      />
      <NoteChip t={t} at={v0 + 0.3} x={wide ? 960 : 490} y={wide ? 36 : 330} size={wide ? 36 : 28} text={TXT.noteLong} />
      {wide ? null : <ThemeBar x={60} y={236} size={34} />}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 本体
export const Ep01: React.FC<{ program: string }> = ({ program }) => {
  const tl = TIMELINES[program];
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  useFonts(ALL_TEXT);

  // 場面は、声が始まる少し前に切り替える
  let cur = tl.segments[0];
  for (const s of tl.segments) {
    if (t >= s.start - PRE) {
      cur = s;
    }
  }
  const typeSegs = tl.segments.filter((s) => s.kind === "type");
  const idx = cur.kind === "type" ? typeSegs.indexOf(cur) : -1;

  return (
    <AbsoluteFill style={{ background: "#101116" }}>
      {cur.kind === "cold" ? <ColdScene t={t} tl={tl} /> : null}
      {cur.kind === "title" ? <TitleScene t={t} tl={tl} seg={cur} /> : null}
      {cur.kind === "head" ? <HeadScene t={t} tl={tl} seg={cur} /> : null}
      {cur.kind === "type" ? (
        <>
          <TypeScene t={t} tl={tl} seg={cur} />
          <Header t={t} tl={tl} idx={idx} rail />
        </>
      ) : null}
      {cur.kind === "recap" ? <RecapScene t={t} tl={tl} seg={cur} /> : null}
      {cur.kind === "more" ? <MoreScene t={t} tl={tl} seg={cur} /> : null}
      {cur.kind === "tip" ? <TipScene t={t} tl={tl} seg={cur} /> : null}
      {cur.kind === "cta" ? <CtaScene t={t} tl={tl} seg={cur} /> : null}
      <Audio src={staticFile(`audio/ep01/${program}.wav`)} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- サムネイル（静止画・1920×1080）
export const Ep01Thumb: React.FC = () => {
  useFonts(ALL_TEXT);
  const tl = TIMELINES.wide;
  return (
    <AbsoluteFill>
      <Stage t={0} />
      <Crowd t={99} at={0} tl={{ ...tl, grid0: 1e9 }} types={[...TYPE_ORDER]} pose="01" big />
      <Shade from={42} />
      <Telop t={99} at={0} lines={[TXT.thumbMain]} cx={960} bottom={30} maxW={1800} cap={236} sub={TXT.thumbSub} subSize={84} slam={false} />
    </AbsoluteFill>
  );
};
