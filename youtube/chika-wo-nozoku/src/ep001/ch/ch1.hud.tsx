import React from "react";
import { Note } from "../../hud/Brand";
import { Callout, DimLine } from "../../hud/Callout";
import { Arrow, Board, FlowDots, Headline, Label, Line, Svg, W } from "../../hud/Kit";
import { appear, pop, vis } from "../../hud/anim";
import { easeInOut, prog } from "../../lib/math";
import { C, FONT } from "../../theme";
import { innerWaterY, R, REGION, regionHeight, RIVER, riverX, SITE } from "../regionMap";
import { chapter, cue, line, shot } from "../timeline";
import type { ChapterHud } from "./ctx";

/** 1章の画面の図：川の名前、皿の形、雨のゆくえ、江戸川へ逃がす道すじ */
export const ch1Hud: ChapterHud = ({ time, P, is }) => {
  const M = (x: number, y: number, z: number) => P(R(x, y, z));
  const S = (id: string) => shot(id);
  const cz = REGION.cutZ;
  const ch = chapter(1);
  const L: React.ReactNode[] = [];
  const CX = W / 2 + 40;

  L.push(
    <Note
      key="note"
      text={time < S("c1_dish").start + 1.2 ? "※ 模式図です（川の位置関係は簡略化しています）" : "※ 模式図です。土地の高さは大きく強調しています"}
      k={vis(time, ch.start + 2.6, ch.end, 0.4, 0.3)}
    />,
  );

  // ================= 大きな川に囲まれた土地 =================
  if (is("c1_rivers")) {
    const end = S("c1_rivers").end;
    const out = 1 - prog(time, end - 0.25, end);
    L.push(
      <Callout key="site" anchor={M(SITE[0], regionHeight(SITE[0], SITE[1]), SITE[1])} dx={-170} dy={-170} text="春日部市" sub="首都圏外郭放水路" k={appear(time, cue("a01", 1) - 0.1, 0.35) * out} size={42} accent={C.red} />,
      <Label key="tone" {...M(-14, 9, -38.5)} text="利根川" k={pop(time, cue("a02", 1) - 0.1, 0.35) * out} size={44} bg={C.waterDeep} />,
      <Label key="edo" {...M(47, 9, 4)} text="江戸川" k={pop(time, cue("a02", 2) - 0.1, 0.35) * out} size={44} bg={C.waterDeep} />,
      <Label key="ara" {...M(-51, 9, 6)} text="荒川" k={pop(time, cue("a02", 3) - 0.1, 0.35) * out} size={44} bg={C.waterDeep} />,
      <Headline key="sur" text="大きな川に、囲まれた土地" x={CX} y={150} k={vis(time, cue("a02", 4) - 0.05, end, 0.3, 0.25)} size={72} />,
    );
  }

  // ================= 皿のような地形 =================
  if (is("c1_dish")) {
    const st = S("c1_dish").start;
    const end = S("c1_dish").end;
    const out = 1 - prog(time, end - 0.25, end);
    const pts = Array.from({ length: 117 }).map((_, i) => {
      const x = -58 + i;
      return M(x, regionHeight(x, cz) + 0.12, cz + 0.03);
    });
    const araX = riverX("ara", cz) ?? -48;
    const edoX = riverX("edo", cz) ?? 46;
    const kLow = appear(time, cue("a03", 1) + 0.25, 0.4) * out;
    const kTags = appear(time, st + 2.2, 0.3) * out;
    L.push(
      <Svg key="prof">
        <Line points={pts} k={appear(time, cue("a03", 1) - 0.25, 1.1) * out} color={C.yellow} width={6} />
        {/* 両側の堤防の高さを結ぶ線 */}
        <Line points={[M(araX, 6.15, cz), M(edoX, 6.15, cz)]} k={kLow} color="#ffffff" width={3} dash="14 12" outline={false} />
        {[-26, -4, 18].map((x) => (
          <Arrow key={x} a={M(x, 6.0, cz)} b={M(x, regionHeight(x, cz) + 0.7, cz)} k={kLow} color={C.yellow} width={7} head={22} />
        ))}
      </Svg>,
      <Label key="ara" {...M(araX, 9.4, cz)} text="荒川" k={kTags} size={34} bg={C.waterDeep} />,
      <Label key="edo" {...M(edoX, 9.4, cz)} text="江戸川" k={kTags} size={34} bg={C.waterDeep} />,
      <Label key="low" {...M(-4, 9.8, cz)} text="まわりより、低い" k={kLow} size={50} />,
    );
    const kq = appear(time, cue("a03", 2) - 0.1, 0.35) * out;
    L.push(
      <Board key="quote" x={CX} y={612} k={kq} anchor="tc" pad="18px 46px 26px">
        <div style={{ fontWeight: 700, fontSize: 28, color: "rgba(255,255,255,0.8)", whiteSpace: "nowrap" }}>国土交通省の説明</div>
        <div style={{ fontWeight: 900, fontSize: 74, lineHeight: 1.3, whiteSpace: "nowrap", marginTop: 2 }}>
          <span style={{ opacity: appear(time, cue("a03", 3) - 0.1, 0.3) }}>「水がたまりやすい、</span>
          <span style={{ opacity: appear(time, cue("a03", 4) - 0.1, 0.3), color: C.yellow }}>皿</span>
          <span style={{ opacity: appear(time, cue("a03", 4) - 0.1, 0.3) }}>のような地形」</span>
        </div>
      </Board>,
    );
  }

  // ================= 傾きがゆるい川と、大雨 =================
  if (is("c1_rain")) {
    const end = S("c1_rain").end;
    const out = 1 - prog(time, end - 0.25, end);
    const rainAt = cue("a04", 4);
    const kNames = vis(time, cue("a04", 0) - 0.1, rainAt - 0.2);
    const flow = (name: "naka" | "furu") => RIVER[name].filter((p) => p[1] >= -30 && p[1] <= cz).map((p) => M(p[0], innerWaterY(p[0], p[1]) + 0.4, p[1]));
    const kFlow = vis(time, cue("a04", 1) - 0.1, rainAt + 0.6, 0.4, 0.5);
    L.push(
      <Svg key="flow">
        <FlowDots points={flow("naka")} time={time} speed={20} gap={44} r={5.5} k={kFlow} />
        <FlowDots points={flow("furu")} time={time} speed={20} gap={44} r={5.5} k={kFlow} />
      </Svg>,
      <Label key="naka" {...M(25.5, 3.4, -9)} text="中川" k={kNames} size={30} bg={C.waterDeep} />,
      <Label key="furu" {...M(-1, 3.4, -18)} text="大落古利根川" k={kNames} size={30} bg={C.waterDeep} />,
      <Label key="kura" {...M(13, 3.4, -5)} text="倉松川" k={kNames} size={30} bg={C.waterDeep} />,
      <Headline key="slope" text="川の傾きが、ゆるやか" x={CX} y={150} k={vis(time, cue("a04", 1) - 0.05, cue("a04", 2) - 0.2, 0.3, 0.2)} size={72} />,
      <Headline key="slow" text="水が、なかなか海まで流れない" x={CX} y={150} k={vis(time, cue("a04", 2) - 0.05, rainAt - 0.25, 0.3, 0.2)} size={72} />,
      <Headline key="rain" text="大雨が降ると…" x={CX} y={150} k={vis(time, rainAt - 0.05, cue("a04", 5) - 0.15, 0.3, 0.2)} size={72} accent={C.water} />,
      <Headline
        key="stay"
        text={
          <>
            水位が、<span style={{ color: C.yellow }}>下がらない</span>
          </>
        }
        x={CX}
        y={150}
        k={vis(time, cue("a04", 5) - 0.05, line("a04").end + 0.7, 0.3, 0.25) * out}
        size={72}
        accent={C.water}
      />,
    );
  }

  // ================= 街が広がる =================
  if (is("c1_town")) {
    const end = S("c1_town").end;
    const out = 1 - prog(time, end - 0.25, end);
    const kChange = vis(time, cue("a06", 2) - 0.1, cue("a06", 4) - 0.2, 0.3, 0.25);
    const kTo = appear(time, cue("a06", 3) - 0.1, 0.35);
    L.push(<Headline key="town" text="そこへ、街が広がった" x={CX} y={150} k={vis(time, cue("a06", 1) - 0.05, cue("a06", 2) - 0.2, 0.3, 0.2)} size={72} />);
    if (kChange > 0.001) {
      const chip = (text: string, bg: string, color: string, k: number) => (
        <div style={{ padding: "8px 34px 14px", borderRadius: 16, background: bg, color, fontWeight: 900, fontSize: 60, opacity: k, transform: `scale(${0.85 + 0.15 * k})`, whiteSpace: "nowrap", boxShadow: "0 6px 20px rgba(0,0,0,0.35)" }}>{text}</div>
      );
      L.push(
        <div key="change" style={{ position: "absolute", left: CX, top: 150, transform: "translate(-50%, -50%)", display: "flex", alignItems: "center", opacity: kChange, fontFamily: FONT.jp }}>
          {chip("田んぼ・畑", "#7fb04f", "#10210a", 1)}
          <svg width={110} height={70} viewBox="0 0 110 70" style={{ margin: "0 18px", opacity: kTo }}>
            <path d="M8 26 h56 v-18 l38 27 l-38 27 v-18 h-56 Z" fill={C.yellow} stroke="#11161a" strokeWidth={5} strokeLinejoin="round" />
          </svg>
          {chip("家と道路", "#cfcac0", "#1b1b1b", kTo)}
        </div>,
      );
    }
    // 雨のゆくえ（田畑ではしみこむ。街ではしみこまず、川へ集まる）
    const kb = appear(time, cue("a06", 4) - 0.15, 0.35) * out;
    const k2 = appear(time, cue("a06", 5) - 0.1, 0.35);
    if (kb > 0.001) {
      const row = (label: string, text: React.ReactNode, ground: string, soak: boolean, k: number) => (
        <div style={{ display: "flex", alignItems: "center", marginTop: 14, opacity: 0.35 + 0.65 * k }}>
          <svg width={150} height={104} viewBox="0 0 150 104">
            <rect x={0} y={58} width={150} height={46} rx={6} fill={soak ? "#8a6a4a" : "#77736c"} />
            <rect x={0} y={50} width={150} height={12} rx={4} fill={ground} />
            {[26, 62, 98, 130].map((x, i) => (
              <path key={i} d={`M${x} 6 q-9 14 0 20 q9 -6 0 -20 Z`} fill={C.water} />
            ))}
            {soak
              ? [30, 75, 120].map((x) => <path key={x} d={`M${x} 60 v26 m-8 -9 l8 10 l8 -10`} fill="none" stroke="#bfe9ff" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />)
              : [0].map((x) => <path key={x} d="M14 40 h112 m-12 -10 l14 10 l-14 10" fill="none" stroke="#bfe9ff" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />)}
          </svg>
          <div style={{ marginLeft: 22 }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: "rgba(255,255,255,0.8)" }}>{label}</div>
            <div style={{ fontSize: 40, fontWeight: 900, whiteSpace: "nowrap", lineHeight: 1.25 }}>{text}</div>
          </div>
        </div>
      );
      L.push(
        <Board key="soak" x={W - 56} y={176} k={kb} anchor="tr" title="雨のゆくえ" from="right" pad="18px 34px 24px 28px">
          {row("田んぼ・畑", "地面にしみこむ", "#7fb04f", true, 1)}
          {row(
            "家と道路",
            <>
              しみこまず、<span style={{ color: C.yellow }}>川へ集まる</span>
            </>,
            "#cfcac0",
            false,
            k2,
          )}
        </Board>,
      );
    }
    // 街から川へ集まる水
    const ka = appear(time, cue("a06", 5) - 0.1, 0.6) * out;
    const to: [number, number, number, number][] = [
      [-1, -3, 6.2, -0.5],
      [13, -4, 8.8, 0.5],
      [13, 4, 18.8, 3],
      [30, -3, 24.2, -0.5],
      [29.5, 4.5, 23.4, 5.5],
    ];
    L.push(
      <Svg key="gather">
        {to.map(([x0, z0, x1, z1], i) => (
          <Arrow key={i} a={M(x0, regionHeight(x0, z0) + 1.0, z0)} b={M(x1, regionHeight(x1, z1) + 1.2, z1)} k={ka} color="#7fd0ff" width={7} head={22} />
        ))}
      </Svg>,
    );
  }

  // ================= 逃がす先は、江戸川 =================
  if (is("c1_edo")) {
    const end = S("c1_edo").end;
    const out = 1 - prog(time, end - 0.25, end);
    const beat = 1 + 0.05 * Math.sin(time * 9);
    const kFull = vis(time, cue("a07", 0) - 0.05, cue("a07", 2) - 0.2, 0.3, 0.25);
    const at = M(21, 4.2, -3);
    L.push(
      <div key="full" style={{ position: "absolute", left: at.x, top: at.y, transform: `translate(-50%, -50%) scale(${beat})`, opacity: kFull }}>
        <div style={{ padding: "4px 26px 10px", borderRadius: 14, background: C.red, color: "#fff", fontFamily: FONT.jp, fontWeight: 900, fontSize: 44, whiteSpace: "nowrap", boxShadow: "0 6px 20px rgba(0,0,0,0.35)" }}>あふれそう</div>
      </div>,
      <Headline key="where" text="この水を、どこへ逃がす？" x={CX} y={150} k={vis(time, cue("a07", 1) - 0.05, cue("a07", 3) - 0.25, 0.3, 0.2)} size={72} />,
      <Svg key="to">
        <Line
          points={[M(24.5, 3.2, -2), M(33, 5.2, -2), M(41.2, 8.2, -2), M(45.6, 5.4, -2)]}
          k={easeInOut(prog(time, cue("a07", 2) - 0.1, cue("a07", 3) + 0.3)) * out}
          color={C.yellow}
          width={8}
          head={30}
          dash="26 16"
          dashOffset={-time * 60}
        />
      </Svg>,
      <Label
        key="edo"
        {...M(48, 12.5, -10)}
        text="江戸川"
        sub={time > cue("a07", 5) - 0.1 ? "まだ、水を受け止める余裕がある" : undefined}
        k={pop(time, cue("a07", 3) - 0.1, 0.4) * out}
        size={56}
        bg={C.waterDeep}
      />,
    );
  }

  // ================= 街の下を横切る =================
  if (is("c1_cross")) {
    const st = S("c1_cross").start;
    const end = S("c1_cross").end;
    const out = 1 - prog(time, end - 0.3, end);
    const z = cz + 0.03;
    const yT = -6;
    const main = [M(10, innerWaterY(10, cz) + 0.1, z), M(10, yT, z), M(41, yT, z), M(41, 7.4, z), M(44.6, 7.4, z), M(46, 4.9, z)];
    const inlet = [M(21.4, innerWaterY(21.4, cz) + 0.1, z), M(21.4, yT, z)];
    const kMain = easeInOut(prog(time, cue("a08", 1) - 0.1, cue("a08", 3) + 1.0)) * out;
    const kTags = appear(time, st + 2.0, 0.3) * out;
    L.push(
      <Svg key="route">
        <Line points={inlet} k={appear(time, cue("a08", 2) - 0.3, 0.6) * out} color={C.yellow} width={7} dash="22 14" dashOffset={-time * 50} />
        <Line points={main} k={kMain} color={C.yellow} width={8} head={30} dash="26 16" dashOffset={-time * 60} />
      </Svg>,
      <Label key="furu" {...M(9.5, 5.4, cz)} text="大落古利根川" k={kTags} size={28} bg={C.waterDeep} />,
      <Label key="naka" {...M(22.5, 5.4, cz)} text="中川・倉松川" k={kTags} size={28} bg={C.waterDeep} />,
      <Label key="edo" {...M(47.5, 8.4, cz)} text="江戸川" k={kTags} size={34} bg={C.waterDeep} />,
      <Label key="under" {...M(25.5, -3.4, cz)} text="街の下を、横切る" k={appear(time, cue("a08", 2) - 0.05, 0.35) * out} size={46} />,
      <DimLine key="len" a={M(10, -8.6, z)} b={M(41, -8.6, z)} text="約6.3km" k={appear(time, cue("a08", 3) - 0.05, 0.7) * out} size={44} offset={48} />,
    );
  }

  return L;
};
