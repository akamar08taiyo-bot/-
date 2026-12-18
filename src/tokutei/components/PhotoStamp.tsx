// 納品写真の右下の日付を描く（住宅改修の写真の日付と同じ見た目。数は deliveryPhotos.ts の stampBox・STAMP_HEX）。
// StampText：申請書のプレビュー・印刷（シートの画素で置く。Excel の日付のテキストボックスと同じ位置・大きさ）。
// StampOverlay：納品写真の欄の小さな写真（写真の縦横に合わせた SVG を重ね、写真が縮んでも同じ割合で右下に出す）
import type {CSSProperties} from 'react';
import {PT_PX, STAMP_HEX, STAMP_INSET, STAMP_LINE_K, stampBox, stampLabel, validStamp} from '../deliveryPhotos.ts';
import {familyOf} from '../shinseiPreview.ts';
import type {DeliveryPhoto} from '../types.ts';
import type {Box} from '../xlsxEdit.ts';

/** 日付の字体（Excel のテキストボックスと同じく、原本のテーマの本文の字体＝ゴシック） */
const FONT = familyOf('');

/** プレビュー・印刷の日付（box＝写真の四角。シートの画素） */
export function StampText({box, photo}: {box: Box; photo: DeliveryPhoto}) {
  if (!validStamp(photo.stamp)) return null;
  const text = stampLabel(photo.stamp.date);
  const b = stampBox(box, text);
  const white = photo.stamp.color === 'white';
  const style: CSSProperties = {
    left: b.x,
    top: b.y,
    width: b.w,
    height: b.h,
    padding: `${STAMP_INSET.y}px ${STAMP_INSET.x}px`,
    fontFamily: FONT,
    fontSize: b.size * PT_PX,
    lineHeight: STAMP_LINE_K,
    fontWeight: 700,
    color: `#${STAMP_HEX[photo.stamp.color]}`,
    // 白い字は明るい所でも読めるように、まわりにうすい影（Excel は字の灰色のふち）
    ...(white ? {textShadow: '0 0 1.5px rgba(0,0,0,0.85), 0 0 0.5px rgba(0,0,0,0.9)'} : {}),
  };
  return (
    <div data-photo-stamp={photo.stamp.date} aria-hidden className="pointer-events-none absolute box-border whitespace-nowrap text-right" style={style}>
      {text}
    </div>
  );
}

/** 欄の小さな写真の日付（object-contain の写真と同じ箱に重ねる。SVG も縦横の比を保って同じように縮むので、写真の右下にそろう） */
export function StampOverlay({photo}: {photo: DeliveryPhoto}) {
  if (!validStamp(photo.stamp)) return null;
  const {width: w, height: h} = photo;
  const short = Math.min(w, h);
  const size = short * 0.05;
  const gap = short * 0.025;
  const white = photo.stamp.color === 'white';
  return (
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" className="pointer-events-none absolute inset-0 h-full w-full">
      <text
        x={w - gap}
        y={h - gap - size * 0.12}
        textAnchor="end"
        fontSize={size}
        fontWeight={700}
        fontFamily={FONT}
        fill={`#${STAMP_HEX[photo.stamp.color]}`}
        stroke={white ? '#404040' : 'none'}
        strokeWidth={white ? size * 0.08 : 0}
        paintOrder="stroke"
      >
        {stampLabel(photo.stamp.date)}
      </text>
    </svg>
  );
}
