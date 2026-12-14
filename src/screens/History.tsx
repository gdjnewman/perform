import { useMemo, useState } from 'react';
import { db } from '../db/db';
import { useAmraps, useCardio, useKneeLogs, useMobility, useWorkouts } from '../lib/hooks';
import { addDays, fmtDate, fmtMin } from '../lib/dates';
import { doneWorkingSets, exerciseVolume, workoutVolume } from '../lib/calc';
import { fmtScore } from '../lib/amrap';
import { maxPain } from '../lib/knee';
import { pbTimeline } from '../lib/stats';
import { Field, Seg, TopBar, Empty, go, toast, confirmDialog } from '../components/ui';
import { IChevron, IDumbbell, IFlame, IBike, IMobility, ITrophy, IEdit, ITrash } from '../components/Icons';
import { AmrapScreen } from './Amrap';
import { MobilitySessionScreen } from './Mobility';
import { Zone2 } from './Zone2';
import { fmtSet } from './Workout';
import { CONTEXT_LABEL } from './KneeCheckin';

type Kind = 'all' | 'strength' | 'amrap' | 'cardio' | 'mobility';

export function History() {
  const workouts = useWorkouts() ?? [];
  const amraps = useAmraps();
  const cardio = useCardio();
  const mobility = useMobility();
  const [kind, setKind] = useState<Kind>('all');
  const [q, setQ] = useState('');
  const items = useMemo(() => {
    const ql = q.toLowerCase().trim();
    const rows = [
      ...workouts.map((w) => ({ kind: 'strength' as const, id: w.id, date: w.dateKey, t: w.startedAt, title: w.name, sub: `${doneWorkingSets(w)} sets · ${Math.round(workoutVolume(w)).toLocaleString()} kg${w.endedAt ? ` · ${fmtMin(w.endedAt - w.startedAt)}` : ''}${w.status === 'active' ? ' · unfinished' : ''}`, text: [w.name, w.notes, ...w.exercises.map((e) => `${e.name} ${e.notes ?? ''}`)].join(' '), href: `history/w/${w.id}` })),
      ...amraps.filter((a) => a.status !== 'ready').map((a) => ({ kind: 'amrap' as const, id: a.id, date: a.dateKey, t: a.startedAt, title: a.name, sub: `${fmtScore(a.rounds, a.partial)} rounds${a.rpe ? ` · RPE ${a.rpe}` : ''}`, text: [a.name, a.notes, ...a.items.map((i) => i.name)].join(' '), href: `history/a/${a.id}` })),
      ...cardio.map((c) => ({ kind: 'cardio' as const, id: c.id, date: c.dateKey, t: c.startedAt, title: c.activity, sub: `${c.durationMin} min${c.avgHr ? ` · ${c.avgHr} bpm` : ''}`, text: [c.activity, c.notes].join(' '), href: `history/c/${c.id}` })),
      ...mobility.map((m) => ({ kind: 'mobility' as const, id: m.id, date: m.dateKey, t: m.startedAt, title: m.name, sub: `${m.items.filter((i) => i.done).length}/${m.items.length} exercises`, text: [m.name, m.notes, ...m.items.map((i) => i.name)].join(' '), href: `history/m/${m.id}` })),
    ];
    return rows
      .filter((r) => kind === 'all' || r.kind === kind)
      .filter((r) => !ql || r.text.toLowerCase().includes(ql) || r.date.includes(ql) || fmtDate(r.date).toLowerCase().includes(ql))
      .sort((a, b) => b.t - a.t);
  }, [workouts, amraps, cardio, mobility, kind, q]);
  const icon = { strength: IDumbbell, amrap: IFlame, cardio: IBike, mobility: IMobility };

  return (
    <div className="fade-in">
      <TopBar title="History" onBack={() => go('training')} />
      <input className="input" placeholder="Search exercises, notes, dates…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="history-search" />
      <div className="chips mt12">
        {(['all', 'strength', 'amrap', 'cardio', 'mobility'] as Kind[]).map((k) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>
            {k === 'all' ? 'All' : k === 'cardio' ? 'Zone 2' : k === 'amrap' ? 'AMRAP' : k[0].toUpperCase() + k.slice(1)}
          </button>
        ))}
      </div>
      <div className="mt12">
        {items.length ? (
          <div className="card">
            {items.map((r) => {
              const Ic = icon[r.kind];
              return (
                <div key={r.kind + r.id} className="li click" onClick={() => go(r.href)} data-testid="history-item">
                  <Ic className="muted" />
                  <div className="grow">
                    <div style={{ fontWeight: 650 }}>{r.title}</div>
                    <div className="xs muted">{fmtDate(r.date)} · {r.sub}</div>
                  </div>
                  <IChevron size={16} />
                </div>
              );
            })}
          </div>
        ) : (
          <Empty>No sessions recorded{q ? ' matching your search' : ' yet'}.</Empty>
        )}
      </div>
    </div>
  );
}

