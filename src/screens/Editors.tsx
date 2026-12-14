import { useEffect, useState } from 'react';
import { db } from '../db/db';
import type { AmrapTemplate, AmrapUnit, Exercise, MobilityRoutine, Settings, WorkoutTemplate } from '../db/types';
import { useAmrapTemplates, useExercises, useRoutines, useSettings, useTemplates, updateSettings } from '../lib/hooks';
import { DAY_LONG } from '../lib/dates';
import { uid } from '../lib/calc';
import { Field, NumInput, Sheet, TopBar, confirmDialog, go, toast } from '../components/ui';
import { IDown, IPlus, ITrash, IUp } from '../components/Icons';
import { PrescEditor, prescLabel } from './Mobility';

function Picker({ use, onPick, onClose, allowCreate }: { use: Exercise['uses'][number]; onPick: (e: Exercise) => void; onClose: () => void; allowCreate?: boolean }) {
  const exercises = useExercises();
  const [q, setQ] = useState('');
  const list = exercises.filter((e) => !e.archived && (e.uses.includes(use) || q) && e.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Sheet title="Choose exercise" onClose={onClose}>
      <input className="input" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      {allowCreate && q && !list.some((e) => e.name.toLowerCase() === q.toLowerCase()) && (
        <button
          className="btn block mt8"
          onClick={async () => {
            const ex: Exercise = { id: `custom-${uid().slice(0, 8)}`, name: q, uses: [use], region: 'lower', loadType: 'bodyweight', groups: [], increment: 0, instructions: 'Prescribed by physiotherapist.', custom: true };
            await db.exercises.add(ex);
            onPick(ex);
          }}
        >
          <IPlus size={16} /> Create “{q}” (e.g. physio-prescribed)
        </button>
      )}
      <div className="list">
        {list.map((e) => (
          <button key={e.id} className="li" style={{ background: 'none', border: 'none', borderBottom: '1px solid var(--line)', textAlign: 'left' }} onClick={() => onPick(e)}>
            <div className="grow">{e.name}<div className="xs muted">{e.region} · {e.loadType.replace('_', ' ')}</div></div>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function useDoc<T>(get: () => Promise<T | undefined>, deps: unknown[]) {
  const [d, setD] = useState<T | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void get().then((x) => setD(x ?? null)), deps);
  return [d, setD] as const;
}

const moveArr = <T,>(a: T[], i: number, d: number) => {
  const b = [...a];
  const j = i + d;
  if (j < 0 || j >= b.length) return b;
  [b[i], b[j]] = [b[j], b[i]];
  return b;
};

export function TemplateEdit({ id }: { id: string }) {
  const [t, setT] = useDoc<WorkoutTemplate>(() => db.templates.get(id), [id]);
  const exercises = useExercises();
  const amraps = useAmrapTemplates();
  const [pick, setPick] = useState(false);
  if (!t) return null;
  const u = (p: Partial<WorkoutTemplate>) => setT({ ...t, ...p });
  const ue = (i: number, p: Partial<WorkoutTemplate['exercises'][number]>) => u({ exercises: t.exercises.map((e, j) => (j === i ? { ...e, ...p } : e)) });
  const save = async () => {
    await db.templates.put({ ...t, updatedAt: Date.now() });
    toast('Programme saved — past workouts are unchanged');
    go('training');
  };
  return (
    <div className="fade-in">
      <TopBar title="Edit workout" onBack={() => go('training')} right={<button className="btn sm primary" onClick={save}>Save</button>} />
      <div className="card col">
        <div className="grid2">
          <Field label="Name"><input className="input" value={t.name} onChange={(e) => u({ name: e.target.value })} /></Field>
          <Field label="Target min"><NumInput className="input" integer value={t.targetMin} onChange={(v) => u({ targetMin: v ?? 45 })} /></Field>
        </div>
        <Field label="Focus"><input className="input" value={t.focus} onChange={(e) => u({ focus: e.target.value })} /></Field>
        <Field label="AMRAP after strength">
          <select className="input" value={t.amrapId ?? ''} onChange={(e) => u({ amrapId: e.target.value || undefined })}>
            <option value="">None</option>
            {amraps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
      </div>
      <div className="h2">Exercises · {t.exercises.reduce((a, e) => a + e.sets, 0)} working sets</div>
      {t.exercises.map((e, i) => (
        <div key={i} className="card">
          <div className="row between">
            <div className="h3 grow wrap">{exercises.find((x) => x.id === e.exerciseId)?.name ?? e.exerciseId}</div>
            <button className="icon-btn sm" aria-label="Up" onClick={() => u({ exercises: moveArr(t.exercises, i, -1) })}><IUp size={16} /></button>
            <button className="icon-btn sm" aria-label="Down" onClick={() => u({ exercises: moveArr(t.exercises, i, 1) })}><IDown size={16} /></button>
            <button className="icon-btn sm" aria-label="Remove" onClick={() => u({ exercises: t.exercises.filter((_, j) => j !== i) })}><ITrash size={16} /></button>
          </div>
          <div className="grid3 mt8">
            <Field label="Sets"><NumInput className="input" integer value={e.sets} onChange={(v) => ue(i, { sets: Math.max(1, v ?? 1) })} /></Field>
            <Field label="Rep min"><NumInput className="input" integer value={e.repMin} onChange={(v) => ue(i, { repMin: v ?? 1 })} /></Field>
            <Field label="Rep max"><NumInput className="input" integer value={e.repMax} onChange={(v) => ue(i, { repMax: v ?? 1 })} /></Field>
            <Field label="Rest (s)"><NumInput className="input" integer value={e.rest} onChange={(v) => ue(i, { rest: v ?? 60 })} /></Field>
            <Field label="RIR min"><NumInput className="input" integer value={e.rirMin} onChange={(v) => ue(i, { rirMin: v ?? 0 })} /></Field>
            <Field label="RIR max"><NumInput className="input" integer value={e.rirMax} onChange={(v) => ue(i, { rirMax: v ?? 0 })} /></Field>
          </div>
        </div>
      ))}
      <button className="btn block mt12" onClick={() => setPick(true)}><IPlus /> Add exercise</button>
      {t.custom && (
        <button className="btn danger block mt12" onClick={async () => { if (await confirmDialog('Archive this workout? Past sessions remain in history.', 'Archive', true)) { await db.templates.update(t.id, { archived: true }); go('training'); } }}>
          Archive workout
        </button>
      )}
      {pick && (
        <Picker use="strength" onClose={() => setPick(false)} onPick={(x) => { u({ exercises: [...t.exercises, { exerciseId: x.id, sets: 3, repMin: 8, repMax: 12, rest: x.defaultRest ?? 90, rirMin: 2, rirMax: x.region === 'lower' ? 4 : 2 }] }); setPick(false); }} />
      )}
    </div>
  );
}

export function AmrapEdit({ id }: { id: string }) {
  const [t, setT] = useDoc<AmrapTemplate>(() => db.amrapTemplates.get(id), [id]);
  const exercises = useExercises();
  const [pick, setPick] = useState(false);
  if (!t) return null;
  const u = (p: Partial<AmrapTemplate>) => setT({ ...t, ...p });
  return (
    <div className="fade-in">
      <TopBar title="Edit AMRAP" onBack={() => go('training')} right={<button className="btn sm primary" onClick={async () => { await db.amrapTemplates.put({ ...t, updatedAt: Date.now() }); toast('AMRAP saved'); go('training'); }}>Save</button>} />
      <div className="card col">
        <Field label="Name"><input className="input" value={t.name} onChange={(e) => u({ name: e.target.value })} /></Field>
        <Field label="Duration (min)"><NumInput className="input" integer value={t.durationSec / 60} onChange={(v) => u({ durationSec: Math.max(1, v ?? 15) * 60 })} /></Field>
        <p className="xs muted" style={{ margin: 0 }}>Changing exercises or targets starts a new comparison series; older results stay in history.</p>
      </div>
      {t.items.map((it, i) => (
        <div key={i} className="card">
          <div className="row between">
            <div className="h3 grow">{exercises.find((x) => x.id === it.exerciseId)?.name ?? it.exerciseId}</div>
            <button className="icon-btn sm" aria-label="Up" onClick={() => u({ items: moveArr(t.items, i, -1) })}><IUp size={16} /></button>
            <button className="icon-btn sm" aria-label="Remove" onClick={() => u({ items: t.items.filter((_, j) => j !== i) })}><ITrash size={16} /></button>
          </div>
          <div className="grid2 mt8">
            <Field label="Target"><NumInput className="input" integer value={it.target} onChange={(v) => u({ items: t.items.map((x, j) => (j === i ? { ...x, target: v ?? 1 } : x)) })} /></Field>
            <Field label="Unit">
              <select className="input" value={it.unit} onChange={(e) => u({ items: t.items.map((x, j) => (j === i ? { ...x, unit: e.target.value as AmrapUnit } : x)) })}>
                <option value="reps">reps</option><option value="reps_each">each side</option><option value="sec">seconds</option><option value="cal">calories</option>
              </select>
            </Field>
          </div>
        </div>
      ))}
      <button className="btn block mt12" onClick={() => setPick(true)}><IPlus /> Add exercise</button>
      <p className="xs muted">Only low-impact conditioning exercises are offered. Heavy deadlifts, loaded squats, jumps and running are never added automatically.</p>
      {pick && <Picker use="conditioning" onClose={() => setPick(false)} onPick={(x) => { u({ items: [...t.items, { exerciseId: x.id, target: x.loadType === 'timed' || x.loadType === 'cardio' ? 30 : 10, unit: x.loadType === 'timed' || x.loadType === 'cardio' ? 'sec' : 'reps' }] }); setPick(false); }} />}
    </div>
  );
}

export function RoutineEdit({ id }: { id: string }) {
  const [r, setR] = useDoc<MobilityRoutine>(() => db.routines.get(id), [id]);
  const exercises = useExercises();
  const [pick, setPick] = useState<number | null>(null);
  const [edit, setEdit] = useState<[number, number] | null>(null);
  if (!r) return null;
  const u = (p: Partial<MobilityRoutine>) => setR({ ...r, ...p });
  const ub = (bi: number, fn: (b: MobilityRoutine['blocks'][number]) => MobilityRoutine['blocks'][number]) => u({ blocks: r.blocks.map((b, j) => (j === bi ? fn(b) : b)) });
  return (
    <div className="fade-in">
      <TopBar title="Edit routine" onBack={() => go('mobility')} right={<button className="btn sm primary" onClick={async () => { await db.routines.put({ ...r, updatedAt: Date.now() }); toast('Routine saved'); go('mobility'); }}>Save</button>} />
      <div className="card col">
        <Field label="Name"><input className="input" value={r.name} onChange={(e) => u({ name: e.target.value })} /></Field>
        <Field label="Type">
          <select className="input" value={r.kind} onChange={(e) => u({ kind: e.target.value as MobilityRoutine['kind'] })}>
            <option value="rehab">Full rehabilitation (counts for rehab adherence)</option>
            <option value="mobility">Mobility only</option>
            <option value="gentle">Gentle</option>
            <option value="custom">Custom</option>
          </select>
        </Field>
      </div>
      {r.blocks.map((b, bi) => (
        <div key={bi} className="card">
          <div className="row">
            <input className="input grow" value={b.name} onChange={(e) => ub(bi, (x) => ({ ...x, name: e.target.value }))} aria-label="Block name" />
            <div style={{ width: 80 }}><NumInput className="input" integer value={b.targetMin} onChange={(v) => ub(bi, (x) => ({ ...x, targetMin: v ?? 0 }))} ariaLabel="Minutes" /></div>
            <span className="xs muted">min</span>
          </div>
          {b.items.map((it, ii) => (
            <div key={ii} className="li">
              <div className="grow click" onClick={() => setEdit([bi, ii])}>
                <div style={{ fontWeight: 600 }}>{exercises.find((e) => e.id === it.exerciseId)?.name ?? it.exerciseId}</div>
                <div className="xs muted">{prescLabel(it)}{it.note ? ` · ${it.note}` : ''}</div>
              </div>
              <button className="icon-btn sm plain" aria-label="Up" onClick={() => ub(bi, (x) => ({ ...x, items: moveArr(x.items, ii, -1) }))}><IUp size={16} /></button>
              <button className="icon-btn sm plain" aria-label="Remove" onClick={() => ub(bi, (x) => ({ ...x, items: x.items.filter((_, j) => j !== ii) }))}><ITrash size={16} /></button>
            </div>
          ))}
          <div className="row gap6 mt8">
            <button className="btn sm grow" onClick={() => setPick(bi)}><IPlus size={16} /> Exercise</button>
            <button className="btn sm danger" onClick={() => u({ blocks: r.blocks.filter((_, j) => j !== bi) })}>Remove block</button>
          </div>
        </div>
      ))}
      <button className="btn block mt12" onClick={() => u({ blocks: [...r.blocks, { name: 'New block', targetMin: 5, items: [] }] })}><IPlus /> Add block</button>
      {r.custom && (
        <button className="btn danger block mt12" onClick={async () => { if (await confirmDialog('Delete this routine? Past sessions stay in history.', 'Delete', true)) { await db.routines.delete(r.id); go('mobility'); } }}>Delete routine</button>
      )}
      {pick != null && (
        <Picker use="mobility" allowCreate onClose={() => setPick(null)} onPick={(x) => { ub(pick, (b) => ({ ...b, items: [...b.items, { exerciseId: x.id, sets: 1, reps: 10, perSide: false }] })); setPick(null); }} />
      )}
      {edit && (
        <Sheet title="Prescription" onClose={() => setEdit(null)}>
          <PrescEditor p={r.blocks[edit[0]].items[edit[1]]} onChange={(p) => ub(edit[0], (b) => ({ ...b, items: b.items.map((x, j) => (j === edit[1] ? p : x)) }))} />
          <button className="btn primary block mt12" onClick={() => setEdit(null)}>Done</button>
        </Sheet>
      )}
    </div>
  );
}

export function ScheduleEdit() {
  const settings = useSettings();
  const templates = useTemplates().filter((t) => !t.archived);
  const routines = useRoutines();
  if (!settings) return null;
  const set = (d: number, p: Partial<Settings['schedule'][number]>) => updateSettings({ schedule: { ...settings.schedule, [d]: { ...settings.schedule[d], ...p } } });
  return (
    <div className="fade-in">
      <TopBar title="Weekly schedule" onBack={() => go('training')} />
      <p className="small muted">Your default week. Move single sessions from the Training tab. Completed workouts are never altered.</p>
      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
        <div key={d} className="card tight">
          <div className="h3 mb8">{DAY_LONG[d]}</div>
          <div className="grid2">
            <Field label="Day">
              <select className="input" value={settings.schedule[d]?.day ?? 'rest'} onChange={(e) => set(d, { day: e.target.value })}>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                <option value="zone2">Zone 2 (optional)</option>
                <option value="rest">Rest</option>
              </select>
            </Field>
            <Field label="Evening">
              <select className="input" value={settings.schedule[d]?.evening ?? ''} onChange={(e) => set(d, { evening: e.target.value || null })}>
                <option value="">None</option>
                {routines.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </Field>
          </div>
        </div>
      ))}
    </div>
  );
}
