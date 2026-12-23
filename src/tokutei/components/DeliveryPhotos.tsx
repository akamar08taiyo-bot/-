import {useEffect, useRef, useState} from 'react';
import type {FocusEvent, ReactNode} from 'react';
import type {DeliveryPhoto, DeliveryStamp, Sale, SaleItem, StampColor} from '../types.ts';
import type {Update} from '../useStore.ts';
import {deliveryLabel, deliveryRange, hasPhotoDay, photoDate, photoDayOf, photoName, photoTakenDate, setStampColor, setStampOn, STAMP_HEX, stampColor, stampOn, todayStamp, validPhoto, withPhotoDay} from '../deliveryPhotos.ts';
import {isBlankItem} from '../sales.ts';
import {readStampDate} from '../stampDate.ts';
import {uid} from '../util.ts';
import {StampOverlay} from './PhotoStamp.tsx';
import {useToast} from './ui.tsx';

type Props = {
  sale: Sale;
  update: Update;
  changeItem: (id: string, patch: Partial<SaleItem>) => void;
  onFocusField?: (e: FocusEvent<HTMLElement>) => void;
  /** 画面のどこにドロップしても写真に入れる（写真だけの画面＝住宅改修の「📷 特定福祉用具写真」のタブ。写真用紙のプレビューに落としても入る） */
  dropAnywhere?: boolean;
};

/** 画像のファイルか（スマホ・ほかのアプリからは種類が空で来ることがあるので、名前の拡張子でも見る） */
const isImage = (f: Blob) => f.type.startsWith('image/') || (!f.type && f instanceof File && /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(f.name));

/** 端末の向きを反映して再描画し、位置情報を含む元ファイルは保持しない。 */
async function readPhoto(file: Blob, insurer: string, itemId: string, rotate = false): Promise<DeliveryPhoto> {
  if (!isImage(file)) throw new Error();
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

/** 「貼り付け」のボタン：コピーした写真をすべて（ブラウザが写真として渡すものだけ。ファイルのコピーは Ctrl+V で受ける） */
async function clipboardImages(): Promise<Blob[]> {
  const images: Blob[] = [];
  for (const item of await navigator.clipboard.read()) {
    const type = item.types.find((t) => t.startsWith('image/'));
    if (type) images.push(await item.getType(type));
  }
  return images;
}

/** Ctrl+V・ドロップで来た画像（エクスプローラーなどで何枚かコピーしたファイルも、全部） */
function transferImages(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files);
  const list = files.length ? files : Array.from(data.items).filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter((f): f is File => !!f);
  return list.filter(isImage);
}

/** 新しく入れる写真の日付：写真の撮影日（Exif）、なければ手で決めた撮影日、なければ納品日（今日より先なら使わない）、なければ今日 */
function startDate(sale: Sale, taken = ''): string {
  const today = todayStamp();
  return taken || (sale.photoDay ? photoDayOf(sale) : '') || (sale.deliveryDate && sale.deliveryDate <= today ? sale.deliveryDate : '') || today;
}

const control = 'min-h-11 rounded-lg bg-white px-3 text-sm font-bold text-sky-900 ring-1 ring-sky-200 hover:bg-sky-50 disabled:opacity-40';
const toggle = (on: boolean) => `flex min-h-11 items-center gap-1 rounded-md border px-2.5 text-sm ${on ? 'border-sky-600 bg-sky-50 text-sky-900 ring-2 ring-sky-200' : 'border-slate-300 bg-white text-slate-700'}`;

type Slots = Map<string, (files: Blob[]) => void>;

/** 写真用紙に書く納品名（手で直せる。空にする・自動の名前に戻すと自動に戻る） */
function NameInput({item, label, name, changeItem}: {item: SaleItem; label: string; name: string; changeItem: Props['changeItem']}) {
  const auto = photoName(item);
  return (
    <label data-item={item.id} className="flex min-w-0 items-center gap-2 text-sm text-slate-700">
      {label && <span className="shrink-0">{label}</span>}
      <input
        value={item.deliveryName ?? auto}
        placeholder={auto || '商品名'}
        aria-label={name}
        onChange={(e) => changeItem(item.id, {deliveryName: e.target.value})}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (!v || v === auto) {
            if (item.deliveryName !== undefined) changeItem(item.id, {deliveryName: undefined});
          } else if (v !== e.target.value) changeItem(item.id, {deliveryName: v});
        }}
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-base text-slate-900"
      />
    </label>
  );
}

