import { Composition, Still } from "remotion";
import { FPS, TOTAL_FRAMES } from "./ep001/direct";
import { Ep001 } from "./ep001/Episode";
import { Ep001Thumb } from "./ep001/Thumb";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Ep001" component={Ep001} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1920} height={1080} />
      <Still id="Ep001Thumb" component={Ep001Thumb} width={1280} height={720} />
    </>
  );
};
