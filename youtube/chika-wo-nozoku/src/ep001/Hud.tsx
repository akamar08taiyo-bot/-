import React from "react";
import { AbsoluteFill } from "remotion";
import { ChannelBug, Note, PlaceChip, Vignette } from "../hud/Brand";
import { Callout, DimLine, Num, P2, Tag } from "../hud/Callout";
import { Caption } from "../hud/Caption";
import { DepthGauge, GAUGE_PX, GAUGE_RIGHT, GAUGE_TOP, GAUGE_Y0, Milestone } from "../hud/DepthGauge";
import { ChapterCard, Dim } from "../hud/Kit";
import { Mole } from "../hud/Mole";
import { appear, pop, shadowText, vis } from "../hud/anim";
import { project } from "../lib/project";
import { clamp, prog, smooth, V3 } from "../lib/math";
import { C, FONT } from "../theme";
import { bodyHud } from "./ch/hud";
import { CHAPTERS, cue, Direction, line, LINES, shot, SHOTS, T } from "./direct";
import { EDO, PILLAR, PITCH, SHAFT_XS, SMALL_RIVERS, TANK, pillarPositions } from "./layout";

const W = 1920;
const H = 1080;
/** 立坑の札（幅 約140px）の中心がこれより右にあれば、深さメーターと重ならない */
const GAUGE_CLEAR_X = GAUGE_RIGHT + 80;

/** 上から見た図（調圧水槽とサッカーコートの大きさくらべ） */
const PlanInset: React.FC<{ k: number; pitchK: number }> = ({ k, pitchK }) => {
  if (k <= 0.001) {
    return null;
  }
  const S = 2.5; // 1m を何 px で描くか
  const tw = (TANK.x1 - TANK.x0) * S;
  const th = TANK.zHalf * 2 * S;
  const pw = PITCH.w * S;
  const ph = PITCH.d * S;
  const pillars = pillarPositions(false);
  return (
    <div
      style={{
        position: "absolute",
        right: 44,
        top: 122,
        width: tw + 150,
        padding: "16px 0 22px",
        borderRadius: 18,
        background: "rgba(8,11,14,0.86)",
        border: "2px solid rgba(255,255,255,0.14)",
        boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
        opacity: Math.min(1, k),
        transform: `translateY(${(1 - Math.min(1, k)) * -18}px)`,
        fontFamily: FONT.jp,
        color: "#fff",
      }}
    >
      <div style={{ fontWeight: 900, fontSize: 26, marginLeft: 30, letterSpacing: "0.06em", color: "rgba(255,255,255,0.85)" }}>上から見ると</div>
      <div style={{ position: "relative", width: tw, height: th, marginLeft: 30, marginTop: 12, background: "#b9b2a6", border: "3px solid #fff", borderRadius: 4 }}>
        {pillars.map((p, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: (p[0] - TANK.x0) * S - (PILLAR.len * S) / 2,
              top: (p[2] + TANK.zHalf) * S - (PILLAR.wid * S) / 2,
              width: PILLAR.len * S,
              height: PILLAR.wid * S,
              borderRadius: PILLAR.wid * S,
              background: "#6f695f",
            }}
          />
        ))}
        {/* サッカーコート */}
        <div
          style={{
            position: "absolute",
            left: (tw - pw) / 2,
            top: (th - ph) / 2,
            width: pw,
            height: ph,
            boxSizing: "border-box",
            border: "3px solid #fff",
            background: "rgba(76,160,74,0.90)",
            opacity: pitchK,
            transform: `scale(${0.8 + 0.2 * pitchK})`,
          }}
        >
          <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 3, marginLeft: -1.5, background: "#fff" }} />
          <div style={{ position: "absolute", left: "50%", top: "50%", width: 46, height: 46, margin: "-26px 0 0 -26px", border: "3px solid #fff", borderRadius: "50%" }} />
          <div style={{ position: "absolute", left: 0, top: "50%", width: 40, height: 100, marginTop: -50, boxSizing: "border-box", border: "3px solid #fff", borderLeft: "none" }} />
          <div style={{ position: "absolute", right: 0, top: "50%", width: 40, height: 100, marginTop: -50, boxSizing: "border-box", border: "3px solid #fff", borderRight: "none" }} />
        </div>
        {/* 幅の寸法 */}
        <div style={{ position: "absolute", left: tw + 14, top: 0, height: th, width: 4, background: C.yellow, borderRadius: 2 }} />
        <div style={{ position: "absolute", left: tw + 28, top: th / 2 - 40, fontWeight: 900, fontSize: 26, lineHeight: 1.15 }}>
          幅
          <br />
          <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 44, color: C.yellow }}>78</span>
          <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 26, color: C.yellow }}>m</span>
        </div>
      </div>
      <div style={{ marginLeft: 30, marginTop: 8, width: tw, height: 4, background: C.yellow, borderRadius: 2 }} />
      <div style={{ marginLeft: 30, marginTop: 2, width: tw, textAlign: "center", fontWeight: 900, fontSize: 26, whiteSpace: "nowrap" }}>
        長さ <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 44, color: C.yellow }}>177</span>
        <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 26, color: C.yellow }}>m</span>
      </div>
      <div style={{ marginLeft: 30, marginTop: 6, width: tw + 90, opacity: pitchK, fontWeight: 900, fontSize: 25, color: "#bfe6b8", whiteSpace: "nowrap" }}>
        <span style={{ display: "inline-block", width: 18, height: 18, background: "rgb(76,160,74)", border: "2px solid #fff", marginRight: 10, verticalAlign: "-2px" }} />
        サッカーコート（<Num text="105×68m" size={23} color="#bfe6b8" />）が、まるごと入る
      </div>
    </div>
  );
};

