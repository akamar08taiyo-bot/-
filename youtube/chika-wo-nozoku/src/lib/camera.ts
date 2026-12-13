import { lerp, lerp3, V3 } from "./math";

/** カメラの位置 p・注視点 t・画角 fov（度） */
export type CamPose = { p: V3; t: V3; fov: number };

export const mixPose = (a: CamPose, b: CamPose, k: number): CamPose => ({
  p: lerp3(a.p, b.p, k),
  t: lerp3(a.t, b.t, k),
  fov: lerp(a.fov, b.fov, k),
});
