// チャンネル共通の色・書体・安全域。チャンネル名を変えるときは CHANNEL だけ直す。

export const FPS = 30;
export const W = 1080;
export const H = 1920;

export const CHANNEL = {
  // Codex の方針書（01_チャンネル方針_最新版）の第一候補。正式決定前の仮の名前。
  name: "心に理由がある。",
  tagline: "そんなあなたにも、ちゃんと理由がある。",
};

export const C = {
  base: "#143338",
  baseDeep: "#0d2529",
  ink: "#183c40",
  inkSoft: "#55706f",
  paper: "#fff5df",
  paperShade: "#f4e6c6",
  line: "#e2d1ab",
  white: "#ffffff",
  red: "#af442e",
  redSoft: "#c9603f",
  gold: "#ffcf78",
  teal: "#2f6f73",
};

export const FONT = {
  ui: '"Zen Maru Gothic", sans-serif',
  hand: '"Klee One", "Zen Maru Gothic", sans-serif',
  mincho: '"Zen Old Mincho", serif',
};

// YouTube ショートの画面部品（右のボタン列・下のチャンネル名）に隠れない範囲
export const SAFE = { left: 60, right: 920, top: 220, bottom: 1480 };

export const TYPE_ORDER = [
  "INTJ", "INTP", "ENTJ", "ENTP",
  "INFJ", "INFP", "ENFJ", "ENFP",
  "ISTJ", "ISFJ", "ESTJ", "ESFJ",
  "ISTP", "ISFP", "ESTP", "ESFP",
] as const;

export type TypeCode = (typeof TYPE_ORDER)[number];

// 色と呼び名は Codex の profiles.txt による
export const TYPE_INFO: Record<TypeCode, { nick: string; color: string }> = {
  INTJ: { nick: "建築家", color: "#604578" },
  INTP: { nick: "論理学者", color: "#6952a0" },
  ENTJ: { nick: "指揮官", color: "#9d3045" },
  ENTP: { nick: "討論者", color: "#73479d" },
  INFJ: { nick: "提唱者", color: "#216251" },
  INFP: { nick: "仲介者", color: "#586830" },
  ENFJ: { nick: "主人公", color: "#147058" },
  ENFP: { nick: "広報運動家", color: "#52791d" },
  ISTJ: { nick: "管理者", color: "#294a71" },
  ISFJ: { nick: "擁護者", color: "#346d91" },
  ESTJ: { nick: "幹部", color: "#2752a2" },
  ESFJ: { nick: "領事", color: "#147276" },
  ISTP: { nick: "巨匠", color: "#86591d" },
  ISFP: { nick: "冒険家", color: "#a84452" },
  ESTP: { nick: "起業家", color: "#a54a17" },
  ESFP: { nick: "エンターテイナー", color: "#906014" },
};

export const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, white)`;
