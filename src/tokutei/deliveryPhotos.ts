import type {DeliveryPhoto, SaleItem} from './types.ts';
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
