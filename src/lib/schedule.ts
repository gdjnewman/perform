import type {
  AmrapSession,
  CardioSession,
  DaySchedule,
  MobilityRoutine,
  MobilitySession,
  ScheduleOverride,
  Settings,
  Workout,
} from '../db/types';
import { addDays, dateKey, weekday } from './dates';
import { completionPct } from './calc';

export function planFor(k: string, settings: Settings, overrides: ScheduleOverride[]): DaySchedule {
  return overrides.find((o) => o.dateKey === k)?.plan ?? settings.schedule[weekday(k)] ?? { day: 'rest', evening: null };
}

export type Status = 'done' | 'partial' | 'missed' | 'upcoming' | 'today' | 'rest' | 'optional' | 'none';

export function mobilityDone(m: MobilitySession) {
  if (m.status !== 'completed') return false;
  const relevant = m.items.filter((i) => !i.skipped);
  const done = relevant.filter((i) => i.done).length;
  return relevant.length === 0 ? m.items.some((i) => i.done) : done / relevant.length >= 0.8;
}

export interface DayStatus {
  date: string;
  plan: DaySchedule;
  strength: Status;
  amrap: Status;
  mobility: Status;
  rehab: Status;
  cardio: Status;
  workouts: Workout[];
}

export function dayStatus(
  k: string,
  ctx: {
    settings: Settings;
    overrides: ScheduleOverride[];
    workouts: Workout[];
    amraps: AmrapSession[];
    mobility: MobilitySession[];
    cardio: CardioSession[];
    routines: MobilityRoutine[];
  },
  today = dateKey(),
): DayStatus {
  const plan = planFor(k, ctx.settings, ctx.overrides);
  const time: Status = k < today ? 'missed' : k === today ? 'today' : 'upcoming';
  const ws = ctx.workouts.filter((w) => w.dateKey === k);
  const isStrength = plan.day !== 'rest' && plan.day !== 'zone2';

  let strength: Status = isStrength ? time : 'rest';
  if (ws.some((w) => w.status === 'completed' && completionPct(w) >= 100)) strength = 'done';
  else if (ws.length) strength = 'partial';

  const am = ctx.amraps.filter((a) => a.dateKey === k);
  let amrap: Status = isStrength ? time : 'none';
  if (am.some((a) => a.status === 'completed')) amrap = 'done';
  else if (am.length) amrap = 'partial';

  const mob = ctx.mobility.filter((m) => m.dateKey === k);
  let mobility: Status = plan.evening ? time : 'none';
  if (mob.some(mobilityDone)) mobility = 'done';
  else if (mob.some((m) => m.items.some((i) => i.done))) mobility = 'partial';

  const routine = ctx.routines.find((r) => r.id === plan.evening);
  let rehab: Status = routine?.kind === 'rehab' ? time : 'none';
  if (mob.some((m) => m.kind === 'rehab' && mobilityDone(m))) rehab = 'done';
  else if (mob.some((m) => m.kind === 'rehab' && m.items.some((i) => i.done))) rehab = 'partial';

  let cardio: Status = plan.day === 'zone2' ? 'optional' : 'none';
  if (ctx.cardio.some((c) => c.dateKey === k)) cardio = 'done';

  return { date: k, plan, strength, amrap, mobility, rehab, cardio, workouts: ws };
}

export function mobilityStreak(sessions: MobilitySession[], today = dateKey()): number {
  const days = new Set(sessions.filter(mobilityDone).map((m) => m.dateKey));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Consecutive weeks (ending this or last week) with ≥ 1 completed strength workout. */
export function trainingWeekStreak(workouts: Workout[], weekStartOf: (k: string) => string, today = dateKey()): number {
  const weeks = new Set(workouts.filter((w) => w.status === 'completed').map((w) => weekStartOf(w.dateKey)));
  let wk = weekStartOf(today);
  if (!weeks.has(wk)) wk = addDays(wk, -7);
  let n = 0;
  while (weeks.has(wk)) {
    n++;
    wk = addDays(wk, -7);
  }
  return n;
}

export function adherence(statuses: Status[]) {
  const due = statuses.filter((s) => ['done', 'partial', 'missed'].includes(s));
  const done = statuses.filter((s) => s === 'done').length;
  const partial = statuses.filter((s) => s === 'partial').length;
  return { due: due.length, done, pct: due.length ? Math.round(((done + partial * 0.5) / due.length) * 100) : null };
}

export function planLabel(day: string, templates: { id: string; name: string }[]) {
  if (day === 'rest') return 'Rest';
  if (day === 'zone2') return 'Zone 2 bike (optional)';
  return templates.find((t) => t.id === day)?.name ?? day;
}
