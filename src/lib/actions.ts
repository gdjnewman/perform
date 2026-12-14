// Database operations used by the UI. Every user input is written immediately.
import { db } from '../db/db';
import type {
  AmrapSession,
  Exercise,
  KneeLog,
  MobilitySession,
  SessionExercise,
  SetEntry,
  TemplateExercise,
  TrainingBlock,
  Workout,
} from '../db/types';
import { amrapSignature } from './amrap';
import { blockWeek, currentBlock, phaseFor } from './block';
import { lastPerformance, uid } from './calc';
import { dateKey, weekStart } from './dates';
import { kneeWorsening } from './knee';
import { suggestProgression } from './progression';

export const newSet = (o: Partial<SetEntry> = {}): SetEntry => ({
  id: uid(),
  weight: null,
  reps: null,
  rir: null,
  rpe: null,
  done: false,
  warmup: false,
  ...o,
});

/** Build a session exercise prefilled from the last completed session of THIS variation. */
export async function buildSessionExercise(ex: Exercise, target: TemplateExercise, excludeWorkoutId?: string, substitutedFrom?: string): Promise<SessionExercise> {
  const workouts = await db.workouts.where('status').equals('completed').toArray();
  const last = lastPerformance(workouts, ex.id, excludeWorkoutId);
  const lastWorking = last?.ex.sets.filter((s) => !s.warmup && s.done) ?? [];
  const sets: SetEntry[] = Array.from({ length: target.sets }, (_, i) => {
    const src = lastWorking[Math.min(i, lastWorking.length - 1)];
    return newSet({
      weight: src?.weight ?? null,
      reps: src?.reps ?? null,
      seconds: src?.seconds ?? (ex.loadType === 'timed' ? target.repMin : null),
    });
  });
  const blocks = await db.blocks.toArray();
  const b = currentBlock(blocks);
  const phase = b ? phaseFor(blockWeek(b), b) : 'none';
  const logs = ex.region === 'lower' ? await db.kneeLogs.toArray() : [];
  const suggestion = suggestProgression({
    target,
    region: ex.region,
    loadType: ex.loadType,
    increment: ex.increment,
    last: last?.ex ?? null,
    phase,
    kneeIssue: ex.region === 'lower' ? kneeWorsening(logs, dateKey(), last?.ex.kneeDiscomfort) : null,
  });
  return {
    uid: uid(),
    exerciseId: ex.id,
    name: ex.name,
    loadType: ex.loadType,
    region: ex.region,
    target: { ...target },
    sets,
    setup: last?.ex.setup ? { ...last.ex.setup } : undefined,
    substitutedFrom,
    suggestion: suggestion.kind === 'none' && !last ? suggestion : { ...suggestion, status: suggestion.suggestedWeight != null ? 'pending' : undefined },
  };
}

export async function startWorkout(templateId: string, day = dateKey()): Promise<string> {
  const t = await db.templates.get(templateId);
  if (!t) throw new Error('Template not found');
  const exMap = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
  const id = uid();
  const exercises: SessionExercise[] = [];
  for (const te of t.exercises) {
    const ex = exMap.get(te.exerciseId);
    if (ex) exercises.push(await buildSessionExercise(ex, te, id));
  }
  const b = currentBlock(await db.blocks.toArray());
  const w: Workout = {
    id,
    templateId,
    name: t.name,
    dateKey: day,
    startedAt: Date.now(),
    status: 'active',
    exercises,
    blockId: b?.id,
    blockWeek: b ? blockWeek(b, day) : undefined,
    rest: null,
    updatedAt: Date.now(),
  };
  await db.workouts.add(w);
  return id;
}

export async function saveWorkout(w: Workout) {
  await db.workouts.put({ ...w, updatedAt: Date.now() });
}

export async function startAmrap(templateId: string, workoutId?: string): Promise<string> {
  const t = await db.amrapTemplates.get(templateId);
  if (!t) throw new Error('AMRAP not found');
  const exMap = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
  // Previous resistance for the same template, to prefill.
  const prev = (await db.amraps.where('signature').equals(amrapSignature(t.items, t.durationSec)).toArray())
    .filter((a) => a.status === 'completed')
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  const id = uid();
  const s: AmrapSession = {
    id,
    templateId,
    name: t.name,
    signature: amrapSignature(t.items, t.durationSec),
    dateKey: dateKey(),
    startedAt: 0,
    status: 'ready',
    durationSec: t.durationSec,
    items: t.items.map((i, n) => ({ ...i, name: exMap.get(i.exerciseId)?.name ?? i.exerciseId, resistance: prev?.items[n]?.resistance })),
    runningSince: null,
    accumulatedMs: 0,
    events: [],
    rounds: 0,
    partial: 0,
    workoutId,
    updatedAt: Date.now(),
  };
  await db.amraps.add(s);
  if (workoutId) await db.workouts.update(workoutId, { amrapId: id });
  return id;
}

export async function startMobility(routineId: string): Promise<string> {
  const r = await db.routines.get(routineId);
  if (!r) throw new Error('Routine not found');
  const exMap = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
  const id = uid();
  const s: MobilitySession = {
    id,
    routineId,
    name: r.name,
    kind: r.kind,
    dateKey: dateKey(),
    startedAt: Date.now(),
    status: 'active',
    items: r.blocks.flatMap((b) =>
      b.items.map((p) => ({ exerciseId: p.exerciseId, name: exMap.get(p.exerciseId)?.name ?? p.exerciseId, block: b.name, presc: { ...p }, done: false })),
    ),
    updatedAt: Date.now(),
  };
  await db.mobility.add(s);
  return id;
}

export async function startBlock(startDate = weekStart()): Promise<TrainingBlock> {
  const all = await db.blocks.toArray();
  const today = dateKey();
  for (const b of all.filter((b) => !b.endedAt)) await db.blocks.update(b.id, { endedAt: today });
  const b: TrainingBlock = { id: uid(), startDate, deloadWeek: 8, length: 8, name: `Block ${all.length + 1}` };
  await db.blocks.add(b);
  return b;
}

export async function saveKneeLog(l: KneeLog) {
  await db.kneeLogs.put(l);
}
