// プレビュー・印刷の欄の文字を、ブラウザに実際に出た大きさで測って、欄に入りきらなければ必ず縮める（はみ出し・切れを出さない決まり）。
// ユーザーの指示「商品名などがはみ出ている。絶対にないようにルール化する。工事費見積もりなども同様に同じルール化として必ず守る」2026-11-03
// （苅田町の申請書のプレビューで、福祉用具名の「ミドルSPワンタッチ プレミアム」・製造事業者名の「パナソニックエイジフリー」「太陽シルバーサービス㈱」が欄の右で切れていた）。
// ShinseiPreview.tsx の fitScale は字の幅を canvas で見積もって字の大きさを決めるが、ブラウザの「最小フォントサイズ」の設定（小さい字を大きく出す）・
// 字体の置きかわり・行の高さの違いで、見積もりより大きく出ることがある。そこで描いたあとに欄（data-fit）の中身（data-fit-inner）の出た幅・高さを測り、
// 欄より大きければ transform で縮める（transform は最小フォントサイズの設定に左右されない）。入る欄はそのまま。住宅改修の見積書の print/shrinkCells.ts と同じ考え。
// 欄の幅は、となりの空いた欄へはみ出してよい分を足した幅（shinseiPreview.ts の rect）なので、その幅を超えたら必ず縮めてよい。

/** root の中の data-fit の欄の文字を、欄の中に収める。読み書きをまとめて、レイアウトの計算は2回だけ */
export function fitTexts(root: ParentNode | null | undefined): number {
  if (!root) return 0;
  const boxes = Array.from(root.querySelectorAll<HTMLElement>('[data-fit]'));
  const inners = boxes.map((b) => b.querySelector<HTMLElement>(':scope > [data-fit-inner]'));
  // 1. 書く：前の縮めを外す
  for (const el of inners) {
    if (!el || !el.style.transform) continue;
    el.style.transform = '';
    el.style.transformOrigin = '';
  }
  // 2. 読む：欄の内側の大きさと、中身の出た大きさ（はみ出した分も）
  const sizes = boxes.map((b, i) => {
    const el = inners[i];
    if (!el) return null;
    const cs = getComputedStyle(b);
    const availW = b.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    const availH = b.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    return {availW, availH, needW: Math.max(el.scrollWidth, el.offsetWidth), needH: Math.max(el.scrollHeight, el.offsetHeight)};
  });
  // 3. 書く：入りきらない欄だけ縮める。横にはみ出した行は欄の左から並ぶ（CSS の決まり）ので左を基点に、そうでなければ欄の揃え方の位置を基点に
  let n = 0;
  sizes.forEach((z, i) => {
    const el = inners[i];
    if (!z || !el || z.availW <= 0 || z.availH <= 0) return;
    const overW = z.needW > z.availW + 0.5;
    const overH = z.needH > z.availH + 0.5;
    if (!overW && !overH) return;
    const k = Math.floor(Math.min(1, z.availW / z.needW, z.availH / z.needH) * 1000) / 1000;
    const b = boxes[i];
    const h = overW ? 'left' : (b.dataset.fit ?? 'center');
    const v = b.dataset.fitV ?? 'center';
    el.style.transformOrigin = `${h} ${v}`;
    el.style.transform = `scale(${k})`;
    n++;
  });
  return n;
}

let centerCtx: CanvasRenderingContext2D | null | undefined;
const inkCache = new Map<string, number | null>();
const INK_PX = 200;
/**
 * その字体で、字（漢字）の上下のまん中が、字の並ぶ線（ベースライン）からどれだけ上にあるか（字の大きさの何倍か）。測れなければ null。
 * 小さい字で測ると答えが1画素きざみに丸まるので、大きい字（200px）で測って字の大きさで割る
 */
function inkCenterEm(font: string): number | null {
  const hit = inkCache.get(font);
  if (hit !== undefined) return hit;
  let em: number | null = null;
  try {
    if (centerCtx === undefined) centerCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
    if (centerCtx) {
      centerCtx.font = font;
      const m = centerCtx.measureText('国');
      const v = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 / INK_PX;
      // 漢字のまん中は、ふつうベースラインの 0.3〜0.5 倍上。大きく外れたら測りそこない
      if (Number.isFinite(v) && v > 0.15 && v < 0.65) em = v;
    }
  } catch {
    em = null;
  }
  inkCache.set(font, em);
  return em;
}

/**
 * 欄の中身の箱（data-fit-inner）の字体を、中の字と同じ字体にする（fitTexts の前に呼ぶ）。
 * 中身の箱には字の大きさだけが付いていて、字体は紙の外の字体（画面のゴシック）のままだった。行の箱は「箱の字体の行」と「字の字体の行」を
 * 並べた高さになるので、2つの字体の上の高さ・下の高さがちがうと、行の箱が 1.2 倍より高くなり、字が欄のまん中から上か下にずれた
 * （見出しの「品名・数量」が 22px の欄で 1.4px 上。ユーザーの指示「品目、数量などの項目名は、上下中央揃えにする」2026-12-08）
 */
