import { Audio } from "@remotion/media";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Bubble, Chip, type Seg } from "../../components/Bubble";
import { C, CHANNEL, FONT, TYPE_INFO, TYPE_ORDER, tint, type TypeCode } from "../../lib/brand";
import { CharCrop } from "../../lib/chars";
import { useFonts } from "../../lib/fonts";
import {
  easeInOut,
  easeOut,
  lerp,
  popIn,
  ramp,
  type ScriptLine,
  type Timeline,
} from "../../lib/tl";
import scriptJson from "./script.json";
import timelineJson from "./timeline.json";

// 台本と、音声から作った時刻表。映像の時刻はすべてここから取る。
const script = scriptJson as unknown as { title: string; lines: ScriptLine[] };
export const timeline = timelineJson as unknown as Timeline;
const L = timeline.lines;
const S: Record<string, ScriptLine> = Object.fromEntries(script.lines.map((l) => [l.id, l]));
const TYPE_LINES = script.lines.filter((l) => l.type);
const GROUPS = [0, 1, 2, 3].map((g) => TYPE_LINES.filter((l) => l.group === g));

// ---------------------------------------------------------------- 画面の言葉
const TXT = {
  badge: "MBTI別・全16タイプ",
  title1: "「言ってくれたらやるよ」に",
  title2: "モヤッとする理由",
  headChip: "MBTI別",
  headTitle: "「言ってくれたらやるよ」にモヤッとする理由",
  inner: "心の声",
  husband: "夫",
  wife: "私",
  note: "※性格傾向からの創作例です。タイプで人を決めつけません。",
  askChip: "コメントで教えてください",
  exampleChip: "言い方の例",
  example: ["お皿、しまうところまで", "お願いできる？"],
  listChip: "全16タイプ まとめ",
  listTitle: "モヤッとするのには、ちゃんと理由がある。",
};

const ALL_TEXT =
  JSON.stringify(script.lines.map((l) => [l.disp, l.nick, l.type])) +
  Object.values(TXT).flat().join("") +
  CHANNEL.name +
  CHANNEL.tagline +
  "……ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789／・";

// ---------------------------------------------------------------- 場面の切り替え時刻（秒）
const CUT = {
  hook2: L.H2.start - 0.1,
  k2: L.K2.start - 0.12,
  k3: L.K3a.start - 0.28,
  k4: L.K4.start - 0.12,
  types: L.T_INTJ.start - 0.42,
  close: L.N2.start - 0.42,
  ask: L.N3.start - 0.15,
  list: L.N3.end + 0.9,
};

const CARD_UP = 196;
const CARD_DOWN = 1150;
const CARD_BOTTOM = 1500;

/** 下の紙カードの上端。絵の場面では下、タイプ一覧では上まで伸びる。 */
const cardTop = (t: number) => {
  if (t < CUT.types) {
    return CARD_DOWN;
  }
  if (t < CUT.close) {
    return lerp(CARD_DOWN, CARD_UP, easeOut(ramp(t, CUT.types, CUT.types + 0.32)));
  }
  if (t < CUT.list) {
    return lerp(CARD_UP, CARD_DOWN, easeInOut(ramp(t, CUT.close, CUT.close + 0.36)));
  }
  return lerp(CARD_DOWN, CARD_UP, easeOut(ramp(t, CUT.list, CUT.list + 0.32)));
};

// ---------------------------------------------------------------- 絵とカメラ
// 座標は絵を 1180x1180 に置いたときの位置。z は拡大率。
type Cam = { cx: number; cy: number; z: number };
type Shot = { from: number; to: number; art: string; a: Cam; b: Cam; inner?: boolean };
const ART = ["p0", "p1", "p2", "p3"];
const ART_H = 1180;

