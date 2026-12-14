import React from "react";
import { C } from "../theme";

/**
 * 案内役の「モグ主任」。ヘルメットをかぶったモグラ。
 * 写真や外部の絵は使わず、図形だけで描いている。
 */
export const Mole: React.FC<{ size: number; style?: React.CSSProperties; blink?: number }> = ({ size, style, blink = 0 }) => {
  const eyeRy = 4.2 * (1 - 0.85 * blink);
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" style={style}>
      {/* 体 */}
      <ellipse cx="60" cy="82" rx="41" ry="36" fill="#6f5241" />
      <ellipse cx="60" cy="92" rx="27" ry="22" fill="#8b6a55" />
      {/* 手 */}
      <g fill="#f3b9a4" stroke="#3b2a20" strokeWidth="1.6">
        <ellipse cx="22" cy="96" rx="9" ry="7" />
        <ellipse cx="98" cy="96" rx="9" ry="7" />
      </g>
      {/* 鼻先 */}
      <ellipse cx="60" cy="76" rx="19" ry="13.5" fill="#f1d3bd" />
      <ellipse cx="60" cy="68.5" rx="8.5" ry="6.2" fill="#ff8fa3" />
      <ellipse cx="57.5" cy="66.8" rx="2.6" ry="1.5" fill="#ffd0d8" />
      <path d="M60 75 v5 M60 80 q-5 5 -10 2 M60 80 q5 5 10 2" stroke="#5a3d30" strokeWidth="2" fill="none" strokeLinecap="round" />
      {/* ひげ */}
      <g stroke="#3b2a20" strokeWidth="1.4" strokeLinecap="round">
        <path d="M38 74 l-13 -3 M38 79 l-13 2" />
        <path d="M82 74 l13 -3 M82 79 l13 2" />
      </g>
      {/* 目 */}
      <ellipse cx="44" cy="60" rx="4.2" ry={eyeRy} fill="#1b1512" />
      <ellipse cx="76" cy="60" rx="4.2" ry={eyeRy} fill="#1b1512" />
      {blink < 0.5 ? (
        <g fill="#fff">
          <circle cx="45.4" cy="58.4" r="1.4" />
          <circle cx="77.4" cy="58.4" r="1.4" />
        </g>
      ) : null}
      {/* ヘルメット */}
      <path d="M21 50 C21 22 39 9 60 9 C81 9 99 22 99 50 Z" fill={C.yellow} stroke="#3b2a20" strokeWidth="2.2" />
      <path d="M60 9 C54 20 53 36 53 50 h14 c0 -14 -1 -30 -7 -41 Z" fill={C.yellowDeep} opacity="0.55" />
      <rect x="13" y="45" width="94" height="11" rx="5.5" fill={C.yellow} stroke="#3b2a20" strokeWidth="2.2" />
      {/* ヘッドライト */}
      <circle cx="60" cy="31" r="9.5" fill="#2b2f33" stroke="#3b2a20" strokeWidth="2" />
      <circle cx="60" cy="31" r="6" fill="#fff8d6" />
      <circle cx="58" cy="29" r="2" fill="#ffffff" />
    </svg>
  );
};
