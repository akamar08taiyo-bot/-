/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import { Config } from "@remotion/cli/config";
import { existsSync } from "node:fs";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);

// クラウド環境では用意済みのブラウザを使う（PCでは Remotion が自分で用意する）
const cloudBrowser = "/opt/pw-browsers/chromium_headless_shell";
const browser = process.env.BROWSER_EXECUTABLE ?? (existsSync(cloudBrowser) ? cloudBrowser : null);
if (browser) {
  Config.setBrowserExecutable(browser);
}
