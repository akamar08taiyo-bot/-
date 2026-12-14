import React from "react";
import { C, FONT } from "../theme";
import { appear } from "./anim";
import { Mole } from "./Mole";

/** 字幕。数字は目に入りやすいよう、黄色の太い数字にする。 */
export const Caption: React.FC<{ text: string; start: number; time: number; mole?: boolean }> = ({ text, start, time, mole }) => {
  const k = appear(time, start - 0.06, 0.18);
  const parts = text.split(/(\d+(?:\.\d+)?)/);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 58, display: "flex", justifyContent: "center", opacity: k, transform: `translateY(${(1 - k) * 10}px)` }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          maxWidth: 1560,
          padding: mole ? "10px 38px 12px 18px" : "12px 38px 16px",
          borderRadius: 16,
          background: "rgba(8,11,14,0.80)",
          border: mole ? `3px solid ${C.yellow}` : "3px solid rgba(255,255,255,0.0)",
          fontFamily: FONT.jp,
          fontWeight: 900,
          fontSize: 54,
          lineHeight: "76px",
          letterSpacing: "0.02em",
          color: mole ? C.yellow : "#ffffff",
          whiteSpace: "nowrap",
        }}
      >
        {mole ? <Mole size={72} style={{ marginRight: 14 }} /> : null}
        <span>
          {parts.map((p, i) =>
            i % 2 === 1 ? (
              <span key={i} style={{ fontFamily: FONT.num, fontWeight: 700, fontSize: 66, color: C.yellow, margin: "0 3px" }}>
                {p}
              </span>
            ) : (
              <React.Fragment key={i}>{p}</React.Fragment>
            ),
          )}
        </span>
      </div>
    </div>
  );
};
