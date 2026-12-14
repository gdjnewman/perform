import type { LoadType, SessionExercise, SetEntry, Workout } from '../db/types';

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

/** Implements counted for volume: both dumbbells for a dumbbell pair. */
export function loadMultiplier(t: LoadType): number {
  return t === 'dumbbell_pair' ? 2 : 1;
}

export function isLoaded(t: LoadType) {
  return !['bodyweight', 'assisted', 'timed', 'cardio'].includes(t);
}

/** Volume (kg × reps) of one set. Bodyweight/assisted/timed sets contribute 0 load volume. */
export function setVolume(s: SetEntry, t: LoadType): number {
  if (!s.done || s.warmup || !isLoaded(t)) return 0;
  return (s.weight ?? 0) * (s.reps ?? 0) * loadMultiplier(t);
}

export function exerciseVolume(e: SessionExercise) {
  return e.sets.reduce((a, s) => a + setVolume(s, e.loadType), 0);
}

export function workoutVolume(w: Workout, region?: 'upper' | 'lower') {
  return w.exercises
    .filter((e) => !region || e.region === region)
    .reduce((a, e) => a + exerciseVolume(e), 0);
}

export function workingSets(e: SessionExercise) {
  return e.sets.filter((s) => !s.warmup);
}
export function doneWorkingSets(w: Workout, region?: 'upper' | 'lower') {
  return w.exercises
    .filter((e) => !region || e.region === region)
    .reduce((a, e) => a + e.sets.filter((s) => s.done && !s.warmup).length, 0);
}
export function plannedWorkingSets(w: Workout) {
  return w.exercises.reduce((a, e) => a + workingSets(e).length, 0);
}
export function completionPct(w: Workout) {
  const p = plannedWorkingSets(w);
  return p ? Math.round((doneWorkingSets(w) / p) * 100) : 0;
}

/**
 * Estimated 1RM (Epley). A mathematical estimate only – never a prompt to test a max.
 * Returns null outside 1–12 reps where the estimate is unreliable.
 */
export function e1rm(weight: number | null | undefined, reps: number | null | undefined): number | null {
  if (!weight || !reps || reps < 1 || reps > 12) return null;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export interface PBRecord {
  maxWeight: number | null;
  maxE1rm: number | null;
  maxReps: number | null; // bodyweight / most reps at any load
  maxSetVolume: number | null;
  maxSeconds: number | null;
  minAssist: number | null;
  date?: string;
}

const emptyPB = (): PBRecord => ({ maxWeight: null, maxE1rm: null, maxReps: null, maxSetVolume: null, maxSeconds: null, minAssist: null });

/** Personal bests for ONE exercise variation (exerciseId) across workouts. */
export function personalBests(workouts: Workout[], exerciseId: string, excludeWorkoutId?: string): PBRecord {
  const pb = emptyPB();
  for (const w of workouts) {
    if (w.id === excludeWorkoutId) continue;
    for (const e of w.exercises) {
      if (e.exerciseId !== exerciseId) continue;
      for (const s of e.sets) {
        if (!s.done || s.warmup) continue;
        applySet(pb, s, e.loadType);
      }
    }
  }
  return pb;
}

function applySet(pb: PBRecord, s: SetEntry, t: LoadType) {
  const max = (a: number | null, b: number | null | undefined) => (b == null ? a : a == null ? b : Math.max(a, b));
  if (t === 'timed') {
    pb.maxSeconds = max(pb.maxSeconds, s.seconds ?? null);
    return;
  }
  if (t === 'assisted') {
    if (s.weight != null && (s.reps ?? 0) > 0) pb.minAssist = pb.minAssist == null ? s.weight : Math.min(pb.minAssist, s.weight);
    pb.maxReps = max(pb.maxReps, s.reps);
    return;
  }
  pb.maxReps = max(pb.maxReps, s.reps);
  if (isLoaded(t) && (s.reps ?? 0) > 0) {
    pb.maxWeight = max(pb.maxWeight, s.weight);
    pb.maxE1rm = max(pb.maxE1rm, e1rm(s.weight, s.reps));
    pb.maxSetVolume = max(pb.maxSetVolume, (s.weight ?? 0) * (s.reps ?? 0) * loadMultiplier(t));
  }
}

/** Which PB kinds a newly completed set beats, compared with previous history. */
export function detectPB(prev: PBRecord, s: SetEntry, t: LoadType): string[] {
  if (!s.done || s.warmup) return [];
  const out: string[] = [];
  const beats = (old: number | null, v: number | null | undefined) => v != null && v > 0 && old != null && v > old;
  if (t === 'timed') {
    if (beats(prev.maxSeconds, s.seconds)) out.push('Longest hold');
    return out;
  }
  if (t === 'assisted') {
    if (s.weight != null && prev.minAssist != null && s.weight < prev.minAssist && (s.reps ?? 0) > 0) out.push('Least assistance');
    return out;
  }
  if (isLoaded(t)) {
    if (beats(prev.maxWeight, s.weight)) out.push('Heaviest weight');
    if (beats(prev.maxE1rm, e1rm(s.weight, s.reps))) out.push('Best est. 1RM');
  } else if (beats(prev.maxReps, s.reps)) out.push('Most reps');
  return out;
}

/** Latest completed workout entry for an exercise variation (before a given workout). */
export function lastPerformance(workouts: Workout[], exerciseId: string, excludeId?: string): { workout: Workout; ex: SessionExercise } | null {
  const sorted = workouts
    .filter((w) => w.status === 'completed' && w.id !== excludeId)
    .sort((a, b) => b.startedAt - a.startedAt);
  for (const w of sorted) {
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done && !s.warmup));
    if (ex) return { workout: w, ex };
  }
  return null;
}

export function fmtKg(n: number | null | undefined) {
  if (n == null) return '–';
  return `${Math.round(n * 100) / 100}`;
}

export function round(n: number, step = 0.5) {
  return Math.round(n / step) * step;
}
