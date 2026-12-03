/** Local calendar dates and times. Avoids `new Date("YYYY-MM-DDTHH:mm")`, which Safari rejects. */

function pad(value: number) {
  return String(value).padStart(2, '0');
}

export function toDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toTimeInputValue(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toLocalDatetimeValue(date: Date): string {
  return `${toDateInputValue(date)}T${toTimeInputValue(date)}:${pad(date.getSeconds())}`;
}

/** `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm[:ss]` in the user's local timezone. */
export function parseLocalDatetime(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(value.trim());
  if (!match) return null;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4] ?? 0),
    Number(match[5] ?? 0),
    Number(match[6] ?? 0),
    0,
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseDateInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return parseLocalDatetime(value);
}

export function combineDateAndTime(date: Date, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Number.isFinite(hours) ? hours : 0,
    Number.isFinite(minutes) ? minutes : 0,
    0,
    0,
  );
}

export function todayDateInputValue() {
  return toDateInputValue(new Date());
}
