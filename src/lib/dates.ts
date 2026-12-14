// All dates use the device's local timezone. A "dateKey" is local YYYY-MM-DD.
const pad = (n: number) => String(n).padStart(2, '0');

export function dateKey(d: Date | number = new Date()): string {
  const x = typeof d === 'number' ? new Date(d) : d;
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

export function parseKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(k: string, n: number): string {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

/** Whole days from a to b (b - a), DST-safe. */
export function daysBetween(a: string, b: string): number {
  const da = parseKey(a);
  const db = parseKey(b);
  return Math.round((Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) - Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);
}

/** Monday of the week containing k. */
export function weekStart(k: string = dateKey()): string {
  const d = parseKey(k);
  const dow = (d.getDay() + 6) % 7; // Mon=0
  return addDays(k, -dow);
}

export function weekDays(k: string = dateKey()): string[] {
  const s = weekStart(k);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
}

export function weekday(k: string): number {
  return parseKey(k).getDay();
}

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function fmtDate(k: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return parseKey(k).toLocaleDateString(undefined, opts);
}

export function fmtClock(ms: number): string {
  const neg = ms < 0;
  const t = Math.max(0, Math.round(Math.abs(ms) / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const body = h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  return neg ? `-${body}` : body;
}

export function fmtMin(ms: number): string {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export type Period = '7d' | '30d' | '8w' | '3m' | '6m' | '1y' | 'all';
export const PERIODS: { id: Period; label: string; days: number | null }[] = [
  { id: '7d', label: '7D', days: 7 },
  { id: '30d', label: '30D', days: 30 },
  { id: '8w', label: '8W', days: 56 },
  { id: '3m', label: '3M', days: 91 },
  { id: '6m', label: '6M', days: 182 },
  { id: '1y', label: '1Y', days: 365 },
  { id: 'all', label: 'All', days: null },
];
export function periodStart(p: Period, today = dateKey()): string {
  const d = PERIODS.find((x) => x.id === p)!.days;
  return d == null ? '0000-01-01' : addDays(today, -(d - 1));
}
