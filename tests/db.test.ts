import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { PerformDB, SCHEMA_V1, _setDb, db as liveDb, ensureSeed } from '../src/db/db';
import { EXERCISES, TEMPLATES } from '../src/db/seed';
import { csvExports, exportBackup, migrateBackup, restoreBackup, validateBackup } from '../src/lib/backup';
import { buildSessionExercise, startAmrap, startWorkout } from '../src/lib/actions';
import { dateKey } from '../src/lib/dates';

let n = 0;
const fresh = async () => {
  const d = new PerformDB(`test-${++n}`);
  await d.open();
  _setDb(d);
  return d;
};
let db: PerformDB;
beforeEach(async () => {
  db = await fresh();
});

describe('seed', () => {
  it('starts with the prescribed programme and an empty history', async () => {
    expect(await db.exercises.count()).toBe(EXERCISES.length);
    const t = await db.templates.toArray();
    expect(t.map((x) => x.id).sort()).toEqual(['A', 'B', 'C']);
    const sets = t.reduce((a, x) => a + x.exercises.reduce((b, e) => b + e.sets, 0), 0);
    expect(sets).toBe(45);
    const lowerIds = new Set(EXERCISES.filter((e) => e.region === 'lower').map((e) => e.id));
    expect(t.reduce((a, x) => a + x.exercises.filter((e) => lowerIds.has(e.exerciseId)).reduce((b, e) => b + e.sets, 0), 0)).toBe(15);
    expect(t.every((x) => x.exercises.length === 5)).toBe(true);
    expect(await db.workouts.count()).toBe(0);
    expect(await db.kneeLogs.count()).toBe(0);
    const s = await db.settings.get('main');
    expect(s?.profile.name).toBe('');
    expect(s?.profile.considerations).toEqual([]);
    const r = await db.routines.get('rehab-full');
    expect(r?.blocks.reduce((a, b) => a + b.targetMin, 0)).toBe(20);
    const am = await db.amrapTemplates.toArray();
    expect(am.every((a) => a.durationSec === 900 && a.items.length === 4)).toBe(true);
  });
  it('no high-impact or excluded movements are in AMRAPs', async () => {
    const ex = new Map(EXERCISES.map((e) => [e.id, e]));
    for (const a of await db.amrapTemplates.toArray()) for (const i of a.items) expect(ex.get(i.exerciseId)?.region).not.toBe('lower');
    const banned = /back squat|bulgarian|lunge|jump|\brun/i;
    expect(EXERCISES.filter((e) => banned.test(e.name))).toEqual([]);
  });
  it('ensureSeed adds new library items without overwriting user edits', async () => {
    await db.exercises.update('romanian-deadlift', { instructions: 'my physio cue' });
    await db.exercises.delete('plank');
    await db.settings.update('main', { seedVersion: 0 });
    await ensureSeed(db);
    expect((await db.exercises.get('romanian-deadlift'))?.instructions).toBe('my physio cue');
    expect(await db.exercises.get('plank')).toBeTruthy();
  });
});

describe('migrations', () => {
  it('upgrades a v1 database to v2 keeping all records', async () => {
    const name = `mig-${Date.now()}`;
    const v1 = new Dexie(name);
    v1.version(1).stores(SCHEMA_V1);
    await v1.open();
    await v1.table('settings').add({ id: 'main', profile: { name: 'Old', goals: [], considerations: [] }, theme: 'dark', onboarded: true, schedule: {}, seedVersion: 1 });
    await v1.table('workouts').add({ id: 'w1', templateId: 'A', name: 'Full Body A', dateKey: '2025-06-02', startedAt: 1000, endedAt: 5000, status: 'completed', exercises: [] });
    await v1.table('exercises').add({ ...EXERCISES[0] });
    v1.close();

    const v2 = new PerformDB(name);
    await v2.open();
    expect(v2.verno).toBe(2);
    const s = await v2.settings.get('main');
    expect(s?.profile.name).toBe('Old');
    expect(s?.zone2WeeklyTargetMin).toBe(60);
    expect(s?.eveningReminderTime).toBe('19:30');
    const w = await v2.workouts.get('w1');
    expect(w?.updatedAt).toBe(5000);
    expect(await v2.photos.count()).toBe(0);
    await v2.overrides.put({ dateKey: '2025-06-03', plan: { day: 'A', evening: null } });
    expect(await v2.overrides.count()).toBe(1);
    v2.close();
  });
});

