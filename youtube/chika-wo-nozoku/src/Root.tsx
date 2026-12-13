import { Composition, Still } from "remotion";
import { FPS, TOTAL_FRAMES } from "./ep001/direct";
import { Ep001Opening } from "./ep001/Opening";
import { Ep001Thumb } from "./ep001/Thumb";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Ep001Opening" component={Ep001Opening} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1920} height={1080} />
      <Still id="Ep001Thumb" component={Ep001Thumb} width={1280} height={720} />
    </>
  );
};
