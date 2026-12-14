import type { KneeLog, KneeSide, Workout } from '../db/types';
import { addDays } from './dates';

export const emptySide = (): KneeSide => ({
  pain: null,
  stiffness: null,
  swelling: 'none',
  clicking: false,
  locking: false,
  givingWay: false,
  flexionDeg: null,
  fullExtension: null,
});

export function maxPain(l: KneeLog): number | null {
  const v = [l.left.pain, l.right.pain].filter((x): x is number => x != null);
  return v.length ? Math.max(...v) : null;
}

export interface RedFlag {
  side: 'Left' | 'Right' | 'Both';
  reason: string;
}

/**
 * Symptoms that warrant stopping aggravating movements and seeking professional
 * assessment. The app does NOT diagnose; it only surfaces what was recorded.
 */
export function redFlags(log: KneeLog, previous?: KneeLog | null): RedFlag[] {
  const out: RedFlag[] = [];
  const check = (s: KneeSide, side: 'Left' | 'Right', prev?: KneeSide) => {
    if (s.locking) out.push({ side, reason: 'locking' });
    if (s.givingWay) out.push({ side, reason: 'giving way / instability' });
    if (s.swelling === 'significant') out.push({ side, reason: 'significant swelling' });
    if (s.fullExtension === false) out.push({ side, reason: 'unable to fully straighten' });
    if (s.pain != null && prev?.pain != null && s.pain - prev.pain >= 2) out.push({ side, reason: `pain up ${s.pain - prev.pain} points` });
    else if (s.pain != null && s.pain >= 7) out.push({ side, reason: `high pain (${s.pain}/10)` });
  };
  check(log.left, 'Left', previous?.left);
  check(log.right, 'Right', previous?.right);
  return out;
}

/**
 * Has knee status worsened recently? Used to hold back lower-body progression.
 * Worsening = any red flag in the last 7 days, OR latest max pain ≥ 2 above the
 * average of the preceding 14 days of logs, OR the last session of this exercise
 * recorded discomfort ≥ 4/10.
 */
export function kneeWorsening(logs: KneeLog[], today: string, lastExerciseDiscomfort?: number | null): string | null {
  const sorted = [...logs].sort((a, b) => a.at - b.at);
  const recent = sorted.filter((l) => l.dateKey >= addDays(today, -6));
  for (let i = 0; i < sorted.length; i++) {
    const l = sorted[i];
    if (l.dateKey < addDays(today, -6)) continue;
    const flags = redFlags(l, i > 0 ? sorted[i - 1] : null);
    if (flags.length) return `Recent knee symptoms recorded (${flags[0].side.toLowerCase()}: ${flags[0].reason}).`;
  }
  const latest = recent[recent.length - 1];
  if (latest) {
    const lp = maxPain(latest);
    const base = sorted
      .filter((l) => l.at < latest.at && l.dateKey >= addDays(today, -20))
      .map(maxPain)
      .filter((x): x is number => x != null);
    if (lp != null && base.length >= 2) {
      const avg = base.reduce((a, b) => a + b, 0) / base.length;
      if (lp - avg >= 2) return `Knee pain is higher than your recent average (${lp} vs ${avg.toFixed(1)}).`;
    }
  }
  if (lastExerciseDiscomfort != null && lastExerciseDiscomfort >= 4)
    return `You recorded ${lastExerciseDiscomfort}/10 knee discomfort on this exercise last time.`;
  return null;
}

export interface Association {
  exerciseId: string;
  name: string;
  sessions: number;
  avgChangeWith: number | null;
  nWithChange: number;
  avgChangeWithout: number | null;
  nWithoutChange: number;
  avgDiscomfort: number | null;
  flaggedCount: number; // sessions with change ≥2 or discomfort ≥4
  repeated: boolean;
}

/**
 * Change in knee pain for a workout: (post-session or next-morning max pain) − (pre-session
 * max pain, else the latest log in the 3 days before). Null if insufficient data.
 */
export function workoutPainChange(w: Workout, logs: KneeLog[]): number | null {
  const linked = logs.filter((l) => l.workoutId === w.id);
  const before =
    linked.find((l) => l.context === 'pre') ??
    [...logs]
      .filter((l) => l.at < w.startedAt && l.dateKey >= addDays(w.dateKey, -3))
      .sort((a, b) => b.at - a.at)[0];
  const nextDay = addDays(w.dateKey, 1);
  const after = [
    ...linked.filter((l) => l.context === 'post'),
    ...logs.filter((l) => l.context === 'morning' && l.dateKey === nextDay),
  ];
  const bp = before ? maxPain(before) : null;
  const ap = after.map(maxPain).filter((x): x is number => x != null);
  if (bp == null || !ap.length) return null;
  return Math.max(...ap) - bp;
}

export function exerciseAssociations(workouts: Workout[], logs: KneeLog[]): Association[] {
  const done = workouts.filter((w) => w.status === 'completed');
  const change = new Map(done.map((w) => [w.id, workoutPainChange(w, logs)]));
  const lowerIds = new Map<string, string>();
  for (const w of done) for (const e of w.exercises) if (e.region === 'lower' && e.sets.some((s) => s.done)) lowerIds.set(e.exerciseId, e.name);
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  const out: Association[] = [];
  for (const [id, name] of lowerIds) {
    const withW = done.filter((w) => w.exercises.some((e) => e.exerciseId === id && e.sets.some((s) => s.done)));
    const withoutW = done.filter((w) => !withW.includes(w));
    const cw = withW.map((w) => change.get(w.id)).filter((x): x is number => x != null);
    const co = withoutW.map((w) => change.get(w.id)).filter((x): x is number => x != null);
    const disc = withW
      .flatMap((w) => w.exercises.filter((e) => e.exerciseId === id).map((e) => e.kneeDiscomfort))
      .filter((x): x is number => x != null);
    const flagged = withW.filter((w) => {
      const c = change.get(w.id);
      const d = w.exercises.find((e) => e.exerciseId === id)?.kneeDiscomfort;
      return (c != null && c >= 2) || (d != null && d >= 4);
    }).length;
    out.push({
      exerciseId: id,
      name,
      sessions: withW.length,
      avgChangeWith: avg(cw),
      nWithChange: cw.length,
      avgChangeWithout: avg(co),
      nWithoutChange: co.length,
      avgDiscomfort: avg(disc),
      flaggedCount: flagged,
      repeated: flagged >= 2,
    });
  }
  return out.sort((a, b) => b.flaggedCount - a.flaggedCount || (b.avgDiscomfort ?? 0) - (a.avgDiscomfort ?? 0));
}
