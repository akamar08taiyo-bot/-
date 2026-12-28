// タブレットを逆さにしたときの平面図の向き（ユーザーの指示「タブレットで、平面図を逆さにしたときに自動的に元に戻ってしまうので、それをちょっとやめてほしい。
// 逆さにしたときに、固定かそのままひっくり返すか選べるように」「玄関、和室などの文字はひっくり返して、図はそのままにする」2026-12-28）。
// 端末を逆さにすると、iPad が画面ごと上下を入れかえるので、平面図も起き直っていた。固定のときは、方眼を画面の中で 180° 回して、
// 図を端末の上の同じ向きのままにする（文字だけは読める向き。render.ts の turn）。図の中身・印刷・Excel はどちらでも同じ（見え方だけ）

import {useEffect, useRef, useState} from 'react';

/** 端末の向き（0・90・180・270）。分からない端末は null */
export function screenAngle(): number | null {
  const a = window.screen?.orientation?.angle ?? (window as {orientation?: unknown}).orientation;
  return typeof a === 'number' && Number.isFinite(a) ? (((Math.round(a / 90) * 90) % 360) + 360) % 360 : null;
}

/**
 * 図を起こして見せている端末の向き：横長と縦長で1つずつ（キーは向き % 180）。平面図を開いてから初めて見た向きが「起きている」。
 * 横→縦→逆さの横 と、縦をはさんで回しても、初めの横から見て逆さと分かる。横と縦のあいだは今までどおり起き直る
 */
export type Upright = Record<number, number>;
export const seen = (up: Upright, angle: number | null): Upright => (angle === null || angle % 180 in up ? up : {...up, [angle % 180]: angle});
/** 初めに見た向きから 180° 回っているか（逆さ） */
export const isDown = (up: Upright, angle: number | null): boolean => angle !== null && angle % 180 in up && up[angle % 180] !== angle;

// ほかのタブへ行って戻ったときに、逆さのままの図を起こさないように、最後に見た様邸と向きを覚える（この画面を開いているあいだ）。
// 離れているあいだに端末を回していたら、いまの向きが起きている向き
let left: {id: string; angle: number; up: Upright} | null = null;
export const startUpright = (id: string, angle: number | null): Upright => (left && left.id === id && left.angle === angle ? left.up : seen({}, angle));

/** 端末がいま逆さか。can は向きが分かる端末か */
export function useDown(id: string): {can: boolean; down: boolean} {
  const [angle, setAngle] = useState(screenAngle);
  const up = useRef<Upright | null>(null);
  up.current = seen(up.current ?? startUpright(id, angle), angle);
  useEffect(() => {
    const read = () => setAngle(screenAngle());
    const so = window.screen?.orientation;
    so?.addEventListener?.('change', read);
    window.addEventListener('orientationchange', read);
    window.addEventListener('resize', read); // 向きの知らせが来ない・早すぎる端末でも、画面の並べ直しで読み直す
    document.addEventListener('visibilitychange', read);
    read();
    return () => {
      so?.removeEventListener?.('change', read);
      window.removeEventListener('orientationchange', read);
      window.removeEventListener('resize', read);
      document.removeEventListener('visibilitychange', read);
    };
  }, []);
  useEffect(() => {
    if (angle !== null && up.current) left = {id, angle, up: up.current};
  }, [id, angle]);
  return {can: angle !== null, down: isDown(up.current, angle)};
}

/** 逆さのときに「図も回す」（今までと同じ、図も起き直る）を選んだ端末か。何もなければ図を固定 */
const KEY = 'taiyo-madori-turn';
export function readFollow(): boolean {
  try {
    return localStorage.getItem(KEY) === 'follow';
  } catch {
    return false;
  }
}
export function saveFollow(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'follow' : 'fixed');
  } catch {
    /* 覚えられなくても、この画面の間は切り替わる */
  }
}
