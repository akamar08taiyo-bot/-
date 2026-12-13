// 日付はすべて「この端末のタイムゾーン」で扱う。
// toISOString() は UTC なので、日本時間 0:00〜8:59 の記録が前日扱いになる。日付の判定には使わない。
// 食事・間食などの datetime は従来どおり ISO（UTC）で保存し、比較時に localDateOf() でローカル日付へ変換する。

const pad2 = (n: number) => String(n).padStart(2, '0');

export function toLocalDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayStr(): string {
  return toLocalDateStr(new Date());
}

// 'YYYY-MM-DD' をローカル時刻の 0:00 として解釈する（new Date('YYYY-MM-DD') は UTC 扱いになるため使わない）。
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

// 保存済みの ISO 日時（UTC）を、この端末のローカル日付 'YYYY-MM-DD' に変換する。
export function localDateOf(isoDatetime: string): string {
  const d = new Date(isoDatetime);
  if (Number.isNaN(d.getTime())) return isoDatetime.slice(0, 10);
  return toLocalDateStr(d);
}

export function addDays(dateStr: string, n: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + n);
  return toLocalDateStr(d);
}

// b - a の日数（夏時間の影響を受けないよう、暦日だけで計算する）。
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

// その日を含む週の月曜日。
export function startOfWeek(dateStr: string): string {
  const day = parseLocalDate(dateStr).getDay(); // 0=日
  return addDays(dateStr, day === 0 ? -6 : 1 - day);
}

const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];

export function weekdayJa(dateStr: string): string {
  return WEEKDAYS_JA[parseLocalDate(dateStr).getDay()];
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function formatDateJa(value: string): string {
  const d = DATE_ONLY.test(value) ? parseLocalDate(value) : new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
