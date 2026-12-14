import * as THREE from "three";
import type { CamPose } from "./camera";
import type { V3 } from "./math";

/**
 * 3D の点や面が、画面のどこに映るかを計算する。
 * HTML のラベルや図を、3D の物にぴったり添えるために使う。
 */
const NEAR = 0.5;
const cam = new THREE.PerspectiveCamera();
const v = new THREE.Vector3();

/** 計算用のカメラを、その位置・画角に合わせる */
function aim(pose: CamPose, width: number, height: number) {
  cam.fov = pose.fov;
  cam.aspect = width / height;
  cam.near = NEAR;
  cam.far = 6000;
  cam.position.set(pose.p[0], pose.p[1], pose.p[2]);
  cam.lookAt(pose.t[0], pose.t[1], pose.t[2]);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}

/** 3D の点が画面のどこに映るか。behind はカメラの後ろにあるとき true */
export function project(pose: CamPose, point: V3, width: number, height: number) {
  aim(pose, width, height);
  v.set(point[0], point[1], point[2]).applyMatrix4(cam.matrixWorldInverse);
  const behind = v.z > -NEAR;
  v.applyMatrix4(cam.projectionMatrix);
  return {
    x: (v.x * 0.5 + 0.5) * width,
    y: (-v.y * 0.5 + 0.5) * height,
    behind,
  };
}

/**
 * 3D の多角形が画面のどこに映るか。
 * カメラの後ろに回りこむ部分は切り落とす。全部が後ろなら空の配列を返す。
 */
export function projectPolygon(pose: CamPose, points: V3[], width: number, height: number) {
  aim(pose, width, height);
  const limit = -NEAR * 2;
  const cs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(cam.matrixWorldInverse));
  const kept: THREE.Vector3[] = [];
  for (let i = 0; i < cs.length; i++) {
    const a = cs[i];
    const b = cs[(i + 1) % cs.length];
    const aIn = a.z <= limit;
    const bIn = b.z <= limit;
    if (aIn) {
      kept.push(a);
    }
    if (aIn !== bIn) {
      kept.push(new THREE.Vector3().lerpVectors(a, b, (limit - a.z) / (b.z - a.z)));
    }
  }
  return kept.map((c) => {
    const q = c.clone().applyMatrix4(cam.projectionMatrix);
    return { x: (q.x * 0.5 + 0.5) * width, y: (-q.y * 0.5 + 0.5) * height };
  });
}
