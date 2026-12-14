import { useState } from 'react';
import { db } from '../db/db';
import type { KneeContext, KneeLog, KneeSide, Swelling } from '../db/types';
import { uid } from '../lib/calc';
import { dateKey } from '../lib/dates';
import { emptySide, redFlags, type RedFlag } from '../lib/knee';
import { NumInput, Scale, Seg, Sheet, Toggle, toast } from '../components/ui';
import { IWarn } from '../components/Icons';

export const CONTEXT_LABEL: Record<KneeContext, string> = {
  pre: 'Before training',
  post: 'After training',
  evening: 'Evening rehab',
  morning: 'Next morning',
  adhoc: 'Check-in',
};

function SideEditor({ title, s, set }: { title: string; s: KneeSide; set: (s: KneeSide) => void }) {
  const u = (p: Partial<KneeSide>) => set({ ...s, ...p });
  return (
    <div className="card tight" style={{ background: 'var(--bg2)' }}>
      <div className="h3" style={{ marginBottom: 8 }}>{title}</div>
      <div className="upper mb8">Pain 0–10</div>
      <Scale value={s.pain} onChange={(v) => u({ pain: v })} label={`${title} pain`} />
      <div className="upper mb8 mt12">Stiffness 0–10</div>
      <Scale value={s.stiffness} onChange={(v) => u({ stiffness: v })} label={`${title} stiffness`} />
      <div className="upper mb8 mt12">Swelling</div>
      <Seg<Swelling>
        value={s.swelling}
        onChange={(v) => u({ swelling: v })}
        options={[
          { id: 'none', label: 'None' },
          { id: 'mild', label: 'Mild' },
          { id: 'moderate', label: 'Mod.' },
          { id: 'significant', label: 'Signif.' },
        ]}
      />
      <div className="col mt12 gap6">
        {([
          ['clicking', 'Clicking / catching'],
          ['locking', 'Locking'],
          ['givingWay', 'Instability / giving way'],
        ] as const).map(([k, l]) => (
          <div key={k} className="row between">
            <span>{l}</span>
            <Toggle on={s[k]} onChange={(v) => u({ [k]: v })} label={`${title} ${l}`} />
          </div>
        ))}
      </div>
      <div className="upper mb8 mt12">Can fully straighten?</div>
      <Seg
        value={s.fullExtension == null ? 'na' : s.fullExtension ? 'yes' : 'no'}
        onChange={(v) => u({ fullExtension: v === 'na' ? null : v === 'yes' })}
        options={[
          { id: 'na', label: 'Not checked' },
          { id: 'yes', label: 'Yes' },
          { id: 'no', label: 'No' },
        ]}
      />
      <label className="field mt12">
        <span>Comfortable flexion (°) – optional</span>
        <NumInput className="input" value={s.flexionDeg} onChange={(v) => u({ flexionDeg: v })} placeholder="e.g. 120" integer />
      </label>
    </div>
  );
}

export function RedFlagNotice({ flags, onClose }: { flags: RedFlag[]; onClose?: () => void }) {
  return (
    <div className="card alert" data-testid="red-flag">
      <div className="row top">
        <IWarn className="bad" />
        <div className="grow">
          <div className="h3 bad">Symptoms worth getting checked</div>
          <p className="small" style={{ margin: '6px 0' }}>
            You recorded: {flags.map((f) => `${f.side.toLowerCase()} knee – ${f.reason}`).join('; ')}.
          </p>
          <p className="small" style={{ margin: 0 }}>
            Stop movements that aggravate it and seek assessment from a physiotherapist or doctor. PERFORM cannot diagnose injuries or decide whether an exercise is medically safe.
          </p>
          {onClose && (
            <button className="btn sm mt8" onClick={onClose}>
              Understood
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function KneeCheckin({ context: ctx0, workoutId, onClose, onSaved }: { context: KneeContext; workoutId?: string; onClose: () => void; onSaved?: (l: KneeLog) => void }) {
  const [context, setContext] = useState<KneeContext>(ctx0);
  const [left, setLeft] = useState<KneeSide>(emptySide());
  const [right, setRight] = useState<KneeSide>(emptySide());
  const [notes, setNotes] = useState('');
  const [flags, setFlags] = useState<RedFlag[] | null>(null);

  const save = async () => {
    const prev = (await db.kneeLogs.orderBy('at').reverse().first()) ?? null;
    const log: KneeLog = { id: uid(), at: Date.now(), dateKey: dateKey(), context, workoutId, left, right, notes: notes || undefined };
    await db.kneeLogs.add(log);
    onSaved?.(log);
    const f = redFlags(log, prev);
    if (f.length) setFlags(f);
    else {
      toast('Knee check-in saved');
      onClose();
    }
  };

  if (flags)
    return (
      <Sheet title="Knee check-in" onClose={onClose}>
        <RedFlagNotice flags={flags} onClose={onClose} />
      </Sheet>
    );

  return (
    <Sheet title="Knee check-in" onClose={onClose}>
      <p className="muted small" style={{ marginTop: -6 }}>Quick and optional. Fill in only what you want.</p>
      <div className="chips mb8">
        {(Object.keys(CONTEXT_LABEL) as KneeContext[]).map((c) => (
          <button key={c} className={`chip ${c === context ? 'on' : ''}`} onClick={() => setContext(c)}>
            {CONTEXT_LABEL[c]}
          </button>
        ))}
      </div>
      <div className="col">
        <SideEditor title="Left knee" s={left} set={setLeft} />
        <button className="btn sm ghost" onClick={() => setRight({ ...left })}>
          Copy left → right
        </button>
        <SideEditor title="Right knee" s={right} set={setRight} />
        <label className="field">
          <span>Notes</span>
          <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="General discomfort, what aggravated it…" />
        </label>
        <button className="btn primary lg block" onClick={save} data-testid="knee-save">
          Save check-in
        </button>
      </div>
    </Sheet>
  );
}