/**
 * 写真ごとの右下の日付（住宅改修の写真の欄の「📅 日付」と同じ）：押すと入る・もう一度押すと外す。入っている間は日付の欄と色（赤・白）
 */
function StampRow({label, stamp, onChange, start, color}: {label: string; stamp: DeliveryStamp | undefined; onChange: (s: DeliveryStamp | undefined) => void; start: () => string; color: StampColor}) {
  const c = stamp?.color ?? color;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      <button
        type="button"
        aria-pressed={!!stamp}
        aria-label={`${label}に日付を入れる`}
        title={stamp ? '写真の右下の日付を外す' : '写真の右下に日付を入れる'}
        onClick={() => onChange(stamp ? undefined : {date: start(), color})}
        className={`flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-md border px-2 text-sm ${stamp ? 'border-sky-600 bg-sky-50 text-sky-900 ring-1 ring-sky-200' : 'border-slate-300 bg-white text-slate-600'}`}
      >
        📅 日付
      </button>
      {stamp && (
        <>
          <input
            type="date"
            value={stamp.date}
            onChange={(e) => e.target.value && onChange({...stamp, date: e.target.value})}
            className="min-h-11 min-w-0 flex-1 rounded border border-slate-300 bg-white px-1 text-base text-slate-800"
            aria-label={`${label}の日付`}
          />
          <button
            type="button"
            aria-label={`${label}の日付の色（今は${c === 'red' ? '赤' : '白'}）`}
            title="日付の色を替える（赤・白）"
            onClick={() => onChange({...stamp, color: c === 'red' ? 'white' : 'red'})}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-slate-500"
          >
            <span className="inline-block h-4 w-4 rounded-full ring-1 ring-slate-300" style={{background: `#${STAMP_HEX[c]}`}} />
          </button>
        </>
      )}
    </div>
  );
}

