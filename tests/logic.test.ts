import { describe, expect, it } from 'vitest';
import type { KneeLog, KneeSide, SessionExercise, SetEntry, Workout } from '../src/db/types';
import { completionPct, detectPB, e1rm, lastPerformance, personalBests, setVolume, workoutVolume } from '../src/lib/calc';
import { suggestProgression } from '../src/lib/progression';
import { exerciseAssociations, kneeWorsening, redFlags } from '../src/lib/knee';
import * as A from '../src/lib/amrap';
import { readinessBreakdown } from '../src/lib/readiness';
import { phaseFor } from '../src/lib/block';
import { addDays, dateKey, daysBetween, weekStart } from '../src/lib/dates';
import { pbTimeline } from '../src/lib/stats';
import { toCsv } from '../src/lib/backup';

const set = (o: Partial<SetEntry>): SetEntry => ({ id: Math.random().toString(), weight: null, reps: null, done: true, warmup: false, ...o });
const target = (o = {}) => ({ exerciseId: 'x', sets: 3, repMin: 8, repMax: 10, rest: 90, rirMin: 2, rirMax: 2, ...o });
const sx = (o: Partial<SessionExercise>): SessionExercise => ({ uid: 'u', exerciseId: 'incline-bench-press', name: 'Incline', loadType: 'barbell', region: 'upper', target: target(), sets: [], ...o });
const wk = (id: string, day: string, exs: SessionExercise[], status: Workout['status'] = 'completed', t = 0): Workout => ({ id, templateId: 'A', name: 'A', dateKey: day, startedAt: new Date(day).getTime() + t, status, exercises: exs, updatedAt: 0 });
const side = (o: Partial<KneeSide> = {}): KneeSide => ({ pain: 2, stiffness: 2, swelling: 'none', clicking: false, locking: false, givingWay: false, fullExtension: null, ...o });
const klog = (o: Partial<KneeLog>): KneeLog => ({ id: Math.random().toString(), at: 0, dateKey: '2026-01-01', context: 'adhoc', left: side(), right: side(), ...o });

describe('volume & 1RM', () => {
  it('counts both dumbbells for dumbbell pairs, excludes warm-ups and undone sets', () => {
    expect(setVolume(set({ weight: 20, reps: 10 }), 'dumbbell_pair')).toBe(400);
    expect(setVolume(set({ weight: 60, reps: 10 }), 'barbell')).toBe(600);
    expect(setVolume(set({ weight: 60, reps: 10, warmup: true }), 'barbell')).toBe(0);
    expect(setVolume(set({ weight: 60, reps: 10, done: false }), 'barbell')).toBe(0);
    expect(setVolume(set({ weight: 10, reps: 10 }), 'bodyweight')).toBe(0);
    expect(setVolume(set({ weight: 30, reps: 10 }), 'assisted')).toBe(0);
  });
  it('workout volume by region and completion %', () => {
    const w = wk('1', '2026-01-05', [
      sx({ sets: [set({ weight: 50, reps: 10 }), set({ weight: 50, reps: 10, done: false })] }),
      sx({ uid: 'l', region: 'lower', loadType: 'barbell', sets: [set({ weight: 100, reps: 5 })] }),
    ]);
    expect(workoutVolume(w)).toBe(1000);
    expect(workoutVolume(w, 'lower')).toBe(500);
    expect(completionPct(w)).toBe(67);
  });
  it('e1RM is an Epley estimate, null outside 1–12 reps', () => {
    expect(e1rm(100, 10)).toBeCloseTo(133.3, 1);
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 15)).toBeNull();
  });
});

describe('personal bests', () => {
  const hist = [
    wk('a', '2026-01-05', [sx({ sets: [set({ weight: 60, reps: 10 })] }), sx({ uid: 'r', exerciseId: 'romanian-deadlift', sets: [set({ weight: 80, reps: 10 })] })]),
    wk('b', '2026-01-12', [sx({ sets: [set({ weight: 62.5, reps: 8 })] })]),
  ];
  it('tracks each variation separately', () => {
    expect(personalBests(hist, 'incline-bench-press').maxWeight).toBe(62.5);
    expect(personalBests(hist, 'romanian-deadlift').maxWeight).toBe(80);
    expect(personalBests(hist, 'conventional-deadlift').maxWeight).toBeNull();
  });
  it('detects heavier weight and better e1RM, not first-ever sets', () => {
    const pb = personalBests(hist, 'incline-bench-press');
    expect(detectPB(pb, set({ weight: 65, reps: 8 }), 'barbell')).toContain('Heaviest weight');
    expect(detectPB(pb, set({ weight: 60, reps: 12 }), 'barbell')).toEqual(['Best est. 1RM']);
    expect(detectPB(personalBests([], 'x'), set({ weight: 100, reps: 5 }), 'barbell')).toEqual([]);
    expect(detectPB(pb, set({ weight: 65, reps: 8, warmup: true }), 'barbell')).toEqual([]);
  });
  it('PB timeline treats first session as baseline', () => {
    const t = pbTimeline(hist);
    expect(t).toHaveLength(1);
    expect(t[0].workoutId).toBe('b');
  });
  it('last performance ignores active workouts and other variations', () => {
    const all = [...hist, wk('c', '2026-01-19', [sx({ sets: [set({ weight: 70, reps: 8 })] })], 'active')];
    expect(lastPerformance(all, 'incline-bench-press')?.workout.id).toBe('b');
  });
});

