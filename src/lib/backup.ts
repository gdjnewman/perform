import { db, SCHEMA_VERSION, type PerformDB } from '../db/db';
import type { Photo, Workout } from '../db/types';
import { setVolume } from './calc';

export const TABLES = [
  'exercises', 'templates', 'amrapTemplates', 'routines', 'workouts', 'amraps', 'mobility',
  'cardio', 'kneeLogs', 'readiness', 'body', 'blocks', 'settings', 'overrides', 'photos',
] as const;
type TableName = (typeof TABLES)[number];

export interface Backup {
  app: 'PERFORM';
  schemaVersion: number;
  exportedAt: string;
  tables: Partial<Record<TableName, unknown[]>>;
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

async function dataUrlToBlob(u: string): Promise<Blob> {
  const [head, data] = u.split(',');
  const mime = /data:(.*?);base64/.exec(head)?.[1] ?? 'image/jpeg';
  const bin = atob(data);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export async function exportBackup(includePhotos = true, d: PerformDB = db): Promise<Backup> {
  const tables: Backup['tables'] = {};
  for (const t of TABLES) {
    if (t === 'photos') {
      if (!includePhotos) continue;
      const photos = await d.photos.toArray();
      tables.photos = await Promise.all(photos.map(async (p) => ({ ...p, blob: await blobToDataUrl(p.blob) })));
      continue;
    }
    tables[t] = await (d[t] as unknown as { toArray(): Promise<unknown[]> }).toArray();
  }
  return { app: 'PERFORM', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), tables };
}

export function validateBackup(x: unknown): asserts x is Backup {
  const b = x as Backup;
  if (!b || typeof b !== 'object' || b.app !== 'PERFORM' || typeof b.tables !== 'object') throw new Error('This file is not a PERFORM backup.');
  if (typeof b.schemaVersion !== 'number' || b.schemaVersion > SCHEMA_VERSION)
    throw new Error('This backup was made by a newer version of PERFORM. Update the app first.');
  for (const [k, v] of Object.entries(b.tables)) {
    if (!(TABLES as readonly string[]).includes(k)) throw new Error(`Unknown table "${k}" in backup.`);
    if (!Array.isArray(v)) throw new Error(`Table "${k}" is malformed.`);
  }
  if (!Array.isArray(b.tables.settings) || !b.tables.settings.length) throw new Error('Backup has no settings.');
}

/** Upgrade older backup formats to the current schema before import. */
export function migrateBackup(b: Backup): Backup {
  const out: Backup = JSON.parse(JSON.stringify(b));
  if (out.schemaVersion < 2) {
    out.tables.settings = (out.tables.settings ?? []).map((s) => ({ zone2WeeklyTargetMin: 60, eveningReminderTime: '19:30', remindersOn: true, ...(s as object) }));
    out.tables.workouts = (out.tables.workouts ?? []).map((w) => {
      const x = w as Partial<Workout>;
      return { ...x, updatedAt: x.updatedAt ?? x.endedAt ?? x.startedAt ?? Date.now() };
    });
    out.tables.photos ??= [];
    out.tables.overrides ??= [];
    out.schemaVersion = 2;
  }
  return out;
}

/** Replace all local data with the backup, atomically. */
export async function restoreBackup(raw: unknown, d: PerformDB = db) {
  validateBackup(raw);
  const b = migrateBackup(raw);
  const photos = await Promise.all(
    ((b.tables.photos ?? []) as (Omit<Photo, 'blob'> & { blob: string })[]).map(async (p) => ({ ...p, blob: await dataUrlToBlob(p.blob) })),
  );
  await d.transaction('rw', TABLES.map((t) => d[t]), async () => {
    for (const t of TABLES) {
      await d[t].clear();
      const rows = t === 'photos' ? photos : (b.tables[t] ?? []);
      if (rows.length) await (d[t] as unknown as { bulkPut(r: unknown[]): Promise<unknown> }).bulkPut(rows);
    }
  });
  return { counts: Object.fromEntries(TABLES.map((t) => [t, (b.tables[t] ?? []).length])) };
}

// ---------------- CSV ----------------
const esc = (v: unknown) => {
  if (v == null) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(esc).join(',')).join('\r\n');

export async function csvExports(d: PerformDB = db): Promise<Record<string, string>> {
  const workouts = (await d.workouts.toArray()).sort((a, b) => a.startedAt - b.startedAt);
  const sets: unknown[][] = [['date', 'workout', 'exercise', 'exercise_id', 'load_type', 'set', 'warmup', 'done', 'weight_kg', 'reps', 'seconds', 'rir', 'rpe', 'volume_kg', 'knee_discomfort', 'note']];
  for (const w of workouts)
    for (const e of w.exercises)
      e.sets.forEach((s, i) =>
        sets.push([w.dateKey, w.name, e.name, e.exerciseId, e.loadType, i + 1, s.warmup, s.done, s.weight, s.reps, s.seconds, s.rir, s.rpe, setVolume(s, e.loadType), e.kneeDiscomfort, s.note]),
      );
  const amraps = await d.amraps.toArray();
  const am: unknown[][] = [['date', 'name', 'status', 'rounds', 'partial_items', 'items_per_round', 'avg_hr', 'max_hr', 'rpe', 'notes']];
  for (const a of amraps) am.push([a.dateKey, a.name, a.status, a.rounds, a.partial, a.items.length, a.avgHr, a.maxHr, a.rpe, a.notes]);
  const cardio = await d.cardio.toArray();
  const cr: unknown[][] = [['date', 'activity', 'duration_min', 'avg_hr', 'max_hr', 'distance_km', 'avg_power_w', 'rpe', 'knee_discomfort', 'notes']];
  for (const c of cardio) cr.push([c.dateKey, c.activity, c.durationMin, c.avgHr, c.maxHr, c.distanceKm, c.avgPower, c.rpe, c.kneeDiscomfort, c.notes]);
  const knees = await d.kneeLogs.toArray();
  const kn: unknown[][] = [['date', 'time', 'context', 'side', 'pain', 'stiffness', 'swelling', 'clicking', 'locking', 'giving_way', 'flexion_deg', 'full_extension', 'notes']];
  for (const k of knees)
    for (const [side, s] of [['left', k.left], ['right', k.right]] as const)
      kn.push([k.dateKey, new Date(k.at).toLocaleTimeString(), k.context, side, s.pain, s.stiffness, s.swelling, s.clicking, s.locking, s.givingWay, s.flexionDeg, s.fullExtension, k.notes]);
  const body = await d.body.toArray();
  const bd: unknown[][] = [['date', 'weight_kg', 'body_fat_pct', 'waist_cm', 'chest_cm', 'arm_cm', 'thigh_cm', 'notes']];
  for (const b of body) bd.push([b.dateKey, b.weight, b.bodyFat, b.waist, b.chest, b.arm, b.thigh, b.notes]);
  const mob = await d.mobility.toArray();
  const mb: unknown[][] = [['date', 'routine', 'status', 'items_done', 'items_skipped', 'items_total']];
  for (const m of mob) mb.push([m.dateKey, m.name, m.status, m.items.filter((i) => i.done).length, m.items.filter((i) => i.skipped).length, m.items.length]);
  return {
    'perform-sets.csv': toCsv(sets),
    'perform-amrap.csv': toCsv(am),
    'perform-cardio.csv': toCsv(cr),
    'perform-knee.csv': toCsv(kn),
    'perform-body.csv': toCsv(bd),
    'perform-mobility.csv': toCsv(mb),
  };
}

export function download(name: string, content: string | Blob, type = 'application/json') {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** iCalendar file with weekly recurring reminders – reminders your phone's calendar delivers reliably. */
export function buildIcs(events: { title: string; weekday: number; time: string; minutes: number }[]) {
  const codes = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PERFORM//EN', 'CALSCALE:GREGORIAN'];
  events.forEach((e, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + ((e.weekday - d.getDay() + 7) % 7));
    const [h, m] = e.time.split(':').map(Number);
    const pad = (n: number) => String(n).padStart(2, '0');
    const ds = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(h)}${pad(m)}00`;
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m + e.minutes);
    const de = `${end.getFullYear()}${pad(end.getMonth() + 1)}${pad(end.getDate())}T${pad(end.getHours())}${pad(end.getMinutes())}00`;
    lines.push('BEGIN:VEVENT', `UID:perform-${i}-${stamp}@perform`, `DTSTAMP:${stamp}Z`, `DTSTART:${ds}`, `DTEND:${de}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${codes[e.weekday]}`, `SUMMARY:${e.title}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${e.title}`, 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
