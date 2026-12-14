import React from "react";
import { Note } from "../../hud/Brand";
import { Callout, DimLine, P2, Tag } from "../../hud/Callout";
import { Arrow, FlowDots, Headline, Label, Line, Source, Svg, W } from "../../hud/Kit";
import { appear, pop, vis } from "../../hud/anim";
import { clamp, prog, V3 } from "../../lib/math";
import { C } from "../../theme";
import { INLET, SHAFT, SHAFT_XS, SMALL_RIVERS, WEIR_CREST } from "../layout";
import { chapter, cue, shot } from "../timeline";
import { HELIX } from "../World";
import { X3 } from "./ch2";
import type { ChapterHud } from "./ctx";

/** 切り口の面（z = 0）に立てた長方形を、画面の上に描くための 4 すみ */
type Quad = { tl: P2; tr: P2; bl: P2; br: P2 };
const mix = (a: P2, b: P2, t: number): P2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/** 長方形の中の点（u: 左→右、v: 下→上） */
const inQuad = (q: Quad, u: number, v: number) => mix(mix(q.bl, q.br, u), mix(q.tl, q.tr, u), v);

/** ビル（大きさくらべ用）。下から 1 階ずつ建ち上がる。 */
const Building: React.FC<{ q: Quad; floors: number; k: number }> = ({ q, floors, k }) => {
  if (k <= 0.001) {
    return null;
  }
  const shown = clamp(k) * floors;
  const top = shown / floors;
  const poly = (pts: P2[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const cells: React.ReactNode[] = [];
  const cols = 5;
  for (let f = 0; f < Math.ceil(shown); f++) {
    const v0 = (f + 0.28) / floors;
    const v1 = Math.min((f + 0.78) / floors, top);
    if (v1 <= v0) {
      continue;
    }
    for (let c = 0; c < cols; c++) {
      const u0 = (c + 0.2) / cols;
      const u1 = (c + 0.8) / cols;
      cells.push(<polygon key={`${f}-${c}`} points={poly([inQuad(q, u0, v0), inQuad(q, u1, v0), inQuad(q, u1, v1), inQuad(q, u0, v1)])} fill="#6f8aa3" />);
    }
  }
  return (
    <g>
      <polygon points={poly([inQuad(q, 0, 0), inQuad(q, 1, 0), inQuad(q, 1, top), inQuad(q, 0, top)])} fill="#eef1f3" stroke="#11161a" strokeWidth={4} strokeLinejoin="round" />
      {cells}
    </g>
  );
};

/** 2章の画面の図：越流堤のしくみ、立坑の大きさ、5 本の立坑と川、ドロップシャフト */
export const ch2Hud: ChapterHud = ({ d, time, P, is }) => {
  const S = (id: string) => shot(id);
  const ch = chapter(2);
  const L: React.ReactNode[] = [];
  const CX = W / 2 + 40;
  const xs = X3;
  const F = (dx: number, y: number, z = 0): V3 => [xs + dx, y, z];
  const river = SMALL_RIVERS[1]; // 第3立坑につながる川
  const level = river.level + d.water.riverRise;

  // ================= 越流堤 =================
  if (is("c2_weir")) {
    const end = S("c2_weir").end;
    const out = 1 - prog(time, end - 0.25, end);
    const wx = (INLET.weir0 + INLET.weir1) / 2;
    const kLow = vis(time, cue("b01", 2) - 0.1, cue("b02", 0) - 0.2, 0.35, 0.25);
    L.push(
      <Note key="note" text="※ 流入施設の細部は模式的です。実際には、水位に応じて開け閉めするゲートもあります" k={vis(time, ch.start + 2.8, end, 0.4, 0.3)} />,
      <Label key="river" {...P(F(31, 2.2))} text="川" k={vis(time, cue("b01", 1) - 0.4, end, 0.3, 0.25)} size={46} bg={C.waterDeep} />,
      <Callout key="bank" anchor={P(F(19.5, 0))} dx={-110} dy={-120} text="川の堤防" k={vis(time, cue("b01", 1) - 0.05, cue("b02", 0) - 0.2)} size={42} accent="#ffffff" />,
      <Svg key="low">
        {/* 堤防のてっぺんの高さ */}
        <Line points={[P(F(16, 0)), P(F(25.5, 0))]} k={kLow} color="#ffffff" width={4} dash="14 10" />
        <Arrow a={P(F(wx, -0.1))} b={P(F(wx, WEIR_CREST + 0.15))} k={vis(time, cue("b01", 3) - 0.1, cue("b02", 0) - 0.2, 0.35, 0.25)} color={C.yellow} width={8} head={24} />
      </Svg>,
      <Label key="lowtxt" {...P(F(wx + 0.4, 2.3))} text="ここだけ、低い" k={vis(time, cue("b01", 3) - 0.1, cue("b02", 0) - 0.2, 0.3, 0.25)} size={44} />,
      <Callout key="weir" anchor={P(F(wx, WEIR_CREST - 0.7))} dx={-70} dy={210} text="越流堤" sub="えつりゅうてい" k={vis(time, cue("b01", 4) - 0.1, cue("b02", 4) - 0.4)} size={58} />,
    );

    // ふだんの水位 → 水位が上がる → 越流堤の高さを超える
    const kNormal = vis(time, cue("b02", 0) - 0.1, cue("b02", 2) - 0.15, 0.3, 0.2);
    const kRise = vis(time, cue("b02", 2) - 0.05, cue("b02", 3) - 0.15, 0.3, 0.2);
    const kCrest = vis(time, cue("b02", 3) - 0.1, cue("b03", 0) - 0.3, 0.3, 0.3);
    const tagAt = P(F(INLET.weir1 + 15.2, level));
    const crestAt = P(F(INLET.weir1 + 15.2, WEIR_CREST));
    L.push(
      <Svg key="lv">
        <Line points={[P(F(INLET.weir1, level)), P(F(INLET.weir1 + 14.6, level))]} k={Math.max(kNormal, kRise)} color="#ffffff" width={4} dash="14 10" />
        <Line points={[P(F(INLET.weir0, WEIR_CREST)), P(F(INLET.weir1 + 14.6, WEIR_CREST))]} k={kCrest} color={C.yellow} width={5} dash="16 10" />
        <Arrow a={P(F(INLET.weir1 + 7, -3.1))} b={P(F(INLET.weir1 + 7, -1.55))} k={kRise} color={C.yellow} width={10} head={30} />
      </Svg>,
      <Label key="normal" x={tagAt.x} y={tagAt.y} anchor="l" text="ふだんの水位" k={kNormal} size={36} />,
      <Label key="rise" x={tagAt.x} y={tagAt.y - 20} anchor="l" text="大雨で、水位が上がる" k={kRise} size={36} />,
      <Label key="crest" x={crestAt.x} y={crestAt.y} anchor="l" text="越流堤の高さ" k={kCrest} size={36} color={C.ink} bg={C.yellow} numColor={C.ink} />,
    );

    // 水の流れ（川 → 越流堤 → 流入水路 → 立坑）
    const chY = INLET.floor + INLET.depth * d.water.inflow;
    const path: P2[] = [
      P(F(INLET.weir1 + 8, level - 0.25, 0.1)),
      P(F(INLET.weir1, level - 0.3, 0.1)),
      P(F(INLET.weir0 + 0.1, WEIR_CREST + 0.45, 0.1)),
      P(F(INLET.weir0 - 0.45, chY - 0.1, 0.1)),
      P(F(INLET.ch0 + 0.2, chY - 0.35, 0.1)),
      P(F(INLET.ch0 - 1.0, chY - 2.2, 0.1)),
      P(F(INLET.ch0 - 1.2, -16, 0.1)),
    ];
    const kIn = vis(time, cue("b02", 4) - 0.1, end, 0.5, 0.3);
    L.push(
      <Svg key="flow">
        <FlowDots points={path} time={time} speed={150} gap={54} r={6.5} stretch={1.5} k={kIn} front={prog(time, cue("b02", 4) - 0.1, cue("b02", 4) + 1.6)} />
      </Svg>,
      <Label key="natural" {...P(F(20, -8.2))} text="水が、自然に流れ込む" k={vis(time, cue("b02", 5) - 0.3, cue("b03", 0) - 0.25, 0.3, 0.25)} size={46} />,
      <Callout key="screen" anchor={P(F(INLET.screen + 0.85, INLET.floor - 0.1))} dx={40} dy={150} text="スクリーン" sub="流れてきたゴミを止める" k={appear(time, cue("b03", 1) - 0.15, 0.3) * out} size={50} />,
    );
  }

  // ================= 立坑の大きさ =================
  if (is("c2_shaft")) {
    const end = S("c2_shaft").end;
    const out = 1 - prog(time, end - 0.25, end);
    const kB = prog(time, cue("b04", 4) - 0.1, cue("b04", 4) + 1.5);
    const q: Quad = { bl: P(F(-1, SHAFT.yBottom)), br: P(F(12, SHAFT.yBottom)), tl: P(F(-1, 0)), tr: P(F(12, 0)) };
    const topAt = P(F(5.5, 7));
    L.push(
      <Label key="name" {...P(F(0, 9))} text="立坑" sub="たてこう" k={vis(time, cue("b04", 1) - 0.1, cue("b04", 4) - 0.2, 0.3, 0.25)} size={56} />,
      <DimLine key="depth" a={P(F(-19.5, 0))} b={P(F(-19.5, SHAFT.yBottom))} text="深さ 約70m" k={appear(time, cue("b04", 2) - 0.1, 0.8) * out} size={42} offset={124} />,
      <DimLine key="dia" a={P(F(-SHAFT.r, -32))} b={P(F(SHAFT.r, -32))} text="内径 約30m" k={vis(time, cue("b04", 3) - 0.1, cue("b04", 4) - 0.15, 0.6, 0.25)} size={42} offset={50} />,
      <Svg key="bld" opacity={out}>
        <Building q={q} floors={20} k={kB} />
      </Svg>,
      <Label key="floors" x={topAt.x} y={topAt.y} text={`${Math.max(1, Math.round(20 * kB))}階建てのビル`} k={appear(time, cue("b04", 4) - 0.1, 0.3) * out} size={46} />,
      <Source key="src" text="※ ビルは 1階を3.5mとして描いています" k={appear(time, cue("b04", 4), 0.4) * out} />,
    );
  }

  // ================= 5 本の立坑と、つながる川 =================
  if (is("c2_five")) {
    const end = S("c2_five").end;
    const out = 1 - prog(time, end - 0.25, end);
    const names = ["", "18号水路", "倉松川・中川", "幸松川", "大落古利根川"];
    L.push(<Note key="note" text="※ 立坑どうしの間隔は縮めて描いています（実際のトンネルは全長6.3km）" k={vis(time, S("c2_five").start + 1.6, end, 0.4, 0.3)} />);
    SHAFT_XS.forEach((x, i) => {
      L.push(<Tag key={`s${i}`} at={P([x, -10.5, 0])} text={`第${i + 1}立坑`} k={appear(time, cue("b05", 0) - 0.1 + (4 - i) * 0.1, 0.3) * out} size={30} />);
      if (i > 0) {
        const t0 = cue("b05", 2) - 0.1 + (4 - i) * 0.3;
        const at = P([x + 14, 15, 0]);
        L.push(
          <Svg key={`a${i}`}>
            <Arrow a={P([x + 19, 9.5, 0])} b={P([x + 19, 0.8, 0])} k={appear(time, t0 + 0.15, 0.3) * out} color="#7fd0ff" width={6} head={18} />
          </Svg>,
          <Label key={`r${i}`} x={at.x} y={at.y} text={names[i]} k={pop(time, t0, 0.35) * out} size={30} bg={C.waterDeep} />,
        );
      }
    });
    const k1 = appear(time, cue("b05", 3) - 0.1, 0.35) * out;
    const at1 = P([SHAFT_XS[0] + 4, 16, 0]);
    L.push(<Label key="none" x={at1.x} y={at1.y} text="第1立坑：入口なし" sub={time > cue("b05", 4) - 0.2 ? "集まった水を、調圧水槽へ" : undefined} k={k1} size={34} border={C.yellow} />);
  }

  // ================= ドロップシャフト =================
  if (is("c2_drop")) {
    const st = S("c2_drop").start;
    const end = S("c2_drop").end;
    const out = 1 - prog(time, end - 0.25, end);
    const helix = d.fx.helix ?? 0;
    const kStraight = vis(time, cue("b07", 2) - 0.1, cue("b07", 3) + 0.2, 0.3, 0.3);
    const hit = P(F(SHAFT.r - 1.2, d.water.shaft[2] ?? SHAFT.yBottom));
    const beat = 1 + 0.12 * Math.sin(time * 14);
    L.push(
      <Note key="note" text="※ 水の落ち方は模式図です" k={vis(time, st + 2.0, end, 0.4, 0.3)} />,
      <Label key="which" {...P(F(0, 8.2))} text="第3立坑" sub="第5立坑も同じ方式" k={vis(time, cue("b07", 1) - 0.1, cue("b07", 3) - 0.3, 0.3, 0.25)} size={44} />,
      <Label key="straight" {...P(F(-1.5, -30))} text="まっすぐ落とすと…" k={kStraight} size={40} />,
      <Svg key="hit" opacity={kStraight * clamp((time - cue("b07", 2) - 0.5) / 0.3)}>
        <polygon
          points={Array.from({ length: 16 })
            .map((_, i) => {
              const r = (i % 2 === 0 ? 62 : 30) * beat;
              const a = (i / 16) * Math.PI * 2;
              return `${(hit.x + Math.cos(a) * r).toFixed(1)},${(hit.y + Math.sin(a) * r * 0.8).toFixed(1)}`;
            })
            .join(" ")}
          fill={C.red}
          stroke="#fff"
          strokeWidth={4}
          strokeLinejoin="round"
        />
      </Svg>,
      <Label key="impact" {...P(F(-2.5, -58))} text="底に、強い衝撃" k={kStraight * clamp((time - cue("b07", 2) - 0.5) / 0.3)} size={40} bg={C.red} />,
      <Headline key="how" text="壁に沿わせて、回しながら落とす" x={CX} y={84} k={vis(time, cue("b07", 3) - 0.1, cue("b07", 4) - 0.2, 0.3, 0.2)} size={62} accent={C.water} />,
      <Headline
        key="name"
        text={
          <>
            <span style={{ color: C.yellow }}>ドロップシャフト</span>
            <span style={{ fontSize: 44, marginLeft: 14 }}>方式</span>
          </>
        }
        x={CX}
        y={84}
        k={appear(time, cue("b07", 4) - 0.1, 0.3) * out}
        size={72}
      />,
    );
    // 手前の半周（切り取った側）は、点線で補う
    const R = SHAFT.r - 0.3;
    L.push(
      <Svg key="front" opacity={out}>
        {Array.from({ length: HELIX.turns }).map((_, b) => {
          const k = clamp((helix * HELIX.turns - b - 0.7) / 0.3);
          const pts = Array.from({ length: 25 }).map((__, i) => {
            const th = Math.PI + (i / 24) * Math.PI;
            return P([xs + R * Math.cos(th), HELIX.top - b * HELIX.pitch - (HELIX.pitch * th) / (2 * Math.PI), -R * Math.sin(th)]);
          });
          return <Line key={b} points={pts} k={k} color="#9fdcff" width={5} dash="14 12" dashOffset={-time * 50} opacity={0.85} outline={false} />;
        })}
      </Svg>,
      <DimLine key="drop" a={P(F(21, -4.5))} b={P(F(21, -64.5))} text="落差 約60m" k={appear(time, cue("b07", 5) - 0.1, 0.9) * out} size={42} side={-1} offset={128} />,
    );
  }

  return L;
};
