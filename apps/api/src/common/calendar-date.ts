/** Rwanda does not observe daylight saving. Site date fields are Kigali calendar days. */
const KIGALI_OFFSET_MS = 2 * 60 * 60 * 1000;

function calendarParts(value: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) {
    throw new Error('invalid calendar date');
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) {
    throw new Error('invalid calendar date');
  }
  return { y, m, d };
}

/** 00:00 in Kigali on the given calendar day. */
export function kigaliDayStart(value: string): Date {
  const { y, m, d } = calendarParts(value);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - KIGALI_OFFSET_MS);
}

/** 00:00 in Kigali on the day after the given calendar day. */
export function kigaliDayEndExclusive(value: string): Date {
  const { y, m, d } = calendarParts(value);
  return new Date(Date.UTC(y, m - 1, d + 1, 0, 0, 0) - KIGALI_OFFSET_MS);
}
