import { AbsoluteFill, useVideoConfig } from "remotion";

/**
 * 物語の背景（写真は使わず、図形だけで描く）。
 *  Park … 紅葉の公園の小道。time="day"（昼）／"evening"（夕方）。veil で白くうすめる（ランキングの場面用）。
 *  Room … おうちの食卓（ワンポイントの場面用）。
 * どちらも 1920×1080 の座標で描き、縦の画面では中央を切り取って使う。
 */

const VB = { w: 1920, h: 1080 };
const HORIZON = 600;

const PAL = {
  day: {
    sky: ["#8fcdf0", "#cfeaf6", "#fff4dd"],
    far: "#b9cdd3",
    hill1: "#e9bd84",
    hill2: "#d99a58",
    ground: ["#d8cf86", "#c3bd68"],
    path: "#f4e4bf",
    pathEdge: "#e2cc9a",
    leaves: ["#e8762f", "#d9482b", "#f2b33d", "#c95a2a", "#ef9a3a"],
    trunk: "#7a4b2e",
    cloud: "rgba(255,255,255,0.9)",
    tint: "rgba(255,255,255,0)",
  },
  evening: {
    sky: ["#f08c5e", "#f9b984", "#fde3be"],
    far: "#d9a08c",
    hill1: "#d48b5c",
    hill2: "#b8663f",
    ground: ["#c9a96a", "#ad8f52"],
    path: "#f1d3a6",
    pathEdge: "#d9b07c",
    leaves: ["#d9602a", "#b83a24", "#e99a32", "#a94a26", "#dd7a30"],
    trunk: "#5e3824",
    cloud: "rgba(255,236,214,0.85)",
    tint: "rgba(255,170,110,0.12)",
  },
};

/** 木の位置（x, 根元のy, 大きさ）。手前ほど大きい */
const TREES = [
  { x: 120, y: 640, s: 1.05 },
  { x: 330, y: 610, s: 0.7 },
  { x: 520, y: 600, s: 0.55 },
  { x: 700, y: 596, s: 0.45 },
  { x: 1240, y: 596, s: 0.45 },
  { x: 1420, y: 602, s: 0.58 },
  { x: 1610, y: 615, s: 0.75 },
  { x: 1830, y: 645, s: 1.1 },
];

