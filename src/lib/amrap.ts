import type { AmrapItem, AmrapSession } from '../db/types';

/**
 * AMRAP timing is timestamp-based: elapsed = accumulated + (now − runningSince).
 * This stays accurate if the screen locks or the app is backgrounded.
 */
export function amrapElapsed(s: Pick<AmrapSession, 'accumulatedMs' | 'runningSince' | 'durationSec'>, now = Date.now()): number {
  const e = s.accumulatedMs + (s.runningSince != null ? now - s.runningSince : 0);
  return Math.min(Math.max(0, e), s.durationSec * 1000);
}

export function amrapRemaining(s: Pick<AmrapSession, 'accumulatedMs' | 'runningSince' | 'durationSec'>, now = Date.now()) {
  return s.durationSec * 1000 - amrapElapsed(s, now);
}

export function amrapProgress(completions: number, itemCount: number) {
  return { rounds: Math.floor(completions / itemCount), partial: completions % itemCount, current: completions % itemCount };
}

export function amrapScore(rounds: number, partial: number, itemCount: number) {
  return rounds + partial / itemCount;
}

export function fmtScore(rounds: number, partial: number) {
  return partial ? `${rounds} + ${partial}` : `${rounds}`;
}

/** Sessions are only comparable when the exercises and targets are identical. */
export function amrapSignature(items: AmrapItem[], durationSec: number) {
  return `${durationSec}|` + items.map((i) => `${i.exerciseId}:${i.target}${i.unit}`).join(',');
}

export function fmtTarget(i: Pick<AmrapItem, 'target' | 'unit'>) {
  switch (i.unit) {
    case 'sec':
      return `${i.target}s`;
    case 'cal':
      return `${i.target} cal`;
    case 'reps_each':
      return `${i.target} each side`;
    default:
      return `${i.target} reps`;
  }
}

export function start(s: AmrapSession, now = Date.now()): Partial<AmrapSession> {
  return { status: 'running', runningSince: now, startedAt: s.startedAt || now };
}
export function pause(s: AmrapSession, now = Date.now()): Partial<AmrapSession> {
  return { status: 'paused', runningSince: null, accumulatedMs: amrapElapsed(s, now) };
}
export function complete(s: AmrapSession, now = Date.now()): Partial<AmrapSession> {
  if (s.status !== 'running') return {};
  const at = amrapElapsed(s, now);
  const events = [...s.events, { item: s.events.length % s.items.length, atMs: at }];
  const p = amrapProgress(events.length, s.items.length);
  return { events, rounds: p.rounds, partial: p.partial };
}
export function undo(s: AmrapSession): Partial<AmrapSession> {
  const events = s.events.slice(0, -1);
  const p = amrapProgress(events.length, s.items.length);
  return { events, rounds: p.rounds, partial: p.partial };
}
/** Elapsed ms within the current exercise (since previous completion). */
export function itemElapsed(s: AmrapSession, now = Date.now()) {
  const last = s.events[s.events.length - 1]?.atMs ?? 0;
  return amrapElapsed(s, now) - last;
}
