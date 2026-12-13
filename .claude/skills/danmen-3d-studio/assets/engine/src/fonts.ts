import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

/** 書体の読み込み。終わるまで描画を待たせるために Promise を公開する */
export const fontsReady: Promise<unknown> = Promise.all([
  loadFont({ family: "Noto Sans JP", url: staticFile("fonts/NotoSansJP_700Bold.ttf"), weight: "700" }),
  loadFont({ family: "Noto Sans JP", url: staticFile("fonts/NotoSansJP_900Black.ttf"), weight: "900" }),
  loadFont({ family: "Oswald", url: staticFile("fonts/Oswald_600SemiBold.ttf"), weight: "600" }),
  loadFont({ family: "Oswald", url: staticFile("fonts/Oswald_700Bold.ttf"), weight: "700" }),
]);
