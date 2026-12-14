import { Composition } from "remotion";
import { FPS, H, W } from "./lib/brand";
import { Banner, BANNER } from "./kit/Banner";
import { Short01, timeline as short01 } from "./shorts/short01/Short01";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Short01"
        component={Short01}
        durationInFrames={short01.durationInFrames}
        fps={FPS}
        width={W}
        height={H}
      />
      {/* チャンネルのバナー（静止画）。BannerGuides は切り抜き範囲の確認用 */}
      <Composition
        id="Banner"
        component={Banner}
        durationInFrames={1}
        fps={FPS}
        width={BANNER.w}
        height={BANNER.h}
        defaultProps={{ guides: false }}
      />
      <Composition
        id="BannerGuides"
        component={Banner}
        durationInFrames={1}
        fps={FPS}
        width={BANNER.w}
        height={BANNER.h}
        defaultProps={{ guides: true }}
      />
    </>
  );
};
