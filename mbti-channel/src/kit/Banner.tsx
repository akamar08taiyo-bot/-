import { AbsoluteFill } from "remotion";
import { C, CHANNEL, FONT, TYPE_INFO, TYPE_ORDER, tint, type TypeCode } from "../lib/brand";
import { CharCrop } from "../lib/chars";
import { useFonts } from "../lib/fonts";

/**
 * チャンネルのバナー（2560×1440）。
 * YouTube は端末ごとに中央を切り出して表示する。
 *   テレビ: 全体 / パソコン: 中央 2560×423 / スマホ: 中央 1546×423
 *   文字やロゴは中央 1235×338 に収める。
 */
export const BANNER = { w: 2560, h: 1440 };
const SAFE = { x: (2560 - 1235) / 2, y: (1440 - 338) / 2, w: 1235, h: 338 };

const SUB = "16タイプのキャラと考える、夫婦と家族の「モヤッ」の理由";
const TEXT = CHANNEL.name + CHANNEL.tagline + SUB + TYPE_ORDER.join("");

/** テレビだけに見える上下の帯：上半身のカード */
const CardRow: React.FC<{ types: readonly TypeCode[]; top: number; pose: string }> = ({ types, top, pose }) => {
  const w = 268;
  const gap = 36;
  const total = types.length * w + (types.length - 1) * gap;
  return (
    <div style={{ position: "absolute", left: (BANNER.w - total) / 2, top, display: "flex", gap }}>
      {types.map((type) => {
        const info = TYPE_INFO[type];
        return (
          <div key={type} style={{ width: w }}>
            <div
              style={{
                width: w,
                height: 236,
                borderRadius: 34,
                overflow: "hidden",
                background: tint(info.color, 16),
                boxShadow: `0 0 0 5px ${tint(info.color, 62)}`,
              }}
            >
              <CharCrop id={`${type}_${pose}`} kind="row" width={w} />
            </div>
            <div
              style={{
                marginTop: 14,
                textAlign: "center",
                fontFamily: FONT.ui,
                fontWeight: 900,
                fontSize: 40,
                letterSpacing: "0.04em",
                color: tint(info.color, 48),
              }}
            >
              {type}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const Banner: React.FC<{ guides?: boolean }> = ({ guides = false }) => {
  useFonts(TEXT);
  const face = 60;
  const pitch = 68;
  const groupGap = 14;
  const stripW = 16 * pitch - (pitch - face) + 3 * groupGap;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(1500px 620px at 50% 50%, ${C.base} 0%, ${C.baseDeep} 100%)`,
      }}
    >
      <CardRow types={TYPE_ORDER.slice(0, 8)} top={96} pose="02" />
      <CardRow types={TYPE_ORDER.slice(8, 16)} top={1018} pose="02" />

      {/* 中央：どの端末でも見える範囲 */}
      <div
        style={{
          position: "absolute",
          left: SAFE.x,
          top: SAFE.y,
          width: SAFE.w,
          height: SAFE.h,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            fontFamily: FONT.mincho,
            fontWeight: 900,
            fontSize: 124,
            lineHeight: 1.1,
            letterSpacing: "0.12em",
            marginRight: "-0.12em",
            color: C.paper,
            whiteSpace: "nowrap",
          }}
        >
          {CHANNEL.name}
        </div>
        <div
          style={{
            marginTop: 20,
            fontFamily: FONT.ui,
            fontWeight: 700,
            fontSize: 44,
            letterSpacing: "0.06em",
            color: C.gold,
            whiteSpace: "nowrap",
          }}
        >
          {CHANNEL.tagline}
        </div>
        <div style={{ marginTop: 26, width: stripW, height: face, position: "relative" }}>
          {TYPE_ORDER.map((type, i) => {
            const info = TYPE_INFO[type];
            return (
              <div
                key={type}
                style={{
                  position: "absolute",
                  left: i * pitch + Math.floor(i / 4) * groupGap,
                  top: 0,
                  width: face,
                  height: face,
                  borderRadius: "50%",
                  overflow: "hidden",
                  background: tint(info.color, 18),
                  boxShadow: `0 0 0 3px ${tint(info.color, 70)}`,
                }}
              >
                <CharCrop id={`${type}_01`} kind="face" width={face} />
              </div>
            );
          })}
        </div>
      </div>

      {/* 上下の帯と中央の間に、ひとこと（パソコンでは切れてもよい位置） */}
      <div
        style={{
          position: "absolute",
          left: 0,
          width: BANNER.w,
          top: 944,
          textAlign: "center",
          fontFamily: FONT.ui,
          fontWeight: 700,
          fontSize: 34,
          letterSpacing: "0.08em",
          color: "rgba(255,245,223,0.62)",
        }}
      >
        {SUB}
      </div>

      {guides ? (
        <>
          {[
            { w: 2560, h: 423, c: "#00e5ff" },
            { w: 1546, h: 423, c: "#ffe600" },
            { w: 1235, h: 338, c: "#ff4d6d" },
          ].map((g) => (
            <div
              key={g.w}
              style={{
                position: "absolute",
                left: (BANNER.w - g.w) / 2,
                top: (BANNER.h - g.h) / 2,
                width: g.w,
                height: g.h,
                boxSizing: "border-box",
                border: `3px solid ${g.c}`,
              }}
            />
          ))}
        </>
      ) : null}
    </AbsoluteFill>
  );
};