export function strutFonts(root: ParentNode | null | undefined): void {
  if (!root || typeof getComputedStyle === 'undefined') return;
  const inners = Array.from(root.querySelectorAll<HTMLElement>('[data-fit] > [data-fit-inner]'));
  const fams = inners.map((el) => {
    const span = el.querySelector<HTMLElement>('span');
    return span ? getComputedStyle(span).fontFamily : '';
  });
  inners.forEach((el, i) => {
    if (fams[i] && el.style.fontFamily !== fams[i]) el.style.fontFamily = fams[i];
  });
}

/**
 * 上下中央の欄（data-fit-v="center"）の字を、欄の上下のまん中に置く（strutFonts・fitTexts のあとに呼ぶ。fitTexts の縮めに足す）。
 * ユーザーの指示「品目、数量などの項目名は、上下中央揃えにする」2026-12-08。CSS の中央揃えは「行の箱」を欄のまん中に置くだけで、字は行の箱の中で
 * 字体の上の高さ・下の高さと端数の丸めで決まる所に出る。原本の字体でも、印刷で見出しの字の上のすき間 2.7px・下のすき間 6.1px と上に寄っていた。
 * そこで字体・字の大きさごとに1回だけ、欄の中身の写しで「行の箱のまん中」と「漢字のまん中」（ベースラインの位置を実際に測る＋字の形は canvas で測る）
 * の差を測り、その分だけ字を動かす（em で書くので、画面の縮小・拡大に左右されない）。測れない端末では何もしない。答えは動かした欄の数
 */
export function centerTexts(root: ParentNode | null | undefined): number {
  if (!root || typeof getComputedStyle === 'undefined') return 0;
  const boxes = Array.from(root.querySelectorAll<HTMLElement>('[data-fit][data-fit-v="center"]'));
  // 1. 読む：欄ごとの字体・字の大きさ（中の最初の字のかたまり）
  const items = boxes.map((b) => {
    const el = b.querySelector<HTMLElement>(':scope > [data-fit-inner]');
    const span = el?.querySelector<HTMLElement>('span');
    if (!el || !span || !span.textContent?.trim()) return null;
    const cs = getComputedStyle(span);
    return {el, span, font: `${cs.fontStyle} ${cs.fontWeight} ${INK_PX}px ${cs.fontFamily}`, key: `${cs.fontStyle}|${cs.fontWeight}|${cs.fontSize}|${cs.fontFamily}`};
  });
  // 2. 字体・字の大きさごとに、中身の写し（字は「国」1字＋ベースラインを測る印＋1em を測る印）を置く
  const probes = new Map<string, {box: HTMLElement; base: HTMLElement; em: HTMLElement; ink: number}>();
  for (const it of items) {
    if (!it || probes.has(it.key)) continue;
    const ink = inkCenterEm(it.font);
    if (ink === null || !it.el.parentElement) continue;
    const box = it.el.cloneNode(false) as HTMLElement;
    box.removeAttribute('data-fit-inner');
    box.style.cssText += ';position:absolute;left:0;top:0;visibility:hidden;transform:none;padding:0;white-space:pre;';
    const ch = it.span.cloneNode(false) as HTMLElement;
    ch.textContent = '国';
    const base = document.createElement('span');
    base.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline;';
    const em = document.createElement('span');
    em.style.cssText = 'position:absolute;left:0;top:0;width:1em;height:1em;';
    ch.appendChild(em); // 字のかたまりの字の大きさの 1em
    box.append(ch, base);
    it.el.parentElement.appendChild(box);
    probes.set(it.key, {box, base, em, ink});
  }
  // 3. 読む：行の箱のまん中から漢字のまん中までの差（em）
  const shift = new Map<string, number>();
  for (const [key, p] of probes) {
    const B = p.box.getBoundingClientRect();
    const em = p.em.getBoundingClientRect().height;
    const baseline = p.base.getBoundingClientRect().bottom;
    if (!(em > 0) || !(B.height > 0)) continue;
    const dy = (B.top + B.height / 2 - (baseline - p.ink * em)) / em; // ＋なら字を下へ
    // 字の大きさの半分より大きいずれは、測りそこないとみて動かさない
    if (Number.isFinite(dy) && Math.abs(dy) < 0.5) shift.set(key, Math.round(dy * 1000) / 1000);
  }
  // 4. 書く：写しを消し、字を動かす（fitTexts の縮めは残す。fitTexts は呼ぶたびに transform を外してから縮めるので、重ねがけにならない）
  for (const p of probes.values()) p.box.remove();
  let n = 0;
  for (const it of items) {
    const dy = it ? shift.get(it.key) : undefined;
    if (!it || !dy) continue;
    const scale = /scale\([^)]*\)/.exec(it.el.style.transform)?.[0] ?? '';
    const k = scale ? parseFloat(scale.slice(6)) || 1 : 1;
    it.el.style.transform = `translateY(${Math.round(dy * k * 1000) / 1000}em)${scale ? ` ${scale}` : ''}`;
    n++;
  }
  return n;
}

/** 字体を読み終わったら（字の幅が変わる）、もう一度収める。外すときの関数を返す */
export function refitOnFonts(fit: () => void): () => void {
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!fonts) return () => {};
  let live = true;
  const again = () => {
    if (live) fit();
  };
  void fonts.ready.then(again);
  fonts.addEventListener?.('loadingdone', again);
  return () => {
    live = false;
    fonts.removeEventListener?.('loadingdone', again);
  };
}
