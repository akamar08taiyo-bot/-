// 介護保険証から読んだ項目を、様邸（申請書・理由書・見積書と同じ Job）に入れる。確かめる画面（CardDialog）の行もここで決める。
// 被保険者番号・氏名・住所は見積書・申請書・理由書の共通の欄、フリガナ・生年月日・性別・郵便番号・要介護・認定有効期間・保険者番号・負担割合・
// 居宅介護支援事業所（理由書の作成者の事業所）は申請書の項目（ShinseiInfo）。特定福祉用具へは tokuteiLink.ts で同じ値を渡す

import {eraOf, INSURER_INFO, NO_SHINSEI} from './estimateForms.ts';
import type {CardInfo, CardKey, CardRead} from './hokensho.ts';
import {warekiText} from './riyu.ts';
import {toKatakana} from './util.ts';
import type {Insurer, Job, ShinseiInfo} from './types.ts';
import {addressOfZip, isZipHead, withoutDoubledHead, zipCandidates, zipLabel} from './zip.ts';

/** 確かめる画面の1行（いくつかの項目をまとめたもの＝生年月日・認定有効期間） */
export type CardField = 'insuredNo' | 'kana' | 'name' | 'birth' | 'gender' | 'zip' | 'address' | 'care' | 'careTerm' | 'insurer' | 'insurerNo' | 'office' | 'burden';

export const CARD_FIELDS: {field: CardField; label: string; keys: CardKey[]}[] = [
  {field: 'insuredNo', label: '被保険者番号', keys: ['insuredNo']},
  {field: 'kana', label: 'フリガナ', keys: ['kana']},
  {field: 'name', label: '氏名', keys: ['name']},
  {field: 'birth', label: '生年月日', keys: ['era', 'birthY', 'birthM', 'birthD']},
  {field: 'gender', label: '性別', keys: ['gender']},
  {field: 'zip', label: '郵便番号', keys: ['zip']},
  {field: 'address', label: '住所', keys: ['address']},
  {field: 'care', label: '要介護状態区分', keys: ['care']},
  {field: 'careTerm', label: '認定の有効期間', keys: ['careFrom', 'careTo']},
  {field: 'insurer', label: '保険者', keys: ['insurer']},
  {field: 'insurerNo', label: '保険者番号', keys: ['insurerNo']},
  {field: 'office', label: '居宅介護支援事業所', keys: ['office']},
  {field: 'burden', label: '利用者負担の割合', keys: ['burden']},
];

/**
 * 確かめる画面で郵便番号・住所を直したとき、もう一方も入れる（申請書の欄と同じ決まり。zip.ts の withZipAddress・withAddressZip。
 * ユーザーの指示「介護保険証読み取り画面でも、郵便番号も入力したら⇄読み取れるように」2026-10-30）：
 * 郵便番号は7けたで「824-0043」の形に。住所が空か郵便番号から入れたままなら、郵便番号の住所（の頭）を入れる。
 * 住所を直したら、郵便番号が空か前の住所の番号のままなら、1つに決まる番号を入れる。also：一緒に変えた行
 */
export function linkZipAddress(prev: CardInfo, patch: Partial<CardInfo>): {info: CardInfo; also: CardField[]} {
  const info = {...prev, ...patch};
  const also: CardField[] = [];
  if (patch.zip !== undefined && patch.zip !== prev.zip) {
    if (patch.zip.normalize('NFKC').replace(/\D/g, '').length === 7) info.zip = zipLabel(patch.zip);
    const addr = addressOfZip(patch.zip);
    if (addr && addr !== prev.address && (!prev.address.trim() || isZipHead(prev.address))) {
      info.address = addr;
      also.push('address');
    }
  }
  if (patch.address !== undefined && patch.address !== prev.address) {
    info.address = withoutDoubledHead(patch.address, info.zip);
    const zipNow = zipLabel(prev.zip);
    const fromBefore = !!zipNow && zipCandidates(prev.address).some((h) => h.zip === zipNow);
    const hits = zipCandidates(info.address);
    if (hits.length === 1 && hits[0].zip !== zipNow && (!zipNow || fromBefore)) {
      info.zip = hits[0].zip;
      also.push('zip');
    }
  }
  return {info, also};
}