/** モグ主任のふきだし（深さメーターの札から出る）。メーターが無い場面では、モグ主任も一緒に描く。 */
const MoleBubble: React.FC<{ text: string; k: number; y: number; withMole?: boolean; blink?: number }> = ({ text, k, y, withMole, blink = 0 }) =>
  k <= 0.001 ? null : (
    <>
      {withMole ? (
        <div style={{ position: "absolute", left: 150, top: y, transform: `translate(0, -50%) scale(${Math.min(1.06, k)})`, opacity: Math.min(1, k) }}>
          <Mole size={190} blink={blink} />
        </div>
      ) : null}
      <div style={{ position: "absolute", left: 372, top: y, transform: `translateY(-50%) scale(${Math.min(1.06, k)})`, transformOrigin: "0% 50%", opacity: Math.min(1, k) }}>
        <div style={{ position: "absolute", left: -22, top: "50%", marginTop: -16, width: 0, height: 0, borderTop: "16px solid transparent", borderBottom: "16px solid transparent", borderRight: "26px solid #fff" }} />
        <div
          style={{
            padding: "16px 34px 20px",
            borderRadius: 26,
            background: "#fff",
            color: C.ink,
            fontFamily: FONT.jp,
            fontWeight: 900,
            fontSize: 50,
            whiteSpace: "nowrap",
            boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
          }}
        >
          {text}
        </div>
      </div>
    </>
  );

const big = (size: number): React.CSSProperties => ({
  fontFamily: FONT.jp,
  fontWeight: 900,
  fontSize: size,
  color: "#fff",
  textShadow: shadowText,
  whiteSpace: "nowrap",
  lineHeight: 1.2,
});

