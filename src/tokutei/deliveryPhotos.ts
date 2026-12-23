import type {DeliveryPhoto, DeliveryStamp, Sale, SaleItem, StampColor} from './types.ts';
import type {Box} from './xlsxEdit.ts';

/** 写真用紙を持つ原本だけ。撮影日・署名欄、用紙の外枠を避ける。 */
export function deliveryRange(insurer: string): string | null {
  if (insurer === 'kanda' || insurer === 'yukuhashi') return 'A5:M5';
  if (insurer === 'miyako') return 'C9:AG35';
  if (insurer === 'kouiki') return 'A5:P40';
  return null;
}

export function validPhoto(p: unknown): p is DeliveryPhoto {
  if (!p || typeof p !== 'object') return false;
  const v = p as DeliveryPhoto;
  return typeof v.id === 'string' && !!v.id && typeof v.itemId === 'string' && !!deliveryRange(v.insurer) &&
    (v.insurer === 'miyako' ? !!v.itemId : !v.itemId) &&
    Number.isSafeInteger(v.width) && Number.isSafeInteger(v.height) && v.width > 0 && v.height > 0 &&
    typeof v.src === 'string' && v.src.startsWith('data:image/jpeg;base64,/9j/') && v.src.length < 4_000_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v.src);
}

/** 新しい明細では元の規格を使う。以前の明細や手入力では特定できる品番・寸法・色だけを末尾から外す。
 * 名前の途中の空白やシリーズ名、商品順、同名の商品は残す。見積・申請明細の文字は変えない。 */
export function photoName(i: Pick<SaleItem, 'name' | 'code' | 'variantLabel'>): string {
  let name = i.name.trim();
  const variant = i.variantLabel?.trim();
  if (variant && name.endsWith(' ' + variant)) name = name.slice(0, -variant.length).trim();
  const parts = name.split(/\s+/);
  const normalize = (s: string) => s.normalize('NFKC').toUpperCase().replace(/[‐‑－ー−]/g, '-');
  const code = normalize(i.code.trim());
  const cut = parts.findIndex((word, n) => {
    if (!n) return false;
    const w = normalize(word).replace(/^[(【]|[)】、,]$/g, '');
    return (!!code && w === code) || /^(?:品番|型番|規格|サイズ|カラー)[:：]/.test(w) ||
      /^(?:幅|横幅|高さ|長さ|奥行き?|厚さ|内寸|外寸|段差|全長|直径|W|H|D)?\d+(\.\d+)?(?:MM|CM|M$|[×X]\d)/.test(w) ||
      /^(?=[A-Z0-9-]*\d)[A-Z]{1,6}-\d{2,}[A-Z0-9-]*$/.test(w);
  });
  if (cut > 0) parts.splice(cut);
  while (parts.length > 1 && /^(?:[/／、]|ブラウン|ブルー|グリーン|ピンク|オレンジ|ホワイト|ブラック|レッド|ベージュ|グレー|イエロー|ネイビー|シルバー|白|黒|赤|青|緑|茶)(?:色)?$/.test(parts[parts.length - 1].normalize('NFKC'))) parts.pop();
  return parts.join(' ').trim();
}

/**
 * 写真用紙の納品名：納品写真の欄で直した名前（deliveryName）、なければ商品名から型番・寸法・色を外した名前（photoName）。
 * 見積書・申請書の商品名は変えない（ユーザーの指示「商品名もこちらで編集できるようにする」2026-12-18）
 */
export function deliveryLabel(i: Pick<SaleItem, 'name' | 'code' | 'variantLabel' | 'deliveryName'>): string {
  return i.deliveryName?.trim() || photoName(i);
}

export function pairedNames(names: string[]): string {
  const rows: string[] = [];
  const values = names.filter(Boolean);
  for (let n = 0; n < values.length; n += 2) rows.push(values.slice(n, n + 2).join('、'));
  return rows.join('\n');
}

/** 行優先。縦長の原本と横長の原本で、写真がいちばん大きく収まる列数を選ぶ。 */
export function photoLayout(frame: Box, photos: DeliveryPhoto[]): (Box & {photo: DeliveryPhoto})[] {
  const gap = Math.min(6, Math.min(frame.w, frame.h) / (photos.length + 2));
  let best: (Box & {photo: DeliveryPhoto})[] = [];
  let area = 0;
  for (let cols = 1; cols <= photos.length; cols++) {
    const rows = Math.ceil(photos.length / cols);
    const cw = (frame.w - gap) / cols;
    const ch = (frame.h - gap) / rows;
    const boxes = photos.map((photo, n) => {
      const scale = Math.min((cw - gap) / photo.width, (ch - gap) / photo.height);
      const w = photo.width * scale;
      const h = photo.height * scale;
      const row = Math.floor(n / cols);
      const count = Math.min(cols, photos.length - row * cols);
      const x = frame.x + gap / 2 + (n % cols + (cols - count) / 2) * cw + (cw - w) / 2;
      const y = frame.y + gap / 2 + row * ch + (ch - h) / 2;
      return {x, y, w, h, photo};
    });
    const score = boxes.reduce((sum, b) => sum + b.w * b.h, 0);
    if (score > area) {
      area = score;
      best = boxes;
    }
  }
  return best;
}

