import type { AmrapSession, BodyMetric, CardioSession, KneeLog, MobilitySession, Workout } from '../db/types';
import { detectPB, e1rm, exerciseVolume, isLoaded, loadMultiplier, type PBRecord, workoutVolume, doneWorkingSets } from './calc';
import { addDays, dateKey, weekStart } from './dates';
import { maxPain } from './knee';
import { amrapScore } from './amrap';
import { mobilityDone, mobilityStreak } from './schedule';

export interface Point {
  x: string; // dateKey
  y: number;
}

export function exerciseSeries(workouts: Workout[], exerciseId: string, from = '0000') {
  const rows: { date: string; top: number | null; e1rm: number | null; reps: number; volume: number }[] = [];
  for (const w of [...workouts].filter((w) => w.status === 'completed' && w.dateKey >= from).sort((a, b) => a.startedAt - b.startedAt)) {
    for (const e of w.exercises.filter((x) => x.exerciseId === exerciseId)) {
      const sets = e.sets.filter((s) => s.done && !s.warmup);
      if (!sets.length) continue;
      const top = isLoaded(e.loadType) || e.loadType === 'assisted' ? Math.max(...sets.map((s) => s.weight ?? 0)) : null;
      const best = Math.max(0, ...sets.map((s) => e1rm(s.weight, s.reps) ?? 0));
      rows.push({ date: w.dateKey, top, e1rm: best || null, reps: sets.reduce((a, s) => a + (s.reps ?? 0), 0), volume: exerciseVolume(e) });
    }
  }
  return rows;
}

export function weeksBetween(from: string, to = dateKey()) {
  const out: string[] = [];
  for (let w = weekStart(from); w <= to; w = addDays(w, 7)) out.push(w);
  return out;
}

export function weeklyStrength(workouts: Workout[], from: string, to = dateKey()) {
  const weeks = weeksBetween(from, to);
  return weeks.map((wk) => {
    const ws = workouts.filter((w) => w.status === 'completed' && weekStart(w.dateKey) === wk);
    return {
      week: wk,
      sessions: ws.length,
      sets: ws.reduce((a, w) => a + doneWorkingSets(w), 0),
      lowerSets: ws.reduce((a, w) => a + doneWorkingSets(w, 'lower'), 0),
      volume: ws.reduce((a, w) => a + workoutVolume(w), 0),
      upper: ws.reduce((a, w) => a + workoutVolume(w, 'upper'), 0),
      lower: ws.reduce((a, w) => a + workoutVolume(w, 'lower'), 0),
      minutes: ws.reduce((a, w) => a + (w.endedAt ? (w.endedAt - w.startedAt) / 60000 : 0), 0),
    };
  });
}

export function weeklyCardio(cardio: CardioSession[], amraps: AmrapSession[], from: string, to = dateKey()) {
  return weeksBetween(from, to).map((wk) => ({
    week: wk,
    zone2: cardio.filter((c) => weekStart(c.dateKey) === wk).reduce((a, c) => a + (c.durationMin || 0), 0),
    amrapMin: amraps.filter((a) => a.status === 'completed' && weekStart(a.dateKey) === wk).reduce((a, s) => a + s.durationSec / 60, 0),
  }));
}

export interface PBEvent {
  date: string;
  workoutId: string;
  exerciseId: string;
  name: string;
  kinds: string[];
  weight: number | null;
  reps: number | null;
}

/** Chronological PB detection per exercise variation (first-ever performance is a baseline, not a PB). */
export function pbTimeline(workouts: Workout[]): PBEvent[] {
  const best = new Map<string, PBRecord>();
  const out: PBEvent[] = [];
  for (const w of [...workouts].filter((w) => w.status === 'completed').sort((a, b) => a.startedAt - b.startedAt)) {
    for (const e of w.exercises) {
      const prev = best.get(e.exerciseId);
      const kinds = new Set<string>();
      let bestSet: { weight: number | null; reps: number | null } | null = null;
      for (const s of e.sets.filter((s) => s.done && !s.warmup)) {
        if (prev) {
          const k = detectPB(prev, s, e.loadType);
          if (k.length) {
            k.forEach((x) => kinds.add(x));
            bestSet = { weight: s.weight, reps: s.reps };
          }
        }
      }
      const rec: PBRecord = prev ? { ...prev } : { maxWeight: null, maxE1rm: null, maxReps: null, maxSetVolume: null, maxSeconds: null, minAssist: null };
      for (const s of e.sets.filter((s) => s.done && !s.warmup)) {
        const mx = (a: number | null, b: number | null | undefined) => (b == null ? a : a == null ? b : Math.max(a, b));
        if (e.loadType === 'timed') rec.maxSeconds = mx(rec.maxSeconds, s.seconds);
        else if (e.loadType === 'assisted') {
          if (s.weight != null) rec.minAssist = rec.minAssist == null ? s.weight : Math.min(rec.minAssist, s.weight);
        } else {
          rec.maxReps = mx(rec.maxReps, s.reps);
          if (isLoaded(e.loadType)) {
            rec.maxWeight = mx(rec.maxWeight, s.weight);
            rec.maxE1rm = mx(rec.maxE1rm, e1rm(s.weight, s.reps));
            rec.maxSetVolume = mx(rec.maxSetVolume, (s.weight ?? 0) * (s.reps ?? 0) * loadMultiplier(e.loadType));
          }
        }
      }
      if (e.sets.some((s) => s.done && !s.warmup)) best.set(e.exerciseId, rec);
      if (kinds.size && bestSet) out.push({ date: w.dateKey, workoutId: w.id, exerciseId: e.exerciseId, name: e.name, kinds: [...kinds], ...bestSet });
    }
  }
  return out;
}