const SHOTS: Shot[] = [
  // 夫「言ってくれたら、やるよ」— 洗い物の前の妻と、ソファの夫
  { from: -1, to: CUT.hook2, art: "p0", a: { cx: 640, cy: 590, z: 1.0 }, b: { cx: 640, cy: 584, z: 1.05 } },
  // 心の声 — 妻の顔に寄る
  { from: CUT.hook2, to: CUT.k2, art: "p0", a: { cx: 590, cy: 500, z: 1.5 }, b: { cx: 592, cy: 492, z: 1.6 }, inner: true },
  // 私「じゃ、お皿お願い」
  { from: CUT.k2, to: CUT.k3, art: "p1", a: { cx: 590, cy: 590, z: 1.0 }, b: { cx: 612, cy: 584, z: 1.05 } },
  // 夫の質問 — 流しの手元
  { from: CUT.k3, to: CUT.k4, art: "p2", a: { cx: 432, cy: 472, z: 1.25 }, b: { cx: 420, cy: 500, z: 1.34 } },
  // 心の声 — さらに寄る
  { from: CUT.k4, to: CUT.types + 0.4, art: "p0", a: { cx: 585, cy: 470, z: 1.75 }, b: { cx: 588, cy: 462, z: 1.9 }, inner: true },
  // しめ — お茶でひと息
  { from: CUT.close - 0.1, to: CUT.ask, art: "p3", a: { cx: 640, cy: 572, z: 1.0 }, b: { cx: 652, cy: 550, z: 1.08 } },
  // 問いかけ — 二人で片づける
  { from: CUT.ask, to: 999, art: "p2", a: { cx: 590, cy: 590, z: 1.0 }, b: { cx: 604, cy: 580, z: 1.06 } },
];

const fitCam = (c: Cam): Cam => {
  const hx = 540 / c.z;
  const hy = ART_H / 2 / c.z;
  return {
    z: c.z,
    cx: Math.min(1180 - hx, Math.max(hx, c.cx)),
    cy: Math.min(1180 - hy, Math.max(hy, c.cy)),
  };
};

const ArtView: React.FC<{ t: number }> = ({ t }) => {
  const shot = SHOTS.find((s) => t >= s.from && t < s.to);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: 1080,
        height: ART_H,
        overflow: "hidden",
        background: C.baseDeep,
      }}
    >
      {ART.map((name) => {
        const on = shot?.art === name;
        const p = on && shot ? ramp(t, Math.max(0, shot.from), Math.min(shot.to, timeline.duration)) : 0;
        const cam = fitCam(
          on && shot
            ? {
                cx: lerp(shot.a.cx, shot.b.cx, p),
                cy: lerp(shot.a.cy, shot.b.cy, p),
                z: lerp(shot.a.z, shot.b.z, p),
              }
            : { cx: 590, cy: 590, z: 1 },
        );
        return (
          <Img
            key={name}
            src={staticFile(`art/${name}.jpg`)}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: 1180,
              height: 1180,
              maxWidth: "none",
              transformOrigin: "0 0",
              transform: `translate(${540 - cam.cx * cam.z}px, ${ART_H / 2 - cam.cy * cam.z}px) scale(${cam.z})`,
              opacity: on ? 1 : 0,
              filter: on && shot?.inner ? "brightness(0.8) saturate(0.82)" : undefined,
            }}
          />
        );
      })}
      {shot?.inner ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(ellipse 70% 62% at 52% 42%, rgba(8,26,30,0) 40%, rgba(8,26,30,0.62) 100%)",
          }}
        />
      ) : null}
      {/* 紙カードとのつなぎ目を落ち着かせる影 */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 150,
          background: "linear-gradient(to bottom, rgba(13,37,41,0), rgba(13,37,41,0.55))",
        }}
      />
    </div>
  );
};

// ---------------------------------------------------------------- 吹き出し（絵の場面）
const sp = (id: string, pre = 0.05) => L[id].start - pre;

