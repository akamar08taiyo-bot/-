import { AbsoluteFill, useVideoConfig } from "remotion";

/**
 * カフェの店内（写真は使わず、図形だけで描く）。第4話（作り直し）の物語とランキングの背景。
 * 奥に注文カウンターとメニューの黒板、左右に窓、天井からつり下げの明かり。
 * 1920×1080 の座標で描き、縦の画面では中央（おおよそ x 656〜1264）を切り取って使うので、
 * メニューの黒板は中央に収める。veil で白くうすめる（ランキングの場面用）。
 * 動きはなし（キャラクターの動きを控えめにした回なので、背景も止めておく）。
 */

const VB = { w: 1920, h: 1080 };

/** 黒板に描く料理の絵（字は使わない） */
const Dish: React.FC<{ x: number; y: number; kind: number }> = ({ x, y, kind }) => {
  const chalk = "rgba(255,255,255,0.88)";
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx={0} cy={22} rx={62} ry={14} fill="none" stroke={chalk} strokeWidth={4} />
      {kind === 0 ? (
        // オムライス
        <>
          <path d="M -46 18 Q -40 -26 0 -28 Q 40 -26 46 18 Z" fill="#f6d36b" />
          <path d="M -22 -10 l 8 -8 l 8 8 l 8 -8 l 8 8 l 8 -8" fill="none" stroke="#e0563f" strokeWidth={5} strokeLinecap="round" />
        </>
      ) : kind === 1 ? (
        // パスタ
        <>
          <ellipse cx={0} cy={8} rx={46} ry={20} fill="#f3e2b0" />
          {[-24, -8, 8, 24].map((dx) => (
            <path key={dx} d={`M ${dx - 10} 0 q 6 -12 12 0 t 12 0`} fill="none" stroke="#d9b968" strokeWidth={4} />
          ))}
          <circle cx={-12} cy={4} r={7} fill="#e0563f" />
          <circle cx={14} cy={10} r={6} fill="#7cb46a" />
        </>
      ) : kind === 2 ? (
        // カレー
        <>
          <path d="M -48 14 Q 0 -30 48 14 Z" fill="#fff6e4" />
          <path d="M 0 -8 Q 26 -14 48 14 L 0 14 Z" fill="#c98a3e" />
        </>
      ) : (
        // ケーキ
        <>
          <path d="M -34 16 L -34 -12 L 34 -24 L 34 16 Z" fill="#fff1e8" stroke={chalk} strokeWidth={3} />
          <path d="M -34 -12 L 34 -24" stroke="#f2a2b4" strokeWidth={8} />
          <circle cx={16} cy={-34} r={9} fill="#e0563f" />
        </>
      )}
      {/* 値段のかわりの点線 */}
      <path d="M -50 54 L 50 54" stroke={chalk} strokeWidth={4} strokeDasharray="8 10" strokeLinecap="round" />
    </g>
  );
};

const Lamp: React.FC<{ x: number; len: number }> = ({ x, len }) => (
  <g>
    <path d={`M ${x} 0 L ${x} ${len}`} stroke="#5c4330" strokeWidth={5} />
    <path d={`M ${x - 54} ${len + 46} Q ${x} ${len - 18} ${x + 54} ${len + 46} Z`} fill="#3f6b5c" />
    <ellipse cx={x} cy={len + 48} rx={22} ry={9} fill="#fff3c4" />
  </g>
);

const Window: React.FC<{ x: number }> = ({ x }) => (
  <g transform={`translate(${x} 120)`}>
    <rect x={0} y={0} width={380} height={420} rx={16} fill="url(#cafeSky)" />
    {/* 外の木 */}
    {[
      [60, 330, 90, "#f0a64a"],
      [190, 360, 110, "#e5793a"],
      [320, 320, 96, "#f2c15c"],
    ].map(([cx, cy, r, c], i) => (
      <g key={i}>
        <rect x={(cx as number) - 8} y={cy as number} width={16} height={120} fill="#8a5a3a" />
        <circle cx={cx as number} cy={cy as number} r={r as number} fill={c as string} opacity={0.92} />
      </g>
    ))}
    <rect x={0} y={0} width={380} height={420} rx={16} fill="none" stroke="#b9875a" strokeWidth={18} />
    <path d="M 190 0 L 190 420 M 0 210 L 380 210" stroke="#b9875a" strokeWidth={10} />
  </g>
);

