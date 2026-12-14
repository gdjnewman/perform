import { useState } from 'react';
import { db } from '../db/db';
import type { Readiness } from '../db/types';
import { uid } from '../lib/calc';
import { dateKey } from '../lib/dates';
import { LIGHTER_SESSION_TIP, readinessBand, readinessBreakdown, type ReadinessInput } from '../lib/readiness';
import { Bar, NumInput, Scale, Sheet, toast } from '../components/ui';

const ROWS: { k: keyof ReadinessInput; label: string; lo: string; hi: string }[] = [
  { k: 'sleepQuality', label: 'Sleep quality', lo: 'poor', hi: 'great' },
  { k: 'energy', label: 'Energy', lo: 'low', hi: 'high' },
  { k: 'soreness', label: 'General soreness', lo: 'none', hi: 'very sore' },
  { k: 'stress', label: 'Stress', lo: 'calm', hi: 'very stressed' },
  { k: 'motivation', label: 'Motivation', lo: 'low', hi: 'high' },
  { k: 'kneeLeft', label: 'Left knee', lo: 'bad', hi: 'great' },
  { k: 'kneeRight', label: 'Right knee', lo: 'bad', hi: 'great' },
];

export function ReadinessResult({ r }: { r: ReadinessInput & { score?: number } }) {
  const { score, parts } = readinessBreakdown(r);
  const band = readinessBand(score);
  return (
    <div className="col">
      <div className="row between">
        <div>
          <div className="big">{score}</div>
          <div className={band.tone === 'bad' ? 'bad' : band.tone === 'warn' ? 'warn' : 'accent'} style={{ fontWeight: 700 }}>
            {band.label}
          </div>
        </div>
        <div className="xs muted" style={{ maxWidth: 190, textAlign: 'right' }}>
          Equal-weighted average of 8 self-ratings. A subjective training aid — not a medically validated recovery measure.
        </div>
      </div>
      {score < 50 && <div className="card warnc small">{LIGHTER_SESSION_TIP}</div>}
      <details>
        <summary>How this score was calculated</summary>
        <div className="col gap6 mt8">
          {parts.map((p) => (
            <div key={p.label}>
              <div className="row between xs">
                <span>{p.label}</span>
                <span className="num">{p.value}</span>
              </div>
              <Bar pct={p.value} />
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

export function ReadinessSheet({ onClose, existing }: { onClose: () => void; existing?: Readiness }) {
  const [r, setR] = useState<ReadinessInput>(
    existing ?? { sleepHours: 7, sleepQuality: 3, energy: 3, soreness: 2, stress: 2, motivation: 3, kneeLeft: 3, kneeRight: 3 },
  );
  const save = async () => {
    const { score } = readinessBreakdown(r);
    const rec: Readiness = { id: existing?.id ?? uid(), dateKey: existing?.dateKey ?? dateKey(), at: Date.now(), ...r, score };
    await db.readiness.put(rec);
    toast(`Readiness ${score}`);
    onClose();
  };
  return (
    <Sheet title="Daily readiness" onClose={onClose}>
      <div className="col">
        <label className="field">
          <span>Hours of sleep</span>
          <NumInput className="input" value={r.sleepHours} onChange={(v) => setR({ ...r, sleepHours: v ?? 0 })} />
        </label>
        {ROWS.map((row) => (
          <div key={row.k}>
            <div className="row between">
              <span className="upper">{row.label}</span>
              <span className="xs dim">
                1 {row.lo} · 5 {row.hi}
              </span>
            </div>
            <div className="mt8">
              <Scale min={1} max={5} value={r[row.k]} onChange={(v) => v != null && setR({ ...r, [row.k]: v })} label={row.label} />
            </div>
          </div>
        ))}
        <div className="card tight">
          <ReadinessResult r={r} />
        </div>
        <button className="btn primary lg block" onClick={save}>
          Save
        </button>
      </div>
    </Sheet>
  );
}
