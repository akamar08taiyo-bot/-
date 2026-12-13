import { Audio } from "@remotion/media";
import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { fontsReady } from "../fonts";
import { C } from "../theme";
import { direct } from "./direct";
import { Hud } from "./Hud";
import { Stage } from "./Stage";

export const Ep001Opening: React.FC<{ hud?: boolean; sound?: boolean }> = ({ hud = true, sound = true }) => {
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
        view={d.view}
        lid={d.lid}
        cutGlow={d.cutGlow}
        flood={d.flood}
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
