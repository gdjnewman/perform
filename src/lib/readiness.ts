import type { Readiness } from '../db/types';

export type ReadinessInput = Omit<Readiness, 'id' | 'dateKey' | 'at' | 'score'>;

/**
 * Transparent subjective score, 0–100. Each input is mapped to 0–100 and the eight
 * components are averaged with equal weight. Not a medically validated measure.
 */
export function readinessBreakdown(r: ReadinessInput) {
  const pos = (v: number) => ((v - 1) / 4) * 100; // 1..5 → 0..100 (higher better)
  const neg = (v: number) => ((5 - v) / 4) * 100; // 1..5 → 100..0 (higher worse)
  const parts = [
    { label: 'Sleep hours', value: Math.max(0, Math.min(1, r.sleepHours / 8)) * 100 },
    { label: 'Sleep quality', value: pos(r.sleepQuality) },
    { label: 'Energy', value: pos(r.energy) },
    { label: 'Soreness', value: neg(r.soreness) },
    { label: 'Stress', value: neg(r.stress) },
    { label: 'Motivation', value: pos(r.motivation) },
    { label: 'Left knee', value: pos(r.kneeLeft) },
    { label: 'Right knee', value: pos(r.kneeRight) },
  ].map((p) => ({ ...p, value: Math.round(p.value) }));
  const score = Math.round(parts.reduce((a, p) => a + p.value, 0) / parts.length);
  return { score, parts };
}

export function readinessBand(score: number) {
  if (score >= 70) return { label: 'Good to train', tone: 'good' as const };
  if (score >= 50) return { label: 'Moderate', tone: 'warn' as const };
  return { label: 'Low', tone: 'bad' as const };
}

export const LIGHTER_SESSION_TIP =
  'Readiness is low. Consider a lighter session: drop one set per exercise, reduce load ~10%, keep 3–4 reps in reserve — or swap for Zone 2 and mobility. Your programme is not changed automatically.';
