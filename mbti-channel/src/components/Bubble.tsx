import { C, FONT } from "../lib/brand";
import { popIn, ramp } from "../lib/tl";

/** しっぽ。at は辺の上の位置、tip は先端。どちらも画面座標。 */
export type Tail = {
  side: "top" | "bottom" | "left" | "right";
  at: number;
  tipX: number;
  tipY: number;
  base?: number;
};

const bubblePath = (w: number, h: number, r: number, tail?: Tail) => {
  const b = (tail?.base ?? 46) / 2;
  const seg: string[] = [`M ${r} 0`];
  if (tail?.side === "top") {
    seg.push(`L ${tail.at - b} 0 L ${tail.tipX} ${tail.tipY} L ${tail.at + b} 0`);
  }
  seg.push(`L ${w - r} 0 A ${r} ${r} 0 0 1 ${w} ${r}`);
  if (tail?.side === "right") {
    seg.push(`L ${w} ${tail.at - b} L ${tail.tipX} ${tail.tipY} L ${w} ${tail.at + b}`);
  }
  seg.push(`L ${w} ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h}`);
  if (tail?.side === "bottom") {
    seg.push(`L ${tail.at + b} ${h} L ${tail.tipX} ${tail.tipY} L ${tail.at - b} ${h}`);
  }
  seg.push(`L ${r} ${h} A ${r} ${r} 0 0 1 0 ${h - r}`);
  if (tail?.side === "left") {
    seg.push(`L 0 ${tail.at + b} L ${tail.tipX} ${tail.tipY} L 0 ${tail.at - b}`);
  }
  seg.push(`L 0 ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`);
  return seg.join(" ");
};

export const Chip: React.FC<{
  text: string;
  bg: string;
  color?: string;
  size?: number;
  style?: React.CSSProperties;
}> = ({ text, bg, color = C.white, size = 30, style }) => (
  <div
    style={{
      display: "inline-block",
      whiteSpace: "nowrap",
      background: bg,
      color,
      fontFamily: FONT.ui,
      fontWeight: 900,
      fontSize: size,
      lineHeight: 1,
      padding: `${Math.round(size * 0.3)}px ${Math.round(size * 0.62)}px ${Math.round(size * 0.34)}px`,
      borderRadius: 999,
      letterSpacing: "0.04em",
      ...style,
    }}
  >
    {text}
  </div>
);

export type Seg = { text: string; color?: string; scale?: number };

/**
 * 吹き出し。
 *  speech  = 声に出した言葉（白・実線・とがったしっぽ）
 *  thought = 心の声（生成り・点線・丸いしっぽ・手書き風の文字）
 * 音を消していても、形と文字で区別がつくようにしている。
 */
export const Bubble: React.FC<{
  t: number;
  at: number;
  out?: number;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: (string | Seg[])[];
  size: number;
  tail?: Tail;
  dots?: { x: number; y: number; r: number }[];
  chip?: { text: string; bg: string };
  kind?: "speech" | "thought";
  rotate?: number;
}> = ({ t, at, out, x, y, w, h, lines, size, tail, dots, chip, kind = "speech", rotate = 0 }) => {
  if (t < at || (out !== undefined && t >= out)) {
    return null;
  }
  const p = ramp(t, at, at + 0.22);
  const s = 0.74 + 0.26 * popIn(p);
  const thought = kind === "thought";
  const local = tail ? { ...tail, tipX: tail.tipX - x, tipY: tail.tipY - y } : undefined;
  if (local) {
    local.at -= local.side === "top" || local.side === "bottom" ? x : y;
  }
  const origin = local ? `${local.tipX}px ${local.tipY}px` : "50% 50%";
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: h,
        transform: `scale(${s}) rotate(${rotate}deg)`,
        transformOrigin: origin,
        opacity: ramp(t, at, at + 0.07),
      }}
    >
      <svg
        width={w}
        height={h}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          overflow: "visible",
          filter: "drop-shadow(0 12px 20px rgba(6,26,30,0.42))",
        }}
      >
        <path
          d={bubblePath(w, h, thought ? 54 : 46, local)}
          fill={thought ? "#fffaf0" : C.white}
          stroke={C.ink}
          strokeWidth={thought ? 5 : 6}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray={thought ? "2 15" : undefined}
        />
        {dots?.map((d, i) => (
          <circle
            key={i}
            cx={d.x - x}
            cy={d.y - y}
            r={d.r}
            fill="#fffaf0"
            stroke={C.ink}
            strokeWidth={4}
            strokeDasharray="2 9"
            strokeLinecap="round"
          />
        ))}
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: thought ? FONT.hand : FONT.ui,
          fontWeight: thought ? 600 : 900,
          fontSize: size,
          lineHeight: 1.26,
          color: C.ink,
          whiteSpace: "nowrap",
          letterSpacing: thought ? "0.01em" : "0.02em",
          // 手書き風の書体は線が細いので、スマホでも読めるよう少し太らせる
          WebkitTextStroke: thought ? `${Math.max(1, size * 0.016)}px currentColor` : undefined,
        }}
      >
        {lines.map((ln, i) => (
          <div key={i} style={{ display: "flex", alignItems: "baseline" }}>
            {typeof ln === "string"
              ? ln
              : ln.map((sg, j) => (
                  <span
                    key={j}
                    style={{ color: sg.color, fontSize: sg.scale ? size * sg.scale : undefined }}
                  >
                    {sg.text}
                  </span>
                ))}
          </div>
        ))}
      </div>
      {chip ? (
        <Chip
          text={chip.text}
          bg={chip.bg}
          size={30}
          style={{ position: "absolute", left: 26, top: -26, boxShadow: "0 4px 10px rgba(6,26,30,0.3)" }}
        />
      ) : null}
    </div>
  );
};