function Slot({sale, update, itemId, label, slots, used, stamping, color, children}: Pick<Props, 'sale' | 'update'> & {
  itemId: string;
  label: string;
  slots: Slots;
  used: (itemId: string) => void;
  stamping: boolean;
  color: StampColor;
  children?: ReactNode;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const box = useRef<HTMLFieldSetElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const replaceId = useRef('');
  const insurer = sale.insurer;
  const belongs = (p: DeliveryPhoto) => p.insurer === insurer && p.itemId === itemId;
  const pictures = (sale.deliveryPhotos ?? []).filter(belongs);
  const edit = (fn: (current: DeliveryPhoto[]) => DeliveryPhoto[]) => {
    update('sales', (list) => list.map((x) => {
      if (x.id !== sale.id || (itemId && !x.items.some((i) => i.id === itemId))) return x;
      const all = x.deliveryPhotos ?? [];
      const mine = fn(all.filter(belongs));
      // 撮影日を空にしてあっても、写真を全部消したら、次に入れる写真の日付に戻す
      const {photoDay, ...rest} = x;
      return {...rest, ...(photoDay || (photoDay === '' && mine.length) ? {photoDay} : {}), updatedAt: Date.now(), deliveryPhotos: [...all.filter((p) => !belongs(p)), ...mine]};
    }));
  };
  /** 写真の日付を直す・外す。外しても、写真用紙の撮影日のために日付は覚えておく（taken） */
  const setStamp = (id: string, stamp: DeliveryStamp | undefined, day?: (p: DeliveryPhoto) => string) =>
    edit((prev) => prev.map((p) => {
      if (p.id !== id) return p;
      const {stamp: _old, taken: _taken, ...rest} = p;
      const taken = day ? day(p) : photoDate(p);
      return stamp ? {...rest, stamp} : {...rest, ...(taken ? {taken} : {})};
    }));
  /**
   * 写真を入れる（何枚でも。1つずつ順に読み、読んでいる間に貼った写真も待って続けて入れる）。replace＝差し替え・回す写真。
   * 日付（上の「日付 あり」のとき）は写真の撮影日、なければ納品日か今日。撮影日のない写真は、写っている日付を読み、写っていれば重ねた日付は外す（住宅改修と同じ）
   */
  const add = (source: Blob[] | Promise<Blob[]>, {replace, rotate = false, empty = '写真を読み込めませんでした'}: {replace?: DeliveryPhoto; rotate?: boolean; empty?: string} = {}) => {
    setBusy((n) => n + 1);
    const on = stamping;
    const job = queue.current.then(async () => {
      let files: Blob[] = [];
      try {
        files = (await source).filter(isImage);
      } catch {
        /* 下で知らせる */
      }
      if (!files.length) {
        toast(empty, 'error');
        box.current?.focus({preventScroll: true});
        return;
      }
      const photos: DeliveryPhoto[] = [];
      const unread: {file: Blob; id: string; first: string}[] = [];
      let failed = 0;
      for (const file of replace ? files.slice(0, 1) : files) {
        try {
          const [taken, photo] = await Promise.all([rotate ? Promise.resolve('') : photoTakenDate(file), readPhoto(file, insurer, itemId, rotate)]);
          // 回した写真は日付をそのまま。差し替え・新しい写真は「日付 あり」なら初めの日付を入れる
          const stamp = rotate ? replace?.stamp : on ? {date: startDate(sale, taken), color} : undefined;
          const day = rotate ? replace?.taken : taken;
          const next: DeliveryPhoto = {...photo, ...(replace ? {id: replace.id} : {}), ...(stamp ? {stamp} : day ? {taken: day} : {})};
          photos.push(next);
          // 日付を重ねないときも、撮影日の欄がある用紙なら写っている日付を読む
          if (!rotate && !taken && (stamp || hasPhotoDay(insurer))) unread.push({file, id: next.id, first: photoDate(next)});
        } catch {
          failed++;
        }
      }
      if (photos.length) edit((prev) => (replace ? prev.map((p) => (p.id === replace.id ? photos[0] : p)) : [...prev, ...photos]));
      if (failed) toast(photos.length ? `${failed}枚は読み込めませんでした` : '写真を読み込めませんでした', 'error');
      // 撮影日のない写真：写っている日付を読む（少しかかるので写真を入れてから。読めたら重ねた日付は外す）。
      // 読んでいる間に手で日付を直したら、手で入れた日を残す
      for (const {file, id, first} of unread) {
        void readStampDate(file).then((day) => {
          if (day) setStamp(id, undefined, (p) => (photoDate(p) === first ? day : photoDate(p)));
        });
      }
    });
    queue.current = job.catch(() => undefined).finally(() => setBusy((n) => n - 1));
  };
  slots.set(itemId, (files) => add(files));
  useEffect(() => () => void slots.delete(itemId), [slots, itemId]);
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
    <fieldset ref={box} data-photo-slot={itemId} aria-busy={busy > 0} tabIndex={0}
      className="min-w-0 scroll-mt-3 space-y-3 rounded-xl border border-dashed border-sky-300 bg-sky-50 p-3 focus-within:border-sky-600"
      onFocus={() => used(itemId)}
      onPointerDown={() => used(itemId)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        used(itemId);
        add(transferImages(e.dataTransfer), {empty: '写真の画像をドロップしてください'});
      }}>
      <legend className="max-w-full break-all px-1 text-sm font-bold text-sky-950">{label}</legend>
      {children}
      <input hidden ref={input} type="file" accept="image/*" aria-label={label + 'の画像ファイル'} onChange={(e) => {
        const files = Array.from(e.currentTarget.files ?? []);
        e.currentTarget.value = '';
        const old = pictures.find((p) => p.id === replaceId.current);
        if (files.length) add(files, {replace: old});
      }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" data-add-photo className="min-h-11 rounded-lg bg-sky-700 px-3 text-sm font-bold text-white hover:bg-sky-800" onClick={() => choose()}>＋ 写真を選ぶ</button>
        <button type="button" className={control} onClick={() => add(clipboardImages(), {empty: 'コピーした写真がありません（Ctrl+V でも貼れます）'})}>貼り付け</button>
      </div>
      <p role="status" className="text-sm text-slate-600">{busy ? '写真を読み込み中…' : pictures.length ? pictures.length + '枚を用紙に配置' : 'ここに写真をドロップ・Ctrl+V で貼り付け（何枚でも）'}</p>
      {pictures.map((p, i) => (
        <div key={p.id} data-photo={p.id} className="space-y-2 rounded-lg bg-white p-2">
          <div className="relative h-36 w-full">
            <img className="h-full w-full rounded bg-slate-50 object-contain" src={p.src} alt={label + ' ' + (i + 1) + '枚目'} />
            <StampOverlay photo={p} />
          </div>
          {pictures.length > 1 && (
            <div className="flex items-center justify-between gap-2">
              <button type="button" className={control + ' min-w-11'} aria-label="前へ移動" disabled={!i} onClick={() => move(p.id, -1)}>←</button>
              <span className="text-sm text-slate-600">{i + 1} / {pictures.length} 枚</span>
              <button type="button" className={control + ' min-w-11'} aria-label="後ろへ移動" disabled={i === pictures.length - 1} onClick={() => move(p.id, 1)}>→</button>
            </div>
          )}
          <StampRow label={`${label}の${i + 1}枚目`} stamp={p.stamp} color={color} start={() => p.taken || startDate(sale)} onChange={(s) => setStamp(p.id, s)} />
          <div className="grid grid-cols-3 gap-1 text-sm font-bold text-sky-900">
            <button type="button" className="min-h-11 rounded-lg bg-sky-50 hover:bg-sky-100" onClick={() => add(fetch(p.src).then(async (r) => [await r.blob()]), {replace: p, rotate: true, empty: '写真を回せませんでした'})}>右回転</button>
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

export function DeliveryPhotos({sale, update, changeItem, onFocusField, dropAnywhere = false}: Props) {
  const toast = useToast();
  const [stamping, setStamping] = useState(stampOn);
  const [color, setColor] = useState<StampColor>(stampColor);
  const slots = useRef<Slots>(new Map()).current;
  const last = useRef('');
  // 申請書に書く商品（shinsei.ts の usedLines と同じ。名前か種目のある商品）
  const items = sale.items.filter((i) => i.name.trim() || i.category || !isBlankItem(i));
  const individual = sale.insurer === 'miyako';
  const shown = individual ? items.slice(0, 4) : items;
  /**
   * Ctrl+V（ユーザーの指示「一度に複数枚一度に貼り付けれるようにする」2026-12-18）：コピーした写真をすべて、選んでいる写真の欄へ。
   * 欄を選んでいなくても、欄が1つ（みやこ町のほかの保険者）なら、そこへ。字を打つ欄・ほかの画面（ダイアログ）では読まない。
   * Excel のセルのコピー（文字と表の絵）は読まない（ファイルの名前だけの文字は読む）
   */
  useEffect(() => {
    /** 写真を入れる欄：いま選んでいる欄、欄が1つならそこ、なければ前に選んだ欄 */
    const send = (files: File[], how: string) => {
      const inSlot = (document.activeElement?.closest('[data-photo-slot]') as HTMLElement | null)?.dataset.photoSlot;
      const key = inSlot !== undefined && slots.has(inSlot) ? inSlot : slots.size === 1 ? [...slots.keys()][0] : slots.has(last.current) ? last.current : undefined;
      if (key === undefined) toast(`写真を${how}商品の欄を押してから${how === '貼る' ? '貼り付けて' : '入れて'}ください`, 'error');
      else slots.get(key)?.(files);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || !slots.size) return; // 写真用紙のない保険者・商品のないみやこ町は何もしない
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"]')) return;
      const files = transferImages(e.clipboardData);
      if (!files.length) return;
      const text = e.clipboardData?.getData('text/plain').trim() ?? '';
      if (text && !files.some((f) => f.name && text.includes(f.name))) return;
      e.preventDefault();
      send(files, '貼る');
    };
    // 欄の外（写真用紙のプレビューなど）に落とした写真（欄の中は Slot の onDrop。止めないと、ブラウザが写真を開いて画面が消える）
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (e.defaultPrevented || !e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      if (!slots.size || document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"]')) return;
      const files = transferImages(e.dataTransfer);
      if (files.length) send(files, '入れる');
      else toast('写真の画像をドロップしてください', 'error');
    };
    document.addEventListener('paste', onPaste);
    if (dropAnywhere) {
      document.addEventListener('dragover', onDragOver);
      document.addEventListener('drop', onDrop);
    }
    return () => {
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('dragover', onDragOver);
      document.removeEventListener('drop', onDrop);
    };
  }, [slots, toast, dropAnywhere]);
  if (!deliveryRange(sale.insurer)) return null;
  const pickStamping = (on: boolean) => {
    setStamping(on);
    setStampOn(on);
  };
  const pickColor = (c: StampColor) => {
    setColor(c);
    setStampColor(c);
  };
  const setPhotoDay = (day: string) => update('sales', (list) => list.map((x) => (x.id === sale.id ? {...withPhotoDay(x, day), updatedAt: Date.now()} : x)));
  const slotProps = {sale, update, slots, used: (id: string) => (last.current = id), stamping, color};
  return (
    <section aria-label="納品写真" data-delivery-photos onFocus={onFocusField} className="mt-4 scroll-mt-2 space-y-3 rounded-xl border border-sky-200 bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="text-base font-bold text-sky-950">納品写真</h3>
        <span role="group" aria-label="写真の日付" title="入れた写真の右下に日付を入れる（写真ごとに下の「📅 日付」でも）" className="flex items-center gap-1 text-xs text-slate-600">
          日付
          {([true, false] as const).map((on) => (
            <button key={String(on)} type="button" aria-pressed={stamping === on} onClick={() => pickStamping(on)} className={toggle(stamping === on)}>
              {on ? 'あり' : 'なし'}
            </button>
          ))}
        </span>
        <span role="group" aria-label="日付の色" className={`flex items-center gap-1 text-xs text-slate-600 ${stamping ? '' : 'hidden'}`}>
          色
          {(['red', 'white'] as const).map((c) => (
            <button key={c} type="button" aria-pressed={color === c} onClick={() => pickColor(c)} className={toggle(color === c)}>
              <span className={`inline-block h-3.5 w-3.5 rounded-full ring-1 ring-slate-400 ${c === 'red' ? 'bg-[#ff2a1a]' : 'bg-white'}`} />
              {c === 'red' ? '赤' : '白'}
            </button>
          ))}
        </span>
      </div>
      {individual ? (
        shown.length ? (
          shown.map((i, n) => (
            <Slot key={i.id} {...slotProps} itemId={i.id} label={`${n + 1}．${deliveryLabel(i) || i.category || '商品'}`}>
              <div data-field="photoName">
                <NameInput item={i} label="納品名" name={`納品名（${n + 1}）`} changeItem={changeItem} />
              </div>
            </Slot>
          ))
        ) : (
          <p className="text-sm text-slate-600">商品を入力すると、商品の写真欄が表示されます。</p>
        )
      ) : (
        <>
          {shown.length > 0 && (
            <div data-field="photoName" className="space-y-2">
              <p className="text-sm font-bold text-slate-700">納品名</p>
              {shown.map((i, n) => (
                <NameInput key={i.id} item={i} label={shown.length > 1 ? `${n + 1}．` : ''} name={shown.length > 1 ? `納品名（${n + 1}）` : '納品名'} changeItem={changeItem} />
              ))}
            </div>
          )}
          {hasPhotoDay(sale.insurer) && (
            <label data-field="photoDay" className="flex min-w-0 items-center gap-2 text-sm text-slate-700">
              <span className="shrink-0 font-bold">撮影日</span>
              <input
                type="date"
                value={photoDayOf(sale)}
                aria-label="撮影日"
                title="写真の日付と同じ日が入ります。直すと写真の右下の日付も同じ日になります"
                onChange={(e) => setPhotoDay(e.target.value)}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-base text-slate-900 sm:max-w-56"
              />
            </label>
          )}
          <Slot key={sale.insurer} {...slotProps} itemId="" label="写真用紙" />
        </>
      )}
    </section>
  );
}