export function WorkoutDetail({ id }: { id: string }) {
  const workouts = useWorkouts();
  const kneeLogs = useKneeLogs();
  const amraps = useAmraps();
  const w = workouts?.find((x) => x.id === id);
  if (!workouts) return null;
  if (!w) return <><TopBar title="Workout" onBack={() => go('history')} /><Empty>Workout not found.</Empty></>;
  const pbs = pbTimeline(workouts).filter((p) => p.workoutId === w.id);
  const linked = kneeLogs.filter((l) => l.workoutId === w.id || (l.context === 'morning' && l.dateKey === addDays(w.dateKey, 1))).sort((a, b) => a.at - b.at);
  const am = amraps.find((a) => a.id === w.amrapId || (a.workoutId === w.id && a.status === 'completed'));

  return (
    <div className="fade-in">
      <TopBar title={w.name} onBack={() => go('history')} right={<button className="btn sm" onClick={() => go(`workout/${w.id}`)} data-testid="edit-workout"><IEdit size={16} /> Edit</button>} />
      <div className="muted">{fmtDate(w.dateKey, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}{w.blockWeek ? ` · block week ${w.blockWeek}` : ''}</div>
      <div className="grid3 mt12">
        <div className="stat"><div className="num">{w.endedAt ? fmtMin(w.endedAt - w.startedAt) : '–'}</div><div className="lbl">Duration</div></div>
        <div className="stat"><div className="num">{doneWorkingSets(w)}</div><div className="lbl">Sets</div></div>
        <div className="stat"><div className="num">{Math.round(workoutVolume(w)).toLocaleString()}</div><div className="lbl">Volume kg</div></div>
      </div>
      {pbs.length > 0 && (
        <div className="card accentc mt12">
          {pbs.map((p) => (
            <div key={p.exerciseId} className="small"><ITrophy size={14} /> {p.name}: {p.weight != null ? `${p.weight} kg × ` : ''}{p.reps} — {p.kinds.join(', ')}</div>
          ))}
        </div>
      )}
      {am && (
        <div className="card mt12 row between click" onClick={() => go(`history/a/${am.id}`)}>
          <span><IFlame size={16} /> AMRAP</span>
          <span className="num" style={{ fontSize: 20 }}>{fmtScore(am.rounds, am.partial)} rounds</span>
        </div>
      )}
      {w.exercises.map((e) => (
        <div key={e.uid} className="card">
          <div className="row between">
            <div className="h3">{e.name}</div>
            <span className="xs muted">{Math.round(exerciseVolume(e))} kg</span>
          </div>
          <table className="data mt8">
            <thead><tr><th>Set</th><th>Load × reps</th><th>RIR</th><th>RPE</th><th></th></tr></thead>
            <tbody>
              {e.sets.map((s, i) => (
                <tr key={s.id} style={{ opacity: s.done ? 1 : 0.45 }}>
                  <td>{s.warmup ? 'W' : i + 1 - e.sets.slice(0, i).filter((x) => x.warmup).length}</td>
                  <td>{fmtSet(s, e.loadType)}{e.loadType === 'dumbbell_pair' ? ' /DB' : ''}</td>
                  <td>{s.rir ?? '–'}</td>
                  <td>{s.rpe ?? '–'}</td>
                  <td>{s.done ? '✓' : 'not done'}{s.pb?.length ? ' ★' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(e.kneeDiscomfort != null || e.setup) && (
            <div className="xs muted mt8">
              {e.kneeDiscomfort != null && `Knee discomfort ${e.kneeDiscomfort}/10. `}
              {e.setup?.depth && `Depth: ${e.setup.depth}. `}
              {e.setup?.boxHeightCm != null && `Box ${e.setup.boxHeightCm} cm. `}
              {e.setup?.startHeightCm != null && `Start height ${e.setup.startHeightCm} cm. `}
              {e.setup?.romRestriction && `ROM: ${e.setup.romRestriction}. `}
              {e.setup?.resistanceNote && `${e.setup.resistanceNote}.`}
            </div>
          )}
          {e.notes && <div className="small mt8">{e.notes}</div>}
        </div>
      ))}
      <div className="h2">Knee scores</div>
      {linked.length ? (
        <div className="card">
          {linked.map((l) => (
            <div key={l.id} className="li small">
              <div className="grow">{CONTEXT_LABEL[l.context]}</div>
              <span>L {l.left.pain ?? '–'} · R {l.right.pain ?? '–'}</span>
              <span className="muted">max {maxPain(l) ?? '–'}</span>
            </div>
          ))}
        </div>
      ) : (
        <Empty>No knee check-ins linked to this session.</Empty>
      )}
      <div className="card mt12">
        <Field label="Date">
          <input
            type="date"
            className="input"
            value={w.dateKey}
            onChange={async (e) => {
              if (!e.target.value) return;
              await db.workouts.update(w.id, { dateKey: e.target.value, updatedAt: Date.now() });
              toast('Date updated');
            }}
          />
        </Field>
        {w.notes && <p className="small">{w.notes}</p>}
      </div>
      <button
        className="btn danger block mt12"
        onClick={async () => {
          if (await confirmDialog('Delete this workout permanently?', 'Delete', true)) {
            await db.workouts.delete(w.id);
            go('history');
          }
        }}
      >
        <ITrash size={18} /> Delete workout
      </button>
    </div>
  );
}

export const AmrapDetail = ({ id }: { id: string }) => <AmrapScreen id={id} />;
export const CardioDetail = ({ id }: { id: string }) => <Zone2 id={id} />;
export const MobilityDetail = ({ id }: { id: string }) => <MobilitySessionScreen id={id} />;
export { Seg };
