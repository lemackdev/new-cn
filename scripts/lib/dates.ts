export const MONTHS_PT = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** Index = JS getUTCDay() (0 = Sunday). */
const WEEKDAYS_PT = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function isRealDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Normalized weekday key ("segunda", "terca", ...) for an ISO date, or null when invalid. */
export function weekdayKey(iso: string): string | null {
  if (!isRealDate(iso)) return null;
  const dt = new Date(`${iso}T00:00:00Z`);
  return WEEKDAYS_PT[dt.getUTCDay()] ?? null;
}

/** Normalizes "Segunda-feira", "terça", "sábado" ... to the same keys as weekdayKey. */
export function normalizeWeekday(text: string): string | null {
  const t = stripAccents(text.trim().toLowerCase()).replace(/-?feira$/, '');
  return WEEKDAYS_PT.includes(t) ? t : null;
}

/** Sortable key: "YYYY-MM-DDTHH:MM" (missing time = 00:00). null when date unknown. */
export function sortKey(date: unknown, time: unknown): string | null {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return `${date}T${typeof time === 'string' ? time : '00:00'}`;
}