const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const Tree: React.FC<{ x: number; y: number; s: number; i: number; leaves: string[]; trunk: string; t: number }> = ({ x, y, s, i, leaves, trunk, t }) => {
  const sway = Math.sin(t * 0.9 + i * 1.3) * 2.2 * s;
  const blobs = [
    { dx: 0, dy: -300, r: 120 },
    { dx: -95, dy: -240, r: 96 },
    { dx: 95, dy: -236, r: 100 },
    { dx: -40, dy: -380, r: 92 },
    { dx: 60, dy: -360, r: 84 },
    { dx: -10, dy: -190, r: 90 },
  ];
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) rotate(${sway} 0 0)`}>
      <path d="M -16 0 L -10 -210 L 10 -210 L 16 0 Z" fill={trunk} />
      <path d="M -6 -150 L -60 -230 M 6 -170 L 58 -250" stroke={trunk} strokeWidth={12} strokeLinecap="round" />
      {blobs.map((b, k) => (
        <circle key={k} cx={b.dx} cy={b.dy} r={b.r} fill={leaves[(i + k) % leaves.length]} />
      ))}
      {blobs.slice(0, 4).map((b, k) => (
        <circle key={`h${k}`} cx={b.dx - b.r * 0.28} cy={b.dy - b.r * 0.3} r={b.r * 0.42} fill="rgba(255,255,255,0.16)" />
      ))}
    </g>
  );
};

export const Park: React.FC<{ t: number; time?: "day" | "evening"; veil?: number; pan?: number; bench?: boolean }> = ({
  t,
  time = "day",
  veil = 0,
  pan = 6,
  bench = false,
}) => {
  const { width: W, height: H } = useVideoConfig();
  const P = PAL[time];
  const drift = (k: number) => -t * pan * k;
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: P.sky[2] }}>
      <svg width={W} height={H} viewBox={`0 0 ${VB.w} ${VB.h}`} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id={`sky-${time}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={P.sky[0]} />
            <stop offset="55%" stopColor={P.sky[1]} />
            <stop offset="100%" stopColor={P.sky[2]} />
          </linearGradient>
          <linearGradient id={`ground-${time}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={P.ground[0]} />
            <stop offset="100%" stopColor={P.ground[1]} />
          </linearGradient>
          <radialGradient id="sun" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff6d8" stopOpacity="1" />
            <stop offset="35%" stopColor="#ffe3a8" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#ffd08a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x={-200} y={-200} width={VB.w + 400} height={HORIZON + 260} fill={`url(#sky-${time})`} />
        {time === "evening" ? <circle cx={560} cy={HORIZON - 70} r={260} fill="url(#sun)" /> : null}
        {/* 雲 */}
        {[
          { x: 300, y: 130, s: 1 },
          { x: 1180, y: 90, s: 0.8 },
          { x: 1650, y: 190, s: 0.65 },
        ].map((c, i) => (
          <g key={i} transform={`translate(${((c.x + drift(1.6) + t * 4) % 2300 + 2300) % 2300 - 200} ${c.y}) scale(${c.s})`} fill={P.cloud}>
            <ellipse cx={0} cy={0} rx={150} ry={44} />
            <ellipse cx={-60} cy={-24} rx={70} ry={48} />
            <ellipse cx={40} cy={-34} rx={86} ry={58} />
          </g>
        ))}
        {/* 遠くの山と丘 */}
        <g transform={`translate(${drift(0.3)} 0)`}>
          <path d={`M -300 ${HORIZON - 60} Q 200 ${HORIZON - 260} 640 ${HORIZON - 120} T 1500 ${HORIZON - 160} T 2300 ${HORIZON - 90} L 2300 ${HORIZON + 40} L -300 ${HORIZON + 40} Z`} fill={P.far} />
        </g>
        <g transform={`translate(${drift(0.5)} 0)`}>
          <path d={`M -300 ${HORIZON - 10} Q 300 ${HORIZON - 150} 860 ${HORIZON - 40} T 2300 ${HORIZON - 60} L 2300 ${HORIZON + 60} L -300 ${HORIZON + 60} Z`} fill={P.hill1} />
          <path d={`M -300 ${HORIZON + 20} Q 500 ${HORIZON - 70} 1100 ${HORIZON + 10} T 2300 ${HORIZON - 10} L 2300 ${HORIZON + 80} L -300 ${HORIZON + 80} Z`} fill={P.hill2} opacity={0.75} />
        </g>
        {/* 地面と小道 */}
        <rect x={-200} y={HORIZON} width={VB.w + 400} height={VB.h - HORIZON + 200} fill={`url(#ground-${time})`} />
        <path
          d={`M 900 ${HORIZON} C 860 ${HORIZON + 120} 1240 ${HORIZON + 200} 1120 ${HORIZON + 300} S 520 ${VB.h - 40} 560 ${VB.h + 120} L 1500 ${VB.h + 120} C 1400 ${VB.h - 60} 1700 ${HORIZON + 330} 1260 ${HORIZON + 250} S 990 ${HORIZON + 80} 1000 ${HORIZON} Z`}
          fill={P.path}
          stroke={P.pathEdge}
          strokeWidth={6}
        />
        {/* 地面の落ち葉 */}
        {Array.from({ length: 60 }, (_, i) => {
          const x = rnd(i) * VB.w;
          const y = HORIZON + 30 + rnd(i + 99) ** 0.7 * (VB.h - HORIZON);
          const s = 0.5 + (y - HORIZON) / (VB.h - HORIZON);
          return <ellipse key={i} cx={x} cy={y} rx={9 * s} ry={5 * s} fill={P.leaves[i % P.leaves.length]} opacity={0.75} transform={`rotate(${rnd(i + 7) * 180} ${x} ${y})`} />;
        })}
        {/* 木 */}
        <g transform={`translate(${drift(0.8)} 0)`}>
          {TREES.map((tr, i) => (
            <Tree key={i} {...tr} i={i} leaves={P.leaves} trunk={P.trunk} t={t} />
          ))}
        </g>
        {bench ? (
          <g transform={`translate(${(W > H ? 1460 : 1180) + drift(0.8)} ${HORIZON + 150})`}>
            <rect x={-150} y={-70} width={300} height={22} rx={8} fill="#8a5a36" />
            <rect x={-150} y={-36} width={300} height={22} rx={8} fill="#8a5a36" />
            <rect x={-160} y={-6} width={320} height={26} rx={8} fill="#9c6a42" />
            <rect x={-130} y={18} width={16} height={56} fill="#5b3a24" />
            <rect x={114} y={18} width={16} height={56} fill="#5b3a24" />
          </g>
        ) : null}
        <rect x={-200} y={-200} width={VB.w + 400} height={VB.h + 400} fill={P.tint} />
      </svg>
      <FallingLeaves t={t} colors={P.leaves} />
      {veil > 0 ? <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(255,255,255,${veil * 0.9}) 0%, rgba(255,255,255,${veil}) 60%, rgba(246,246,250,${Math.min(1, veil * 1.15)}) 100%)` }} /> : null}
    </AbsoluteFill>
  );
};

/** ひらひら落ちる葉（時刻だけで決まる） */
const FallingLeaves: React.FC<{ t: number; colors: string[]; n?: number }> = ({ t, colors, n = 16 }) => {
  const { width: W, height: H } = useVideoConfig();
  const k = H / 1080;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: n }, (_, i) => {
        const speed = (70 + rnd(i + 3) * 60) * k;
        const period = (H + 200) / speed;
        const ph = ((t + rnd(i) * period) % period) / period;
        const y = -100 + ph * (H + 200);
        const x = rnd(i + 11) * W + Math.sin(t * (0.8 + rnd(i) * 0.6) + i) * 60 * k - ph * 120 * k;
        const r = t * (60 + rnd(i + 5) * 80) + i * 40;
        const s = (0.7 + rnd(i + 17) * 0.8) * k;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: 26 * s,
              height: 14 * s,
              borderRadius: "70% 0 70% 0",
              background: colors[i % colors.length],
              transform: `rotate(${r}deg) scaleY(${0.5 + 0.5 * Math.abs(Math.sin(t * 2.4 + i))})`,
              opacity: 0.85,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

/** おうちの食卓（夕食のあと） */
export const Room: React.FC<{ t: number }> = ({ t }) => {
  const { width: W, height: H } = useVideoConfig();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <svg width={W} height={H} viewBox={`0 0 ${VB.w} ${VB.h}`} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fbf1e2" />
            <stop offset="100%" stopColor="#f1dcc0" />
          </linearGradient>
          <linearGradient id="win" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5d6aa8" />
            <stop offset="60%" stopColor="#c98aa0" />
            <stop offset="100%" stopColor="#f3b98a" />
          </linearGradient>
          <radialGradient id="lamp" cx="50%" cy="0%" r="80%">
            <stop offset="0%" stopColor="#fff3c9" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#fff3c9" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={VB.w} height={VB.h} fill="url(#wall)" />
        {/* 窓（夜に向かう空） */}
        <g transform="translate(700 130)">
          <rect x={0} y={0} width={520} height={360} rx={14} fill="url(#win)" stroke="#c9a57a" strokeWidth={18} />
          <path d="M 260 0 L 260 360 M 0 180 L 520 180" stroke="#c9a57a" strokeWidth={12} />
          <circle cx={400} cy={80} r={26} fill="#fff6d0" opacity={0.9} />
          <rect x={-40} y={-30} width={90} height={430} rx={20} fill="#e9b4a0" opacity={0.9} />
          <rect x={470} y={-30} width={90} height={430} rx={20} fill="#e9b4a0" opacity={0.9} />
        </g>
        {/* 腰板 */}
        <rect x={0} y={700} width={VB.w} height={380} fill="#e3c39b" />
        <rect x={0} y={700} width={VB.w} height={14} fill="#c9a57a" />
        {/* つり下げの明かり */}
        <path d={`M 960 0 L 960 ${70 + Math.sin(t * 1.2) * 2}`} stroke="#6b4a33" strokeWidth={5} />
        <path d="M 880 70 Q 960 10 1040 70 Z" fill="#f2c46b" />
        <ellipse cx={960} cy={260} rx={620} ry={300} fill="url(#lamp)" />
        {/* 食卓とお皿 */}
        <g transform="translate(960 900)">
          <rect x={-560} y={-40} width={1120} height={60} rx={20} fill="#b07a4a" />
          <rect x={-520} y={20} width={30} height={200} fill="#8a5a36" />
          <rect x={490} y={20} width={30} height={200} fill="#8a5a36" />
          {[-300, -170, -40].map((x, i) => (
            <g key={i} transform={`translate(${x} ${-46 - i * 14})`}>
              <ellipse cx={0} cy={0} rx={92} ry={20} fill="#fff" stroke="#d9cbb8" strokeWidth={4} />
            </g>
          ))}
          <ellipse cx={180} cy={-48} rx={70} ry={16} fill="#fff" stroke="#d9cbb8" strokeWidth={4} />
          <rect x={300} y={-110} width={60} height={70} rx={10} fill="#9fc6d8" />
        </g>
      </svg>
    </AbsoluteFill>
  );
};