// ---------------- 写真の右下の日付（住宅改修の写真と同じ。photoMarks.ts の stamp）
// ユーザーの指示「住宅改修同様に日付の変更もできるようにする。住宅改修の写真貼り付けと同じような形でも大丈夫です」2026-12-18。
// 日付は写真に焼き込まず、写真ごとに日付と色を持つ。描くとき（画面・プレビュー・印刷は stampBox、Excel は xlsxEdit.ts の drawDeliveryPhotos）に
// 写真の右下へ置く。Excel でもテキストボックスなので、あとで直せる。大きさ・余白・色は住宅改修と同じ数

/** 日付の色（赤はいつもの日付入りカメラの橙がかった赤） */
export const STAMP_HEX: Record<StampColor, string> = {red: 'FF2A1A', white: 'FFFFFF'};
/** 1pt は 4/3 画素 */
export const PT_PX = 4 / 3;
/** テキストボックスの内側の余白（画素。Excel の既定の 0.25cm・0.13cm） */
export const STAMP_INSET = {x: 9.6, y: 4.8};
/** 行の高さ（字の大きさの何倍か） */
export const STAMP_LINE_K = 1.2;

/** 日付の文字（「2026年12月18日」） */
export function stampLabel(iso: string): string {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(iso);
  if (!m) return '';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? `${+m[1]}年${+m[2]}月${+m[3]}日` : '';
}
/** 今日（端末の日付）の「2026-12-18」 */
export function todayStamp(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** 保存してある日付が使えるか（ない日・色の誤りは日付なしにする） */
export function validStamp(s: unknown): s is DeliveryStamp {
  if (!s || typeof s !== 'object') return false;
  const v = s as DeliveryStamp;
  return typeof v.date === 'string' && !!stampLabel(v.date) && (v.color === 'red' || v.color === 'white');
}
/** 読み込んだ写真の日付を整える（使えない日付は外す。写真は残す） */
export function cleanPhoto(p: DeliveryPhoto): DeliveryPhoto {
  const {stamp, taken, ...rest} = p;
  return {...rest, ...(validStamp(stamp) ? {stamp: {date: stamp.date, color: stamp.color}} : {}), ...(typeof taken === 'string' && stampLabel(taken) ? {taken} : {})};
}

// ---------------- 写真用紙の撮影日（苅田町・行橋市の完了写真の B4。みやこ町・広域連合の用紙には撮影日の欄がない）
// ユーザーの指示「特定福祉用具の撮影日は、写真の日付と同じにする。変更もできるようにする」2026-12-23

/** 写真用紙に撮影日の欄がある保険者 */
export const hasPhotoDay = (insurer: string): boolean => insurer === 'kanda' || insurer === 'yukuhashi';
/** 写真の日付：右下に重ねた日付、なければ撮影日時・写っている日付（分からなければ空） */
export const photoDate = (p: Pick<DeliveryPhoto, 'stamp' | 'taken'>): string => p.stamp?.date || p.taken || '';
/** 写真用紙の撮影日：日付の分かる最初の写真の日付。写真の日付がなければ手で入れた日。手で空にしたとき（''）は書かない */
export function photoDayOf(sale: Pick<Sale, 'insurer' | 'deliveryPhotos' | 'photoDay'>): string {
  if (!hasPhotoDay(sale.insurer) || sale.photoDay === '') return '';
  const dates = (sale.deliveryPhotos ?? []).filter((p) => p.insurer === sale.insurer).map(photoDate);
  return dates.find(Boolean) || sale.photoDay || '';
}
/**
 * 撮影日を直す：写真の日付も同じ日にそろえる（住宅改修の写真の欄の撮影日と同じ。写真に写り込んでいる日付は変わらない）。
 * 空にしたら撮影日だけを書かない（写真の日付はそのまま。写真がなければ、次に入れる写真の日付に任せる）
 */
export function withPhotoDay(sale: Sale, day: string): Sale {
  const {photoDay: _old, ...rest} = sale;
  const mine = (p: DeliveryPhoto) => p.insurer === sale.insurer;
  if (!day) return (sale.deliveryPhotos ?? []).some(mine) ? {...rest, photoDay: ''} : rest;
  const photos = sale.deliveryPhotos?.map((p) => (!mine(p) ? p : p.stamp ? {...p, stamp: {...p.stamp, date: day}} : {...p, taken: day}));
  return {...rest, photoDay: day, ...(photos ? {deliveryPhotos: photos} : {})};
}

/** 字の幅（字の大きさの何倍か。太字のゴシック：数字は 0.62、ほかの英数字は 0.6、年・月・日は 1） */
const stampTextEm = (t: string) => [...t].reduce((n, ch) => n + (/[0-9]/.test(ch) ? 0.62 : ch.charCodeAt(0) < 0x80 ? 0.6 : 1), 0);

/**
 * 日付のテキストボックスの置き場所（写真の四角 box と同じ単位＝シートの画素）と字の大きさ（pt）：字の高さは短い辺の 5%（6〜16pt）、
 * 右と下に短い辺の 2.5% の余白。テキストボックスは字の幅より少し広く（端末で字の幅が違っても折り返さない）、字は右にそろえる
 */
export function stampBox(box: Box, text: string): Box & {size: number} {
  const short = Math.min(box.w, box.h);
  const size = Math.round(Math.min(16, Math.max(6, (short * 0.05) / PT_PX)) * 2) / 2;
  const em = size * PT_PX;
  const w = Math.min(box.w, stampTextEm(text) * em * 1.15 + STAMP_INSET.x * 2);
  const h = Math.min(box.h, em * STAMP_LINE_K + STAMP_INSET.y * 2);
  const gap = short * 0.025;
  const right = Math.max(w, box.w - Math.max(0, gap - STAMP_INSET.x));
  const bottom = Math.max(h, box.h - Math.max(0, gap - STAMP_INSET.y));
  return {x: box.x + right - w, y: box.y + bottom - h, w, h, size};
}

// ---------------- 写真の撮影日（Exif。住宅改修の photos.ts の photoTakenDate と同じ）

/**
 * 写真の撮影日（'YYYY-MM-DD'）：スマホ・デジカメの写真（JPEG）に入っている撮影日時（Exif の DateTimeOriginal。なければ DateTimeDigitized・DateTime）。
 * 入っていなければ ''。縮めた JPEG には残らない（位置情報も含めて捨てる）ので、元のファイルから読む
 */
export async function photoTakenDate(file: Blob): Promise<string> {
  try {
    return exifDate(new DataView(await file.slice(0, 256 * 1024).arrayBuffer()));
  } catch {
    return '';
  }
}

/** JPEG の先頭（Exif の入った APP1 は画像のデータより前）から撮影日を読む */
export function exifDate(v: DataView): string {
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return '';
  let off = 2;
  while (off + 4 <= v.byteLength) {
    const marker = v.getUint16(off);
    if (marker >> 8 !== 0xff || marker === 0xffda || marker === 0xffd9) return '';
    const len = v.getUint16(off + 2);
    if (marker === 0xffe1 && off + 10 <= v.byteLength && v.getUint32(off + 4) === 0x45786966 && v.getUint16(off + 8) === 0) {
      return tiffDate(v, off + 10, Math.min(v.byteLength, off + 2 + len)); // 「Exif\0\0」のうしろ
    }
    off += 2 + len;
  }
  return '';
}

function tiffDate(v: DataView, start: number, end: number): string {
  if (start + 8 > end) return '';
  const little = v.getUint16(start) === 0x4949; // II＝リトルエンディアン、MM＝ビッグエンディアン
  const u16 = (o: number) => v.getUint16(start + o, little);
  const u32 = (o: number) => v.getUint32(start + o, little);
  if (u16(2) !== 42) return '';
  // IFD の日時（文字 19けた「2026:10:21 09:30:00」）と、Exif の IFD の場所
  const read = (ifd: number) => {
    const dates = new Map<number, string>();
    let sub = 0;
    if (ifd <= 0 || start + ifd + 2 > end) return {dates, sub};
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (start + e + 12 > end) break;
      const tag = u16(e);
      if (tag === 0x8769) sub = u32(e + 8);
      else if ((tag === 0x9003 || tag === 0x9004 || tag === 0x0132) && u16(e + 2) === 2 && u32(e + 4) >= 19) {
        const at = start + u32(e + 8);
        if (at + 19 <= end) dates.set(tag, String.fromCharCode(...Array.from({length: 19}, (_, k) => v.getUint8(at + k))));
      }
    }
    return {dates, sub};
  };
  const top = read(u32(4));
  const exif = read(top.sub).dates;
  const raw = exif.get(0x9003) ?? exif.get(0x9004) ?? top.dates.get(0x0132) ?? '';
  const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(raw);
  if (!m || m[1] === '0000' || m[2] === '00' || m[3] === '00') return '';
  return `${m[1]}-${m[2]}-${m[3]}`;
}

// ---------------- この端末で選んだ「日付 あり／なし」と色（住宅改修と同じく、初めは あり・白）

const STAMP_ON_KEY = 'taiyo-tokutei-photo-stamp-on';
const STAMP_COLOR_KEY = 'taiyo-tokutei-photo-stamp-color';
export function stampOn(): boolean {
  try {
    return localStorage.getItem(STAMP_ON_KEY) !== 'off';
  } catch {
    return true;
  }
}
export function setStampOn(on: boolean): void {
  try {
    localStorage.setItem(STAMP_ON_KEY, on ? 'on' : 'off');
  } catch {
    /* 覚えられなくても、その場の選び方は使う */
  }
}
export function stampColor(): StampColor {
  try {
    return localStorage.getItem(STAMP_COLOR_KEY) === 'red' ? 'red' : 'white';
  } catch {
    return 'white';
  }
}
export function setStampColor(c: StampColor): void {
  try {
    localStorage.setItem(STAMP_COLOR_KEY, c);
  } catch {
    /* 覚えられなくても、その場の色は使う */
  }
}
