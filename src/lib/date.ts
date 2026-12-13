// 端末の時刻（日本なら日本時間）での日付 YYYY-MM-DD。
// toISOString() は UTC の日付になるため、日本では午前0時〜9時の間「前の日」になっていた。
export function localDateStr(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayStr(): string {
  return localDateStr();
}

// ISO の日時（UTC で保存している）が、端末の時刻で day（YYYY-MM-DD）の日のものか。
// 文字列の先頭を比べると、朝9時より前の記録が前の日の扱いになる。
export function isOnLocalDay(datetime: string, day: string): boolean {
  const d = new Date(datetime);
  return Number.isNaN(d.getTime()) ? datetime.startsWith(day) : localDateStr(d) === day;
}

export function formatDateJa(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
