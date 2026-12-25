// 写真貼付用紙の写真（ユーザーの指示「撮ってきた画像を、ドラッグ＆ドロップで貼り付けたり、添付して貼り付けたり」
// 「写真番号の1番と2番の入れ替えなど、編集もしやすく」）。
// 写真番号（見積書の箇所の順番。申請書の改修の内容と同じ）ごとに 改修前・改修後 の枠を並べる。枠に写真のファイルをドロップするか、枠を押して選ぶ。
// 何枚かまとめて選ぶ（ドロップする）と、①から順に改修前の空いた枠に入る。2枚より多いときは、写真を押した順に 1枚目・2枚目… の枠に貼る
// （PhotoOrderDialog。ユーザーの指示「5つセットしたら、その5つのチェックした順番に、1枚目…5枚目に一度にいっぺんに写真が貼り付けられる」2026-10-29。
// ファイルを選ぶ画面で選んだ順は、パソコンによって守られない）。
// 写真の入れ替え：写真を押して選んでから入れ替えたい枠を押す（空いた枠なら移す）。差し替え・削除もできる。
// 写真のある枠にドロップすると、差し替えではなく足して並べる（2枚目・3枚目。「＋ 追加」と同じ。1つの枠に4枚まで。ユーザーの指示「踏み台の部分など、2枚目、
// 3枚目も添付したい時があるので、2枚目いこうもドロップしたら添付できるようにする」2026-12-02。ShinseiEditor.tsx の dropPhotos）。差し替えは写真を押して「差し替え」、Ctrl+V は今までどおり差し替え。
// 写真は縮めてこの端末に保存し（photos.ts）、申請書の Excel の写真貼付用紙（写真番号の用紙）に貼る。
// 撮影日（申請書の一覧の「改修前日付・改修後日付」。苅田町・みやこ町の写真の用紙の「撮影日」）：写真を入れると、写真の撮影日時（Exif）、
// なければ写真に写っている日付（日付入り写真。stampDate.ts）にする（ユーザーの指示「日付入り写真を添付した場合は、その日付に合わせて自動入力」2026-10-22）。
// その日付は、同じ改修前・改修後で写真のまだない枠にも入る。日付のない写真の枠・写真のない枠は、写真番号の順で最初の日付、それもなければ
// 改修前は当日・改修後は空（shinsei.ts の photoDay）。枠の上の「改修前撮影日」「改修後撮影日」・一覧の欄で直すと、すべての写真の同じ撮影日が同じ日になる
// （ユーザーの指示「撮影前、一つ入力したら全ての写真で全部入力。撮影後も同様」）。入れ替えると写真と一緒に動く
// PDF（スキャンした写真など）を入れると、ページごとに写真にする（ユーザーの指示「PDFファイルをドラッグ＆ドロップでそのまま添付できるようにする」）
// 写真番号の入れ替え（ユーザーの指示「①勝手口・②浴室を、押したりドラッグで横にずらしたりして、①浴室・②勝手口に簡単に入れ替える」）：
// 箇所をつかんで（見出しでも写真の上でも）ほかの箇所に重ねて離すか（ユーザーの指示「クリックしてそのままドロップしたら入れ替え」）、◀ ▶ で隣と入れ替える
// （写真・撮影日・向きは箇所と一緒に動く）。指（iPad）でも動くようにポインターで動かす
// 向き（ユーザーの指示「写真の方向転換」「iPad でもくるっとすぐに回転」）：写真の右上の ↻ で右に 90°。大きさと細かい向きはプレビューの写真で直す
// 書き込み（ユーザーの指示「申請書の写真に書き込んで、手すりの位置や踏み台の位置など…徹底的にExcelに似せて」2026-10-27）：写真の右上の ✏️ で、
// Excel と同じ操作の書き込みの画面（PhotoMarkEditor.tsx）。書き込みは写真と一緒に動き（入れ替え・90°回す）、写真を差し替える・消すと消える
// ドロップ・貼り付けが分かるように（ユーザーの指示「完了写真もドラッグ＆ドロップや貼付けしやすいようにする…認識しやすいように、見やすいように」2026-10-23）：
// 空いた枠に「🖼️ 写真をここに ドラッグ＆ドロップ」の札と「押して選ぶ・Ctrl+V でも」（2026-12-04 から。前は「📷 ドロップ・Ctrl+V」）、ファイルを画面に持ってくると枠がみな薄い緑、重ねた枠は「ここに離す」。Ctrl+V は選んでいる枠（押した・Tab で移った枠、
// 箇所の中のボタンにいるときはその箇所の空いた枠）に貼る。枠を選んでいないときの Ctrl+V は、介護保険証の読み取り（CardReader.tsx）のまま

import {useEffect, useRef, useState} from 'react';
import type {DragEvent, PointerEvent as ReactPointerEvent, ReactNode} from 'react';
import type {EstimateRates} from '../calc.ts';
import {Btn, DropArea, DropOverlay, Modal, pastedFiles, useFileDragging, useToast, useTouchUi} from '../components/ui.tsx';
import {circled, photoNumbers, renumberPlace, swapPhotoNumbers} from '../estimateForms.ts';
import {withMovedNumbers} from '../placeRemove.ts';
import {cleanEdit, clampLight, lightFactor, normRot, turn} from '../photoEdit.ts';
import {afterDrawn, afterMirrors, copyBeforeToAfter, pairJob, pairsPhotos} from '../photoPair.ts';
import {marksBetween, photoBounds, STAMP_HEX, stampColorOf, stampIso, stampOf, todayStamp, turnMarks, withStamp} from '../photoMarks.ts';
import type {StampColor} from '../photoMarks.ts';
import {composeTiles, getPhotos, lightPhoto, photoTakenDate, preparePhoto, putPhoto, rememberPhotoUrl, setStampColor, setStampOn, stampColor, stampOn, usePhotoUrls} from '../photos.ts';
import {bestTiling, MAX_TILES} from '../photoTile.ts';
import type {TileRect} from '../photoTile.ts';
import {photoDay, photoNoteAuto, photoPlacement} from '../shinsei.ts';
import {readStampDate} from '../stampDate.ts';
import type {Job, PhotoEdit, PhotoMark, PhotoTiles, Place, PlacePhotoEdits, PlacePhotoMarks, PlacePhotos, PlacePhotoTiles} from '../types.ts';
import {withoutPlan, withPlanImage} from '../madori/sheet.ts';
import {MarkLayer} from './MarkLayer.tsx';

export type PhotoSlot = 'before' | 'after';
export type PhotoKey = {placeId: string; slot: PhotoSlot};
export const SLOT_LABEL: Record<PhotoSlot, string> = {before: '改修前', after: '改修後'};
/** 指で写真の上を押したまま、この時間（ミリ秒）たってから動かすと箇所をつかむ（すぐに動かしたときは画面のスクロール） */
const HOLD_MS = 280;

type SlotFields = {photos: PlacePhotos; photoDates: PlacePhotos; photoEdits: PlacePhotoEdits; photoMarks: PlacePhotoMarks; photoTiles: PlacePhotoTiles};

/** 改修前・改修後の1つを替える（空なら外す。どちらもなければ持たない。書き込みは1つもなければ空） */
function withSlot<F extends keyof SlotFields>(p: Place, field: F, slot: PhotoSlot, v: SlotFields[F][PhotoSlot] | undefined): Place {
  const next = {...p[field], [slot]: v} as SlotFields[F];
  if (!v || (Array.isArray(v) && v.length === 0)) delete next[slot];
  const out: Record<string, unknown> = {...p};
  if (next.before || next.after) out[field] = next;
  else delete out[field];
  return out as Place;
}

/** 枠の写真・撮影日・向きと大きさ・書き込み・並べたもとの写真を替える（差し替え・削除では並べたもとの写真も外す） */
const withPhoto = (p: Place, slot: PhotoSlot, id: string | undefined, date: string | undefined, edit: PhotoEdit | undefined, marks?: PhotoMark[], tiles?: PhotoTiles): Place =>
  withSlot(withSlot(withSlot(withSlot(withSlot(p, 'photos', slot, id), 'photoDates', slot, date), 'photoEdits', slot, edit), 'photoMarks', slot, marks), 'photoTiles', slot, tiles);

/** 並べたもとの写真の場所（Place.photoTiles の rects の1つ）→ 四角 */
const rectOf = ([x, y, w, h]: [number, number, number, number]): TileRect => ({x, y, w, h});

/** 写真の番号の箇所（写真番号の順）。写真番号のない箇所（見積書に出ない箇所）は入らない */
export function photoPlaces(job: Pick<Job, 'places'>, rates: EstimateRates): {place: Place; no: number}[] {
  const nos = photoNumbers(job, rates);
  return job.places
    .filter((p) => nos.has(p.id))
    .map((place) => ({place, no: nos.get(place.id) ?? 0}))
    .sort((a, b) => a.no - b.no);
}

