import type { TrainingBlock } from '../db/types';
import { addDays, dateKey, daysBetween } from './dates';

export type Phase = 'baseline' | 'reps' | 'load' | 'deload' | 'complete' | 'none';

export const PHASE_INFO: Record<Phase, { label: string; tip: string }> = {
  baseline: { label: 'Baseline', tip: 'Establish working weights and solid technique.' },
  reps: { label: 'Build reps', tip: 'Add repetitions where appropriate before adding load.' },
  load: { label: 'Progress load', tip: 'Small resistance increases where earned and symptoms allow.' },
  deload: { label: 'Deload', tip: 'Reduce load ~10–20% or drop a set. Recover and consolidate.' },
  complete: { label: 'Block complete', tip: 'Review your report and start a new block.' },
  none: { label: 'No block', tip: 'Start an 8-week block to organise your training.' },
};

export function currentBlock(blocks: TrainingBlock[]): TrainingBlock | null {
  const open = blocks.filter((b) => !b.endedAt).sort((a, b) => b.startDate.localeCompare(a.startDate));
  return open[0] ?? null;
}

export function blockWeek(b: TrainingBlock, today = dateKey()): number {
  return Math.floor(daysBetween(b.startDate, today) / 7) + 1;
}

export function phaseFor(week: number, b: Pick<TrainingBlock, 'deloadWeek' | 'length'>): Phase {
  if (week < 1) return 'none';
  if (week === b.deloadWeek) return 'deload';
  if (week > b.deloadWeek || week > b.length) return 'complete';
  if (week <= 2) return 'baseline';
  if (week <= 4) return 'reps';
  return 'load';
}

export function blockEndDate(b: TrainingBlock) {
  return b.endedAt ?? addDays(b.startDate, b.deloadWeek * 7 - 1);
}
