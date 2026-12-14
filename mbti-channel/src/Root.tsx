import { Composition } from "remotion";
import { FPS, H, W } from "./lib/brand";
import { Banner, BANNER } from "./kit/Banner";
import { Ep01, Ep01Thumb, TIMELINES as ep01 } from "./episodes/ep01/Ep01";
import { Ep02, Ep02Thumb, TIMELINES as ep02 } from "./episodes/ep02/Ep02";
import { Ep03, Ep03Thumb, TIMELINES as ep03 } from "./episodes/ep03/Ep03";
import { Ep04, Ep04Thumb, TIMELINES as ep04 } from "./episodes/ep04/Ep04";
import { Ep04b, Ep04bThumb, TIMELINES as ep04b } from "./episodes/ep04b/Ep04b";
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
      {/* 第1話: 横長の本編（Ep01Wide）と、チームごとの縦の切り抜き（Ep01Short1〜4） */}
      {Object.entries(ep01).map(([name, tl]) => (
        <Composition
          key={name}
          id={`Ep01${name[0].toUpperCase()}${name.slice(1)}`}
          component={Ep01}
          durationInFrames={tl.durationInFrames}
          fps={tl.fps}
          width={tl.width}
          height={tl.height}
          defaultProps={{ program: name }}
        />
      ))}
      <Composition id="Ep01Thumb" component={Ep01Thumb} durationInFrames={1} fps={FPS} width={1920} height={1080} />
      {/* 第2話: 察してほしい度ランキング（Ep02Wide）と、縦の切り抜き（Ep02Short1〜3） */}
      {Object.entries(ep02).map(([name, tl]) => (
        <Composition
          key={name}
          id={`Ep02${name[0].toUpperCase()}${name.slice(1)}`}
          component={Ep02}
          durationInFrames={tl.durationInFrames}
          fps={tl.fps}
          width={tl.width}
          height={tl.height}
          defaultProps={{ program: name }}
        />
      ))}
      <Composition id="Ep02Thumb" component={Ep02Thumb} durationInFrames={1} fps={FPS} width={1920} height={1080} />
      {/* 第3話: 第2話の物語版（Ep03Wide）と、縦の切り抜き（Ep03Short1〜3） */}
      {Object.entries(ep03).map(([name, tl]) => (
        <Composition
          key={name}
          id={`Ep03${name[0].toUpperCase()}${name.slice(1)}`}
          component={Ep03}
          durationInFrames={tl.durationInFrames}
          fps={tl.fps}
          width={tl.width}
          height={tl.height}
          defaultProps={{ program: name }}
        />
      ))}
      <Composition id="Ep03Thumb" component={Ep03Thumb} durationInFrames={1} fps={FPS} width={1920} height={1080} />
      {/* 第4話: 「なんでもいい」言っちゃう度（物語＋ランキング。Ep04Wide と縦の切り抜き Ep04Short1〜3） */}
      {Object.entries(ep04).map(([name, tl]) => (
        <Composition
          key={name}
          id={`Ep04${name[0].toUpperCase()}${name.slice(1)}`}
          component={Ep04}
          durationInFrames={tl.durationInFrames}
          fps={tl.fps}
          width={tl.width}
          height={tl.height}
          defaultProps={{ program: name }}
        />
      ))}
      <Composition id="Ep04Thumb" component={Ep04Thumb} durationInFrames={1} fps={FPS} width={1920} height={1080} />
      {/* 第4話（作り直し）: 友達とごはん、注文が決まらないタイプTOP5＋心の声（Ep04bWide と縦の切り抜き Ep04bShort1・2）。動きは控えめ */}
      {Object.entries(ep04b).map(([name, tl]) => (
        <Composition
          key={name}
          id={`Ep04b${name[0].toUpperCase()}${name.slice(1)}`}
          component={Ep04b}
          durationInFrames={tl.durationInFrames}
          fps={tl.fps}
          width={tl.width}
          height={tl.height}
          defaultProps={{ program: name }}
        />
      ))}
      <Composition id="Ep04bThumb" component={Ep04bThumb} durationInFrames={1} fps={FPS} width={1920} height={1080} />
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
