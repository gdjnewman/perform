import { useEffect, useState } from 'react';
import { db } from '../db/db';
import type { Exercise, ExerciseUse, LoadType, Region } from '../db/types';
import { useExercises } from '../lib/hooks';
import { uid } from '../lib/calc';
import { Field, NumInput, TopBar, go, toast, Toggle } from '../components/ui';
import { IChevron, IPlus } from '../components/Icons';

const GROUP_LABEL: Record<string, string> = {
  deadlift: 'Deadlift alternatives',
  'squat-quad': 'Squat & quadriceps alternatives',
  posterior: 'Posterior-chain alternatives',
};
const LOAD_TYPES: { id: LoadType; label: string }[] = [
  { id: 'barbell', label: 'Barbell' },
  { id: 'dumbbell_pair', label: 'Dumbbells (pair – kg per DB)' },
  { id: 'single', label: 'Single DB / kettlebell' },
  { id: 'machine', label: 'Machine' },
  { id: 'cable', label: 'Cable' },
  { id: 'bodyweight', label: 'Bodyweight' },
  { id: 'assisted', label: 'Assisted (kg assistance)' },
  { id: 'timed', label: 'Timed hold' },
  { id: 'cardio', label: 'Cardio / interval' },
];

export function Library() {
  const exercises = useExercises();
  const [use, setUse] = useState<ExerciseUse | 'lower'>('lower');
  const [q, setQ] = useState('');
  const list = exercises
    .filter((e) => (q ? e.name.toLowerCase().includes(q.toLowerCase()) : use === 'lower' ? e.region === 'lower' && e.uses.includes('strength') : e.uses.includes(use)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const groups = use === 'lower' && !q ? ['deadlift', 'squat-quad', 'posterior'] : [null];
  const add = async () => {
    const id = `custom-${uid().slice(0, 8)}`;
    await db.exercises.add({ id, name: 'New exercise', uses: [use === 'lower' ? 'strength' : use], region: use === 'lower' ? 'lower' : 'upper', loadType: 'machine', groups: [], increment: 2.5, instructions: '', custom: true });
    go(`library/${id}`);
  };
  return (
    <div className="fade-in">
      <TopBar title="Exercise library" onBack={() => go('training')} right={<button className="btn sm primary" onClick={add}><IPlus size={16} /> New</button>} />
      <input className="input" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips mt12">
        {([['lower', 'Lower body'], ['strength', 'Strength'], ['conditioning', 'Conditioning'], ['mobility', 'Mobility & rehab']] as const).map(([k, l]) => (
          <button key={k} className={`chip ${use === k ? 'on' : ''}`} onClick={() => setUse(k)}>{l}</button>
        ))}
      </div>
      {use === 'lower' && !q && <p className="xs muted">Each variation keeps a separate history and PBs. Light front squat requires professional clearance.</p>}
      {groups.map((g) => {
        const items = g ? list.filter((e) => e.groups.includes(g)) : list;
        return (
          <div key={g ?? 'all'}>
            {g && <div className="h2">{GROUP_LABEL[g]}</div>}
            <div className="card mt8">
              {items.map((e) => (
                <div key={e.id} className="li click" onClick={() => go(`library/${e.id}`)} style={{ opacity: e.archived ? 0.45 : 1 }}>
                  <div className="grow">
                    <div style={{ fontWeight: 600 }}>{e.name}</div>
                    <div className="xs muted">{LOAD_TYPES.find((l) => l.id === e.loadType)?.label}{e.custom ? ' · custom' : ''}{e.demoUrl ? ' · demo' : ''}</div>
                  </div>
                  {e.caution && <span className="tag bad">Clearance</span>}
                  <IChevron size={16} />
                </div>
              ))}
              {!items.length && <div className="muted small">Nothing here.</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ExerciseEdit({ id }: { id: string }) {
  const [e, setE] = useState<Exercise | null>(null);
  useEffect(() => void db.exercises.get(id).then((x) => setE(x ?? null)), [id]);
  if (!e) return null;
  const u = (p: Partial<Exercise>) => setE({ ...e, ...p });
  const save = async () => {
    if (e.demoUrl && !/^https:\/\//.test(e.demoUrl)) return toast('Demo link must start with https://');
    await db.exercises.put(e);
    toast('Exercise saved');
    history.back();
  };
  const toggleUse = (x: ExerciseUse) => u({ uses: e.uses.includes(x) ? e.uses.filter((y) => y !== x) : [...e.uses, x] });
  return (
    <div className="fade-in">
      <TopBar title="Edit exercise" onBack={() => history.back()} />
      <div className="card col">
        <Field label="Name"><input className="input" value={e.name} onChange={(x) => u({ name: x.target.value })} /></Field>
        <div className="grid2">
          <Field label="Region">
            <select className="input" value={e.region} onChange={(x) => u({ region: x.target.value as Region })}>
              <option value="upper">Upper</option><option value="lower">Lower</option><option value="core">Core</option><option value="full">Full body</option>
            </select>
          </Field>
          <Field label="Increment (kg)"><NumInput className="input" value={e.increment} onChange={(v) => u({ increment: v ?? 0 })} /></Field>
        </div>
        <Field label="Load type">
          <select className="input" value={e.loadType} onChange={(x) => u({ loadType: x.target.value as LoadType })}>
            {LOAD_TYPES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </Field>
        <div className="upper">Used in</div>
        <div className="chips wrap">
          {(['strength', 'conditioning', 'mobility'] as ExerciseUse[]).map((x) => (
            <button key={x} className={`chip ${e.uses.includes(x) ? 'on' : ''}`} onClick={() => toggleUse(x)}>{x}</button>
          ))}
        </div>
        {e.region === 'lower' && (
          <>
            <div className="upper">Substitution groups</div>
            <div className="chips wrap">
              {Object.entries(GROUP_LABEL).map(([g, l]) => (
                <button key={g} className={`chip ${e.groups.includes(g) ? 'on' : ''}`} onClick={() => u({ groups: e.groups.includes(g) ? e.groups.filter((y) => y !== g) : [...e.groups, g] })}>{l.split(' ')[0]}</button>
              ))}
            </div>
          </>
        )}
        <Field label="Default rest (s)"><NumInput className="input" integer value={e.defaultRest} onChange={(v) => u({ defaultRest: v ?? undefined })} /></Field>
        <Field label="Technique instructions"><textarea className="input" value={e.instructions} onChange={(x) => u({ instructions: x.target.value })} /></Field>
        <Field label="Coaching cues (one per line)"><textarea className="input" value={(e.cues ?? []).join('\n')} onChange={(x) => u({ cues: x.target.value.split('\n').filter(Boolean) })} /></Field>
        <Field label="Caution / clearance note"><input className="input" value={e.caution ?? ''} onChange={(x) => u({ caution: x.target.value || undefined })} /></Field>
        <Field label="Demonstration link (verified by you / your physio)"><input className="input" inputMode="url" placeholder="https://…" value={e.demoUrl ?? ''} onChange={(x) => u({ demoUrl: x.target.value || undefined })} /></Field>
        <div className="row between"><span>Archived (hidden from pickers)</span><Toggle on={!!e.archived} onChange={(v) => u({ archived: v })} /></div>
        <button className="btn primary lg block" onClick={save}>Save</button>
      </div>
    </div>
  );
}
