import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import React from "react";
import * as THREE from "three";
import type { CamPose } from "../lib/camera";
import { C } from "../theme";
import { Region } from "./Region";
import type { Fx, View, Water } from "./types";
import { World } from "./World";

/** カメラを、そのコマの位置に置く */
const Cam: React.FC<{ pose: CamPose; exposure: number }> = ({ pose, exposure }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  // 明るい所が白く飛ばないよう、色を変えにくい方式で明るさをまるめる
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.toneMappingExposure = exposure;
  camera.position.set(pose.p[0], pose.p[1], pose.p[2]);
  camera.fov = pose.fov;
  camera.near = 0.5;
  camera.far = 6000;
  camera.updateProjectionMatrix();
  camera.lookAt(pose.t[0], pose.t[1], pose.t[2]);
  camera.updateMatrixWorld();
  return null;
};

export type StageProps = {
  width: number;
  height: number;
  pose: CamPose;
  /** site = 施設の模型 / region = 地域の模型（1章） */
  scene?: "site" | "region";
  view: View;
  /** 手前の地面の取り払い具合 0〜1 */
  lid: number;
  cutGlow: number;
  /** 水の状態 */
  water: Water;
  /** 章ごとの小道具への指示 */
  fx?: Fx;
  /** 経過秒（車や水面のゆれに使う） */
  time: number;
  fog: { color: string; near: number; far: number };
  /** 空からの明かり・太陽・水槽の照明の強さ */
  hemi: number;
  sun: number;
  hall: number;
  exposure: number;
  /** 追加で立たせる人（床の上の x, z） */
  extraPeople?: [number, number][];
};

/**
 * 3D の舞台（カメラ・明かり・模型）。
 * 動画の各カットもサムネイルも、同じ舞台を別の位置から撮っている。
 */
export const Stage: React.FC<StageProps> = (p) => (
  <ThreeCanvas width={p.width} height={p.height} shadows gl={{ antialias: true }} camera={{ fov: 35, near: 0.5, far: 6000 }}>
    <Cam pose={p.pose} exposure={p.exposure} />
    <color attach="background" args={[p.view === "inside" ? "#07090c" : C.skyHorizon]} />
    <fog attach="fog" args={[p.fog.color, p.fog.near, p.fog.far]} />
    <hemisphereLight args={["#eef4ff", "#7a6a55", p.hemi]} />
    <directionalLight
      position={[-260, 420, 380]}
      intensity={p.sun}
      color="#fff4e2"
      castShadow={p.view !== "inside"}
      shadow-mapSize={[4096, 4096]}
      shadow-camera-left={-560}
      shadow-camera-right={560}
      shadow-camera-top={560}
      shadow-camera-bottom={-560}
      shadow-camera-near={10}
      shadow-camera-far={1600}
      shadow-bias={-0.0006}
      shadow-normalBias={0.4}
    />
    {p.scene === "region" ? (
      <Region fx={p.fx?.region} time={p.time} />
    ) : (
      <World view={p.view} lid={p.lid} cutGlow={p.cutGlow} water={p.water} fx={p.fx} time={p.time} hallLight={p.hall} extraPeople={p.extraPeople} />
    )}
  </ThreeCanvas>
);
