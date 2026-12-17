import {useRef, useState} from 'react';
import type {DeliveryPhoto, Sale} from '../types.ts';
import type {Update} from '../useStore.ts';
import {deliveryRange, photoName, validPhoto} from '../deliveryPhotos.ts';
import {isBlankItem} from '../sales.ts';
import {uid} from '../util.ts';
import {useToast} from './ui.tsx';

type Props = {sale: Sale; update: Update};

/** 端末の向きを反映して再描画し、位置情報を含む元ファイルは保持しない。 */
async function readPhoto(file: Blob, insurer: string, itemId: string, rotate = false): Promise<DeliveryPhoto> {
  if (file.type && !file.type.startsWith('image/')) throw new Error();
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = rotate ? h : w;
    canvas.height = rotate ? w : h;
    const ctx = canvas.getContext('2d');
    if (!ctx || !img.naturalWidth || !img.naturalHeight) throw new Error();
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (rotate) {
      ctx.translate(h, 0);
      ctx.rotate(Math.PI / 2);
    }
    ctx.drawImage(img, 0, 0, w, h);
    const photo = {id: uid('photo'), insurer, itemId, width: canvas.width, height: canvas.height, src: canvas.toDataURL('image/jpeg', 0.85)};
    canvas.width = canvas.height = 0;
    if (!validPhoto(photo)) throw new Error();
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function clipboardImages(): Promise<Blob[]> {
  const images: Blob[] = [];
  for (const item of await navigator.clipboard.read()) {
    const type = item.types.find((t) => t.startsWith('image/'));
    if (type) images.push(await item.getType(type));
  }
  return images;
}

const control = 'min-h-11 rounded-lg bg-white px-3 text-sm font-bold text-sky-900 ring-1 ring-sky-200 hover:bg-sky-50 disabled:opacity-40';

function Slot({sale, update, itemId, label}: Props & {itemId: string; label: string}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const replaceId = useRef('');
  const insurer = sale.insurer;
  const belongs = (p: DeliveryPhoto) => p.insurer === insurer && p.itemId === itemId;
  const pictures = (sale.deliveryPhotos ?? []).filter(belongs);
  const edit = (fn: (current: DeliveryPhoto[]) => DeliveryPhoto[]) => {
    update('sales', (list) => list.map((x) => {
      if (x.id !== sale.id || (itemId && !x.items.some((i) => i.id === itemId))) return x;
      const all = x.deliveryPhotos ?? [];
      return {...x, updatedAt: Date.now(), deliveryPhotos: [...all.filter((p) => !belongs(p)), ...fn(all.filter(belongs))]};
    }));
  };
  const add = async (source: Blob[] | Promise<Blob[]>, id = '', rotate = false) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      const files = await source;
      if (!files.length) throw new Error();
      const photos: DeliveryPhoto[] = [];
      for (const file of files) photos.push(await readPhoto(file, insurer, itemId, rotate));
      edit((prev) => id ? prev.map((p) => p.id === id ? {...photos[0], id} : p) : [...prev, ...photos]);
    } catch {
      toast('写真を読み込めませんでした。「写真を選ぶ」から画像を選び直してください。', 'error');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const choose = (id = '') => {
    if (!input.current) return;
    replaceId.current = id;
    input.current.multiple = !id;
    input.current.click();
  };
  const move = (id: string, by: number) => edit((prev) => {
    const n = prev.findIndex((p) => p.id === id);
    if (n >= 0 && prev[n + by]) [prev[n], prev[n + by]] = [prev[n + by], prev[n]];
    return prev;
  });
  return (
    <fieldset data-photo-slot aria-busy={busy} disabled={busy} tabIndex={0}
      className="min-w-0 scroll-mt-3 space-y-3 rounded-xl border border-dashed border-sky-300 bg-sky-50 p-3 focus-within:border-sky-600"
      onPaste={(e) => {
        const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/'));
        if (files.length) {
          e.preventDefault();
          void add(files);
        }
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void add(Array.from(e.dataTransfer.files));
      }}>
      <legend className="max-w-full break-all px-1 text-sm font-bold text-sky-950">{label}</legend>
      <input hidden ref={input} type="file" accept="image/*" aria-label={label + 'の画像ファイル'} onChange={(e) => {
        const files = Array.from(e.currentTarget.files ?? []);
        e.currentTarget.value = '';
        if (files.length) void add(files, replaceId.current);
      }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" data-add-photo className="min-h-11 rounded-lg bg-sky-700 px-3 text-sm font-bold text-white hover:bg-sky-800" onClick={() => choose()}>＋ 写真を選ぶ</button>
        <button type="button" className={control} onClick={() => void add(clipboardImages())}>貼り付け</button>
      </div>
      <p role="status" className="text-sm text-slate-600">{busy ? '写真を読み込み中…' : pictures.length ? pictures.length + '枚を用紙に配置' : 'ここに写真をドロップすることもできます。'}</p>
      {pictures.map((p, i) => (
        <div key={p.id} className="space-y-2 rounded-lg bg-white p-2">
          <img className="h-36 w-full rounded bg-slate-50 object-contain" src={p.src} alt={label + ' ' + (i + 1) + '枚目'} />
          {pictures.length > 1 && (
            <div className="flex items-center justify-between gap-2">
              <button type="button" className={control + ' min-w-11'} aria-label="前へ移動" disabled={!i} onClick={() => move(p.id, -1)}>←</button>
              <span className="text-sm text-slate-600">{i + 1} / {pictures.length} 枚</span>
              <button type="button" className={control + ' min-w-11'} aria-label="後ろへ移動" disabled={i === pictures.length - 1} onClick={() => move(p.id, 1)}>→</button>
            </div>
          )}
          <div className="grid grid-cols-3 gap-1 text-sm font-bold text-sky-900">
            <button type="button" className="min-h-11 rounded-lg bg-sky-50 hover:bg-sky-100" onClick={() => void add(fetch(p.src).then(async (r) => [await r.blob()]), p.id, true)}>右回転</button>
            <button type="button" className="min-h-11 rounded-lg bg-sky-50 hover:bg-sky-100" onClick={() => choose(p.id)}>差し替え</button>
            <button type="button" className="min-h-11 rounded-lg text-rose-700 hover:bg-rose-50" onClick={() => {
              if (confirm(label + 'の' + (i + 1) + '枚目を削除しますか？')) edit((prev) => prev.filter((x) => x.id !== p.id));
            }}>削除</button>
          </div>
        </div>
      ))}
    </fieldset>
  );
}

export function DeliveryPhotos({sale, update}: Props) {
  if (!deliveryRange(sale.insurer)) return null;
  const individual = sale.insurer === 'miyako';
  const items = sale.items.filter((i) => i.category || !isBlankItem(i)).slice(0, 4);
  return (
    <section aria-label="納品写真" data-delivery-photos className="mt-4 scroll-mt-2 space-y-3 rounded-xl border border-sky-200 bg-white p-3 sm:p-4">
      <h3 className="text-base font-bold text-sky-950">納品写真</h3>
      <p className="text-sm leading-relaxed text-slate-600">
        {individual ? items.length ? '商品ごとの写真用紙に貼り付けます。' : '商品を入力すると、商品の写真欄が表示されます。' : '写真は用紙の枠に合わせて並びます。'}
      </p>
      {individual ? items.map((i, n) => (
        <Slot key={i.id} sale={sale} update={update} itemId={i.id} label={`${n + 1}．${photoName(i) || i.category || '商品'}`} />
      )) : <Slot key={sale.insurer} sale={sale} update={update} itemId="" label="写真用紙" />}
    </section>
  );
}