/** 読んだ値で郵便番号か住所の片方だけが読めたとき、もう一方を入れる（確かめる画面を開いたとき） */
export function fillZipAddress(info: CardInfo): CardInfo {
  if (info.zip.trim() && !info.address.trim()) return linkZipAddress({...info, zip: ''}, {zip: info.zip}).info;
  if (info.address.trim() && !info.zip.trim()) return linkZipAddress({...info, address: ''}, {address: info.address}).info;
  return info;
}

/** 和暦の生年月日の文字（「昭和13年4月14日」） */
export const birthText = (v: Pick<CardInfo, 'era' | 'birthY' | 'birthM' | 'birthD'>) => (v.era && v.birthY ? `${v.era}${v.birthY}年${v.birthM}月${v.birthD}日` : '');

// 和暦は理由書と同じ（令和は2019年5月1日から。2019年1〜4月は平成31年）
export const termText = (from: string, to: string) => (from || to ? `${warekiText(from)}～${warekiText(to)}` : '');

/** 様邸の今の値（確かめる画面で、読んだ値と並べる） */
export function currentOf(job: Job): CardInfo {
  const s: ShinseiInfo = {...NO_SHINSEI, ...job.shinsei};
  return {
    insuredNo: job.insuredNo,
    insurerNo: s.insurerNo,
    insurer: job.insurer ?? '',
    insurerName: job.insurer ? INSURER_INFO[job.insurer].name : '',
    kana: s.kana,
    name: job.customer,
    zip: s.zip,
    address: job.address,
    // 元号を選んでいない生年月日は、申請書と同じく昭和（空のままだと「今の値なし」になり、たしかでない読みで上書きしていた）
    era: s.birthY ? eraOf(s) : s.era,
    birthY: s.birthY,
    birthM: s.birthM,
    birthD: s.birthD,
    gender: s.gender,
    care: s.care,
    careFrom: s.careFrom,
    careTo: s.careTo,
    office: s.reasonOffice,
    burden: s.burden,
    burdenFrom: '',
    burdenTo: '',
  };
}

/** 同じ値か（全角半角・空白のちがいは同じ） */
export const sameText = (a: string, b: string) => a.normalize('NFKC').replace(/\s/g, '') === b.normalize('NFKC').replace(/\s/g, '');

/** 確かめる画面の行に出す値（そろえた文字。同じかどうかの比べにも使う） */
export function fieldText(v: CardInfo, f: CardField): string {
  switch (f) {
    case 'birth':
      return birthText(v);
    case 'careTerm':
      return termText(v.careFrom, v.careTo);
    case 'insurer':
      return v.insurer ? INSURER_INFO[v.insurer].name : '';
    case 'burden':
      return v.burden ? `${v.burden}割` : '';
    default:
      return String(v[f]).replace(/[ \t]+/g, ' ').trim();
  }
}

/**
 * はじめから入れる（チェックする）行：読めた値が今とちがい、今が空か、読めた値がたしか（形に合う）なとき。
 * 今の値があって、読めた値がたしかでないときは入れない（読み違いで上書きしない）。保険者は今が空のときだけ（様式が変わるため）
 */
export function defaultPicks(job: Job, read: CardInfo, unsure: CardKey[]): Set<CardField> {
  const cur = currentOf(job);
  const out = new Set<CardField>();
  for (const {field, keys} of CARD_FIELDS) {
    const v = fieldText(read, field);
    if (!v) continue;
    const now = fieldText(cur, field);
    if (sameText(now, v)) continue;
    if (field === 'insurer' && job.insurer) continue;
    // 今の住所が読んだ住所で始まる（建物名・部屋番号まで入っている）ときは、短くしない
    if (field === 'address' && now.normalize('NFKC').replace(/\s/g, '').startsWith(v.normalize('NFKC').replace(/\s/g, ''))) continue;
    const sure = !keys.some((k) => unsure.includes(k));
    if (!now || sure) out.add(field);
  }
  return out;
}