/** 写真を入れる・入れ替える・消す（様邸の箇所の写真の番号を書きかえる） */
export function usePhotoActions(job: Job, setJobRaw: (fn: (j: Job) => Job) => void, rates: EstimateRates) {
  // 北九州市は改修前と改修後に同じ写真（改修後に線を書き込んで「改修後のイメージ図」にする）：写真の枠を直すたびに改修前と改修後を合わせる（photoPair.ts）
  const setJob = (fn: (j: Job) => Job) => setJobRaw((j) => pairJob(j, fn(j)));
  const toast = useToast();
  const [busy, setBusy] = useState(0);
  // 何枚かまとめて入れるときの、貼る順番を選ぶ画面（PhotoOrderDialog）。選んだ順（写真の番号の並び）か、やめたら null を返す
  const [ordering, setOrdering] = useState<PhotoOrdering | null>(null);
  const chooseOrder = (images: {file: Blob; name: string}[], dests: string[]) =>
    new Promise<number[] | null>((resolve) => {
      const items = images.map((x) => ({url: URL.createObjectURL(x.file), name: x.name}));
      setOrdering({
        items,
        dests,
        done: (order) => {
          for (const x of items) URL.revokeObjectURL(x.url);
          setOrdering(null);
          resolve(order);
        },
      });
    });
  // 新しい写真は、向き・大きさをそのまま（0°・枠いっぱい）にする
  const setPhoto = (key: PhotoKey, id: string | undefined, date: string | undefined) =>
    setJob((j) => ({...j, places: j.places.map((p) => (p.id === key.placeId ? withPhoto(p, key.slot, id, date, undefined) : p))}));
  /** 撮影日を直す（空にもできる）：写真番号のある箇所すべての、同じ改修前・改修後の撮影日にする（1つ入れれば全部の写真に入る） */
  const setDate = (slot: PhotoSlot, date: string) =>
    setJob((j) => {
      const nos = photoNumbers(j, rates);
      // 写真に日付が入っていれば、その日付も同じ日に（撮影日と写真の日付をそろえる。撮影日を空にしたときは写真の日付はそのまま）
      const restamp = (p: Place) => {
        const marks = p.photoMarks?.[slot];
        return date && stampOf(marks) ? withSlot(p, 'photoMarks', slot, withStamp(marks, date)) : p;
      };
      return {...j, places: j.places.map((p) => (nos.has(p.id) ? restamp(withSlot(p, 'photoDates', slot, date || undefined)) : p))};
    });
  /** 改修前の写真の横（上）に書く内容の追加を直す（空なら持たない） */
  const setNote = (placeId: string, note: string) =>
    setJob((j) => ({
      ...j,
      places: j.places.map((p) => {
        if (p.id !== placeId) return p;
        const {photoNote: _old, ...rest} = p;
        return note ? {...rest, photoNote: note} : rest;
      }),
    }));
  /**
   * 写真の向き・大きさを直す（そのままに戻したら持たない）。size＝写真の画素の大きさ：90°の倍数で回したときは、書き込みも写真と一緒に回す（turnMarks）
   */
  const setEdit = (key: PhotoKey, edit: PhotoEdit | undefined, size?: {w: number; h: number}) =>
    setJob((j) => ({
      ...j,
      places: j.places.map((p) => {
        if (p.id !== key.placeId) return p;
        const marks = p.photoMarks?.[key.slot];
        const out = withSlot(p, 'photoEdits', key.slot, cleanEdit(edit));
        return marks?.length && size ? withSlot(out, 'photoMarks', key.slot, turnMarks(marks, size, p.photoEdits?.[key.slot]?.rot ?? 0, edit?.rot ?? 0)) : out;
      }),
    }));
  /**
   * 写真の明るさを変える（ユーザーの指示「写真の明るさ調整をおこなう機能をつける」2026-12-04。書き込みの画面の「☀ 明るさ」）。
   * 明るさを焼き込んだ写真を作って差し替える（印刷・Excel・PDF・プレビューがみな同じ明るさになる）。いつも、明るさを変える前の写真（edit.orig）から作る
   * （何度変えても写真があれない）。0 に戻したら、もとの写真に戻す。向き・大きさ・書き込み・撮影日はそのまま
   */
  const setLight = async (key: PhotoKey, level: number) => {
    const place = job.places.find((p) => p.id === key.placeId);
    const cur = place?.photos?.[key.slot];
    if (!place || !cur) return;
    const edit = place.photoEdits?.[key.slot];
    const light = clampLight(level);
    const base = edit?.orig || cur;
    let id = base;
    if (light) {
      setBusy((n) => n + 1);
      try {
        id = await lightPhoto(base, lightFactor(light));
      } catch {
        toast(edit?.orig ? 'もとの写真がこの端末にないので、明るさを変えられません' : 'この端末にない写真なので、明るさを変えられません', 'error');
        return;
      } finally {
        setBusy((n) => n - 1);
      }
    }
    setJob((j) => ({
      ...j,
      places: j.places.map((p) => {
        if (p.id !== key.placeId || p.photos?.[key.slot] !== cur) return p; // 待っているあいだに差し替えた・消したときは入れない
        const e = p.photoEdits?.[key.slot];
        const next = cleanEdit({...(e ?? {rot: 0, scale: 1}), light, orig: light ? base : undefined});
        return withSlot(withSlot(p, 'photos', key.slot, id), 'photoEdits', key.slot, next);
      }),
    }));
  };
  /** 写真への書き込みを入れる（なければ持たない） */
  const setMarks = (key: PhotoKey, marks: PhotoMark[]) =>
    setJob((j) => ({...j, places: j.places.map((p) => (p.id === key.placeId ? withSlot(p, 'photoMarks', key.slot, marks.length ? marks : undefined) : p))}));
  /**
   * 写真の日付（日付入りカメラの日付。写真の右下）を入れる・直す・外す（iso が空なら外す）。写真のない枠には入れない
   * （ユーザーの指示「ありなしが選べるのと、日付もいじれるようにする。（デフォルトは当日）」2026-12-16）
   */
  const setStamp = (key: PhotoKey, iso: string, color?: StampColor) =>
    setJob((j) => ({
      ...j,
      places: j.places.map((p) => {
        if (p.id !== key.placeId || !p.photos?.[key.slot]) return p;
        const marks = withStamp(p.photoMarks?.[key.slot], iso, color);
        return withSlot(p, 'photoMarks', key.slot, marks.length ? marks : undefined);
      }),
    }));
  /**
   * 入れたばかりの写真（id）の右下に日付を入れる（color が null なら外す）。日付はその写真の撮影日の欄と同じ日（その写真の撮影日、なければ
   * ほかの写真とそろえた日、それもなければ当日）。写真を置いた枠は placePhoto が決めるので、写真の番号で探す。
   * 北九州市で、空の箇所の改修後の枠に入れた写真は改修前にも入る（photoPair.ts）ので、改修前にも日付を入れる
   * （前は改修前だけ日付がなかった。2026-12-22 のデバッグ）
   */
  const stampNew = (id: string, slot: PhotoSlot, color: StampColor | null) =>
    setJob((j) => ({
      ...j,
      places: j.places.map((p) => {
        if (p.photos?.[slot] !== id) return p;
        const put = (q: Place, at: PhotoSlot) => {
          const iso = color ? q.photoDates?.[at] || photoDay(j, rates, at) || q.photoDates?.[slot] || todayStamp() : '';
          const marks = withStamp(q.photoMarks?.[at], iso, color ?? undefined);
          return withSlot(q, 'photoMarks', at, marks.length ? marks : undefined);
        };
        const out = put(p, slot);
        return slot === 'after' && pairsPhotos(j) && p.photos.before === id ? put(out, 'before') : out;
      }),
    }));
  /** 2つの箇所の写真番号を入れ替える（写真・撮影日・向きは箇所と一緒に動く） */
  const swapPlaces = (a: string, b: string) => setJob((j) => withMovedNumbers(j, swapPhotoNumbers(j.places, a, b, rates), rates));
  /**
   * 箇所 a を箇所 b の番号の所へ動かす（あいだの箇所は1つずつずれる。ユーザーの指示「写真8を写真１にもってきたとき…もともと写真１にあったものは
   * 写真２に全ての内容をずらすようにする」2026-12-07。前はドラッグでも ①⇔⑧ の入れ替えだった）
   */
  const movePlace = (a: string, b: string) =>
    setJob((j) => {
      const k = photoNumbers(j, rates).get(b);
      return k === undefined ? j : withMovedNumbers(j, renumberPlace(j.places, a, k, rates), rates);
    });
  /**
   * 写真の日付（撮影日時・写っている日付）を入れる：その写真の枠と、同じ改修前・改修後で写真のまだない枠に。
   * 日付を読んでいる間に写真を差し替えた・消したとき、撮影日を手で入れたとき（写真を入れたときに、その枠の撮影日は空にしている）は入れない
   */
  const setPhotoDate = (id: string, slot: PhotoSlot, date: string) =>
    setJob((j) => {
      const target = j.places.find((p) => p.photos?.[slot] === id);
      if (!target || target.photoDates?.[slot]) return j;
      const nos = photoNumbers(j, rates);
      return {...j, places: j.places.map((p) => (p.id === target.id || (nos.has(p.id) && !p.photos?.[slot]) ? withSlot(p, 'photoDates', slot, date) : p))};
    });
  /**
   * 入れた写真を枠に置く：first は選んだ枠（start。写真があれば差し替え）、そのほかは start のあとの写真番号の空いた枠。
   * 枠はそのときの様邸で決める（前は写真を読み始めたときの様邸で決めていて、読んでいる間に別の写真を入れると同じ枠に重ねていた）
   */
  const placePhoto = (id: string, slot: PhotoSlot, start: PhotoKey | undefined, first: boolean) =>
    setJob((j) => {
      const list = photoPlaces(j, rates);
      const at = start ? list.findIndex((x) => x.place.id === start.placeId) : -1;
      const free = list.slice(at + 1).find(({place}) => !place.photos?.[slot]);
      const key = first && start && at >= 0 ? start : free ? {placeId: free.place.id, slot} : null;
      if (!key) return j;
      return {...j, places: j.places.map((p) => (p.id === key.placeId ? withPhoto(p, key.slot, id, undefined, undefined) : p))};
    });
  /** 写真のファイルを写真の並びにする（PDF はページごとに写真にする）。写真が1つもなければ空 */
  const loadImages = async (files: File[]): Promise<{file: Blob; name: string}[]> => {
    const chosen = files.filter(isPhotoFile);
    if (chosen.length === 0) {
      if (files.length) toast('写真（画像）か PDF のファイルを選んでください', 'error');
      return [];
    }
    const images: {file: Blob; name: string}[] = [];
    setBusy((n) => n + 1);
    try {
      for (const f of chosen) {
        if (!isPdf(f)) {
          images.push({file: f, name: f.name});
          continue;
        }
        try {
          const {pdfToImages} = await import('../pdfText.ts');
          const pages = await pdfToImages(new Uint8Array(await f.arrayBuffer()));
          pages.forEach((file, i) => images.push({file, name: pages.length > 1 ? `${f.name}（${i + 1}ページ）` : f.name}));
        } catch {
          toast(`「${f.name}」を読めませんでした`, 'error');
        }
      }
    } finally {
      setBusy((n) => n - 1);
    }
    return images;
  };
  /**
   * 写真のファイル（PDF はページごとに写真にする）を入れる：start の枠から（なければ①の改修前から）、改修前の空いた枠に順に。
   * 写真の右下に日付を入れる（上の段の「日付 あり／なし」「色」。初めは あり・白。写真には焼き込まない。あとで外す・直すことができる。
   * ユーザーの指示「日付のデフォルトは入った状態で、色は白、当日」2026-12-16）：日付は撮影日の欄と同じ日（写真の撮影日時、なければ当日。stampNew）。
   * camera＝日付入りカメラで撮った写真：日付も撮影日も今日。写真に日付が写っていれば（日付入り写真）、重ねた日付は外す（日付が2つにならないように）
   */
  const put = async (files: File[], start?: PhotoKey, camera = false) => {
    const color = stampOn() ? stampColor() : undefined;
    const images = await loadImages(files);
    if (images.length === 0) return;
    // 入れる枠：選んだ枠と、そのあとの写真番号の同じ種類（改修前・改修後）の空いた枠（ここでは足りるかを見るだけ。置く枠は placePhoto で決める）
    const list = photoPlaces(job, rates);
    const slot = start?.slot ?? 'before';
    const from = start ? list.findIndex((x) => x.place.id === start.placeId) + 1 : 0;
    const room = (start ? 1 : 0) + list.slice(from).filter(({place}) => !place.photos?.[slot]).length;
    if (room === 0) {
      toast('写真を入れる空いた枠がありません（写真を押して差し替えます）', 'error');
      return;
    }
    // 2枚より多いときは、押した順に貼る（その順に、選んだ枠・そのあとの空いた枠へ）
    let ordered = images;
    if (images.length >= 2) {
      const targets = [...(start ? list.filter((x) => x.place.id === start.placeId) : []), ...list.slice(from).filter(({place}) => !place.photos?.[slot])];
      const order = await chooseOrder(
        images,
        targets.slice(0, room).map((x) => `${circled(x.no)}${x.place.name || '改修場所'} ${SLOT_LABEL[slot]}`),
      );
      if (!order?.length) return;
      ordered = order.map((i) => images[i]);
    }
    const used = ordered.slice(0, room);
    setBusy((n) => n + used.length);
    for (const [i, {file, name}] of used.entries()) {
      try {
        const today = todayStamp();
        const [exifDay, {blob, w, h}] = await Promise.all([photoTakenDate(file), preparePhoto(file)]);
        const taken = camera ? today : exifDay;
        const id = await putPhoto({blob, w, h});
        rememberPhotoUrl(id, blob, w, h);
        placePhoto(id, slot, start, i === 0);
        // 撮影日：写真の撮影日時、なければ写真に写っている日付（読むのに少しかかるので、写真を入れてから）。どちらもなければ入れない
        if (taken) setPhotoDate(id, slot, taken);
        if (color) stampNew(id, slot, color);
        if (!taken)
          void readStampDate(blob).then((day) => {
            if (!day) return;
            setPhotoDate(id, slot, day);
            if (color) stampNew(id, slot, null); // 写真に日付が写っている：右下に重ねた日付は外す
          });
      } catch {
        toast(`「${name}」を読めませんでした`, 'error');
      } finally {
        setBusy((n) => n - 1);
      }
    }
    if (ordered.length > used.length) toast(`写真番号の枠が足りないので、${ordered.length - used.length}枚は入れませんでした`, 'error');
  };
  /** 2つの枠の写真を入れ替える（片方が空なら移す）。撮影日・向きと大きさ・書き込みも一緒に */
  const swap = (a: PhotoKey, b: PhotoKey) =>
    setJob((j) => {
      // どちらかの箇所がもうない（選んだあとで箇所を消した）ときは何もしない（前は押した写真が消えていた）
      if (!j.places.some((x) => x.id === a.placeId) || !j.places.some((x) => x.id === b.placeId)) return j;
      const get = (k: PhotoKey) => {
        const p = j.places.find((x) => x.id === k.placeId);
        return [p?.photos?.[k.slot], p?.photoDates?.[k.slot], p?.photoEdits?.[k.slot], p?.photoMarks?.[k.slot], p?.photoTiles?.[k.slot]] as const;
      };
      const [[ia, da, ea, ma, ta], [ib, db, eb, mb, tb]] = [get(a), get(b)];
      let places = j.places.map((p) => (p.id === a.placeId ? withPhoto(p, a.slot, ib, db, eb, mb, tb) : p));
      places = places.map((p) => (p.id === b.placeId ? withPhoto(p, b.slot, ia, da, ea, ma, ta) : p));
      return {...j, places};
    });
  const remove = (key: PhotoKey) => setPhoto(key, undefined, undefined);
  /**
   * 写真の入っている枠に、写真を足して並べる（ユーザーの指示「追加で写真を追加できる機能もつける」2026-10-29）。いまの写真（向きもそのまま）と足す写真を、
   * 枠の中でいちばん大きく見える並べ方（横・縦・2×2。photoTile.ts）で1枚の写真にして、その枠に入れる。1つの枠に MAX_TILES 枚まで。
   * 前に足して並べた枠は、並べたもとの写真（Place.photoTiles）から並べ直す（並べた写真を1枚として並べると、前の写真が小さくなる）。
   * shown(w, h, edit)＝その枠に w×h の写真を置いたときの見えている四角の大きさ（紙の画素。写真に書く内容の所も入れて測る）。
   * 書き込みは、新しく並べた写真の中のその写真の所に移す（写真が小さくなった分だけ文字も小さく）。撮影日はそのまま。写真のない枠はふつうに入れる（put）
   */
  const add = async (files: File[], key: PhotoKey, shown: (w: number, h: number, edit?: PhotoEdit) => {w: number; h: number}) => {
    const place = job.places.find((p) => p.id === key.placeId);
    const id = place?.photos?.[key.slot];
    if (!place || !id) return put(files, key);
    const edit = place.photoEdits?.[key.slot];
    const tiles = place.photoTiles?.[key.slot];
    // 並べ直せるのは、並べてできた写真のまま（差し替えていない・回していない）のとき
    const reuse = tiles && tiles.of === id && !normRot(edit?.rot ?? 0) ? tiles : undefined;
    let parts: {id: string; rot: number; rect: TileRect}[] = reuse
      ? reuse.ids.map((x, i) => ({id: x, rot: reuse.rots[i], rect: rectOf(reuse.rects[i])}))
      : [{id, rot: edit?.rot ?? 0, rect: {x: 0, y: 0, w: 1, h: 1}}];
    const room = MAX_TILES - parts.length;
    if (room <= 0) {
      toast(`1つの枠に並べられるのは${MAX_TILES}枚までです`, 'error');
      return;
    }
    const images = await loadImages(files);
    if (images.length === 0) return;
    if (images.length > room) toast(`1つの枠に並べられるのは${MAX_TILES}枚までです（${images.length - room}枚は入れませんでした）`, 'error');
    setBusy((n) => n + 1);
    try {
      let stored = await getPhotos([id, ...parts.map((x) => x.id)]);
      // もとの写真がこの端末にないときは、並べた写真を1枚として並べる
      if (reuse && parts.some((x) => !stored.has(x.id))) {
        parts = [{id, rot: 0, rect: {x: 0, y: 0, w: 1, h: 1}}];
        stored = await getPhotos([id]);
      }
      const cur = stored.get(id);
      if (!cur || parts.some((x) => !stored.has(x.id))) {
        toast('この端末にない写真なので、足せません（差し替えてください）', 'error');
        return;
      }
      const added = await Promise.all(images.slice(0, MAX_TILES - parts.length).map((x) => preparePhoto(x.file)));
      const items = [...parts.map((x) => ({...stored.get(x.id)!, rot: x.rot})), ...added.map((x) => ({blob: x.blob, w: x.w, h: x.h, rot: 0}))];
      const aspects = items.map(({w, h, rot}) => {
        const b = photoBounds({x: 0, y: 0, w, h, rot});
        return b.w / (b.h || 1);
      });
      // 並べ方の大きさ（1枚目の写真の高さ＝1 の比。0.75×1.23 など）は 1000 倍して測る（shown は写真の画素として測り、1 より小さい幅・高さは 1 にするので、
      // そのままだと縦長の並べ方を横に広いものとして測り、横に長い枠でメインの下に小さく並べていた。2026-11-10）
      const fit = (w: number, h: number) => shown(w * 1000, h * 1000).w / (w || 1);
      const tiling = bestTiling(aspects, fit);
      const made = await composeTiles(items, tiling);
      const newId = await putPhoto(made);
      rememberPhotoUrl(newId, made.blob, made.w, made.h);
      // 足した写真も、もう一度並べ直すときのために入れておく
      const addedIds = await Promise.all(added.map((x) => putPhoto({blob: x.blob, w: x.w, h: x.h})));
      // いまの絵の中のそれぞれの写真が、紙の上でどれだけ小さくなったか（書き込みの文字をその分小さく）
      const oldW = shown(cur.w, cur.h, edit).w;
      const newW = shown(tiling.w * 1000, tiling.h * 1000).w;
      const next: PhotoTiles = {
        of: newId,
        ids: [...parts.map((x) => x.id), ...addedIds],
        rots: [...parts.map((x) => x.rot), ...added.map(() => 0)],
        rects: tiling.rects.map((r) => [r.x, r.y, r.w, r.h].map((v) => Math.round(v * 1e6) / 1e6) as [number, number, number, number]),
      };
      setJob((j) => ({
        ...j,
        places: j.places.map((p) => {
          // 足している間に差し替えた・消したときは何もしない
          if (p.id !== key.placeId || p.photos?.[key.slot] !== id) return p;
          const marks = p.photoMarks?.[key.slot] ?? [];
          // 書き込みは、まん中のある写真の所ごとに動かす（どの写真にもないものは、いちばん近い写真の所）
          const moved = marks.map((m) => {
            const [cx, cy] = [(m.x1 + m.x2) / 2, (m.y1 + m.y2) / 2];
            const dist = (r: TileRect) => Math.hypot(Math.max(r.x - cx, 0, cx - r.x - r.w), Math.max(r.y - cy, 0, cy - r.y - r.h));
            const i = parts.reduce((best, x, k) => (dist(x.rect) < dist(parts[best].rect) ? k : best), 0);
            const shrink = oldW > 0 ? (tiling.rects[i].w * newW) / (parts[i].rect.w * oldW) : 1;
            return marksBetween([m], parts[i].rect, tiling.rects[i], shrink)[0];
          });
          return withPhoto(p, key.slot, newId, p.photoDates?.[key.slot], undefined, moved.length ? moved : undefined, next);
        }),
      }));
    } catch {
      toast('写真を足せませんでした', 'error');
    } finally {
      setBusy((n) => n - 1);
    }
  };
  /** 写真のファイルをドロップした：その枠から入れる */
  const drop = (e: DragEvent, target: PhotoKey) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files.length) void put([...e.dataTransfer.files], target);
  };
  /** 北九州市：改修前の写真を改修後に複製する（「改修前を複製」。photoPair.ts の copyBeforeToAfter） */
  const copyBefore = (placeId: string) => setJob((j) => ({...j, places: j.places.map((p) => (p.id === placeId ? copyBeforeToAfter(p) : p))}));
  return {put, add, swap, remove, drop, setDate, setNote, setEdit, setLight, setMarks, setStamp, swapPlaces, movePlace, copyBefore, busy, ordering};
}

