import { Img, staticFile } from "remotion";
import data from "../data/chars.json";

type Meta = {
  file: string;
  aspect: number;
  top: number;
  cx: number;
  source: string;
  face?: { s?: number; dx?: number; dy?: number };
  row?: { w?: number; dx?: number; dy?: number };
};

const images = data.images as Record<string, Meta>;

export const charMeta = (id: string): Meta => {
  const m = images[id];
  if (!m) {
    throw new Error(`キャラクター画像が見つかりません: ${id}`);
  }
  return m;
};

/** 切り出す範囲（単位は画像の幅=1）。tools/prep_chars.py の crop_boxes と同じ計算。 */
export const cropBox = (id: string, kind: "face" | "row") => {
  const m = charMeta(id);
  if (kind === "face") {
    const f = { s: 0.42, dx: 0, dy: 0, ...(m.face ?? {}) };
    return { x: m.cx + f.dx - f.s / 2, y: m.top + f.dy + 0.2 - f.s / 2, w: f.s, h: f.s, m };
  }
  const r = { w: 0.68, dx: 0, dy: 0, ...(m.row ?? {}) };
  return { x: m.cx + r.dx - r.w / 2, y: m.top + r.dy - 0.045, w: r.w, h: r.w * data.rowAspect, m };
};

/** 顔まわり（face）か上半身（row）を、指定した幅の箱に切り出して置く。 */
export const CharCrop: React.FC<{
  id: string;
  kind: "face" | "row";
  width: number;
  style?: React.CSSProperties;
}> = ({ id, kind, width, style }) => {
  const b = cropBox(id, kind);
  const unit = width / b.w;
  return (
    <div style={{ position: "relative", width, height: b.h * unit, overflow: "hidden", ...style }}>
      <Img
        src={staticFile(b.m.file)}
        style={{
          position: "absolute",
          left: -b.x * unit,
          top: -b.y * unit,
          width: unit,
          height: unit * b.m.aspect,
          maxWidth: "none",
        }}
      />
    </div>
  );
};

/** 全身をそのまま置く。 */
export const CharFull: React.FC<{ id: string; height: number; style?: React.CSSProperties }> = ({
  id,
  height,
  style,
}) => {
  const m = charMeta(id);
  return (
    <Img
      src={staticFile(m.file)}
      style={{ height, width: height / m.aspect, maxWidth: "none", ...style }}
    />
  );
};
