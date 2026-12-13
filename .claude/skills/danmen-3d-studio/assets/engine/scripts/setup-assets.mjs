// フォントなど、npm で入れた素材を public/ にコピーする（npm install の後に自動で実行される）。
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fonts = [
  ["@expo-google-fonts/noto-sans-jp/700Bold/NotoSansJP_700Bold.ttf", "NotoSansJP_700Bold.ttf"],
  ["@expo-google-fonts/noto-sans-jp/900Black/NotoSansJP_900Black.ttf", "NotoSansJP_900Black.ttf"],
  ["@expo-google-fonts/oswald/600SemiBold/Oswald_600SemiBold.ttf", "Oswald_600SemiBold.ttf"],
  ["@expo-google-fonts/oswald/700Bold/Oswald_700Bold.ttf", "Oswald_700Bold.ttf"],
];

const outDir = join(root, "public", "fonts");
mkdirSync(outDir, { recursive: true });
for (const [from, to] of fonts) {
  const src = join(root, "node_modules", from);
  if (!existsSync(src)) {
    console.warn(`[setup-assets] 見つかりません: ${from}`);
    continue;
  }
  copyFileSync(src, join(outDir, to));
}
console.log(`[setup-assets] フォントを ${outDir} にコピーしました`);