export function kneeDaily(logs: KneeLog[], from: string) {
  const byDay = new Map<string, KneeLog[]>();
  for (const l of logs.filter((l) => l.dateKey >= from)) byDay.set(l.dateKey, [...(byDay.get(l.dateKey) ?? []), l]);
  const days = [...byDay.keys()].sort();
  const mx = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x != null);
    return v.length ? Math.max(...v) : null;
  };
  return days.map((d) => {
    const ls = byDay.get(d)!;
    return {
      date: d,
      leftPain: mx(ls.map((l) => l.left.pain)),
      rightPain: mx(ls.map((l) => l.right.pain)),
      leftStiff: mx(ls.map((l) => l.left.stiffness)),
      rightStiff: mx(ls.map((l) => l.right.stiffness)),
      leftFlex: mx(ls.map((l) => l.left.flexionDeg ?? null)),
      rightFlex: mx(ls.map((l) => l.right.flexionDeg ?? null)),
      swelling: ls.some((l) => l.left.swelling !== 'none' || l.right.swelling !== 'none'),
      instability: ls.some((l) => l.left.givingWay || l.right.givingWay),
      max: mx(ls.map(maxPain)),
    };
  });
}

export function pctChange(a: number | null | undefined, b: number | null | undefined) {
  if (a == null || b == null || a === 0) return null;
  return Math.round(((b - a) / a) * 1000) / 10;
}

export function firstLast<T>(rows: T[], get: (r: T) => number | null | undefined) {
  const v = rows.map(get).filter((x): x is number => x != null);
  return v.length >= 2 ? { first: v[0], last: v[v.length - 1] } : null;
}

export interface Badge {
  id: string;
  title: string;
  desc: string;
  earned: boolean;
}

export function achievements(d: {
  workouts: Workout[];
  amraps: AmrapSession[];
  mobility: MobilitySession[];
  cardio: CardioSession[];
  body: BodyMetric[];
  blocksCompleted: number;
}): Badge[] {
  const done = d.workouts.filter((w) => w.status === 'completed');
  const pbs = pbTimeline(d.workouts);
  const mobDays = new Set(d.mobility.filter(mobilityDone).map((m) => m.dateKey)).size;
  let bestStreak = 0;
  {
    const days = [...new Set(d.mobility.filter(mobilityDone).map((m) => m.dateKey))].sort();
    let run = 0;
    let prev = '';
    for (const k of days) {
      run = prev && addDays(prev, 1) === k ? run + 1 : 1;
      bestStreak = Math.max(bestStreak, run);
      prev = k;
    }
  }
  const z2Weeks = new Map<string, number>();
  for (const c of d.cardio) z2Weeks.set(weekStart(c.dateKey), (z2Weeks.get(weekStart(c.dateKey)) ?? 0) + c.durationMin);
  const fullWeeks = new Map<string, number>();
  for (const w of done) fullWeeks.set(weekStart(w.dateKey), (fullWeeks.get(weekStart(w.dateKey)) ?? 0) + 1);
  const totalVol = done.reduce((a, w) => a + workoutVolume(w), 0);
  const amrapDone = d.amraps.filter((a) => a.status === 'completed');
  return [
    { id: 'first', title: 'First Session', desc: 'Complete your first strength workout', earned: done.length >= 1 },
    { id: 'ten', title: 'Committed', desc: 'Complete 10 strength workouts', earned: done.length >= 10 },
    { id: 'fifty', title: 'Iron Habit', desc: 'Complete 50 strength workouts', earned: done.length >= 50 },
    { id: 'week3', title: 'Full Week', desc: 'Complete 3 strength workouts in one week', earned: [...fullWeeks.values()].some((n) => n >= 3) },
    { id: 'pb1', title: 'New Best', desc: 'Set your first personal best', earned: pbs.length >= 1 },
    { id: 'pb10', title: 'Record Breaker', desc: 'Set 10 personal bests', earned: pbs.length >= 10 },
    { id: 'vol', title: '100 Tonnes', desc: 'Lift 100,000 kg total volume', earned: totalVol >= 100000 },
    { id: 'amrap1', title: 'Engine On', desc: 'Complete your first AMRAP', earned: amrapDone.length >= 1 },
    { id: 'amrap10', title: 'Conditioned', desc: 'Complete 10 AMRAPs', earned: amrapDone.length >= 10 },
    { id: 'mob7', title: 'Mobility Week', desc: '7-day mobility streak', earned: bestStreak >= 7 },
    { id: 'mob30', title: 'Mobility Month', desc: '30-day mobility streak', earned: bestStreak >= 30 },
    { id: 'mob50', title: 'Rehab Regular', desc: 'Complete mobility on 50 days', earned: mobDays >= 50 },
    { id: 'z2', title: 'Aerobic Base', desc: '60+ Zone 2 minutes in a week', earned: [...z2Weeks.values()].some((m) => m >= 60) },
    { id: 'body', title: 'Measured', desc: 'Log 4 body measurements', earned: d.body.length >= 4 },
    { id: 'block', title: 'Block Complete', desc: 'Finish an 8-week training block', earned: d.blocksCompleted >= 1 },
  ];
}

export { amrapScore, mobilityStreak };