/** 貼る順番を選ぶ画面に出すもの：写真（画面の URL・ファイルの名前）・入る枠の名前（1枚目から）・選び終わったとき */
export type PhotoOrdering = {items: {url: string; name: string}[]; dests: string[]; done: (order: number[] | null) => void};

/**
 * 何枚かまとめて入れた写真を、1枚目・2枚目… の枠に貼る順番を決める画面。
 * 写真をつかんで（ドラッグ＆ドロップ。指でも）並べ替えると、その並びの順に貼る（ユーザーの指示「写真を複数枚撮ったときに、写真の位置を
 * ドラッグアンドドロップで簡単に変更できるようにする」2026-12-14）。押していけば、押した順にも貼れる（前からの作り。押すと番号、もう一度押すと外す）。
 * 「残りを今の順で」で、まだ押していない写真を並びの順に足す。押した写真があるときは押した写真だけ、なければ並びの順に全部を貼る。
 * 写真が画面に入りきらないとき（携帯で何枚も入れたとき）、指では：すっと上下に動かすと画面を送る・少し長く押すか横に動かすとつかむ
 * （前はいつもつかんでいたので下の写真まで送れず、送ろうとすると順番が入れかわった。2026-12-22 のデバッグ）。つかんだまま上・下の端に寄せると画面が送られる
 */
