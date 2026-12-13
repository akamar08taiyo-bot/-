# 共通コード（実際の動画で使っているもの）

- `remotion.config.ts` `scripts/` `src/lib` `src/hud` `src/world` `src/theme.ts` `src/fonts.ts` は、そのまま新しいプロジェクトに置いて使える。
  - `src/hud/Brand.tsx` のチャンネル名と `src/hud/Mole.tsx`（案内役の絵）は、チャンネルに合わせて差し替える。
  - `scripts/make_audio.py` と `scripts/export-timeline.ts` は第1話用に書かれている（曲の構成・効果音の種類・水の音）。
    型はそのまま使えるが、話数ごとの部分（カットの名前、連続音のもとになる値）は書きかえる。
- `examples/` は見本。話ごとの模型（World など）に依存するので、そのままでは動かない。
  - `Episode.tsx` … 動画本体（時刻 → 指示書 → 舞台と図）
  - `Stage.tsx` … 3D の舞台（カメラ・光・霧）
  - `timeline.ts` … 声の長さから時刻表を作る
  - `direct.ts` `types.ts` … 指示書の型と、冒頭の演出
  - `ch1.ts` `ch1.hud.tsx` `ctx.ts` … 章ごとの演出と図の書き方
  - `sfx.ts` … 効果音の指定
  - `lines.sample.json` … 台本の書き方
