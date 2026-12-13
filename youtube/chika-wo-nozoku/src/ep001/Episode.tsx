import { Audio } from "@remotion/media";
import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { fontsReady } from "../fonts";
import { C } from "../theme";
import { direct } from "./direct";
import { Hud } from "./Hud";
import { Stage } from "./Stage";

/** 第1話の動画（全編）。どのコマも「いま何秒か」だけから決まる。 */
export const Ep001: React.FC<{ hud?: boolean; sound?: boolean }> = ({ hud = true, sound = true }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const time = frame / fps;
  const d = direct(time);

  const [handle] = useState(() => delayRender("fonts"));
  useEffect(() => {
    fontsReady.then(() => continueRender(handle)).catch(() => continueRender(handle));
  }, [handle]);

  return (
    <AbsoluteFill style={{ backgroundColor: C.dark }}>
      <Stage
        width={width}
        height={height}
        pose={d.pose}
        scene={d.scene}
        view={d.view}
        lid={d.lid}
        cutGlow={d.cutGlow}
        water={d.water}
        fx={d.fx}
        time={time}
        fog={d.fog}
        hemi={d.hemi}
        sun={d.sun}
        hall={d.hall}
        exposure={d.exposure}
      />
      {hud ? <Hud d={d} time={time} /> : null}
      {sound ? <Audio src={staticFile("ep001/mix.wav")} /> : null}
    </AbsoluteFill>
  );
};
