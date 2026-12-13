import React from "react";
import { C, FONT } from "../theme";
import { Mole } from "./Mole";

/** 画面の四すみを少し暗くして、絵を締める。下は字幕が読みやすいよう、やや強めに。 */
export const Vignette: React.FC = () => (
  <>
    <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 58%, rgba(0,0,0,0.34) 100%)" }} />
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 260, background: "linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.36))" }} />
  </>
);

/** 右上に置くチャンネル名 */
export const ChannelBug: React.FC<{ opacity: number; episode: string }> = ({ opacity, episode }) =>
  opacity <= 0.001 ? null : (
    <div
      style={{
        position: "absolute",
        right: 44,
        top: 36,
        height: 64,
        display: "flex",
        alignItems: "center",
        padding: "0 22px 0 8px",
        borderRadius: 32,
        background: "rgba(8,11,14,0.78)",
        border: "2px solid rgba(255,255,255,0.14)",
        opacity,
      }}
    >
      <Mole size={56} style={{ marginTop: -4 }} />
      <div style={{ fontFamily: FONT.jp, fontWeight: 900, fontSize: 28, color: "#fff", letterSpacing: "0.06em", marginLeft: 6 }}>地下をのぞく</div>
      <div style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 28, color: C.yellow, marginLeft: 14 }}>{episode}</div>
    </div>
  );

/** 左上の小さな注意書き（模式化している点を正直に書く） */
export const Note: React.FC<{ text: string; k: number }> = ({ text, k }) =>
  k <= 0.001 ? null : (
    <div
      style={{
        position: "absolute",
        left: 44,
        top: 38,
        padding: "5px 16px 7px",
        borderRadius: 8,
        background: "rgba(8,11,14,0.62)",
        color: "rgba(255,255,255,0.92)",
        fontFamily: FONT.jp,
        fontWeight: 700,
        fontSize: 23,
        opacity: k,
      }}
    >
      {text}
    </div>
  );

/** 場所を示す札（左上） */
export const PlaceChip: React.FC<{ text: string; sub?: string; k: number }> = ({ text, sub, k }) =>
  k <= 0.001 ? null : (
    <div style={{ position: "absolute", left: 56, top: 36, opacity: Math.min(1, k), transform: `translateX(${(1 - Math.min(1, k)) * -30}px)` }}>
      <div style={{ display: "flex", alignItems: "center" }}>
        <svg width={44} height={56} viewBox="0 0 44 56">
          <path d="M22 2 C10 2 3 11 3 21 C3 35 22 54 22 54 C22 54 41 35 41 21 C41 11 34 2 22 2 Z" fill={C.red} stroke="#fff" strokeWidth={3} />
          <circle cx={22} cy={21} r={7} fill="#fff" />
        </svg>
        <div style={{ marginLeft: 12 }}>
          <div style={{ fontFamily: FONT.jp, fontWeight: 900, fontSize: 50, color: "#fff", lineHeight: 1.1, textShadow: "0 3px 0 rgba(0,0,0,0.5), 0 0 24px rgba(0,0,0,0.55)" }}>{text}</div>
          {sub ? (
            <div style={{ fontFamily: FONT.jp, fontWeight: 700, fontSize: 24, color: "rgba(255,255,255,0.92)", marginTop: 2, textShadow: "0 2px 0 rgba(0,0,0,0.5), 0 0 16px rgba(0,0,0,0.6)" }}>
              {sub}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