describe('workouts', () => {
  it('prefills weights/reps from the last completed session of the same variation, never marks done', async () => {
    const id1 = await startWorkout('A', '2026-01-05');
    const w1 = (await db.workouts.get(id1))!;
    expect(w1.exercises).toHaveLength(5);
    expect(w1.exercises[0].sets.every((s) => s.weight == null && !s.done)).toBe(true);
    w1.exercises[0].sets.forEach((s, i) => Object.assign(s, { weight: 70, reps: 10 - i, rir: 2, done: true }));
    w1.status = 'completed';
    await db.workouts.put(w1);
    const id2 = await startWorkout('A', '2026-01-12');
    const w2 = (await db.workouts.get(id2))!;
    expect(w2.exercises[0].sets.map((s) => [s.weight, s.reps, s.done])).toEqual([[70, 10, false], [70, 9, false], [70, 8, false]]);
    expect(w2.exercises[0].suggestion?.kind).toBe('reps');
    // different variation has independent history
    const ex = (await db.exercises.get('db-romanian-deadlift'))!;
    const sub = await buildSessionExercise(ex, TEMPLATES[0].exercises[0], id2, 'romanian-deadlift');
    expect(sub.sets.every((s) => s.weight == null)).toBe(true);
    expect(sub.substitutedFrom).toBe('romanian-deadlift');
  });
  it('holds lower-body progression when knee symptoms worsened', async () => {
    const id = await startWorkout('A', '2026-01-05');
    const w = (await db.workouts.get(id))!;
    w.exercises[0].sets.forEach((s) => Object.assign(s, { weight: 80, reps: 10, rir: 3, done: true }));
    w.status = 'completed';
    await db.workouts.put(w);
    let w2 = (await db.workouts.get(await startWorkout('A')))!;
    expect(w2.exercises[0].suggestion?.kind).toBe('load');
    const side = (p: number, givingWay = false) => ({ pain: p, stiffness: 1, swelling: 'none' as const, clicking: false, locking: false, givingWay, fullExtension: true });
    await db.kneeLogs.add({ id: 'k', at: Date.now(), dateKey: dateKey(), context: 'morning', left: side(2, true), right: side(1) });
    w2 = (await db.workouts.get(await startWorkout('A')))!;
    expect(w2.exercises[0].suggestion?.kind).toBe('hold');
    expect(w2.exercises[1].suggestion?.kind).not.toBe('hold'); // upper body unaffected
  });
  it('programme changes never alter completed workouts', async () => {
    const id = await startWorkout('A', '2026-01-05');
    await db.workouts.update(id, { status: 'completed' });
    const t = (await db.templates.get('A'))!;
    t.exercises[0].exerciseId = 'trap-bar-deadlift';
    t.exercises[0].sets = 5;
    await db.templates.put(t);
    const w = (await db.workouts.get(id))!;
    expect(w.exercises[0].exerciseId).toBe('romanian-deadlift');
    expect(w.exercises[0].name).toBe('Romanian deadlift');
    expect(w.exercises[0].sets).toHaveLength(3);
  });
  it('AMRAP session snapshots the circuit', async () => {
    const id = await startAmrap('amrap-mon');
    const a = (await db.amraps.get(id))!;
    expect(a.items.map((i) => i.name)).toEqual(['Stationary bike', 'Dumbbell hammer curl', 'Push-up', 'Dead bug']);
    expect(a.status).toBe('ready');
  });
});

describe('backup & restore', () => {
  it('round-trips all data exactly', async () => {
    const id = await startWorkout('B', '2026-02-02');
    await db.kneeLogs.add({ id: 'k1', at: 5, dateKey: '2026-02-02', context: 'pre', workoutId: id, left: { pain: 3, stiffness: 2, swelling: 'mild', clicking: true, locking: false, givingWay: false, fullExtension: true, flexionDeg: 120 }, right: { pain: 1, stiffness: 1, swelling: 'none', clicking: false, locking: false, givingWay: false, fullExtension: null } });
    await db.body.add({ id: 'b1', at: 1, dateKey: '2026-02-01', weight: 92.4, waist: 98 });
    await db.settings.update('main', { profile: { name: 'Tester', goals: ['x'], considerations: ['Flat feet'] } });
    const backup = JSON.parse(JSON.stringify(await exportBackup(false, db)));
    const before = { w: await db.workouts.toArray(), k: await db.kneeLogs.toArray(), s: await db.settings.toArray(), e: await db.exercises.count() };

    const other = await fresh();
    await restoreBackup(backup, other);
    expect(await other.workouts.toArray()).toEqual(before.w);
    expect(await other.kneeLogs.toArray()).toEqual(before.k);
    expect(await other.settings.toArray()).toEqual(before.s);
    expect(await other.exercises.count()).toBe(before.e);
    expect((await other.body.get('b1'))?.weight).toBe(92.4);
    expect(liveDb).toBe(other);
  });
  it('rejects invalid files and leaves data untouched', async () => {
    await startWorkout('A');
    await expect(restoreBackup({ hello: 1 }, db)).rejects.toThrow(/not a PERFORM backup/);
    await expect(restoreBackup({ app: 'PERFORM', schemaVersion: 99, tables: { settings: [{}] } }, db)).rejects.toThrow(/newer version/);
    expect(await db.workouts.count()).toBe(1);
  });
  it('migrates old v1 backups', () => {
    const b = { app: 'PERFORM' as const, schemaVersion: 1, exportedAt: '', tables: { settings: [{ id: 'main' }], workouts: [{ id: 'w', startedAt: 7 }] } };
    validateBackup(b);
    const m = migrateBackup(b);
    expect(m.schemaVersion).toBe(2);
    expect((m.tables.settings![0] as { zone2WeeklyTargetMin: number }).zone2WeeklyTargetMin).toBe(60);
    expect((m.tables.workouts![0] as { updatedAt: number }).updatedAt).toBe(7);
  });
  it('CSV export includes every set with per-dumbbell volume', async () => {
    const id = await startWorkout('C', '2026-02-06');
    const w = (await db.workouts.get(id))!;
    Object.assign(w.exercises[0].sets[0], { weight: 30, reps: 8, done: true });
    await db.workouts.put(w);
    const csv = await csvExports(db);
    const lines = csv['perform-sets.csv'].split('\r\n');
    expect(lines).toHaveLength(1 + 15);
    expect(lines[1]).toContain('Dumbbell bench press');
    expect(lines[1]).toContain(',480,'); // 30kg × 8 × 2 dumbbells
  });
});