const ArtBubbles: React.FC<{ t: number }> = ({ t }) => {
  const husband = { text: TXT.husband, bg: C.teal };
  const wife = { text: TXT.wife, bg: C.redSoft };
  const inner = { text: TXT.inner, bg: C.ink };
  const red = C.red;
  const h2: Seg[][] = [[{ text: S.H2.disp[0] }], [{ text: S.H2.disp[1], color: red, scale: 1.12 }]];
  const k4: Seg[][] = [[{ text: S.K4.disp[0] }], [{ text: S.K4.disp[1], color: red, scale: 1.06 }]];
  return (
    <>
      <Bubble
        t={t}
        at={-0.1}
        out={CUT.hook2}
        x={462}
        y={646}
        w={568}
        h={204}
        lines={S.H1.disp}
        size={66}
        tail={{ side: "top", at: 880, tipX: 918, tipY: 566 }}
        chip={husband}
      />
      <Bubble
        t={t}
        at={CUT.hook2 + 0.02}
        out={CUT.k2}
        kind="thought"
        x={70}
        y={770}
        w={850}
        h={296}
        lines={h2}
        size={92}
        dots={[
          { x: 708, y: 742, r: 17 },
          { x: 742, y: 702, r: 11 },
          { x: 760, y: 674, r: 7 },
        ]}
        chip={inner}
      />
      <Bubble
        t={t}
        at={sp("K2")}
        out={CUT.k3}
        x={300}
        y={872}
        w={600}
        h={140}
        lines={S.K2.disp}
        size={66}
        tail={{ side: "top", at: 790, tipX: 848, tipY: 792 }}
        chip={wife}
      />
      <Bubble
        t={t}
        at={sp("K3a")}
        out={CUT.k4}
        x={438}
        y={252}
        w={500}
        h={126}
        lines={S.K3a.disp}
        size={60}
        tail={{ side: "left", at: 296, tipX: 390, tipY: 236 }}
        chip={husband}
        rotate={-2}
      />
      <Bubble
        t={t}
        at={sp("K3b")}
        out={CUT.k4}
        x={528}
        y={418}
        w={392}
        h={126}
        lines={S.K3b.disp}
        size={60}
        tail={{ side: "left", at: 462, tipX: 478, tipY: 404 }}
        rotate={2}
      />
      <Bubble
        t={t}
        at={sp("K3c")}
        out={CUT.k4}
        x={258}
        y={590}
        w={664}
        h={126}
        lines={S.K3c.disp}
        size={60}
        tail={{ side: "top", at: 430, tipX: 404, tipY: 548 }}
        rotate={-1.5}
      />
      <Bubble
        t={t}
        at={CUT.k4 + 0.02}
        out={CUT.types + 0.4}
        kind="thought"
        x={70}
        y={800}
        w={850}
        h={272}
        lines={k4}
        size={78}
        dots={[
          { x: 700, y: 774, r: 16 },
          { x: 734, y: 738, r: 10 },
          { x: 752, y: 712, r: 6 },
        ]}
        chip={inner}
      />
      {/* 問いかけの場面：短く言える「言い方の例」を、妻のせりふとして見せる */}
      <Bubble
        t={t}
        at={CUT.ask + 0.1}
        out={CUT.list + 0.3}
        x={96}
        y={452}
        w={676}
        h={200}
        lines={TXT.example}
        size={56}
        tail={{ side: "right", at: 508, tipX: 866, tipY: 356 }}
        chip={{ text: TXT.exampleChip, bg: C.red }}
      />
    </>
  );
};

// ---------------------------------------------------------------- 顔の丸アイコン
const Face: React.FC<{
  type: TypeCode;
  size: number;
  pose?: string;
  ring?: string;
  ringWidth?: number;
  style?: React.CSSProperties;
}> = ({ type, size, pose = "01", ring, ringWidth = 3, style }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: "50%",
      overflow: "hidden",
      background: tint(TYPE_INFO[type].color, 16),
      boxShadow: `0 0 0 ${ringWidth}px ${ring ?? TYPE_INFO[type].color}`,
      flex: "none",
      ...style,
    }}
  >
    <CharCrop id={`${type}_${pose}`} kind="face" width={size} />
  </div>
);

