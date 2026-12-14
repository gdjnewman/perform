import Dexie, { type Table } from 'dexie';
import type {
  AmrapSession,
  AmrapTemplate,
  BodyMetric,
  CardioSession,
  Exercise,
  KneeLog,
  MobilityRoutine,
  MobilitySession,
  Photo,
  Readiness,
  ScheduleOverride,
  Settings,
  TrainingBlock,
  Workout,
  WorkoutTemplate,
} from './types';
import { AMRAPS, EXERCISES, ROUTINES, SEED_VERSION, TEMPLATES, defaultSettings } from './seed';

export const DB_NAME = 'perform';
/** Bump with every new `this.version(n)` below. Backups record it. */
export const SCHEMA_VERSION = 2;

/** Schema v1 – the original layout. Kept verbatim so migrations can be tested. */
export const SCHEMA_V1 = {
  exercises: 'id',
  templates: 'id',
  amrapTemplates: 'id',
  routines: 'id',
  workouts: 'id, dateKey, status, templateId, startedAt',
  amraps: 'id, dateKey, status, signature, startedAt',
  mobility: 'id, dateKey, status',
  cardio: 'id, dateKey',
  kneeLogs: 'id, dateKey, at, context',
  readiness: 'id, dateKey',
  body: 'id, dateKey, at',
  blocks: 'id, startDate',
  settings: 'id',
};
/** Schema v2 – adds local progress photos and per-date schedule overrides (rescheduling). */
export const SCHEMA_V2 = { ...SCHEMA_V1, photos: 'id, dateKey', overrides: 'dateKey' };

export class PerformDB extends Dexie {
  exercises!: Table<Exercise, string>;
  templates!: Table<WorkoutTemplate, string>;
  amrapTemplates!: Table<AmrapTemplate, string>;
  routines!: Table<MobilityRoutine, string>;
  workouts!: Table<Workout, string>;
  amraps!: Table<AmrapSession, string>;
  mobility!: Table<MobilitySession, string>;
  cardio!: Table<CardioSession, string>;
  kneeLogs!: Table<KneeLog, string>;
  readiness!: Table<Readiness, string>;
  body!: Table<BodyMetric, string>;
  blocks!: Table<TrainingBlock, string>;
  settings!: Table<Settings, string>;
  photos!: Table<Photo, string>;
  overrides!: Table<ScheduleOverride, string>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores(SCHEMA_V1);
    this.version(2)
      .stores(SCHEMA_V2)
      .upgrade(async (tx) => {
        // v1 settings had no weekly Zone 2 target / reminder fields.
        await tx
          .table('settings')
          .toCollection()
          .modify((s: Partial<Settings>) => {
            if (s.zone2WeeklyTargetMin == null) s.zone2WeeklyTargetMin = 60;
            if (s.eveningReminderTime == null) s.eveningReminderTime = '19:30';
            if (s.remindersOn == null) s.remindersOn = true;
          });
        // v1 workouts stored no updatedAt; backfill from end/start time.
        await tx
          .table('workouts')
          .toCollection()
          .modify((w: Partial<Workout>) => {
            if (w.updatedAt == null) w.updatedAt = w.endedAt ?? w.startedAt ?? Date.now();
          });
      });

    this.on('populate', (tx) => {
      tx.table('exercises').bulkAdd(EXERCISES);
      tx.table('templates').bulkAdd(TEMPLATES.map((t) => ({ ...t, updatedAt: Date.now() })));
      tx.table('amrapTemplates').bulkAdd(AMRAPS.map((t) => ({ ...t, updatedAt: Date.now() })));
      tx.table('routines').bulkAdd(ROUTINES.map((t) => ({ ...t, updatedAt: Date.now() })));
      tx.table('settings').add(defaultSettings());
    });
  }
}

export let db = new PerformDB();

/** Tests only: point the app at a different database. */
export function _setDb(d: PerformDB) {
  db = d;
}

/**
 * Runs on every launch. Adds any library items introduced by app updates WITHOUT
 * overwriting user edits, and guarantees a settings row exists.
 */
export async function ensureSeed(d: PerformDB = db) {
  await d.transaction('rw', [d.exercises, d.templates, d.amrapTemplates, d.routines, d.settings], async () => {
    let s = await d.settings.get('main');
    if (!s) {
      s = defaultSettings();
      await d.settings.put(s);
    }
    if ((s.seedVersion ?? 0) < SEED_VERSION) {
      const have = new Set(await d.exercises.toCollection().primaryKeys());
      await d.exercises.bulkAdd(EXERCISES.filter((e) => !have.has(e.id)));
      for (const [table, items] of [
        [d.templates, TEMPLATES],
        [d.amrapTemplates, AMRAPS],
        [d.routines, ROUTINES],
      ] as const) {
        const keys = new Set(await (table as Table<{ id: string }, string>).toCollection().primaryKeys());
        const missing = (items as { id: string }[]).filter((i) => !keys.has(i.id));
        if (missing.length) await (table as Table<{ id: string }, string>).bulkAdd(missing);
      }
      await d.settings.update('main', { seedVersion: SEED_VERSION });
    }
  });
}

export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* ignore */
  }
  return null;
}