describe('progressive overload', () => {
  const base = { target: target(), region: 'upper' as const, loadType: 'barbell' as const, increment: 2.5, phase: 'load' as const, kneeIssue: null };
  const top = sx({ sets: [10, 10, 10].map((r) => set({ weight: 60, reps: r, rir: 2 })) });
  it('suggests a small load increase when top of range hit on all sets with suitable RIR', () => {
    const s = suggestProgression({ ...base, last: top });
    expect(s.kind).toBe('load');
    expect(s.suggestedWeight).toBe(62.5);
    expect(s.status).toBe('pending');
  });
  it('suggests adding reps when not all sets hit the top', () => {
    const s = suggestProgression({ ...base, last: sx({ sets: [10, 9, 8].map((r) => set({ weight: 60, reps: r, rir: 2 })) }) });
    expect(s.kind).toBe('reps');
    expect(s.suggestedWeight).toBeUndefined();
  });
  it('holds when RIR was too low (grinding)', () => {
    const s = suggestProgression({ ...base, last: sx({ sets: [10, 10, 10].map((r) => set({ weight: 60, reps: r, rir: 0 })) }) });
    expect(s.kind).toBe('hold');
  });
  it('holds when sets were missed or technique flagged', () => {
    expect(suggestProgression({ ...base, last: sx({ sets: [set({ weight: 60, reps: 10 })] }) }).kind).toBe('hold');
    expect(suggestProgression({ ...base, last: { ...top, techniqueFlag: true } }).kind).toBe('hold');
  });
  it('lower body: never progresses when knee symptoms worsened, requires 2+ RIR', () => {
    const lower = { ...base, region: 'lower' as const, target: target({ rirMin: 2, rirMax: 4 }) };
    expect(suggestProgression({ ...lower, last: top, kneeIssue: 'Pain up' }).kind).toBe('hold');
    const rir1 = sx({ sets: [10, 10, 10].map((r) => set({ weight: 60, reps: r, rir: 1 })) });
    expect(suggestProgression({ ...lower, last: rir1 }).kind).toBe('hold');
    const ok = suggestProgression({ ...lower, last: top });
    expect(ok.kind).toBe('load');
    expect(ok.message).toMatch(/confirm/i);
  });
  it('dumbbells progress per dumbbell; deload suggests ~15% less', () => {
    const db = suggestProgression({ ...base, loadType: 'dumbbell_pair', increment: 2, last: sx({ loadType: 'dumbbell_pair', sets: [10, 10, 10].map((r) => set({ weight: 22, reps: r, rir: 2 })) }) });
    expect(db.suggestedWeight).toBe(24);
    expect(db.message).toMatch(/per dumbbell/);
    const d = suggestProgression({ ...base, phase: 'deload', last: top });
    expect(d.kind).toBe('deload');
    expect(d.suggestedWeight).toBe(50);
  });
  it('no history → guidance only, no number', () => {
    expect(suggestProgression({ ...base, last: null }).kind).toBe('none');
  });
});

describe('knee monitoring', () => {
  it('flags locking, giving way, significant swelling, no full extension, pain jumps', () => {
    expect(redFlags(klog({ left: side({ locking: true }) })).map((f) => f.reason)).toContain('locking');
    expect(redFlags(klog({ right: side({ givingWay: true }) }))[0].side).toBe('Right');
    expect(redFlags(klog({ left: side({ swelling: 'significant' }) }))).toHaveLength(1);
    expect(redFlags(klog({ left: side({ fullExtension: false }) }))).toHaveLength(1);
    expect(redFlags(klog({ left: side({ pain: 5 }) }), klog({ left: side({ pain: 2 }) }))[0].reason).toMatch(/pain up 3/);
    expect(redFlags(klog({}), klog({}))).toEqual([]);
  });
  it('worsening detection holds progression', () => {
    const today = '2026-02-10';
    const logs = [
      klog({ dateKey: '2026-01-25', at: 1 }), klog({ dateKey: '2026-01-30', at: 2 }),
      klog({ dateKey: '2026-02-09', at: 3, left: side({ pain: 5 }) }),
    ];
    expect(kneeWorsening(logs, today)).toMatch(/./);
    expect(kneeWorsening([klog({ dateKey: '2026-02-09', at: 1 })], today)).toBeNull();
    expect(kneeWorsening([], today, 5)).toMatch(/5\/10/);
  });
  it('associations compare sessions with vs without an exercise', () => {
    const rdl = (id: string, d: string) => wk(id, d, [sx({ uid: id, exerciseId: 'romanian-deadlift', name: 'RDL', region: 'lower', kneeDiscomfort: 5, sets: [set({ weight: 60, reps: 8 })] })]);
    const ws = [rdl('w1', '2026-01-05'), rdl('w2', '2026-01-07')];
    const logs = ['w1', 'w2'].flatMap((id, i) => [
      klog({ workoutId: id, context: 'pre', at: i * 10 + 1, left: side({ pain: 1 }), right: side({ pain: 1 }) }),
      klog({ workoutId: id, context: 'post', at: i * 10 + 2, left: side({ pain: 4 }), right: side({ pain: 1 }) }),
    ]);
    const a = exerciseAssociations(ws, logs);
    expect(a[0].avgChangeWith).toBe(3);
    expect(a[0].repeated).toBe(true);
  });
});