/** 16人の顔の帯。タイプの番が来たら大きくなり、まだの人は薄い。 */
const FaceStrip: React.FC<{ t: number; y: number; mode: "all" | "progress" }> = ({ t, y, mode }) => {
  const size = 46;
  const pitch = 52;
  const groupGap = 9;
  return (
    <>
      {TYPE_ORDER.map((type, i) => {
        const x = 66 + i * pitch + Math.floor(i / 4) * groupGap;
        const ln = L[`T_${type}`];
        let scale = 1;
        let opacity = 1;
        let gray = 0;
        let ringW = 3;
        let pose = "01";
        if (mode === "progress") {
          const now = t >= ln.start - 0.08 && t < ln.end + 0.12;
          const done = t >= ln.end + 0.12;
          if (now) {
            scale = 1 + 0.3 * popIn(ramp(t, ln.start - 0.08, ln.start + 0.14));
            ringW = 5;
          } else if (done) {
            pose = "02";
          } else {
            opacity = 0.62;
            gray = 0.45;
          }
        } else {
          // 冒頭：順番にぴょこっと跳ねて「16人いる」ことを見せる
          const p = ramp(t, 0.25 + i * 0.045, 0.25 + i * 0.045 + 0.3);
          scale = 1 + 0.22 * Math.sin(p * Math.PI);
        }
        return (
          <Face
            key={type}
            type={type}
            size={size}
            pose={pose}
            ringWidth={ringW}
            style={{
              position: "absolute",
              left: x,
              top: y,
              transform: `scale(${scale})`,
              opacity,
              filter: gray ? `grayscale(${gray})` : undefined,
              zIndex: scale > 1.05 ? 2 : 1,
            }}
          />
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------- 文字の部品
const Mark: React.FC<{ children: React.ReactNode; p?: number }> = ({ children, p = 1 }) => (
  <span
    style={{
      backgroundImage: `linear-gradient(${C.gold}, ${C.gold})`,
      backgroundRepeat: "no-repeat",
      backgroundPosition: "0 88%",
      backgroundSize: `${p * 100}% 34%`,
    }}
  >
    {children}
  </span>
);

const Txt: React.FC<{
  x: number;
  y: number;
  size: number;
  weight?: number;
  color?: string;
  font?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ x, y, size, weight = 900, color = C.ink, font = FONT.ui, style, children }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      fontFamily: font,
      fontWeight: weight,
      fontSize: size,
      lineHeight: 1.2,
      color,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {children}
  </div>
);

const rise = (t: number, at: number, dur = 0.26): React.CSSProperties => {
  const p = easeOut(ramp(t, at, at + dur));
  return { opacity: p, transform: `translateY(${(1 - p) * 26}px)` };
};

// ---------------------------------------------------------------- カードの中身：題名（冒頭〜寸劇）
const TitleBlock: React.FC<{ t: number }> = ({ t }) => {
  const o = 1 - ramp(t, CUT.types - 0.02, CUT.types + 0.14);
  if (o <= 0) {
    return null;
  }
  return (
    <div style={{ opacity: o }}>
      <Chip text={TXT.badge} bg={C.red} size={31} style={{ position: "absolute", left: 64, top: 1186 }} />
      <Txt x={62} y={1244} size={53}>
        {TXT.title1}
      </Txt>
      <Txt x={64} y={1310} size={68}>
        <Mark>{TXT.title2}</Mark>
      </Txt>
      <FaceStrip t={t} y={1416} mode="all" />
    </div>
  );
};

// ---------------------------------------------------------------- カードの中身：16タイプ
const ROW_Y = 344;
const ROW_H = 278;

const groupEnter = (g: number) => (g === 0 ? CUT.types + 0.14 : L[GROUPS[g][0].id].start - 0.26);
const groupExit = (g: number) => (g < 3 ? groupEnter(g + 1) - 0.1 : 999);

const Dots: React.FC<{ t: number }> = ({ t }) => (
  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
    {[0, 1, 2].map((i) => (
      <div
        key={i}
        style={{
          width: 16,
          height: 16,
          borderRadius: "50%",
          background: C.inkSoft,
          opacity: 0.28 + 0.4 * (0.5 + 0.5 * Math.sin(t * 7 - i * 0.9)),
        }}
      />
    ))}
  </div>
);

const TypeRow: React.FC<{ t: number; line: ScriptLine; index: number; g: number }> = ({ t, line, index, g }) => {
  const type = line.type as TypeCode;
  const info = TYPE_INFO[type];
  const tl = L[line.id];
  const y0 = ROW_Y + index * ROW_H;

  const pin = easeOut(ramp(t, groupEnter(g) + index * 0.05, groupEnter(g) + index * 0.05 + 0.2));
  const pout = ramp(t, groupExit(g) + index * 0.04, groupExit(g) + index * 0.04 + 0.12);
  if (pin <= 0 || pout >= 1) {
    return null;
  }
  const opacity = pin * (1 - pout);
  const dx = (1 - pin) * 70 - pout * 50;

  const on = tl.start - 0.06; // この行の番が来る時刻
  const spoken = t >= on;
  const active = spoken && t < tl.end + 0.1;
  const pact = ramp(t, on, on + 0.22);
  const bump = spoken ? 1 + 0.035 * Math.sin(Math.min(1, pact) * Math.PI) : 1;
  const poses = line.poses as string[];
  // 3つめのポーズは、言葉の途中（台本の poseAt で始まる文節）で切り替える
  const third =
    poses.length > 2 && line.poseAt
      ? (tl.phrases.find((ph) => ph.kana.startsWith(line.poseAt as string))?.start ?? tl.end) - 0.04
      : Infinity;
  const stage = !spoken ? 0 : t < third ? 1 : 2;
  const stageAt = stage === 2 ? third : on;
  const posePop = stage === 0 ? 1 : 0.9 + 0.1 * popIn(ramp(t, stageAt, stageAt + 0.22));

  const chars = line.disp.join("").length;
  const shown = Math.ceil(chars * ramp(t, on + 0.02, on + 0.3));
  let count = 0;

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: y0,
        width: 1080,
        height: ROW_H,
        opacity,
        transform: `translateX(${dx}px) scale(${bump})`,
        transformOrigin: "200px 50%",
      }}
    >
      {/* 顔まわり */}
      <div
        style={{
          position: "absolute",
          left: 58,
          top: 16,
          width: 276,
          height: 243,
          borderRadius: 30,
          overflow: "hidden",
          background: tint(info.color, active ? 24 : 15),
          boxShadow: active
            ? `0 0 0 5px ${info.color}, 0 14px 26px rgba(24,60,64,0.28)`
            : `0 0 0 3px ${tint(info.color, 45)}, 0 8px 16px rgba(24,60,64,0.12)`,
        }}
      >
        {poses.map((pose, i) => (
          <div
            key={pose}
            style={{
              position: "absolute",
              inset: 0,
              opacity: i === stage ? 1 : 0,
              transform: i === stage ? `scale(${posePop})` : undefined,
              transformOrigin: "50% 100%",
            }}
          >
            <CharCrop id={`${type}_${pose}`} kind="row" width={276} />
          </div>
        ))}
      </div>

      {/* タイプ名 */}
      <div
        style={{
          position: "absolute",
          left: 358,
          top: 8,
          display: "flex",
          alignItems: "baseline",
          gap: 14,
          fontFamily: FONT.ui,
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ fontSize: 56, fontWeight: 900, color: info.color, letterSpacing: "0.03em", lineHeight: 1.2 }}>
          {type}
        </span>
        <span style={{ fontSize: 28, fontWeight: 700, color: C.inkSoft }}>{info.nick}</span>
      </div>

      {/* ひとこと */}
      <div
        style={{
          position: "absolute",
          left: 356,
          top: 86,
          width: 564,
          height: 172,
          borderRadius: 32,
          boxSizing: "border-box",
          background: spoken ? C.white : "rgba(255,255,255,0.4)",
          border: spoken
            ? `${active ? 5 : 3}px solid ${active ? info.color : C.line}`
            : `3px dashed ${C.line}`,
          boxShadow: active ? "0 12px 24px rgba(24,60,64,0.2)" : spoken ? "0 6px 12px rgba(24,60,64,0.08)" : "none",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          paddingLeft: spoken ? (active ? 27 : 29) : 32,
          fontFamily: FONT.ui,
          fontWeight: 900,
          fontSize: 50,
          lineHeight: 1.26,
          color: C.ink,
          whiteSpace: "nowrap",
        }}
      >
        {spoken ? (
          line.disp.map((d, i) => (
            <div key={i}>
              {Array.from(d).map((ch, j) => {
                count += 1;
                return (
                  <span key={j} style={{ opacity: count <= shown ? 1 : 0 }}>
                    {ch}
                  </span>
                );
              })}
            </div>
          ))
        ) : (
          <Dots t={t} />
        )}
      </div>
    </div>
  );
};

const TypesBlock: React.FC<{ t: number }> = ({ t }) => {
  const o = ramp(t, CUT.types + 0.08, CUT.types + 0.26);
  if (o <= 0 || t >= CUT.close + 0.4) {
    return null;
  }
  return (
    <div style={{ opacity: o }}>
      <div
        style={{
          position: "absolute",
          left: 62,
          top: 222,
          display: "flex",
          alignItems: "center",
          gap: 14,
        }}
      >
        <Chip text={TXT.headChip} bg={C.red} size={27} />
        <span
          style={{
            fontFamily: FONT.ui,
            fontWeight: 900,
            fontSize: 33,
            color: C.ink,
            whiteSpace: "nowrap",
            letterSpacing: "-0.01em",
          }}
        >
          {TXT.headTitle}
        </span>
      </div>
      <FaceStrip t={t} y={282} mode="progress" />
      {GROUPS.map((ls, g) => ls.map((line, i) => <TypeRow key={line.id} t={t} line={line} index={i} g={g} />))}
      <Txt x={64} y={1447} size={27} weight={700} color={C.inkSoft}>
        {TXT.note}
      </Txt>
    </div>
  );
};

// ---------------------------------------------------------------- カードの中身：しめの言葉
const CloseBlock: React.FC<{ t: number }> = ({ t }) => {
  if (t < CUT.close || t >= CUT.ask) {
    return null;
  }
  const tl = L.N2;
  const second = tl.phrases.find((p) => p.kana.startsWith("タイセツ"))?.start ?? tl.start + 1.6;
  const o = 1 - ramp(t, CUT.ask - 0.12, CUT.ask);
  return (
    <div style={{ opacity: o }}>
      <Txt x={64} y={1226} size={64} style={rise(t, tl.start - 0.08)}>
        {S.N2.disp[0]}
      </Txt>
      <Txt x={64} y={1326} size={74} style={rise(t, second - 0.08)}>
        <Mark p={easeOut(ramp(t, second + 0.1, second + 0.7))}>{S.N2.disp[1]}</Mark>
      </Txt>
    </div>
  );
};

// ---------------------------------------------------------------- カードの中身：問いかけ
const AskBlock: React.FC<{ t: number }> = ({ t }) => {
  if (t < CUT.ask || t >= CUT.list + 0.14) {
    return null;
  }
  const tl = L.N3;
  const second = tl.phrases.find((p) => p.kana.startsWith("ドコカラ"))?.start ?? tl.start + 1.3;
  const o = 1 - ramp(t, CUT.list, CUT.list + 0.14);
  return (
    <div style={{ opacity: o }}>
      <div style={{ position: "absolute", left: 64, top: 1186, ...rise(t, CUT.ask + 0.02) }}>
        <Chip text={TXT.askChip} bg={C.red} size={30} />
      </div>
      <Txt x={64} y={1256} size={62} style={rise(t, tl.start - 0.08)}>
        {S.N3.disp[0]}
      </Txt>
      <Txt x={64} y={1346} size={78} style={rise(t, second - 0.08)}>
        <Mark p={easeOut(ramp(t, second + 0.1, second + 0.7))}>{S.N3.disp[1]}</Mark>
      </Txt>
    </div>
  );
};

// ---------------------------------------------------------------- カードの中身：全16タイプの一覧
const LIST_Y = 348;
const LIST_H = 69;

export const ListBlock: React.FC<{ t: number; from: number }> = ({ t, from }) => {
  if (t < from) {
    return null;
  }
  return (
    <>
      <div style={{ position: "absolute", left: 64, top: 222, ...rise(t, from + 0.1) }}>
        <Chip text={TXT.listChip} bg={C.red} size={27} />
      </div>
      <Txt x={62} y={276} size={41} font={FONT.mincho} style={rise(t, from + 0.16)}>
        {TXT.listTitle}
      </Txt>
      {TYPE_LINES.map((line, i) => {
        const type = line.type as TypeCode;
        const info = TYPE_INFO[type];
        const y = LIST_Y + i * LIST_H;
        const p = easeOut(ramp(t, from + 0.2 + i * 0.028, from + 0.2 + i * 0.028 + 0.22));
        const band = Math.floor(i / 4) % 2 === 0;
        return (
          <div
            key={line.id}
            style={{
              position: "absolute",
              left: 40,
              top: y,
              width: 1000,
              height: LIST_H,
              opacity: p,
              transform: `translateX(${(1 - p) * 40}px)`,
              background: band ? "rgba(255,255,255,0.55)" : "transparent",
              borderRadius: i % 4 === 0 ? "18px 18px 0 0" : i % 4 === 3 ? "0 0 18px 18px" : 0,
              display: "flex",
              alignItems: "center",
              fontFamily: FONT.ui,
              whiteSpace: "nowrap",
            }}
          >
            <Face type={type} size={54} pose="02" ringWidth={3} style={{ marginLeft: 26 }} />
            <span
              style={{
                width: 108,
                marginLeft: 16,
                fontSize: 32,
                fontWeight: 900,
                color: info.color,
                letterSpacing: "0.02em",
              }}
            >
              {type}
            </span>
            <span style={{ fontSize: 38, fontWeight: 700, color: C.ink }}>{line.disp.join("")}</span>
          </div>
        );
      })}
      <Txt x={64} y={1451} size={27} weight={700} color={C.inkSoft} style={{ opacity: ramp(t, from + 0.5, from + 0.8) }}>
        {TXT.note}
      </Txt>
    </>
  );
};

// ---------------------------------------------------------------- 土台（上の帯・下の帯・紙カード）
export const Wordmark: React.FC<{ size: number; color?: string; style?: React.CSSProperties }> = ({
  size,
  color = C.paper,
  style,
}) => (
  <div
    style={{
      fontFamily: FONT.mincho,
      fontWeight: 700,
      fontSize: size,
      color,
      letterSpacing: "0.12em",
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {CHANNEL.name}
  </div>
);

export const Card: React.FC<{ top: number; children: React.ReactNode }> = ({ top, children }) => (
  <div
    style={{
      position: "absolute",
      left: 24,
      top,
      width: 1032,
      height: CARD_BOTTOM - top,
      borderRadius: 44,
      overflow: "hidden",
      background: C.paper,
      boxShadow: "0 -10px 40px rgba(6,26,30,0.35)",
    }}
  >
    {/* 紙の質感 */}
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundImage: `radial-gradient(rgba(180,150,90,0.13) 1.5px, transparent 1.6px)`,
        backgroundSize: "22px 22px",
      }}
    />
    {/* 中身は画面全体の座標で置く */}
    <div style={{ position: "absolute", left: -24, top: -top, width: 1080, height: 1920 }}>{children}</div>
  </div>
);

export const Base: React.FC<{ footer?: number }> = ({ footer = 1 }) => (
  <>
    <AbsoluteFill
      style={{ background: `radial-gradient(ellipse 120% 60% at 50% 100%, ${C.base}, ${C.baseDeep})` }}
    />
    {/* 下の帯：YouTube の白い文字が読めるよう暗くしておく */}
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 1560,
        display: "flex",
        justifyContent: "center",
        opacity: 0.5 * footer,
      }}
    >
      <Wordmark size={40} />
    </div>
  </>
);

export const Short01: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  useFonts(ALL_TEXT);
  const top = cardTop(t);
  const up = 1 - (top - CARD_UP) / (CARD_DOWN - CARD_UP); // カードが上がっている度合い
  return (
    <AbsoluteFill style={{ background: C.baseDeep }}>
      <Audio src={staticFile(`audio/${timeline.id}/mix.wav`)} />
      <Base footer={1 - ramp(up, 0, 0.5)} />
      <ArtView t={t} />
      <ArtBubbles t={t} />
      {/* カードが上がったら、絵の上に帯をかぶせる */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 1080,
          height: 1300,
          background: `linear-gradient(to bottom, ${C.baseDeep}, ${C.base})`,
          opacity: ramp(up, 0.55, 1),
        }}
      >
        <div style={{ position: "absolute", left: 0, right: 0, top: 96, display: "flex", justifyContent: "center" }}>
          <Wordmark size={44} />
        </div>
      </div>
      <Card top={top}>
        <TitleBlock t={t} />
        <TypesBlock t={t} />
        <CloseBlock t={t} />
        <AskBlock t={t} />
        <ListBlock t={t} from={CUT.list} />
      </Card>
    </AbsoluteFill>
  );
};