const ORDER_HOLD = 300; // 長く押してつかむまでの時間（ミリ秒）
const ORDER_EDGE = 56; // つかんだ写真をこれより端に寄せたら送る（画素）
type OrderGrab = {i: number; x: number; y: number; cx: number; cy: number; top: number; max: number; ready: boolean; moved: boolean};
export function PhotoOrderDialog({ordering}: {ordering: PhotoOrdering | null}) {
  const [picked, setPicked] = useState<number[]>([]);
  const [seq, setSeq] = useState<number[]>([]); // 並び（写真の番号の順）
  const [drag, setDrag] = useState<{i: number; dx: number; dy: number; over: number | null} | null>(null);
  const start = useRef<OrderGrab | null>(null);
  const swallow = useRef(false); // 並べ替え終わったときの click（離した写真を押したことになる）を捨てる
  const grid = useRef<HTMLDivElement>(null);
  const hold = useRef(0); // 長く押すのを待つ時計
  const frame = useRef(0); // 端に寄せたときに送る動き
  const touch = useTouchUi();
  const [scrolls, setScrolls] = useState(false); // 写真が画面に入りきらない（送る所がある）か
  const scroller = () => grid.current?.parentElement ?? null; // ui.tsx の Modal の中身の箱
  useEffect(() => {
    setPicked([]);
    setSeq(ordering ? ordering.items.map((_, i) => i) : []);
    setDrag(null);
    start.current = null;
    const el = grid.current;
    if (!ordering || !el) return;
    const measure = () => {
      const box = scroller();
      if (box && !start.current) setScrolls(box.scrollHeight > box.clientHeight + 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.parentElement) ro.observe(el.parentElement);
    // 写真をつかんでいる間は、指を動かしても画面を送らない（React の onTouchMove では止められない）
    const keep = (e: TouchEvent) => {
      if (start.current?.moved && e.cancelable) e.preventDefault();
    };
    el.addEventListener('touchmove', keep, {passive: false});
    return () => {
      ro.disconnect();
      el.removeEventListener('touchmove', keep);
      window.clearTimeout(hold.current);
      cancelAnimationFrame(frame.current);
    };
  }, [ordering]);
  if (!ordering) return null;
  const {items, dests, done} = ordering;
  const order = seq.length === items.length ? seq : items.map((_, i) => i);
  const toggle = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  const chosen = picked.length ? picked : order;
  const paste = () => chosen.length && done(chosen);
  /** 写真 i を、写真 j のいる所へ動かす（あいだの写真は1つずつずれる） */
  const moveTo = (i: number, j: number) =>
    setSeq(() => {
      const next = order.filter((x) => x !== i);
      const at = order.indexOf(j);
      next.splice(at, 0, i);
      return next;
    });
  // 指・マウスの下の写真（動かしている写真は指の下についてくるので、それを除いた下の写真）
  const cardAt = (x: number, y: number, self: number) => {
    for (const el of document.elementsFromPoint(x, y)) {
      const card = el.closest<HTMLElement>('[data-order-card]');
      if (card && Number(card.dataset.orderCard) !== self) return Number(card.dataset.orderCard);
    }
    return null;
  };
  /** つかんだ写真を指・マウスの下に描く（つかんでから画面が送られた分も足す） */
  const place = () => {
    const st = start.current;
    if (!st?.moved) return;
    setDrag({i: st.i, dx: st.cx - st.x, dy: st.cy - st.y + (scroller()?.scrollTop ?? st.top) - st.top, over: cardAt(st.cx, st.cy, st.i)});
  };
  const grab = () => {
    const st = start.current;
    if (!st || st.moved) return;
    st.ready = true;
    st.moved = true;
    place();
    // つかんだまま上・下の端に寄せると送る（つかんだ写真の分だけ下に伸びないよう、つかむ前の終わりまで）
    const tick = () => {
      const now = start.current;
      const box = scroller();
      if (!now?.moved || !box) return;
      const r = box.getBoundingClientRect();
      const by = now.cy < r.top + ORDER_EDGE ? -8 : now.cy > r.bottom - ORDER_EDGE ? 8 : 0;
      const to = Math.min(now.max, Math.max(0, box.scrollTop + by));
      if (by && to !== box.scrollTop) {
        box.scrollTop = to;
        place();
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };
  const release = () => {
    window.clearTimeout(hold.current);
    cancelAnimationFrame(frame.current);
    start.current = null;
    setDrag(null);
  };
  const down = (e: ReactPointerEvent<HTMLButtonElement>, i: number) => {
    swallow.current = false; // 指では並べ替えのあとに click が来ないことがある（来ないまま残すと、次の1回目のタップが効かなかった）
    if (e.button !== 0 || !e.isPrimary) return;
    const box = scroller();
    const top = box?.scrollTop ?? 0;
    const wait = e.pointerType !== 'mouse' && scrolls;
    start.current = {i, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, top, max: box ? Math.max(top, box.scrollHeight - box.clientHeight) : 0, ready: !wait, moved: false};
    e.currentTarget.setPointerCapture?.(e.pointerId);
    window.clearTimeout(hold.current);
    if (wait) hold.current = window.setTimeout(grab, ORDER_HOLD);
  };
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const st = start.current;
    if (!st) return;
    st.cx = e.clientX;
    st.cy = e.clientY;
    if (st.moved) return place();
    const [dx, dy] = [Math.abs(st.cx - st.x), Math.abs(st.cy - st.y)];
    if (Math.hypot(dx, dy) < 8) return;
    if (st.ready || dx > dy) {
      window.clearTimeout(hold.current);
      grab();
    } else release(); // すっと上下に動かした：画面を送る（このあとはブラウザが送る）
  };
  const up = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const st = start.current;
    const over = st?.moved ? cardAt(e.clientX, e.clientY, st.i) : null;
    release();
    if (!st?.moved) return;
    swallow.current = true;
    if (over !== null && over !== st.i) moveTo(st.i, over);
  };
  return (
    <Modal
      title={touch && scrolls ? '📷 貼る順番（長押しで並べ替え・押した順でも）' : '📷 貼る順番（つかんで並べ替え・押した順でも）'}
      wide
      onClose={() => done(null)}
      footer={
        <>
          <Btn color="white" onClick={() => done(null)}>
            キャンセル
          </Btn>
          <Btn color="white" disabled={picked.length === 0} onClick={() => setPicked([])}>
            選び直す
          </Btn>
          <Btn color="white" disabled={picked.length === 0 || picked.length === items.length} onClick={() => setPicked((p) => [...p, ...order.filter((i) => !p.includes(i))])}>
            残りを今の順で
          </Btn>
          <Btn color="softBlue" disabled={chosen.length === 0} onClick={paste}>
            この順番で貼る（{chosen.length}枚）
          </Btn>
        </>
      }
    >
      <div
        ref={grid}
        role="group"
        aria-label="貼る写真"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && chosen.length && !(e.target instanceof HTMLButtonElement)) paste();
        }}
      >
        {order.map((i) => {
          const x = items[i];
          const n = chosen.indexOf(i); // 何枚目に貼るか（押した写真があれば押した順、なければ並びの順）
          const set = picked.includes(i);
          const moving = drag?.i === i;
          return (
            <button
              key={i}
              type="button"
              data-order-card={i}
              aria-pressed={set}
              aria-label={x.name}
              onPointerDown={(e) => down(e, i)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={release}
              onContextMenu={(e) => start.current && e.preventDefault()}
              onClick={() => {
                if (swallow.current) {
                  swallow.current = false;
                  return;
                }
                toggle(i);
              }}
              style={moving ? {transform: `translate(${drag.dx}px, ${drag.dy}px)`, zIndex: 10} : undefined}
              // 指でつかめるように touch-none（写真が画面に入りきらないときは、上下に動かして送れるように touch-pan-y）。動かしている写真は浮かせ、重ねている写真は緑の枠
              className={`relative flex select-none ${scrolls ? 'touch-pan-y' : 'touch-none'} flex-col overflow-hidden rounded-lg border-2 bg-white text-left ${moving ? 'cursor-grabbing opacity-90 shadow-xl' : 'cursor-grab'} ${
                drag?.over === i ? 'border-emerald-500 ring-4 ring-emerald-200' : set ? 'border-sky-600 ring-2 ring-sky-200' : 'border-slate-200 hover:border-sky-400'
              }`}
            >
              <span className="block aspect-[4/3] overflow-hidden bg-slate-100">
                <img src={x.url} alt="" draggable={false} className="pointer-events-none block h-full w-full object-contain" />
              </span>
              {n >= 0 && (
                <span
                  className={`absolute left-1.5 top-1.5 flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-lg shadow ${set || !picked.length ? 'bg-sky-600 text-white' : 'bg-white text-slate-500'}`}
                  data-order={n + 1}
                >
                  {n + 1}
                </span>
              )}
              <span className="truncate px-2 pt-1 text-xs text-slate-500">{x.name}</span>
              <span className={`px-2 pb-1.5 text-sm ${n >= 0 ? (n < dests.length ? 'text-sky-800' : 'text-amber-700') : 'text-slate-400'}`}>
                {n < 0 ? '　' : n < dests.length ? `→ ${dests[n]}` : '→ 入る枠がありません'}
              </span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

/** 写真（画像）か PDF のファイルか（写真の枠・平面図の枠に入れられるもの） */
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
export const isPhotoFile = (f: File) => isPdf(f) || f.type.startsWith('image/') || /\.(jpe?g|png|gif|webp|heic|heif)$/i.test(f.name);

/**
 * 平面図の図を入れる・消す（ユーザーの指示「平面図に画像をドロップ・貼り付け」2026-10-25）。写真と同じく縮めた JPEG をこの端末に入れ（photos.ts）、
 * 様邸には番号だけ（Job.planPhoto）。PDF は1ページ目を図にする。入れると前の図と差し替え（前の図は、使われなくなった写真と同じく prunePhotos があとで消す）
 */
export function usePlanActions(setJob: (fn: (j: Job) => Job) => void) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const put = async (files: File[]) => {
    const file = files.find(isPhotoFile);
    if (!file) {
      if (files.length) toast('写真（画像）か PDF のファイルを選んでください', 'error');
      return;
    }
    setBusy(true);
    try {
      let src: Blob = file;
      if (isPdf(file)) {
        const {pdfToImages} = await import('../pdfText.ts');
        const [first] = await pdfToImages(new Uint8Array(await file.arrayBuffer()), 1600, 1);
        if (!first) throw new Error('PDF のページがありません');
        src = first;
      }
      const {blob, w, h} = await preparePhoto(src);
      const id = await putPhoto({blob, w, h});
      rememberPhotoUrl(id, blob, w, h);
      // 平面図のタブの図の「図に入れる下絵」にする（申請書の枠と平面図のタブは同じ図。ユーザーの指示「相互転記させる」2026-11-10。
      // 前は申請書だけの図＝planPhoto で、平面図のタブには出なかった）。前の図への書き込みは消す（写真と同じ）
      setJob((j) => withPlanImage(j, id, w, h));
    } catch {
      toast(`「${file.name}」を読めませんでした`, 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = () => setJob(withoutPlan);
  // 図への書き込み（PhotoMarkEditor.tsx）。書き込みがなくなったら持たない
  const setMarks = (marks: PhotoMark[]) => setJob(({planMarks: _old, ...j}) => (marks.length ? {...j, planMarks: marks} : j));
  return {put, remove, setMarks, busy};
}

/** ドラッグしているものが写真のファイルか */
const draggable = (e: DragEvent) => [...e.dataTransfer.types].includes('Files');

export type PhotoActions = ReturnType<typeof usePhotoActions>;

/**
 * 写真の欄の枠の中の写真：写真貼付用紙と同じく、向き・大きさを直した形で（枠は 4:3。％で置く）。書き込みも重ねる
 * （paper＝写真貼付用紙の上の写真の大きさ（画素）。線の太さ・文字の大きさを、申請書と同じ割合に縮めて描く）
 */
function Thumb({url, w, h, edit, marks, paper}: {url: string; w: number; h: number; edit?: PhotoEdit; marks?: PhotoMark[]; paper?: {w: number; h: number} | null}) {
  const b = photoPlacement({x: 0, y: 0, w: 400, h: 300}, w, h, edit, 0);
  const vb = photoBounds(b);
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || !marks?.length) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [marks?.length]);
  // 写真貼付用紙の大きさが分からないとき（原本にその写真番号の用紙がない）は、幅 500 画素ほどの写真として描く
  const real = paper ?? {w: 500, h: (500 * vb.h) / (vb.w || 1)};
  const k = (vb.w * (width / 400)) / (real.w || 1);
  return (
    <>
      <img
        src={url}
        alt=""
        draggable={false}
        className="absolute max-w-none"
        style={{left: `${b.x / 4}%`, top: `${b.y / 3}%`, width: `${b.w / 4}%`, height: `${b.h / 3}%`, transform: b.rot ? `rotate(${b.rot}deg)` : undefined, WebkitTouchCallout: 'none'}}
      />
      {marks?.length ? (
        <div ref={ref} className="pointer-events-none absolute inset-0">
          {width > 0 && <MarkLayer marks={marks} w={real.w} h={real.h} k={k} style={{left: (vb.x / 400) * width, top: (vb.y / 400) * width}} />}
        </div>
      ) : null}
    </>
  );
}

export function PhotoBoard({
  job,
  rates,
  sheetNos,
  dates,
  actions,
  onPick,
  onAdd,
  onDropFiles,
  onMark,
  onCamera,
  paperSize,
  headFor,
  tailFor,
  dimsFor,
  footer,
  field,
  active = false,
  onEditFocus,
}: {
  // 改修の内容を入れる所（ShinseiEditor.tsx の useWorks）。前は申請書の一覧の「改修の内容・箇所及び規模」の段と、ここの「改修前の写真に書く内容」の2か所で
  // 入れていた → ここだけにした（ユーザーの指示「二つを一本化する 下の赤枠の方を活かす。」2026-12-04）
  headFor?: (place: Place) => ReactNode; // 箇所の見出しの左：番号・改修場所
  tailFor?: (place: Place) => ReactNode; // 箇所の見出しの右：見積書に入れる・削除
  dimsFor?: (place: Place) => ReactNode; // 写真の下：改修の種類・寸法（横に並べる）
  footer?: ReactNode; // 箇所の下：「＋ 写真を追加する」（箇所を足すプルダウン）「見積書へ連動」
  field?: string; // 申請書の項目の名前（プレビューの「改修の内容」を押すとここへ。data-field）
  active?: boolean; // その項目を入れている（囲む）
  onEditFocus?: () => void; // 改修の内容の欄に入ったとき
  job: Job;
  rates: EstimateRates;
  sheetNos: Set<number> | null; // 原本に写真の用紙のある写真番号（読むまでは null）
  dates: boolean; // 写真の用紙に撮影日の欄がある（苅田町）：枠の上に撮影日の欄を出す
  actions: PhotoActions;
  onPick: (key?: PhotoKey) => void; // 写真のファイルを選ぶ（枠を決めるときは key）
  onAdd?: (key: PhotoKey) => void; // その枠の写真に、写真を足して並べる（「＋ 追加」。usePhotoActions の add）
  // 枠にファイルをドロップしたとき（ShinseiEditor.tsx の dropPhotos：写真のある枠は足して並べる・空いた枠はそこから入れる）。渡さなければ actions.drop（差し替え）
  onDropFiles?: (files: File[], key: PhotoKey) => void;
  onMark?: (key: PhotoKey) => void; // 写真に書き込む（PhotoMarkEditor.tsx）
  // 日付入りカメラで撮る（スマホ・タブレットだけ。key の枠から入れる。color＝写し込む日付の色）。ユーザーの指示「申請書アプリのカメラは、日付入りカメラにする」2026-12-14
  onCamera?: (key: PhotoKey | undefined) => void;
  paperSize?: (key: PhotoKey) => {w: number; h: number} | null; // 写真貼付用紙の上の写真の大きさ（書き込みを同じ割合で描く）
}) {
  const list = photoPlaces(job, rates);
  // 写真番号のない箇所（見積書に行がまだない箇所）も、改修の内容は入れられるようにうしろに並べる（写真の枠は出さない）
  const cards = headFor ? [...list, ...job.places.filter((p) => !list.some((x) => x.place.id === p.id)).map((place) => ({place, no: 0}))] : list;
  const urls = usePhotoUrls(list.flatMap(({place}) => [place.photos?.before ?? '', place.photos?.after ?? '']));
  const [selectedKey, setSelected] = useState<PhotoKey | null>(null);
  // 選んだ写真の箇所がなくなった（申請書の一覧で消した）ら、選んでいないことにする（そのまま別の写真を押すと、入れ替えで押した写真が消えていた）
  const selected = selectedKey && list.some((x) => x.place.id === selectedKey.placeId) ? selectedKey : null;
  const [over, setOver] = useState<string>(''); // 写真のファイルをドラッグして重ねている枠
  // 箇所をつかんでいるとき：動かしている箇所・ずらした量・重ねている箇所
  const [cardDrag, setCardDrag] = useState<{id: string; dx: number; dy: number; over: string | null} | null>(null);
  const holding = useRef(false); // 箇所をつかんでいる（指で動かしても画面をスクロールしない）
  const swallowClick = useRef(false); // 動かし終わったときの click（離した所の写真を選ぶ）を捨てる
  const sectionRef = useRef<HTMLElement>(null);
  const fileDrag = useFileDragging(); // ファイルを画面の上でドラッグしている：枠をみな薄い緑に
  useEffect(() => {
    if (!fileDrag) setOver(''); // 枠の外で離した・やめたとき
  }, [fileDrag]);
  const lastSheet = sheetNos && sheetNos.size ? Math.max(...sheetNos) : 0;
  const same = (a: PhotoKey | null, b: PhotoKey) => !!a && a.placeId === b.placeId && a.slot === b.slot;
  const pick = onPick;
  // 日付入りカメラ：指で使う画面（スマホ・タブレット）だけ出す（パソコンにはふつうカメラがない）
  const touch = useTouchUi();
  const camera = onCamera && touch ? onCamera : undefined;
  // 入れた写真の右下に日付を入れるか（あり・なし）と色は、この端末で覚える（初めは あり・白。カメラの写真もファイルの写真も。
  // ユーザーの指示「ありなしが選べる」「日付のデフォルトは入った状態で、色は白、当日」2026-12-16。入れるのは usePhotoActions の put）
  const [stamp, setStampState] = useState<StampColor>(stampColor);
  const [stamping, setStamping] = useState<boolean>(stampOn);
  const pickStamp = (c: StampColor) => {
    setStampState(c);
    setStampColor(c);
  };
  const pickStamping = (on: boolean) => {
    setStamping(on);
    setStampOn(on);
  };
  // 「＋ 2枚目以降を追加」（上の「📷 写真を選ぶ」の横。ユーザーの指示「2枚目以降の写真を追加するボタン」2026-12-04）：写真のある枠に足して並べる。
  // 写真を選んでいればその枠、写真のある枠が1つだけならその枠。ほかは、足す枠を押してもらう（adding）
  const [adding, setAdding] = useState(false);
  const [swapAsk, setSwapAsk] = useState<{a: PhotoKey; b: PhotoKey} | null>(null); // 写真の入れ替えで、寸法も一緒に動かすか聞いている
  const filled = list.flatMap(({place}) => (['before', 'after'] as const).filter((slot) => place.photos?.[slot]).map((slot): PhotoKey => ({placeId: place.id, slot})));
  const startAdd = () => {
    if (!onAdd) return;
    const to = selected ?? (filled.length === 1 ? filled[0] : null);
    setSelected(null);
    if (to) {
      setAdding(false);
      onAdd(to);
    } else setAdding((a) => !a);
  };
  const press = (key: PhotoKey, filled: boolean) => {
    if (adding) {
      setAdding(false);
      if (filled && onAdd) onAdd(key);
      else pick(key);
      return;
    }
    if (selected && !same(selected, key)) {
      // ほかの箇所の写真と入れ替えるとき、寸法がちがえば、寸法も一緒に動かすか聞く（写真だけ動くと、写真の下の寸法がその写真のものでなくなる。
      // ユーザーの指摘「写真の下に書いてある寸法と、申請書…一覧の寸法が違う時がある。写真を入れ替えたりするとき」2026-12-25）
      const [a, b] = [selected, key].map((k) => list.find((x) => x.place.id === k.placeId)?.place);
      if (a && b && a.id !== b.id && selected.slot === key.slot && photoNoteAuto(a).join() !== photoNoteAuto(b).join()) {
        setSwapAsk({a: selected, b: key});
        return;
      }
      actions.swap(selected, key);
      setSelected(null);
    } else if (same(selected, key)) setSelected(null);
    else if (filled) setSelected(key);
    else pick(key);
  };
  const askLabel = (k: PhotoKey) => {
    const x = list.find((y) => y.place.id === k.placeId);
    return x ? [`${circled(x.no)}${x.place.name || '改修場所'}`, ...photoNoteAuto(x.place)].join('　') : '';
  };
  const answerSwap = (all: boolean) => {
    if (!swapAsk) return;
    if (all) actions.swapPlaces(swapAsk.a.placeId, swapAsk.b.placeId);
    else actions.swap(swapAsk.a, swapAsk.b);
    setSwapAsk(null);
    setSelected(null);
  };
  const selPlace = selected ? list.find((x) => x.place.id === selected.placeId) : undefined;
  const swapPlaces = (a: string, b: string) => {
    actions.swapPlaces(a, b);
    setSelected(null);
  };

  // Ctrl+V：選んでいる枠に写真を貼る（字を打つ欄・ほかの画面が開いているときは、ふつうの貼り付け）。
  // 写真の欄の中で枠を選んでいないときは何もしない（介護保険証の読み取りへ）。ほかの貼り付けより先に受ける（capture）
  const pasteTo = useRef<() => {start?: PhotoKey} | null>(() => null);
  pasteTo.current = () => {
    const active = document.activeElement instanceof HTMLElement && sectionRef.current?.contains(document.activeElement) ? document.activeElement : null;
    const slotKey = active?.closest<HTMLElement>('[data-photo-slot]')?.dataset.photoSlot;
    if (slotKey) {
      const at = slotKey.lastIndexOf(':');
      return {start: {placeId: slotKey.slice(0, at), slot: slotKey.slice(at + 1) as PhotoSlot}};
    }
    if (selected) return {start: selected};
    if (active?.closest('[data-photo-pick]')) return {}; // 「📷 写真を選ぶ」：①から改修前の空いた枠に
    const cardId = active?.closest<HTMLElement>('[data-photo-card]')?.dataset.photoCard;
    const place = cardId ? list.find((x) => x.place.id === cardId)?.place : undefined;
    const slot = place ? (['before', 'after'] as const).find((x) => !place.photos?.[x]) : undefined;
    return place && slot ? {start: {placeId: place.id, slot}} : null;
  };
  // 写真を選んでいるときの Backspace・Delete：その写真を削除（確かめてから。ユーザーの指示「キーボードのbackボタンで写真を削除できるようにする」2026-10-29）
  const removeSelected = useRef<() => void>(() => {});
  removeSelected.current = () => {
    if (!selected || !window.confirm('選んでいる写真を削除しますか？')) return;
    actions.remove(selected);
    setSelected(null);
  };
  // 北九州市（改修前と改修後に同じ写真を入れ、改修後に線を書き込む）：改修後の枠の下の「改修前を複製」
  // （ユーザーの指示「北九州のみ、改修前の写真を改修後の写真に複製する機能をつける」2026-10-29）。改修後に別の写真・書き込みがあるときは確かめてから置きかえる
  const pairs = pairsPhotos(job);
  const copyFromBefore = (place: Place) => {
    const marked = afterDrawn(place);
    if (place.photos?.after && !window.confirm(marked ? '改修後の写真を改修前の写真に置きかえますか？（改修後の書き込みは消えます）' : '改修後の写真を改修前の写真に置きかえますか？')) return;
    actions.copyBefore(place.id);
    setSelected((cur) => (cur && cur.placeId === place.id && cur.slot === 'after' ? null : cur));
  };
  // 写真の右上の × ：その枠の写真を削除（確かめてから。ユーザーの指示「一度貼り付けた写真をけせるように。小さくバツマーク右隅に」2026-10-29）。
  // 北九州市で改修後が改修前をそのまま写したものなら、改修後の同じ写真も一緒に消える（photoPair.ts）ので、そのことも聞く
  const removeOne = (place: Place, key: PhotoKey) => {
    const both = key.slot === 'before' && pairsPhotos(job) && afterMirrors(place);
    if (!window.confirm(both ? 'この写真を削除しますか？（改修後の同じ写真も消えます）' : 'この写真を削除しますか？')) return;
    actions.remove(key);
    if (same(selected, key)) setSelected(null);
  };
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'Backspace' && e.key !== 'Delete') || e.defaultPrevented) return; // プレビューの写真を消したとき（ShinseiPreview.tsx）は消さない
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      removeSelected.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected]);
  const putLatest = useRef(actions.put);
  putLatest.current = actions.put;
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (!e.clipboardData) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (document.querySelector('[role="dialog"]')) return;
      // 平面図の枠を選んでいるときは平面図へ（ShinseiPreview.tsx の PlanSlotView。写真の欄で写真を選んだままでも）
      if (document.activeElement?.closest('[data-plan-slot]')) return;
      const to = pasteTo.current();
      if (!to) return;
      const files = pastedFiles(e.clipboardData, (f) => f.type.startsWith('image/') || f.type === 'application/pdf' || /\.(jpe?g|png|gif|webp|heic|heif|pdf)$/i.test(f.name));
      if (files.length === 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setSelected(null);
      void putLatest.current(files, to.start);
    };
    document.addEventListener('paste', onPaste, true);
    return () => document.removeEventListener('paste', onPaste, true);
  }, []);

  // 指で箇所をつかんでいるあいだは画面をスクロールさせない（touchmove を止める。iPad の Safari でも効くように、はじめから passive でない形で付けておく）
  useEffect(() => {
    const el = sectionRef.current;
    const still = (e: TouchEvent) => {
      if (holding.current && e.cancelable) e.preventDefault();
    };
    el?.addEventListener('touchmove', still, {passive: false});
    return () => el?.removeEventListener('touchmove', still);
  }, []);

  /**
   * 箇所をつかんで（見出しでも写真の上でも）ほかの箇所に重ねて離すと、写真番号を入れ替える（ユーザーの指示「クリックしてそのままドロップしたら入れ替え」）。
   * マウスは押したまま動かすとすぐ。指は見出しならすぐ、写真の上は少し押したままにしてから（すぐに動かしたときは画面のスクロール）。
   * ↻ ◀ ▶・撮影日の欄（data-no-drag）からはつかまない。画面の上下の端に近づけると、ゆっくりスクロールする（遠くの箇所にも届くように）。
   * 動かさずに離したときは、ふつうに押したのと同じ（写真を選ぶ）
   */
  const startCardDrag = (e: ReactPointerEvent<HTMLElement>, id: string) => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || !e.isPrimary || holding.current) return;
    const t = e.target as HTMLElement;
    if (t.closest('[data-no-drag]')) return;
    const pid = e.pointerId;
    const [x0, y0, sy0] = [e.clientX, e.clientY, window.scrollY];
    let last = {x: x0, y: y0};
    // wait＝指で写真の上を押したところ（押したままになるのを待つ）、ready＝つかんだ（動かすとドラッグ）、drag＝動かしている
    let phase: 'wait' | 'ready' | 'drag' = e.pointerType !== 'mouse' && !t.closest('[data-drag-handle]') ? 'wait' : 'ready';
    let timer = 0;
    let frame = 0;
    const targetAt = (x: number, y: number) => {
      for (const node of document.elementsFromPoint(x, y)) {
        const card = node instanceof HTMLElement ? node.closest<HTMLElement>('[data-photo-card]') : null;
        if (card && card.dataset.photoCard !== id) return card.dataset.photoCard ?? null;
      }
      return null;
    };
    const show = () => setCardDrag({id, dx: last.x - x0, dy: last.y - y0 + window.scrollY - sy0, over: phase === 'drag' ? targetAt(last.x, last.y) : null});
    // 画面の上下の端から 48px 以内に入れると、端に近いほど速く（1こまで最大 10px）
    const edgeScroll = () => {
      const edge = 48;
      const v = last.y < edge ? -((edge - last.y) / edge) * 10 : last.y > window.innerHeight - edge ? ((last.y - (window.innerHeight - edge)) / edge) * 10 : 0;
      if (v) {
        window.scrollBy(0, v);
        show();
      }
      frame = requestAnimationFrame(edgeScroll);
    };
    const end = () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      holding.current = false;
      setCardDrag(null);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      last = {x: ev.clientX, y: ev.clientY};
      const far = Math.hypot(last.x - x0, last.y - y0);
      if (phase === 'wait') {
        if (far > 8) end(); // すぐに動かした：画面のスクロール
        return;
      }
      if (phase === 'ready') {
        if (far < 6) return;
        phase = 'drag';
        frame = requestAnimationFrame(edgeScroll);
      }
      show();
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      const target = phase === 'drag' && ev.type === 'pointerup' ? targetAt(ev.clientX, ev.clientY) : null;
      if (phase === 'drag') {
        // マウスを離したときの click は、このすぐあとに続けて来る
        swallowClick.current = true;
        window.setTimeout(() => (swallowClick.current = false), 0);
      }
      end();
      if (target) {
        actions.movePlace(id, target);
        setSelected(null);
      }
    };
    holding.current = phase !== 'wait';
    if (phase === 'wait')
      timer = window.setTimeout(() => {
        phase = 'ready';
        holding.current = true;
        show(); // つかんだ（少し浮かせて見せる）
      }, HOLD_MS);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
  };

  return (
    <section
      ref={sectionRef}
      aria-label="写真"
      data-photo-board
      data-field={field}
      className={`scroll-mt-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm ${active ? 'outline outline-2 -outline-offset-2 outline-sky-500' : ''}`}
      onClickCapture={(e) => {
        if (swallowClick.current) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
      onContextMenu={(e) => {
        if (holding.current) e.preventDefault(); // 指で押したままのとき、写真の保存などのメニューを出さない
      }}
      onDragOver={(e) => {
        if (draggable(e)) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) void actions.put([...e.dataTransfer.files]);
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-bold text-slate-700">{headFor ? '改修の内容・写真' : '📷 写真'}</h2>
        <DropArea name="📷 写真を選ぶ" label="📷 写真を選ぶ" hint="ここにドラッグ＆ドロップ" title="写真をここにドラッグ＆ドロップ（押して選ぶ・Ctrl+V でも）" data-photo-pick onPick={() => pick()} onFiles={(files) => void actions.put(files)} disabled={list.length === 0} className="disabled:opacity-50" />
        {onAdd && (
          <button
            type="button"
            disabled={filled.length === 0}
            aria-pressed={adding}
            onClick={startAdd}
            title="写真のある枠に、2枚目・3枚目の写真を足して並べる"
            className={`self-stretch rounded-lg border-2 px-3 py-1 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 disabled:opacity-50 ${
              adding ? 'border-emerald-600 bg-emerald-100 text-emerald-900' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            ＋ 2枚目以降を追加
          </button>
        )}
        {camera && (
          <Btn color="white" className="min-h-11 px-4 text-sm" disabled={list.length === 0} onClick={() => camera(undefined)} title={stamping ? '日付入りカメラで撮る（右下に今日の日付）' : 'カメラで撮る（日付なし）'}>
            📷 カメラで撮る
          </Btn>
        )}
        {list.length > 0 && (
          <>
            <span role="group" aria-label="写真の日付" title="入れた写真の右下に日付を入れる（写真ごとに下の「📅 日付」でも）" className="flex items-center gap-1 text-xs text-slate-600">
              日付
              {([true, false] as const).map((on) => (
                <button
                  key={String(on)}
                  type="button"
                  aria-pressed={stamping === on}
                  onClick={() => pickStamping(on)}
                  className={`flex min-h-11 items-center rounded-md border px-2.5 text-sm ${stamping === on ? 'border-sky-600 bg-sky-50 text-sky-900 ring-2 ring-sky-200' : 'border-slate-300 bg-white text-slate-700'}`}
                >
                  {on ? 'あり' : 'なし'}
                </button>
              ))}
            </span>
            <span role="group" aria-label="日付の色" className={`flex items-center gap-1 text-xs text-slate-600 ${stamping ? '' : 'hidden'}`}>
              色
              {(['red', 'white'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={stamp === c}
                  onClick={() => pickStamp(c)}
                  className={`flex min-h-11 items-center gap-1 rounded-md border px-2.5 text-sm ${stamp === c ? 'border-sky-600 bg-sky-50 text-sky-900 ring-2 ring-sky-200' : 'border-slate-300 bg-white text-slate-700'}`}
                >
                  <span className={`inline-block h-3.5 w-3.5 rounded-full ring-1 ring-slate-400 ${c === 'red' ? 'bg-[#ff2a1a]' : 'bg-white'}`} />
                  {c === 'red' ? '赤' : '白'}
                </button>
              ))}
            </span>
          </>
        )}
        {actions.busy > 0 && (
          <span role="status" className="text-xs text-slate-500">
            写真を入れています…
          </span>
        )}
        {list.length === 0 && !footer && <span className="text-xs text-slate-500">改修の箇所を入れると、写真を貼れます</span>}
      </div>
      {adding && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-emerald-50 px-3 py-1.5 text-sm text-emerald-900" role="status" aria-label="写真を足す">
          <span>写真を足す枠（写真）を押してください</span>
          <Btn small color="white" className="touch:min-h-11 touch:px-4 touch:text-sm" onClick={() => setAdding(false)}>
            やめる
          </Btn>
        </div>
      )}
      {selected && selPlace && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-sky-50 px-3 py-1.5 text-sm text-sky-900" role="status" aria-label="選んでいる写真">
          <span>
            {circled(selPlace.no)}
            {selPlace.place.name}の{SLOT_LABEL[selected.slot]}
            ：入れ替える枠を押してください
          </span>
          <Btn small color="white" className="touch:min-h-11 touch:px-4 touch:text-sm" onClick={() => pick(selected)}>
            差し替え
          </Btn>
          {onAdd && (
            <Btn small color="white" className="touch:min-h-11 touch:px-4 touch:text-sm" title="この枠に写真を足して並べる" onClick={() => onAdd(selected)}>
              ＋ 追加
            </Btn>
          )}
          <Btn
            small
            color="white"
            className="touch:min-h-11 touch:px-4 touch:text-sm"
            onClick={() => {
              actions.remove(selected);
              setSelected(null);
            }}
          >
            削除
          </Btn>
          <Btn small color="white" className="touch:min-h-11 touch:px-4 touch:text-sm" onClick={() => setSelected(null)}>
            やめる
          </Btn>
        </div>
      )}
      {cards.length > 0 && (
        // 箇所ごと：見出し（番号・改修場所・◀ ▶・削除）→ 写真（改修前・改修後）→ 改修の内容（種類・寸法を横に）と写真に書く内容。
        // 前は左に見出しと「写真に書く内容」を縦に積んでいた（ユーザーの指示「申請内容は横長にして、縦にスクロール幅を狭くする」2026-12-04）
        <div role="list" aria-label="改修の箇所" className="mt-2 grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(min(22rem,100%),1fr))]">
          {cards.map(({place, no}) => {
            const dragging = cardDrag?.id === place.id;
            const target = cardDrag?.over === place.id;
            const i = list.findIndex((x) => x.place.id === place.id);
            const prev = i >= 0 ? list[i - 1] : undefined;
            const next = i >= 0 ? list[i + 1] : undefined;
            const auto = photoNoteAuto(place);
            return (
              <div
                key={place.id}
                role="listitem"
                aria-label={`${no ? circled(no) : ''}${place.name || '改修場所'}`}
                data-place={place.id}
                data-photo-card={no ? place.id : undefined}
                onPointerDown={no ? (e) => startCardDrag(e, place.id) : undefined}
                className={`@container relative select-none rounded-lg border p-2 ${target ? 'border-emerald-500 ring-4 ring-emerald-500/60' : 'border-slate-200'} ${dragging ? 'z-30 bg-white opacity-90 shadow-xl' : ''}`}
                style={dragging && cardDrag ? {transform: `translate(${cardDrag.dx}px, ${cardDrag.dy}px)`, pointerEvents: 'none', WebkitTouchCallout: 'none'} : {WebkitTouchCallout: 'none'}}
              >
                <div role={no ? 'group' : undefined} aria-label={no ? `${circled(no)}${place.name}の写真` : undefined} className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* つかむ所：指でもすぐにつかめる（指で動かしてもページが動かないように touch-none） */}
                    {no > 0 && (
                      <span
                        data-drag-handle
                        className="flex h-9 w-5 shrink-0 cursor-grab touch-none items-center justify-center text-slate-400 active:cursor-grabbing touch:w-7"
                        title="ドラッグしてほかの写真番号と入れ替え"
                      >
                        <span aria-hidden>⠿</span>
                      </span>
                    )}
                    {headFor ? (
                      <span data-no-drag className="contents" onFocus={onEditFocus}>
                        {headFor(place)}
                      </span>
                    ) : (
                      <b className="min-w-0 flex-1 truncate text-sm text-slate-800">
                        {circled(no)} {place.name || '（改修場所）'}
                      </b>
                    )}
                    {no > 0 && (
                      <div data-no-drag className="flex shrink-0 gap-1">
                        {/* 隣の写真番号と入れ替える（押すだけ。iPad でも） */}
                        <button
                          type="button"
                          disabled={!prev}
                          onClick={() => prev && swapPlaces(place.id, prev.place.id)}
                          className="h-9 w-8 shrink-0 touch-manipulation rounded-md border border-slate-300 bg-white text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-30 touch:h-10 touch:w-10 touch:text-base"
                          title="前の写真番号と入れ替え"
                          aria-label={prev ? `${circled(no)}${place.name}と${circled(prev.no)}${prev.place.name}を入れ替える` : '前の写真番号なし'}
                        >
                          ◀
                        </button>
                        <button
                          type="button"
                          disabled={!next}
                          onClick={() => next && swapPlaces(place.id, next.place.id)}
                          className="h-9 w-8 shrink-0 touch-manipulation rounded-md border border-slate-300 bg-white text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-30 touch:h-10 touch:w-10 touch:text-base"
                          title="次の写真番号と入れ替え"
                          aria-label={next ? `${circled(no)}${place.name}と${circled(next.no)}${next.place.name}を入れ替える` : '次の写真番号なし'}
                        >
                          ▶
                        </button>
                      </div>
                    )}
                    {tailFor && (
                      <span data-no-drag className="contents" onFocus={onEditFocus}>
                        {tailFor(place)}
                      </span>
                    )}
                    {no > 0 && sheetNos && !sheetNos.has(no) && <span className="basis-full text-[11px] text-amber-700">{lastSheet ? `Excel の写真の用紙は${circled(lastSheet)}まで` : 'Excel に写真の用紙なし'}</span>}
                  </div>
                  {no > 0 && (
                    <div className="min-w-0">
                      <div className="grid min-w-0 grid-cols-[repeat(2,minmax(0,12rem))] gap-1.5">
                        {(['before', 'after'] as const).map((slot) => {
                          const key = {placeId: place.id, slot};
                          const id = place.photos?.[slot];
                          const photo = id ? urls[id] : undefined;
                          const edit = place.photoEdits?.[slot];
                          const k = `${place.id}:${slot}`;
                          return (
                            <div key={slot} className="min-w-0">
                              {/* 撮影日は写真の上（ユーザーの指示「位置を変更。写真の下に、写真を編集ボタンを設置。分かりやすくする」2026-12-04。前は写真の下にあり、「✏️ 写真を編集」が写真から離れていた） */}
                              {dates && (
                                // 日付が切れないように、「改修前撮影日」「改修後撮影日」は欄の上・日付の欄は枠の幅いっぱい。直すと全部の写真の同じ撮影日が同じ日に
                                <label data-no-drag className="mb-1 block text-[11px] text-slate-600">
                                  {SLOT_LABEL[slot]}撮影日
                                  <input
                                    type="date"
                                    value={place.photoDates?.[slot] || photoDay(job, rates, slot)}
                                    onChange={(e) => actions.setDate(slot, e.target.value)}
                                    className="mt-0.5 block h-7 w-full min-w-0 rounded border border-slate-300 px-1 text-xs text-slate-800 touch:h-9 touch:text-sm"
                                    aria-label={`${circled(no)}${place.name} ${SLOT_LABEL[slot]}撮影日`}
                                  />
                                </label>
                              )}
                              <div className="relative">
                                <button
                                  type="button"
                                  aria-label={`${circled(no)}${place.name} ${SLOT_LABEL[slot]}`}
                                  aria-pressed={same(selected, key)}
                                  data-photo-slot={k}
                                  data-drop={over === k ? 'over' : fileDrag ? 'ready' : undefined}
                                  onDragOver={(e) => {
                                    if (!draggable(e)) return;
                                    e.preventDefault();
                                    setOver(k);
                                  }}
                                  onDragLeave={() => setOver((o) => (o === k ? '' : o))}
                                  onDrop={(e) => {
                                    setOver('');
                                    if (onDropFiles) {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (e.dataTransfer.files.length) onDropFiles([...e.dataTransfer.files], key);
                                    } else actions.drop(e, key);
                                    setSelected(null);
                                  }}
                                  onClick={() => press(key, !!id)}
                                  className={`relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-md text-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                                    same(selected, key)
                                      ? 'ring-4 ring-sky-500'
                                      : over === k
                                        ? 'ring-4 ring-emerald-500'
                                        : id
                                          ? `bg-slate-100 hover:ring-2 hover:ring-emerald-500 ${fileDrag ? 'ring-2 ring-emerald-400' : 'ring-1 ring-slate-300'}`
                                          : `border-2 border-dashed hover:border-emerald-500 hover:bg-emerald-50 ${fileDrag ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-slate-400 text-slate-600'}`
                                  } ${(selected && !same(selected, key)) || adding ? 'cursor-copy' : ''} ${adding && id ? '!ring-4 !ring-emerald-500' : ''}`}
                                >
                                  {photo ? (
                                    <Thumb url={photo.url} w={photo.w} h={photo.h} edit={edit} marks={place.photoMarks?.[slot]} paper={paperSize?.(key)} />
                                  ) : photo === null ? (
                                    <span className="px-2 text-amber-800">この端末にない写真</span>
                                  ) : id ? (
                                    '…'
                                  ) : (
                                    // 空いた枠：ドラッグ＆ドロップ・貼り付けができることが分かるように（狭い画面＝スマホは押して選ぶだけなので出さない）。
                                    // 「ドラッグ＆ドロップ」と言葉で書き、水色の札にして目に入るように（ユーザーの指示「写真をドラッグ&ドロップできることがわかるようにする」2026-12-04。
                                    // 前は小さな字の「📷 ドロップ・Ctrl+V」だけで、気づきにくかった）
                                    <span className="flex flex-col items-center gap-1 px-1">
                                      <span className="text-sm font-bold">＋ {SLOT_LABEL[slot]}</span>
                                      <span data-drop-hint className="flex flex-col items-center rounded-md bg-sky-50 px-2 py-1 leading-tight text-sky-900 ring-1 ring-sky-300 max-sm:hidden">
                                        <span className="text-[11px]">🖼️ 写真をここに</span>
                                        <span className="text-xs font-bold">ドラッグ＆ドロップ</span>
                                      </span>
                                      <span className="text-[10px] leading-tight text-slate-500 max-sm:hidden">押して選ぶ・Ctrl+V でも</span>
                                    </span>
                                  )}
                                  {id && <span className="absolute left-1 top-1 rounded bg-white/85 px-1 text-[10px] font-bold text-slate-700">{SLOT_LABEL[slot]}</span>}
                                  {/* 写真のある枠は足して並べる（2枚目・3枚目。ユーザーの指示「2枚目いこうもドロップしたら添付できるようにする」2026-12-02） */}
                                  {over === k && <DropOverlay text={id ? (onDropFiles ? 'ここに離す（足して並べる）' : 'ここに離す（差し替え）') : 'ここに離す'} />}
                                </button>
                                {/* 右に 90°回す（押すたびに。iPad でもすぐに。続けて押しても画面が拡大しないように touch-manipulation） */}
                                {id && (
                                  <button
                                    type="button"
                                    data-no-drag
                                    onClick={() => actions.setEdit(key, turn(edit, 1), photo ?? undefined)}
                                    className="absolute right-1 top-7 flex h-8 w-8 touch-manipulation items-center justify-center rounded-full bg-white/90 text-lg touch:h-10 touch:w-10 touch:text-xl leading-none text-slate-700 shadow ring-1 ring-slate-300 hover:bg-white hover:text-emerald-700"
                                    title="右に回す"
                                    aria-label={`${circled(no)}${place.name} ${SLOT_LABEL[slot]}を右に回す`}
                                  >
                                    ↻
                                  </button>
                                )}
                                {/* 写真の上の鉛筆のマークからも編集できる（ユーザーの指示「写真の上の鉛筆マークでもどちらでも編集できるようにする」2026-12-04。
                                    下の「✏️ 写真を編集」と同じ画面を開く。↻ の左） */}
                                {id && photo && onMark && (
                                  <button
                                    type="button"
                                    data-no-drag
                                    onClick={() => onMark(key)}
                                    className="absolute right-10 top-7 flex h-8 w-8 touch-manipulation items-center justify-center rounded-full bg-white/90 text-base leading-none text-slate-700 shadow ring-1 ring-slate-300 hover:bg-white hover:text-emerald-700 touch:right-12 touch:h-10 touch:w-10 touch:text-lg"
                                    title="写真を編集（線・矢印・文字の書き込み、向き・明るさ）"
                                    aria-label={`${circled(no)}${place.name} ${SLOT_LABEL[slot]}に書き込む`}
                                  >
                                    ✏️
                                  </button>
                                )}
                                {/* 写真を消す：右上の隅の小さな ×（枠の角に重ねる。押すと確かめてから削除。removeOne）。↻ は × と左上の「改修前」に重ならないよう少し下（top-7） */}
                                {id && (
                                  <button
                                    type="button"
                                    data-no-drag
                                    onClick={() => removeOne(place, key)}
                                    className="absolute -right-1.5 -top-1.5 z-[1] flex h-6 w-6 touch-manipulation items-center justify-center rounded-full bg-white text-sm leading-none text-slate-600 shadow ring-1 ring-slate-400 hover:bg-slate-100 hover:text-slate-900 touch:h-7 touch:w-7 touch:text-base"
                                    title="写真を削除"
                                    aria-label={`${circled(no)}${place.name} ${SLOT_LABEL[slot]}の写真を削除`}
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                              {/* 写真の下：「✏️ 写真を編集」（線・矢印・文字の書き込み、向き・明るさ。写真の上の鉛筆のマークと同じ画面。ユーザーの指示
                                  「鉛筆マークではなく、写真を編集するボタンをつくり、視覚的にわかりやすくする」2026-12-04）と、
                                  「＋ 追加」（その枠に写真を足して並べる。ユーザーの指示「こっちからも写真を追加するのボタンも加えるようにしてください」2026-12-04） */}
                              {id && (
                                <div data-no-drag className="mt-1 flex flex-wrap gap-1">
                                  {photo && onMark && (
                                    <Btn
                                      small
                                      color="blue"
                                      // 写真のすぐ下で目に入るように、青い地・大きめの字・高め（「分かりやすくする」2026-12-04）
                                      className="min-h-9 min-w-0 flex-[3] whitespace-nowrap !px-1.5 !text-sm touch:min-h-10"
                                      title="写真に線・矢印・文字を書き込む、向き・明るさを直す"
                                      aria-label={`${circled(no)}${place.name} ${SLOT_LABEL[slot]}の写真を編集`}
                                      onClick={() => onMark(key)}
                                    >
                                      ✏️ 写真を編集
                                    </Btn>
                                  )}
                                  {onAdd && (
                                    <Btn
                                      small
                                      color="white"
                                      className="min-h-9 min-w-0 flex-1 whitespace-nowrap !px-1.5 touch:min-h-10 touch:text-sm"
                                      title={`${SLOT_LABEL[slot]}の写真を足して並べる（2枚目・3枚目）`}
                                      aria-label={`${circled(no)}${place.name} ${SLOT_LABEL[slot]}に写真を追加`}
                                      onClick={() => {
                                        setSelected(null);
                                        setAdding(false);
                                        onAdd(key);
                                      }}
                                    >
                                      ＋ 追加
                                    </Btn>
                                  )}
                                </div>
                              )}
                              {/* 写真の右下の日付（日付入りカメラの日付）：「📅 日付」で入れる・外す、日付の欄で直す（初めは今日。その写真の撮影日があればその日）、
                                  丸で赤・白。ユーザーの指示「とった時点から右下に表示されるようにする。ありなしが選べるのと、日付もいじれるようにする。（デフォルトは当日）」2026-12-16 */}
                              {id && photo && (
                                <StampRow
                                  label={`${circled(no)}${place.name} ${SLOT_LABEL[slot]}`}
                                  stamp={stampOf(place.photoMarks?.[slot])}
                                  onChange={(iso, color) => actions.setStamp(key, iso, color)}
                                  start={() => place.photoDates?.[slot] || photoDay(job, rates, slot) || todayStamp()}
                                  color={stamp}
                                />
                              )}
                              {/* 空いた枠の下：日付入りカメラで、この枠に撮る（スマホ・タブレット） */}
                              {!id && camera && (
                                <Btn
                                  small
                                  color="white"
                                  data-no-drag
                                  className="mt-1 w-full min-h-10 text-sm"
                                  aria-label={`${circled(no)}${place.name} ${SLOT_LABEL[slot]}をカメラで撮る`}
                                  onClick={() => {
                                    setSelected(null);
                                    camera(key);
                                  }}
                                >
                                  📷 撮る
                                </Btn>
                              )}
                              {/* 北九州市：改修前の写真を改修後に複製（改修後の枠の下。改修後が改修前と同じ写真のままなら出さない。copyFromBefore） */}
                              {slot === 'after' && pairs && place.photos?.before && !afterMirrors(place) && (
                                <Btn
                                  small
                                  color="white"
                                  data-no-drag
                                  className="mt-1 w-full touch:min-h-10 touch:text-sm"
                                  title="改修前の写真を改修後に複製する（線を書き込んでイメージ図に）"
                                  onClick={() => copyFromBefore(place)}
                                >
                                  改修前を複製
                                </Btn>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {/* 写真の下：改修の種類・寸法（申請書の「改修の内容」と見積書に入る）と、改修前の写真の横に書く内容（自動の文＝改修の種類・寸法と、手で足す行。
                      ユーザーの指示「自動入力 手すり L=800mm H=600mm、追加 手入力 ベースプレート L=800mm」。改修前だけ＝工務店さんに内容を伝えるためのもの） */}
                  <div data-no-drag className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs">
                    {dimsFor && <div onFocus={onEditFocus}>{dimsFor(place)}</div>}
                    {no > 0 && (
                      <div className={`flex flex-wrap items-start gap-x-2 gap-y-1 ${dimsFor ? 'mt-1.5 border-t border-slate-200 pt-1.5' : ''}`} role="group" aria-label={`${circled(no)}${place.name} 改修前の写真に書く内容`}>
                        <span className="pt-1 text-[11px] font-bold text-slate-600">改修前の写真に書く内容</span>
                        {auto.length > 0 && (
                          <span className="pt-0.5 text-slate-700">
                            <span className="mr-1.5 text-[11px] text-slate-500">自動</span>
                            {auto.join('　')}
                          </span>
                        )}
                        <label className="flex min-w-[12rem] flex-1 items-start gap-1 text-[11px] text-slate-600">
                          <span className="whitespace-nowrap pt-1.5">追加</span>
                          <textarea
                            rows={Math.max(1, (place.photoNote ?? '').split('\n').length)}
                            value={place.photoNote ?? ''}
                            onChange={(e) => actions.setNote(place.id, e.target.value)}
                            placeholder="ベースプレート　L=800mm"
                            className="block w-full min-w-0 resize-y rounded border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-800"
                            aria-label={`${circled(no)}${place.name} 改修前の写真に書く内容の追加`}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {swapAsk && (
        <Modal title="写真を入れ替えます" onClose={() => setSwapAsk(null)}>
          <div className="space-y-1 text-sm text-slate-700">
            <p>{askLabel(swapAsk.a)}</p>
            <p>{askLabel(swapAsk.b)}</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Btn color="softGreen" onClick={() => answerSwap(true)}>
              場所・寸法も一緒に入れ替える
            </Btn>
            <Btn color="white" onClick={() => answerSwap(false)}>
              写真だけ入れ替える
            </Btn>
          </div>
        </Modal>
      )}
      {footer && (
        <div className="mt-2" onFocus={onEditFocus}>
          {footer}
        </div>
      )}
    </section>
  );
}

/**
 * 写真の右下の日付（日付入りカメラの日付）を入れる・外す・直す（写真の欄の写真の下）。
 * 「📅 日付」を押すと入る（日付は start、色は今の上の段の色）・もう一度押すと外す。入っている間は日付の欄と色（赤・白）
 */
function StampRow({label, stamp, onChange, start, color}: {label: string; stamp: PhotoMark | undefined; onChange: (iso: string, color?: StampColor) => void; start: () => string; color: StampColor}) {
  const iso = stampIso(stamp?.text);
  const c = stamp ? stampColorOf(stamp) : color;
  return (
    // 日付の欄は次の行に幅いっぱい（写真の枠の幅では、ボタンと同じ行だと年が切れた）
    <div data-no-drag className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
      <button
        type="button"
        aria-pressed={!!stamp}
        aria-label={`${label}の写真に日付を入れる`}
        title={stamp ? '写真の右下の日付を外す' : '写真の右下に日付を入れる'}
        onClick={() => onChange(stamp ? '' : start(), color)}
        className={`flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border px-1.5 text-xs touch:h-10 touch:text-sm ${stamp ? 'border-sky-600 bg-sky-50 text-sky-900 ring-1 ring-sky-200' : 'border-slate-300 bg-white text-slate-600'}`}
      >
        📅 日付
      </button>
      {stamp && (
        <>
          <input
            type="date"
            value={iso}
            onChange={(e) => e.target.value && onChange(e.target.value)}
            className="order-last h-8 min-w-0 basis-full rounded border border-slate-300 px-1 text-xs text-slate-800 touch:h-10 touch:text-sm"
            aria-label={`${label}の写真の日付`}
          />
          <button
            type="button"
            aria-label={`${label}の写真の日付の色（今は${c === 'red' ? '赤' : '白'}）`}
            title="日付の色を替える（赤・白）"
            onClick={() => onChange(iso, c === 'red' ? 'white' : 'red')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-slate-500 touch:h-10 touch:w-10"
          >
            <span className="inline-block h-4 w-4 rounded-full ring-1 ring-slate-300" style={{background: `#${STAMP_HEX[c]}`}} />
          </button>
        </>
      )}
    </div>
  );
}