describe('AMRAP timing (timestamp based)', () => {
  const s0 = { id: 'a', templateId: 't', name: 'x', signature: 's', dateKey: '2026-01-01', startedAt: 0, status: 'ready' as const, durationSec: 900, items: [1, 2, 3, 4].map((n) => ({ exerciseId: `e${n}`, target: 10, unit: 'reps' as const, name: `E${n}` })), runningSince: null, accumulatedMs: 0, events: [], rounds: 0, partial: 0, updatedAt: 0 };
  it('survives backgrounding: elapsed derives from wall clock', () => {
    let s = { ...s0, ...A.start(s0, 1_000) };
    expect(A.amrapRemaining(s, 1_000)).toBe(900_000);
    // phone locked for 5 minutes, no ticks at all
    expect(A.amrapRemaining(s, 301_000)).toBe(600_000);
    s = { ...s, ...A.pause(s, 301_000) };
    expect(A.amrapRemaining(s, 999_999)).toBe(600_000); // paused: frozen
    s = { ...s, ...A.start(s, 1_000_000) };
    expect(A.amrapRemaining(s, 1_060_000)).toBe(540_000);
    expect(A.amrapRemaining(s, 99_000_000)).toBe(0); // capped
  });
  it('counts rounds and partial rounds, supports undo', () => {
    let s: typeof s0 & Partial<import('../src/db/types').AmrapSession> = { ...s0, ...A.start(s0, 0) };
    for (let i = 0; i < 6; i++) s = { ...s, ...A.complete(s as never, 1000 * (i + 1)) };
    expect(s.rounds).toBe(1);
    expect(s.partial).toBe(2);
    s = { ...s, ...A.undo(s as never) };
    expect(s.partial).toBe(1);
    expect(A.fmtScore(1, 1)).toBe('1 + 1');
    expect(A.amrapScore(6, 2, 4)).toBe(6.5);
  });
  it('signature differs when circuit changes', () => {
    expect(A.amrapSignature(s0.items, 900)).not.toBe(A.amrapSignature([...s0.items].reverse(), 900));
  });
});

describe('readiness, blocks, dates, csv', () => {
  it('readiness is a transparent equal-weight average', () => {
    const best = readinessBreakdown({ sleepHours: 8, sleepQuality: 5, energy: 5, soreness: 1, stress: 1, motivation: 5, kneeLeft: 5, kneeRight: 5 });
    expect(best.score).toBe(100);
    const worst = readinessBreakdown({ sleepHours: 0, sleepQuality: 1, energy: 1, soreness: 5, stress: 5, motivation: 1, kneeLeft: 1, kneeRight: 1 });
    expect(worst.score).toBe(0);
    expect(best.parts).toHaveLength(8);
  });
  it('8-week block phases incl. moved deload', () => {
    const b = { deloadWeek: 8, length: 8 };
    expect([1, 2, 3, 4, 5, 7, 8, 9].map((w) => phaseFor(w, b))).toEqual(['baseline', 'baseline', 'reps', 'reps', 'load', 'load', 'deload', 'complete']);
    expect(phaseFor(6, { deloadWeek: 6, length: 8 })).toBe('deload');
    expect(phaseFor(7, { deloadWeek: 6, length: 8 })).toBe('complete');
  });
  it('local dates', () => {
    expect(weekStart('2026-12-17')).toBe('2026-12-14'); // Thu → Mon
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // Sun → Mon
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30'); // across UK DST change
    expect(daysBetween('2026-03-28', '2026-04-04')).toBe(7);
    expect(dateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
  it('csv escaping', () => {
    expect(toCsv([['a,b', 'say "hi"', null, 3]])).toBe('"a,b","say ""hi""",,3');
  });
});
