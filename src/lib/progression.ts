import type { Region, LoadType, SessionExercise, Suggestion, TemplateExercise } from '../db/types';
import type { Phase } from './block';
import { isLoaded, round } from './calc';

export interface ProgressionInput {
  target: TemplateExercise;
  region: Region;
  loadType: LoadType;
  increment: number;
  last: SessionExercise | null;
  phase: Phase;
  /** Non-null when knee symptoms have worsened (see kneeWorsening). */
  kneeIssue: string | null;
}

/**
 * Transparent double-progression rule. Every suggestion is advisory and must be
 * accepted, modified or rejected by the user – nothing is applied automatically.
 */
export function suggestProgression(i: ProgressionInput): Suggestion {
  const { target, region, loadType, last, phase } = i;
  const lower = region === 'lower';
  const perDb = loadType === 'dumbbell_pair' ? ' per dumbbell' : '';
  const step = i.increment || 2.5;

  if (!last) {
    return {
      kind: 'none',
      message: `No history for this variation yet. Pick a weight you can lift for ${target.repMin}–${target.repMax} reps with about ${target.rirMin}${target.rirMax > target.rirMin ? `–${target.rirMax}` : ''} reps in reserve.`,
    };
  }
  const sets = last.sets.filter((s) => !s.warmup && s.done);
  const top = Math.max(0, ...sets.map((s) => s.weight ?? 0));

  if (phase === 'deload') {
    return {
      kind: 'deload',
      message: 'Deload week: reduce load ~15% (or drop a set) and keep 3–4 reps in reserve.',
      suggestedWeight: isLoaded(loadType) && top ? round(top * 0.85, step) : undefined,
    };
  }
  if (lower && i.kneeIssue) {
    return { kind: 'hold', message: `${i.kneeIssue} Hold resistance and range of motion. Progress only when symptoms settle — consider professional advice.` };
  }
  if (last.techniqueFlag) {
    return { kind: 'hold', message: 'You flagged technique last session. Repeat the weight and own the movement first.' };
  }
  if (sets.length < target.sets) {
    return { kind: 'hold', message: `Last time ${sets.length}/${target.sets} working sets were completed. Repeat the weight and complete all sets first.` };
  }

  const allTop = sets.every((s) => (loadType === 'timed' ? (s.seconds ?? 0) >= target.repMax : (s.reps ?? 0) >= target.repMax));
  const requiredRir = lower ? target.rirMin : Math.max(1, target.rirMin - 1);
  const rirs = sets.map((s) => s.rir).filter((r): r is number => r != null);
  const rirLow = rirs.some((r) => r < requiredRir);
  const rirNote = rirs.length < sets.length ? ' (RIR not recorded for every set — only progress if reps felt controlled.)' : '';
  const prefix = phase === 'baseline' ? 'Baseline weeks — only if technique was solid. ' : phase === 'reps' ? 'Build-reps phase. ' : '';
  const confirm = lower ? ' Lower body: confirm only if your knees feel settled.' : '';

  if (allTop && rirLow) {
    return { kind: 'hold', message: `You hit ${target.repMax} reps but with fewer than ${requiredRir} reps in reserve. Repeat the weight until it moves comfortably.` };
  }
  if (allTop) {
    if (loadType === 'timed') return { kind: 'reps', message: `${prefix}All holds reached ${target.repMax}s. Add ~5 seconds or a harder variation.${confirm}` };
    if (loadType === 'assisted') {
      const w = Math.max(0, round(top - step, 0.25));
      return { kind: 'load', suggestedWeight: w, message: `${prefix}All sets reached ${target.repMax} reps. Reduce assistance to ${w} kg.${rirNote}`, status: 'pending' };
    }
    if (!isLoaded(loadType)) return { kind: 'reps', message: `${prefix}All sets reached ${target.repMax} reps. Add reps, slow the tempo, or progress the variation.${confirm}` };
    const w = round(top + step, 0.25);
    return {
      kind: 'load',
      suggestedWeight: w,
      status: 'pending',
      message: `${prefix}All sets hit ${target.repMax} reps. Suggest ${w} kg${perDb} (+${step}) and aim for ${target.repMin}–${target.repMax} reps.${rirNote}${confirm}`,
    };
  }
  const minReps = Math.min(...sets.map((s) => (loadType === 'timed' ? s.seconds ?? 0 : s.reps ?? 0)));
  return {
    kind: 'reps',
    message: `${prefix}Keep ${top ? `${top} kg${perDb}` : 'the same load'} and aim to add a rep where it feels controlled (lowest set: ${minReps}, target ${target.repMax}).${lower ? ' Rep increases on lower body are optional — your call.' : ''}`,
  };
}