export const Cafe: React.FC<{ veil?: number }> = ({ veil = 0 }) => {
  const { width: W, height: H } = useVideoConfig();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <svg width={W} height={H} viewBox={`0 0 ${VB.w} ${VB.h}`} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="cafeWall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fbefdc" />
            <stop offset="100%" stopColor="#f3dcc0" />
          </linearGradient>
          <linearGradient id="cafeSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9fd3f0" />
            <stop offset="100%" stopColor="#e6f4f8" />
          </linearGradient>
          <linearGradient id="cafeFloor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d3a679" />
            <stop offset="100%" stopColor="#b98b5f" />
          </linearGradient>
          <radialGradient id="cafeGlow" cx="50%" cy="20%" r="70%">
            <stop offset="0%" stopColor="#fff4cf" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#fff4cf" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={VB.w} height={VB.h} fill="url(#cafeWall)" />
        {/* 壁の縦じま */}
        {Array.from({ length: 24 }, (_, i) => (
          <rect key={i} x={i * 80} y={0} width={40} height={640} fill="#f6e3c8" opacity={0.5} />
        ))}
        <Window x={110} />
        <Window x={1430} />
        {/* メニューの黒板 */}
        <g transform="translate(960 70)">
          <rect x={-300} y={0} width={600} height={360} rx={18} fill="#3c4a43" stroke="#9b6a43" strokeWidth={20} />
          <Dish x={-150} y={90} kind={0} />
          <Dish x={150} y={90} kind={1} />
          <Dish x={-150} y={250} kind={2} />
          <Dish x={150} y={250} kind={3} />
        </g>
        {/* 注文カウンター */}
        <rect x={0} y={600} width={VB.w} height={34} fill="#9b6a43" />
        <rect x={0} y={634} width={VB.w} height={170} fill="#c68f5c" />
        {Array.from({ length: 16 }, (_, i) => (
          <rect key={i} x={i * 120 + 10} y={648} width={100} height={142} rx={8} fill="#b98050" opacity={0.6} />
        ))}
        {/* カウンターの上：コーヒーマシンと観葉植物 */}
        <g transform="translate(1290 600)">
          <rect x={-60} y={-130} width={120} height={130} rx={12} fill="#6b6f78" />
          <rect x={-40} y={-108} width={80} height={36} rx={6} fill="#a7adb8" />
          <rect x={-14} y={-50} width={28} height={40} rx={4} fill="#fff" />
        </g>
        <g transform="translate(640 600)">
          <path d="M -30 0 L -24 -56 L 24 -56 L 30 0 Z" fill="#e7a66b" />
          {[-40, -15, 10, 35].map((dx, i) => (
            <ellipse key={i} cx={dx * 0.7} cy={-80 - (i % 2) * 22} rx={22} ry={44} fill="#6aa76a" transform={`rotate(${dx * 0.9} ${dx * 0.7} ${-80 - (i % 2) * 22})`} />
          ))}
        </g>
        {/* 床 */}
        <rect x={0} y={804} width={VB.w} height={VB.h - 804} fill="url(#cafeFloor)" />
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d={`M ${i * 220 - 120} ${VB.h} L ${i * 200 - 20} 804`} stroke="#a77a50" strokeWidth={4} opacity={0.5} />
        ))}
        {/* つり下げの明かり */}
        <Lamp x={540} len={40} />
        <Lamp x={1380} len={40} />
        <rect width={VB.w} height={VB.h} fill="url(#cafeGlow)" />
      </svg>
      {veil > 0 ? <AbsoluteFill style={{ background: "#fffaf2", opacity: veil }} /> : null}
    </AbsoluteFill>
  );
};
