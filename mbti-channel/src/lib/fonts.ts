import "@fontsource/zen-maru-gothic/500.css";
import "@fontsource/zen-maru-gothic/700.css";
import "@fontsource/zen-maru-gothic/900.css";
import "@fontsource/klee-one/600.css";
import "@fontsource/zen-old-mincho/700.css";
import "@fontsource/zen-old-mincho/900.css";
import { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender } from "remotion";

const FACES = [
  '500 40px "Zen Maru Gothic"',
  '700 40px "Zen Maru Gothic"',
  '900 40px "Zen Maru Gothic"',
  '600 40px "Klee One"',
  '700 40px "Zen Old Mincho"',
  '900 40px "Zen Old Mincho"',
];

/**
 * 日本語フォントは文字の範囲ごとに分かれて配信されるため、
 * 画面に出す文字をすべて渡して、描画前に読み込みを終わらせる。
 */
export const useFonts = (text: string) => {
  const [handle] = useState(() => delayRender("fonts"));
  useEffect(() => {
    Promise.all(FACES.map((f) => document.fonts.load(f, text)))
      .then(() => document.fonts.ready)
      .then(() => continueRender(handle))
      .catch((e) => cancelRender(e));
  }, [handle, text]);
};