/** 選んだ行の値を様邸に入れる（申請書・理由書・見積書に同時に出る） */
export function applyCard(job: Job, v: CardInfo, picks: Set<CardField>): Job {
  const s: ShinseiInfo = {...NO_SHINSEI, ...job.shinsei};
  let next: Job = {...job};
  const sh: Partial<ShinseiInfo> = {};
  for (const f of picks) {
    switch (f) {
      case 'insuredNo':
        // 全角の数字（確かめる画面で日本語入力のまま打ち直した「０００…」）も数字に
        {
          // 「H」で始まる番号（生活保護の40〜64歳の方）は H を残す
          const h = /^H(\d{1,9})$/.exec(v.insuredNo.normalize('NFKC').replace(/[\s-]/g, '').toUpperCase());
          next.insuredNo = h ? `H${h[1].padStart(9, '0')}` : v.insuredNo.normalize('NFKC').replace(/\D/g, '');
        }
        break;
      case 'name':
        next.customer = v.name.trim();
        break;
      case 'address':
        next.address = v.address.trim();
        break;
      case 'kana':
        sh.kana = toKatakana(v.kana).trim(); // 読んだ値の画面でひらがなに打ち直しても全角カタカナで入れる
        break;
      case 'birth':
        // 申請書の元号は明治・大正・昭和（平成生まれは元号を空にして、年月日だけ）
        sh.era = v.era === '平成' ? '' : (v.era as ShinseiInfo['era']);
        sh.birthY = v.birthY;
        sh.birthM = v.birthM;
        sh.birthD = v.birthD;
        break;
      case 'gender':
        sh.gender = v.gender;
        break;
      case 'zip':
        sh.zip = v.zip;
        break;
      case 'care':
        sh.care = v.care;
        break;
      case 'careTerm':
        sh.careFrom = v.careFrom;
        sh.careTo = v.careTo;
        break;
      case 'insurerNo':
        sh.insurerNo = v.insurerNo.normalize('NFKC').replace(/\D/g, '').slice(0, 8);
        break;
      case 'office':
        sh.reasonOffice = v.office.trim();
        break;
      case 'burden':
        sh.burden = v.burden;
        break;
      case 'insurer':
        if (v.insurer) next = {...next, insurer: v.insurer as Insurer, form: INSURER_INFO[v.insurer as Insurer].form};
        break;
    }
  }
  next.shinsei = {...s, ...sh};
  return next;
}

// ---------------------------------------------------------------- 追加で読み取る（2026-10-23）
// 1回で読めなかった所を、確かめる画面に2枚目の画像（保険証・負担割合証）を入れて足す
// （ユーザーの指示「１回でよみ取れない場合は、追加で読み取れるようにもする」）

/**
 * 追加で読んだ値を足すか：空の欄は足す。たしかでない欄は、たしかな読みに替える（同じ読みが2回でもたしか）。たしかな欄・手で直した欄（呼ぶ側で除く）はそのまま。
 * take：値を替える、sure：足したあとのたしかさ。null：何もしない
 */
function addOne(now: string, nowSure: boolean, add: string, addSure: boolean, same: (a: string, b: string) => boolean): {take: boolean; sure: boolean} | null {
  if (!add) return null;
  if (!now) return {take: true, sure: addSure};
  if (nowSure) return null;
  if (same(now, add)) return {take: false, sure: true};
  return addSure ? {take: true, sure: true} : null;
}

/** 追加で読んだ結果を、確かめる画面の値（保険証にもある項目）に足す。edited：手で直した欄（変えない）。changed：値・たしかさの変わった欄 */
export function addCardRead(cur: CardInfo, unsure: CardKey[], edited: ReadonlySet<CardField>, add: CardRead): {info: CardInfo; unsure: CardKey[]; changed: CardField[]} {
  const info: CardInfo = {...cur};
  let un = [...unsure];
  const changed: CardField[] = [];
  for (const {field, keys} of CARD_FIELDS) {
    if (edited.has(field)) continue;
    const r = addOne(fieldText(cur, field), !keys.some((k) => unsure.includes(k)), fieldText(add.info, field), !keys.some((k) => add.unsure.includes(k)), sameText);
    if (!r) continue;
    if (r.take) {
      for (const k of keys) (info as Record<string, unknown>)[k] = add.info[k];
      if (field === 'insurer') info.insurerName = add.info.insurerName;
      if (field === 'burden') [info.burdenFrom, info.burdenTo] = [add.info.burdenFrom, add.info.burdenTo];
    }
    un = un.filter((k) => !keys.includes(k));
    if (!r.sure) un.push(...keys);
    changed.push(field);
  }
  return {info, unsure: un, changed};
}
