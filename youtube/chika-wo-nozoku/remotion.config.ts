/**
 * Remotion の設定。
 * Node.js API から描画する場合はこのファイルは使われない点に注意。
 */
import { Config } from "@remotion/cli/config";
import fs from "node:fs";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);

// GPU のない Linux（クラウド環境など）では、ソフトウェア描画（SwiftShader）で 3D を描く。
// 手元の Mac / Windows では既定の描画方式のままでよい。REMOTION_GL で上書きできる。
const gl = process.env.REMOTION_GL ?? (process.platform === "linux" ? "swangle" : null);
if (gl) {
  Config.setChromiumOpenGlRenderer(gl as "swangle" | "angle" | "egl" | "swiftshader" | "vulkan" | "angle-egl");
}

// すでに入っているブラウザがあればそれを使う（無ければ Remotion が自分で用意する）。
const preinstalled = "/opt/pw-browsers/chromium_headless_shell";
const browser = process.env.REMOTION_BROWSER ?? (fs.existsSync(preinstalled) ? preinstalled : null);
if (browser) {
  Config.setBrowserExecutable(browser);
}