export const Hud: React.FC<{ d: Direction; time: number }> = ({ d, time }) => {
  const P = (p: V3): P2 => {
    const q = project(d.pose, p, W, H);
    return { x: q.x, y: q.y };
  };
  const is = (id: string) => d.shot === id;
  const S = (id: string) => shot(id);
  const blink = time % 3.7 < 0.13 ? 1 : 0;

  // ---- 字幕（モグ主任のせりふは、ふきだしで出す） ----
  let caption: React.ReactNode = null;
  let bubble: React.ReactNode = null;
  for (const l of LINES) {
    for (const c of l.caps) {
      if (time >= c.start - 0.06 && time < c.end + 0.3) {
        if (l.speaker === "mole") {
          // 終わりの画面では、専用の大きなふきだしを出す（ch8）。深さメーターが無いときは、モグ主任も一緒に出す
          bubble =
            d.shot === "c8_end" ? null : (
              <MoleBubble text={c.text} k={pop(time, c.start - 0.1, 0.3)} y={d.gauge > 0.5 ? GAUGE_TOP + GAUGE_Y0 + d.depth * GAUGE_PX : 800} withMole={d.gauge <= 0.5} blink={blink} />
            );
        } else {
          caption = <Caption text={c.text} start={c.start} time={time} />;
        }
      }
    }
  }

  // ---- 深さメーターの通り道のしるし（最後の「順番に見ていきましょう」で出す） ----
  const c9 = cue("n09", 2);
  const titleStart = S("title").start;
  const msOut = 1 - prog(time, titleStart - 0.1, titleStart + 0.3);
  const milestones: Milestone[] =
    time >= T.answerStart
      ? [
          { depth: 0, label: "地上", k: appear(time, c9 - 1.0, 0.25) * msOut },
          { depth: 22, label: "調圧水槽", k: appear(time, c9 - 0.5, 0.25) * msOut },
          { depth: 50, label: "トンネル", k: appear(time, c9 + 0.2, 0.25) * msOut },
          { depth: 70, label: "立坑の底", k: appear(time, c9 + 1.0, 0.25) * msOut },
        ]
      : [];

  const layers: React.ReactNode[] = [];

  // ================= 地上 =================
  if (is("surface") || is("approach")) {
    layers.push(
      <PlaceChip key="place" text="埼玉県 春日部市" sub="国道16号のそば" k={vis(time, cue("n04", 1) - 0.05, S("approach").end - 0.1, 0.35, 0.3)} />,
      <Callout key="road" anchor={P([64, 0.5, -62])} dx={150} dy={-128} text="国道16号" k={vis(time, cue("n04", 2) + 0.1, S("surface").end + 0.5)} size={36} accent="#ffffff" />,
      <Callout key="ground" anchor={P([-12, 0.5, 10])} dx={-250} dy={150} text="多目的グラウンド" k={vis(time, line("n04").end - 0.35, S("approach").start + 1.5)} size={40} />,
    );
    // 「この真下、深さ22m」
    const k1 = vis(time, cue("n05", 0) + 0.1, S("approach").end + 0.35, 0.3, 0.3);
    const k2 = pop(time, cue("n05", 1) + 0.05, 0.35);
    if (k1 > 0.001) {
      const a = P([0, 0.5, 0]);
      layers.push(
        <div key="below" style={{ position: "absolute", left: a.x, top: a.y - 30, transform: "translate(-50%, -100%)", opacity: k1, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ ...big(64), display: "flex", alignItems: "baseline" }}>
            <span>この真下</span>
            {k2 > 0.001 ? (
              <span style={{ marginLeft: 26, transform: `scale(${Math.min(1.1, k2)})`, display: "inline-block", transformOrigin: "0% 80%" }}>
                深さ <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 124, color: C.yellow }}>22</span>
                <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 72, color: C.yellow }}>m</span>
              </span>
            ) : null}
          </div>
          <svg width={90} height={96} viewBox="0 0 90 96" style={{ marginTop: 6, transform: `translateY(${Math.sin(time * 6) * 6}px)` }}>
            <path d="M33 4 h24 v48 h24 L45 92 L9 52 h24 Z" fill={C.yellow} stroke="#11161a" strokeWidth={5} strokeLinejoin="round" />
          </svg>
        </div>,
      );
    }
  }

  // ================= 断面 =================
  if (is("cut")) {
    const out = 1 - prog(time, S("cut").end - 0.25, S("cut").end);
    layers.push(
      <DimLine key="len" a={P([TANK.x0, -29, 0])} b={P([TANK.x1, -29, 0])} text="長さ 177m" k={appear(time, cue("n06", 0) + 0.05, 0.7) * out} size={44} offset={50} />,
      <PlanInset key="plan" k={vis(time, cue("n06", 1) - 0.15, S("cut").end, 0.35, 0.25)} pitchK={appear(time, cue("n06", 2) + 0.1, 0.45)} />,
    );
  }

  // ================= 水槽の中 =================
  if (is("hall")) {
    const cardOut = 1 - prog(time, cue("n02", 0) - 0.35, cue("n02", 0) - 0.05);
    const k18 = appear(time, cue("n01", 0) + 0.05, 0.3) * cardOut;
    const k500 = appear(time, cue("n01", 1) + 0.25, 0.3) * cardOut;
    const k59 = pop(time, cue("n01", 2) - 0.05, 0.4) * cardOut;
    layers.push(
      <DimLine key="h" a={P([-27.4, TANK.yFloor, -8.6])} b={P([-27.4, TANK.yCeil, -8.6])} text="高さ 18m" k={appear(time, cue("n01", 0) + 0.05, 0.6) * cardOut} size={44} offset={128} />,
      <Note key="note" text="※ 柱の並び方は模式的に描いています" k={vis(time, S("hall").start + 0.6, S("hall").end + 0.2, 0.4, 0.01)} />,
    );
    // 柱の諸元
    if (k18 > 0.001) {
      const row = (label: string, value: string, unit: string, k: number) => (
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", opacity: k, transform: `translateX(${(1 - k) * 30}px)`, marginTop: 6 }}>
          <span style={{ fontSize: 34, fontWeight: 900, color: "rgba(255,255,255,0.9)" }}>{label}</span>
          <span>
            <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 84, color: C.yellow, lineHeight: 1.05 }}>{value}</span>
            <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 44, color: C.yellow, marginLeft: 4 }}>{unit}</span>
          </span>
        </div>
      );
      layers.push(
        <div
          key="spec"
          style={{
            position: "absolute",
            right: 70,
            top: 236,
            width: 440,
            padding: "22px 34px 26px",
            borderRadius: 20,
            background: "rgba(8,11,14,0.84)",
            border: "2px solid rgba(255,255,255,0.14)",
            fontFamily: FONT.jp,
            color: "#fff",
            opacity: Math.min(1, k18 * 1.5),
          }}
        >
          <div style={{ fontSize: 30, fontWeight: 900, letterSpacing: "0.08em", color: "rgba(255,255,255,0.75)" }}>柱 1本あたり</div>
          {row("高さ", "18", "m", k18)}
          {row("重さ", "約500", "t", k500)}
          <div style={{ height: 3, background: "rgba(255,255,255,0.2)", margin: "16px 0 8px", opacity: k59 > 0 ? 1 : 0 }} />
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", opacity: Math.min(1, k59), transform: `scale(${0.7 + 0.3 * Math.min(1.1, k59)})`, transformOrigin: "100% 60%" }}>
            <span style={{ fontSize: 34, fontWeight: 900 }}>それが</span>
            <span>
              <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 132, color: "#fff", lineHeight: 1 }}>59</span>
              <span style={{ fontSize: 52, fontWeight: 900, marginLeft: 6 }}>本</span>
            </span>
          </div>
        </div>,
      );
    }
    // 通称「地下神殿」
    const templeOut = 1 - prog(time, line("m01").start - 0.4, line("m01").start - 0.12);
    const kt = appear(time, cue("n02", 0) - 0.05, 0.3) * templeOut;
    const kb = pop(time, cue("n02", 1) - 0.08, 0.45) * templeOut;
    if (kt > 0.001) {
      layers.push(
        <div key="temple" style={{ position: "absolute", left: 0, right: 0, top: 300, height: 360, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: `linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,${0.5 * kt}) 30%, rgba(0,0,0,${0.5 * kt}) 70%, rgba(0,0,0,0))` }}>
          <div style={{ ...big(48), opacity: kt, letterSpacing: "0.5em", marginRight: "-0.5em", color: C.yellow }}>通称</div>
          <div style={{ ...big(190), opacity: Math.min(1, kb), transform: `scale(${1.25 - 0.25 * Math.min(1, kb)})`, letterSpacing: `${0.34 - 0.16 * Math.min(1, kb)}em`, marginRight: "-0.18em" }}>地下神殿</div>
        </div>,
      );
    }
  }

  // ================= 名前と全体像 =================
  if (is("name")) {
    const end = S("name").end;
    const out = 1 - prog(time, end - 0.2, end);
    const kLast = appear(time, cue("n07", 4) - 0.05, 0.3);
    layers.push(
      <Callout
        key="tank"
        anchor={P([0, TANK.yFloor, 0])}
        dx={0}
        dy={time < T.pullBack + 1.2 ? 96 : 74}
        text="調圧水槽"
        sub={kLast > 0.5 ? "＝ 最後の部屋" : undefined}
        k={appear(time, cue("n07", 1) - 0.05, 0.3) * out}
        size={time < T.pullBack + 1.2 ? 52 : 38}
      />,
    );
    const f0 = T.floodStart + 0.3;
    const river = SMALL_RIVERS[2];
    const flow: { key: string; p: V3; dx: number; dy: number; text: string; t: number }[] = [
      { key: "river", p: [(river.x0 + river.x1) / 2, -2, -46], dx: -30, dy: -74, text: "川", t: f0 },
      { key: "shaft", p: [SHAFT_XS[2], -70, 0], dx: 0, dy: 64, text: "立坑", t: f0 + 0.8 },
      { key: "tunnel", p: [(SHAFT_XS[0] + SHAFT_XS[1]) / 2, -55, 0], dx: 10, dy: 150, text: "トンネル", t: f0 + 1.6 },
      { key: "pump", p: [107, -26, 0], dx: 40, dy: 150, text: "ポンプ", t: f0 + 3.1 },
      { key: "edo", p: [(EDO.x0 + EDO.x1) / 2, -2.4, -40], dx: 0, dy: -84, text: "江戸川", t: f0 + 3.9 },
    ];
    for (const f of flow) {
      layers.push(<Callout key={f.key} anchor={P(f.p)} dx={f.dx} dy={f.dy} text={f.text} k={appear(time, f.t, 0.3) * out} size={34} accent={C.water} />);
    }
    // 全体の名前
    const kn = appear(time, cue("n07", 3) - 0.1, 0.4) * out;
    if (kn > 0.001) {
      const x0 = P([SHAFT_XS[4] - 17, 0, 0]).x;
      const x1 = P([EDO.x1, 0, 0]).x;
      const yb = 212;
      layers.push(
        <div key="whole">
          <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
            <path d={`M${x0} ${yb + 26} V${yb} H${x0 + (x1 - x0) * kn} ${kn > 0.98 ? `V${yb + 26}` : ""}`} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth={10} strokeLinejoin="round" />
            <path d={`M${x0} ${yb + 26} V${yb} H${x0 + (x1 - x0) * kn} ${kn > 0.98 ? `V${yb + 26}` : ""}`} fill="none" stroke={C.yellow} strokeWidth={5} strokeLinejoin="round" />
          </svg>
          <div style={{ position: "absolute", left: (x0 + x1) / 2, top: yb - 20, transform: "translate(-50%, -100%)", opacity: kn }}>
            <div style={{ ...big(84), letterSpacing: "0.08em" }}>首都圏外郭放水路</div>
          </div>
        </div>,
      );
    }
  }
  if (is("name") || is("route") || is("answer")) {
    layers.push(<Note key="scale" text="※ 立坑どうしの間隔は縮めて描いています（実際のトンネルは全長6.3km）" k={vis(time, T.pullBack + 1.6, titleStart, 0.4, 0.25)} />);
  }

  // ================= トンネルと立坑 =================
  if (is("route")) {
    const end = S("route").end;
    const out = 1 - prog(time, end - 0.2, end);
    const kTun = vis(time, cue("n08", 1) - 0.05, T.shaftsStart + 0.5);
    layers.push(
      <Callout
        key="tunnel"
        anchor={P([d.pose.t[0], -45, 0])}
        dx={0}
        dy={-112}
        text="トンネル"
        sub={time > cue("n08", 2) - 0.05 ? "地下50m ／ 長さ6.3km" : "地下50m"}
        k={kTun}
        size={50}
        accent={C.water}
      />,
    );
    SHAFT_XS.forEach((xs, i) => {
      const at = P([xs, -10.5, 0]);
      // 左端の深さメーターの裏に潜るあいだは消す（札の文字がメーターからはみ出して見えるため）
      const clear = smooth(clamp((at.x - GAUGE_CLEAR_X) / 90));
      const k = appear(time, T.trackStart - 0.2 + i * 0.12, 0.3) * out * clear;
      layers.push(<Tag key={`s${i}`} at={at} text={`第${i + 1}立坑`} k={k} size={30} />);
    });
    const k70 = appear(time, cue("n08", 4) + 0.1, 0.8) * out;
    layers.push(<DimLine key="d70" a={P([SHAFT_XS[4] - 23, 0, 0])} b={P([SHAFT_XS[4] - 23, -70, 0])} text="深さ 約70m" k={k70} size={40} offset={118} />);
    const k5 = pop(time, cue("n08", 5) - 0.1, 0.4) * out;
    if (k5 > 0.001) {
      layers.push(
        <div key="five" style={{ position: "absolute", left: W / 2 + 60, top: 196, transform: `translate(-50%, -50%) scale(${Math.min(1.08, k5)})`, opacity: Math.min(1, k5) }}>
          <div style={{ ...big(76), padding: "6px 44px 14px", borderRadius: 20, background: C.yellow, color: C.ink, textShadow: "none" }}>
            縦穴（立坑）が <span style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 112 }}>5</span> 本
          </div>
        </div>,
      );
    }
  }

  // ================= 問い =================
  if (is("ask")) {
    const end = S("ask").end;
    const out = 1 - prog(time, end - 0.25, end);
    const q1 = appear(time, cue("n03", 1) - 0.05, 0.35) * out;
    const q2 = appear(time, cue("n03", 2) - 0.05, 0.35) * out;
    const q = (text: string, k: number, top: number) =>
      k <= 0.001 ? null : (
        <div style={{ position: "absolute", right: 90, top, opacity: k, transform: `translateX(${(1 - k) * 50}px)` }}>
          <div style={{ ...big(92), padding: "4px 36px 14px", borderRadius: 18, background: "rgba(8,11,14,0.78)", borderLeft: `10px solid ${C.yellow}` }}>
            {text}
            <span style={{ color: C.yellow, marginLeft: 6 }}>？</span>
          </div>
        </div>
      );
    layers.push(
      <Note key="note2" text="※ 柱の並び方は模式的に描いています" k={vis(time, S("ask").start - 0.2, end, 0.01, 0.25)} />,
      <React.Fragment key="q1">{q("何のための部屋", q1, 300)}</React.Fragment>,
      <React.Fragment key="q2">{q("なぜ、こんなに太い", q2, 470)}</React.Fragment>,
    );
  }

  // ================= しめくくり =================
  if (is("answer")) {
    const out = msOut;
    const ka = appear(time, cue("n09", 0) - 0.05, 0.35) * out;
    if (ka > 0.001) {
      layers.push(
        <div key="ans" style={{ position: "absolute", left: W / 2 + 80, top: 150, transform: "translate(-50%, -50%)", opacity: ka }}>
          <div style={{ ...big(88), padding: "4px 44px 14px", borderRadius: 18, background: "rgba(8,11,14,0.78)" }}>
            答えは、<span style={{ color: C.yellow }}>下</span>にある。
          </div>
        </div>,
      );
    }
    // 深さの線（22m・50m・70m）
    const levels = [
      { y: -22, t: c9 - 0.5 },
      { y: -50, t: c9 + 0.2 },
      { y: -70, t: c9 + 1.0 },
    ];
    layers.push(
      <svg key="lv" width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
        {levels.map((lv) => {
          const k = appear(time, lv.t, 0.5) * out;
          if (k <= 0.001) {
            return null;
          }
          const a = P([SHAFT_XS[4] - 40, lv.y, 0]);
          const b = P([EDO.x1 - 62, lv.y, 0]);
          return <line key={lv.y} x1={a.x} y1={a.y} x2={a.x + (b.x - a.x) * k} y2={a.y + (b.y - a.y) * k} stroke={C.yellow} strokeWidth={4} strokeDasharray="18 12" opacity={0.95} />;
        })}
      </svg>,
    );
    for (const lv of levels) {
      layers.push(<Tag key={`lv${lv.y}`} at={P([EDO.x1 - (lv.y === -50 ? 62 : 26), lv.y, 0])} text={`${-lv.y}m`} k={appear(time, lv.t + 0.3, 0.25) * out} size={34} color={C.ink} bg={C.yellow} />);
    }
  }

  // ================= 1章からあと（章ごとのファイルにまかせる） =================
  const curCh = SHOTS.find((x) => x.id === d.shot)?.ch ?? 0;
  if (curCh > 0) {
    layers.push(...bodyHud(curCh, { d, time, P, is, blink }).map((n, i) => <React.Fragment key={`b${i}`}>{n}</React.Fragment>));
  }
  // 章の札（章の始まりに 2 秒あまり）
  for (const c of CHAPTERS) {
    if (c.n > 0 && time >= c.start && time < c.start + 2.7) {
      layers.push(<ChapterCard key={`card${c.n}`} n={c.n} total={CHAPTERS.length - 1} depth={c.depth} name={c.name} title={c.title} k={appear(time, c.start + 0.12, 0.35)} out={prog(time, c.start + 2.15, c.start + 2.5)} />);
    }
  }

  // ================= タイトル =================
  const titleEnd = S("title").end;
  const kTitle = appear(time, titleStart, 0.5) * (1 - prog(time, titleEnd - 0.4, titleEnd));
  if (kTitle > 0.001) {
    const l1 = appear(time, titleStart + 0.25, 0.45);
    const l2 = appear(time, titleStart + 0.55, 0.45);
    const l3 = appear(time, titleStart + 1.0, 0.45);
    layers.push(
      <AbsoluteFill key="title" style={{ background: `rgba(6,8,10,${0.76 * kTitle})`, alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", alignItems: "center", opacity: l1, transform: `translateY(${(1 - l1) * 20}px)`, marginBottom: 26 }}>
          <Mole size={104} blink={blink} />
          <div style={{ ...big(50), letterSpacing: "0.12em", marginLeft: 14 }}>地下をのぞく</div>
          <div style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 50, color: C.ink, background: C.yellow, borderRadius: 12, padding: "0 18px", marginLeft: 22, lineHeight: "70px" }}>#1</div>
        </div>
        <div style={{ ...big(150), opacity: l1, transform: `translateY(${(1 - l1) * 30}px)`, letterSpacing: "0.04em" }}>
          <span style={{ color: C.yellow }}>地下神殿</span>は、
        </div>
        <div style={{ ...big(150), opacity: l2, transform: `translateY(${(1 - l2) * 30}px)`, letterSpacing: "0.04em" }}>何のためにあるのか</div>
        <div style={{ width: 1180 * l3, height: 6, background: C.yellow, borderRadius: 3, marginTop: 34 }} />
        <div style={{ ...big(44), fontWeight: 700, opacity: l3, marginTop: 26, color: "rgba(255,255,255,0.92)" }}>首都圏外郭放水路を、地下70mまで降りて確かめる</div>
      </AbsoluteFill>,
    );
  }

  const bug = clamp(appear(time, 0.5, 0.5) * (1 - kTitle));
  return (
    <AbsoluteFill style={{ fontFamily: FONT.jp }}>
      <Vignette />
      <Dim k={d.dim} />
      {layers}
      <ChannelBug opacity={bug} episode="#1" />
      <DepthGauge depth={d.depth} opacity={d.gauge} milestones={milestones} blink={blink} />
      {bubble}
      {caption}
    </AbsoluteFill>
  );
};
