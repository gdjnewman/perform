import { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../db/db';
import type { Exercise, SessionExercise, SetEntry, Workout } from '../db/types';
import { useExercises, useKneeLogs, useReadiness, useTemplates, useWorkouts } from '../lib/hooks';
import { completionPct, detectPB, doneWorkingSets, e1rm, exerciseVolume, fmtKg, lastPerformance, personalBests, plannedWorkingSets, workoutVolume } from '../lib/calc';
import { dateKey, fmtClock, fmtDate, fmtMin } from '../lib/dates';
import { alertDone, keepAwake, primeAudio } from '../lib/alerts';
import { buildSessionExercise, newSet, startAmrap } from '../lib/actions';
import { LIGHTER_SESSION_TIP } from '../lib/readiness';
import { Check, Field, NumInput, Ring, Scale, Sheet, Toggle, TopBar, celebrate, confirmDialog, go, toast, useNow, Bar } from '../components/ui';
import { IDown, IFlame, IInfo, IKnee, IPause, IPlay, IPlus, ISkip, ISwap, ITrash, IUp, IX, IDots, ILink, ITrophy } from '../components/Icons';
import { KneeCheckin } from './KneeCheckin';

const LOAD_LABEL: Record<string, string> = {
  dumbbell_pair: 'KG / DB',
  bodyweight: '+KG',
  assisted: 'ASSIST',
  timed: 'SEC',
  cardio: 'MIN',
};

export function fmtSet(s: SetEntry, t: string) {
  if (t === 'timed') return `${s.seconds ?? '–'}s`;
  if (t === 'bodyweight') return `${s.weight ? `+${s.weight}kg × ` : ''}${s.reps ?? '–'}`;
  if (t === 'assisted') return `-${s.weight ?? 0}kg × ${s.reps ?? '–'}`;
  return `${fmtKg(s.weight)}×${s.reps ?? '–'}`;
}

/** Workout state: local copy is the source of truth while open; every change is written to IndexedDB immediately. */
function useWorkoutDoc(id: string) {
  const [w, setW] = useState<Workout | null | undefined>(undefined);
  const ref = useRef<Workout | null>(null);
  useEffect(() => {
    void db.workouts.get(id).then((x) => {
      ref.current = x ?? null;
      setW(x ?? null);
    });
  }, [id]);
  const update = (fn: (w: Workout) => void) => {
    if (!ref.current) return;
    const next = structuredClone(ref.current);
    fn(next);
    next.updatedAt = Date.now();
    ref.current = next;
    setW(next);
    void db.workouts.put(next);
  };
  return [w, update] as const;
}

export function WorkoutScreen({ id }: { id: string }) {
  const [w, update] = useWorkoutDoc(id);
  const history = useWorkouts() ?? [];
  const exercises = useExercises();
  const templates = useTemplates();
  const kneeLogs = useKneeLogs();
  const readiness = useReadiness();
  const now = useNow(500);
  const [sheet, setSheet] = useState<
    | { k: 'info'; ex: SessionExercise }
    | { k: 'swap'; ex: SessionExercise }
    | { k: 'add' }
    | { k: 'set'; exUid: string; setId: string }
    | { k: 'knee'; ctx: 'pre' | 'post' }
    | null
  >(null);
  const [preDismissed, setPreDismissed] = useState(false);
  const [summary, setSummary] = useState(false);
  const alerted = useRef<number | null>(null);
  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  useEffect(() => {
    void keepAwake(true);
    return () => void keepAwake(false);
  }, []);

  // Rest timer alert (foreground). Timestamp based so it is correct after locking the phone.
  const rest = w?.rest;
  const restRemaining = rest ? (rest.endsAt != null ? rest.endsAt - now : rest.remainingMs ?? 0) : null;
  useEffect(() => {
    if (rest?.endsAt && restRemaining != null && restRemaining <= 0 && alerted.current !== rest.endsAt) {
      alerted.current = rest.endsAt;
      if (restRemaining > -5000) alertDone();
    }
  }, [rest?.endsAt, restRemaining]);

  if (w === undefined) return null;
  if (w === null)
    return (
      <div>
        <TopBar title="Workout" onBack={() => go('home')} />
        <div className="card">Workout not found.</div>
      </div>
    );

  const elapsed = (w.endedAt ?? now) - w.startedAt;
  const pct = completionPct(w);
  const target = templates.find((t) => t.id === w.templateId)?.targetMin ?? 45;
  const hasLower = w.exercises.some((e) => e.region === 'lower');
  const preLogged = kneeLogs.some((l) => l.workoutId === w.id && l.context === 'pre');
  const lowReady = readiness.find((r) => r.dateKey === dateKey())?.score;

  const updEx = (uid: string, fn: (e: SessionExercise) => void) =>
    update((x) => {
      const e = x.exercises.find((e) => e.uid === uid);
      if (e) fn(e);
    });

  const toggleDone = (ex: SessionExercise, s: SetEntry) => {
    primeAudio();
    const willBeDone = !s.done;
    let pbKinds: string[] = [];
    if (willBeDone) {
      const prev = personalBests(history.filter((h) => h.status === 'completed'), ex.exerciseId, w.id);
      pbKinds = detectPB(prev, { ...s, done: true }, ex.loadType);
    }
    update((x) => {
      const e = x.exercises.find((e) => e.uid === ex.uid)!;
      const set = e.sets.find((y) => y.id === s.id)!;
      set.done = willBeDone;
      set.completedAt = willBeDone ? Date.now() : undefined;
      set.pb = willBeDone && pbKinds.length ? pbKinds : undefined;
      if (willBeDone && x.status === 'active') {
        const dur = (s.warmup ? Math.min(60, e.target.rest) : e.target.rest) * 1000;
        x.rest = { endsAt: Date.now() + dur, remainingMs: null, durationMs: dur };
      }
    });
    if (pbKinds.length) {
      toast(`New PB · ${ex.name} · ${pbKinds.join(' & ')}`, 'pb', 3500);
      celebrate();
    }
  };

  const setRest = (fn: (r: NonNullable<Workout['rest']>) => Workout['rest']) => update((x) => x.rest && (x.rest = fn(x.rest)));

  const finish = async () => {
    const left = plannedWorkingSets(w) - doneWorkingSets(w);
    if (left > 0 && !(await confirmDialog(`${left} working set${left > 1 ? 's are' : ' is'} not ticked. Finish anyway? Unticked sets are kept as not completed.`, 'Finish'))) return;
    update((x) => {
      x.status = 'completed';
      x.endedAt = Date.now();
      x.rest = null;
    });
    setSummary(true);
  };

  const discard = async () => {
    if (await confirmDialog('Delete this workout? This cannot be undone.', 'Delete', true)) {
      await db.workouts.delete(w.id);
      go('home');
    }
  };

  const move = (i: number, d: number) =>
    update((x) => {
      const j = i + d;
      if (j < 0 || j >= x.exercises.length) return;
      [x.exercises[i], x.exercises[j]] = [x.exercises[j], x.exercises[i]];
    });

  return (
    <div className="fade-in">
      <TopBar
        title={w.name}
        onBack={() => go('home')}
        right={
          w.status === 'active' ? (
            <button className="btn sm primary" onClick={finish} data-testid="finish">
              Finish
            </button>
          ) : (
            <span className="tag acc">Done</span>
          )
        }
      />
      <div className="card row" style={{ gap: 14 }}>
        <Ring pct={(elapsed / (target * 60000)) * 100} size={70}>
          <span className="num" style={{ fontSize: 17 }}>{fmtClock(elapsed)}</span>
        </Ring>
        <div className="grow">
          <div className="row between">
            <span className="upper">Complete</span>
            <span className="num" style={{ fontSize: 22 }} data-testid="pct">{pct}%</span>
          </div>
          <Bar pct={pct} />
          <div className="xs muted mt8">
            {target}-min target — a guide, not a race. Never rush a heavy lift or cut essential rest.
          </div>
        </div>
      </div>

      {lowReady != null && lowReady < 50 && <div className="card warnc small">{LIGHTER_SESSION_TIP}</div>}

      {hasLower && !preLogged && !preDismissed && w.status === 'active' && (
        <div className="card row between">
          <div className="row">
            <IKnee />
            <div>
              <div className="h3">Pre-training knee check</div>
              <div className="xs muted">Optional · 20 seconds</div>
            </div>
          </div>
          <div className="row gap6">
            <button className="icon-btn sm plain" aria-label="Skip knee check" onClick={() => setPreDismissed(true)}>
              <IX size={18} />
            </button>
            <button className="btn sm" onClick={() => setSheet({ k: 'knee', ctx: 'pre' })}>
              Check
            </button>
          </div>
        </div>
      )}

      <div className="spacer" />
      {w.exercises.map((ex, i) => (
        <ExerciseCard
          key={ex.uid}
          ex={ex}
          lib={exMap.get(ex.exerciseId)}
          history={history}
          workoutId={w.id}
          index={i}
          count={w.exercises.length}
          onMove={(d) => move(i, d)}
          upd={(fn) => updEx(ex.uid, fn)}
          onToggle={(s) => toggleDone(ex, s)}
          onSheet={(k) => setSheet({ k, ex })}
          onSetMenu={(setId) => setSheet({ k: 'set', exUid: ex.uid, setId })}
          onRemove={async () => {
            if (await confirmDialog(`Remove ${ex.name} from this session?`, 'Remove', true)) update((x) => void (x.exercises = x.exercises.filter((e) => e.uid !== ex.uid)));
          }}
        />
      ))}

      <button className="btn block" onClick={() => setSheet({ k: 'add' })}>
        <IPlus /> Add exercise
      </button>
      <Field label="Session notes">
        <textarea className="input mt8" value={w.notes ?? ''} onChange={(e) => update((x) => void (x.notes = e.target.value))} placeholder="How did it feel?" />
      </Field>
      <div className="row mt16">
        <button className="btn danger grow" onClick={discard}>
          <ITrash size={18} /> Delete workout
        </button>
      </div>

      {/* Floating rest timer / finish bar */}
      <div className="floatbar">
        <div className="floatbar-inner">
          {rest && restRemaining != null && (
            <div className={`restbar ${restRemaining <= 0 ? 'over' : ''}`} data-testid="rest">
              <div className="grow">
                <div className="xs" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6 }}>
                  {restRemaining <= 0 ? 'Rest done — go when ready' : rest.endsAt == null ? 'Rest paused' : 'Rest'}
                </div>
                <div className="num">{fmtClock(Math.abs(restRemaining))}</div>
              </div>
              <button className="icon-btn sm" aria-label="Minus 15 seconds" onClick={() => setRest((r) => ({ ...r, endsAt: r.endsAt != null ? r.endsAt - 15000 : null, remainingMs: r.remainingMs != null ? Math.max(0, r.remainingMs - 15000) : null }))}>
                −15
              </button>
              <button className="icon-btn sm" aria-label="Plus 15 seconds" onClick={() => setRest((r) => ({ ...r, endsAt: r.endsAt != null ? Math.max(r.endsAt, Date.now()) + 15000 : null, remainingMs: r.remainingMs != null ? r.remainingMs + 15000 : null }))}>
                +15
              </button>
              <button
                className="icon-btn sm"
                aria-label={rest.endsAt == null ? 'Resume rest' : 'Pause rest'}
                onClick={() =>
                  setRest((r) => (r.endsAt != null ? { ...r, endsAt: null, remainingMs: Math.max(0, r.endsAt - Date.now()) } : { ...r, endsAt: Date.now() + (r.remainingMs ?? 0), remainingMs: null }))
                }
              >
                {rest.endsAt == null ? <IPlay size={18} /> : <IPause size={18} />}
              </button>
              <button className="icon-btn sm" aria-label="Skip rest" onClick={() => update((x) => void (x.rest = null))} data-testid="skip-rest">
                <ISkip size={18} />
              </button>
            </div>
          )}
          {!rest && w.status === 'active' && (
            <div className="row">
              <div className="grow">
                <Bar pct={pct} />
              </div>
              <button className="btn primary" onClick={finish}>
                Finish workout
              </button>
            </div>
          )}
          {w.status === 'completed' && (
            <button className="btn primary block" onClick={() => setSummary(true)}>
              View summary
            </button>
          )}
        </div>
      </div>

      {sheet?.k === 'info' && <InfoSheet ex={exMap.get(sheet.ex.exerciseId)} name={sheet.ex.name} onClose={() => setSheet(null)} />}
      {sheet?.k === 'swap' && (
        <SwapSheet
          current={sheet.ex}
          exercises={exercises}
          onClose={() => setSheet(null)}
          onPick={async (nx, permanent) => {
            const old = sheet.ex;
            if (old.sets.some((s) => s.done) && !(await confirmDialog('Sets already completed for this exercise will be replaced. Continue?', 'Swap'))) return;
            const built = await buildSessionExercise(nx, { ...old.target, rest: old.target.rest }, w.id, old.substitutedFrom ?? old.exerciseId);
            update((x) => {
              const idx = x.exercises.findIndex((e) => e.uid === old.uid);
              if (idx >= 0) x.exercises[idx] = built;
            });
            if (permanent) {
              const t = await db.templates.get(w.templateId);
              if (t) {
                const orig = old.substitutedFrom ?? old.exerciseId;
                const te = t.exercises.find((e) => e.exerciseId === old.exerciseId) ?? t.exercises.find((e) => e.exerciseId === orig);
                if (te) {
                  te.exerciseId = nx.id;
                  await db.templates.put({ ...t, updatedAt: Date.now() });
                }
              }
              toast('Programme updated — past workouts unchanged');
            } else toast('Swapped for this session');
            setSheet(null);
          }}
        />
      )}
      {sheet?.k === 'add' && (
        <SwapSheet
          exercises={exercises}
          onClose={() => setSheet(null)}
          onPick={async (nx) => {
            const built = await buildSessionExercise(nx, { exerciseId: nx.id, sets: 3, repMin: 8, repMax: 12, rest: nx.defaultRest ?? 90, rirMin: 2, rirMax: nx.region === 'lower' ? 4 : 2 }, w.id);
            update((x) => void x.exercises.push(built));
            setSheet(null);
          }}
        />
      )}
      {sheet?.k === 'set' && (() => {
        const ex = w.exercises.find((e) => e.uid === sheet.exUid);
        const s = ex?.sets.find((y) => y.id === sheet.setId);
        if (!ex || !s) return null;
        const upd = (fn: (s: SetEntry) => void) => updEx(ex.uid, (e) => { const y = e.sets.find((z) => z.id === s.id); if (y) fn(y); });
        return (
          <Sheet title={`Set options`} onClose={() => setSheet(null)}>
            <div className="col">
              <div className="row between">
                <span>Warm-up set (not counted)</span>
                <Toggle on={s.warmup} onChange={(v) => upd((y) => void (y.warmup = v))} label="Warm-up" />
              </div>
              <div className="upper">Perceived exertion (RPE 1–10, optional)</div>
              <Scale min={1} max={10} value={s.rpe} onChange={(v) => upd((y) => void (y.rpe = v))} label="RPE" />
              <Field label="Set note">
                <input className="input" value={s.note ?? ''} onChange={(e) => upd((y) => void (y.note = e.target.value))} />
              </Field>
              <button className="btn danger" onClick={() => { updEx(ex.uid, (e) => void (e.sets = e.sets.filter((y) => y.id !== s.id))); setSheet(null); }}>
                <ITrash size={18} /> Delete set
              </button>
            </div>
          </Sheet>
        );
      })()}
      {sheet?.k === 'knee' && <KneeCheckin context={sheet.ctx} workoutId={w.id} onClose={() => setSheet(null)} />}
      {summary && (
        <SummarySheet
          w={w}
          history={history}
          onKnee={() => setSheet({ k: 'knee', ctx: 'post' })}
          onClose={() => setSummary(false)}
          onAmrap={async () => {
            const t = templates.find((t) => t.id === w.templateId);
            if (!t?.amrapId) return;
            if (w.amrapId) return go(`amrap/${w.amrapId}`);
            go(`amrap/${await startAmrap(t.amrapId, w.id)}`);
          }}
          hasAmrap={!!templates.find((t) => t.id === w.templateId)?.amrapId}
        />
      )}
    </div>
  );
}

function ExerciseCard(p: {
  ex: SessionExercise;
  lib?: Exercise;
  history: Workout[];
  workoutId: string;
  index: number;
  count: number;
  onMove: (d: number) => void;
  upd: (fn: (e: SessionExercise) => void) => void;
  onToggle: (s: SetEntry) => void;
  onSheet: (k: 'info' | 'swap') => void;
  onSetMenu: (id: string) => void;
  onRemove: () => void;
}) {
  const { ex, upd } = p;
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const last = useMemo(() => lastPerformance(p.history, ex.exerciseId, p.workoutId), [p.history, ex.exerciseId, p.workoutId]);
  const pb = useMemo(() => personalBests(p.history.filter((h) => h.status === 'completed'), ex.exerciseId, p.workoutId), [p.history, ex.exerciseId, p.workoutId]);
  const t = ex.target;
  const work = ex.sets.filter((s) => !s.warmup);
  const complete = work.length > 0 && work.every((s) => s.done);
  const timed = ex.loadType === 'timed';
  const sug = ex.suggestion;
  let wn = 0;
  let n = 0;

  return (
    <div className={`ex-card ${complete ? 'complete' : ''}`} data-testid="exercise">
      <div className="row top between">
        <div className="grow" onClick={() => p.onSheet('info')} style={{ cursor: 'pointer' }}>
          <div className="h3 wrap" style={{ fontSize: 17 }}>
            {ex.name}
          </div>
          <div className="xs muted mt8" style={{ marginTop: 3 }}>
            {work.length} × {timed ? `${t.repMin}–${t.repMax}s` : `${t.repMin}–${t.repMax}`} · ~{t.rirMin}
            {t.rirMax > t.rirMin ? `–${t.rirMax}` : ''} RIR · rest {fmtClock(t.rest * 1000)}
            {ex.loadType === 'dumbbell_pair' && ' · kg per DB'}
          </div>
          <div className="row gap6 mt8 wrapf">
            <span className={`tag ${ex.region === 'lower' ? 'warn' : ''}`}>{ex.region}</span>
            {ex.substitutedFrom && <span className="tag">Substitute</span>}
            {p.lib?.caution && <span className="tag bad">Clearance</span>}
          </div>
        </div>
        <div className="row gap4">
          <button className="icon-btn sm" aria-label="Technique" onClick={() => p.onSheet('info')}>
            <IInfo size={18} />
          </button>
          <button className="icon-btn sm" aria-label="Substitute exercise" onClick={() => p.onSheet('swap')} data-testid="swap">
            <ISwap size={18} />
          </button>
          <button className="icon-btn sm" aria-label="More" onClick={() => setMenu(!menu)}>
            <IDots size={18} />
          </button>
        </div>
      </div>
      {menu && (
        <div className="row gap6 mt8 wrapf">
          <button className="btn sm" disabled={p.index === 0} onClick={() => p.onMove(-1)} aria-label="Move up">
            <IUp size={16} /> Up
          </button>
          <button className="btn sm" disabled={p.index === p.count - 1} onClick={() => p.onMove(1)} aria-label="Move down">
            <IDown size={16} /> Down
          </button>
          <button className="btn sm" onClick={() => upd((e) => void (e.target.rest = Math.max(15, e.target.rest - 15)))}>Rest −15s</button>
          <button className="btn sm" onClick={() => upd((e) => void (e.target.rest += 15))}>Rest +15s</button>
          <button className="btn sm danger" onClick={p.onRemove}>
            <ITrash size={16} /> Remove
          </button>
        </div>
      )}

      <div className="prev mt8">
        {last ? (
          <>
            Last ({fmtDate(last.workout.dateKey, { day: 'numeric', month: 'short' })}): <b>{last.ex.sets.filter((s) => s.done && !s.warmup).map((s) => fmtSet(s, ex.loadType)).join(', ')}</b>
          </>
        ) : sug?.kind === 'none' ? null : (
          'No previous sessions for this variation'
        )}
      </div>
      {(pb.maxWeight != null || pb.maxReps != null || pb.maxSeconds != null) && (
        <div className="prev">
          <ITrophy size={12} /> PB:{' '}
          {timed ? `${pb.maxSeconds}s` : ex.loadType === 'assisted' ? `${pb.minAssist} kg assist` : pb.maxWeight != null ? `${pb.maxWeight} kg${pb.maxE1rm ? ` · est. 1RM ${pb.maxE1rm} kg` : ''}` : `${pb.maxReps} reps`}
        </div>
      )}

      {sug && sug.kind !== 'none' && sug.status !== 'rejected' && sug.status !== 'accepted' && sug.status !== 'modified' && (
        <div className={`card tight mt8 ${sug.kind === 'hold' || sug.kind === 'deload' ? 'warnc' : 'accentc'}`} data-testid="suggestion">
          <div className="small">{sug.message}</div>
          {sug.suggestedWeight != null && (
            <div className="row gap6 mt8 wrapf">
              <button
                className="btn sm primary"
                onClick={() =>
                  upd((e) => {
                    e.sets.filter((s) => !s.warmup && !s.done).forEach((s) => (s.weight = sug.suggestedWeight!));
                    if (e.suggestion) e.suggestion.status = 'accepted';
                  })
                }
              >
                Use {sug.suggestedWeight} kg
              </button>
              <button className="btn sm" onClick={() => upd((e) => void (e.suggestion && (e.suggestion.status = 'modified')))}>
                I'll choose
              </button>
              <button className="btn sm ghost" onClick={() => upd((e) => void (e.suggestion && (e.suggestion.status = 'rejected')))}>
                Keep weight
              </button>
            </div>
          )}
          {sug.suggestedWeight == null && (
            <button className="btn sm ghost mt8" onClick={() => upd((e) => void (e.suggestion && (e.suggestion.status = 'rejected')))}>
              Dismiss
            </button>
          )}
        </div>
      )}
      {sug?.kind === 'none' && !last && <div className="xs muted mt8">{sug.message}</div>}

      <div className="set-head mt12">
        <span className="center">Set</span>
        <span className="center">{LOAD_LABEL[ex.loadType] ?? 'KG'}</span>
        <span className="center">{timed ? 'Reps' : 'Reps'}</span>
        <span className="center">RIR</span>
        <span className="center">✓</span>
      </div>
      {ex.sets.map((s) => {
        if (s.warmup) wn++;
        else n++;
        const e1 = !timed ? e1rm(s.weight, s.reps) : null;
        return (
          <div key={s.id}>
            <div className={`set-row ${s.done ? 'done' : ''}`} data-testid="set-row">
              <button className={`idx ${s.warmup ? 'w' : ''}`} onClick={() => p.onSetMenu(s.id)} aria-label="Set options">
                {s.warmup ? `W${wn}` : n}
              </button>
              {timed ? (
                <NumInput integer ariaLabel="Seconds" value={s.seconds} onChange={(v) => upd((e) => void (e.sets.find((y) => y.id === s.id)!.seconds = v))} placeholder="s" />
              ) : (
                <NumInput ariaLabel="Weight" value={s.weight} onChange={(v) => upd((e) => void (e.sets.find((y) => y.id === s.id)!.weight = v))} placeholder={ex.loadType === 'bodyweight' ? 'BW' : 'kg'} />
              )}
              <NumInput integer ariaLabel="Reps" value={s.reps} onChange={(v) => upd((e) => void (e.sets.find((y) => y.id === s.id)!.reps = v))} placeholder={timed ? '–' : `${t.repMin}-${t.repMax}`} />
              <NumInput integer className="rir" ariaLabel="RIR" value={s.rir} onChange={(v) => upd((e) => void (e.sets.find((y) => y.id === s.id)!.rir = v))} placeholder="–" />
              <Check on={s.done} onChange={() => p.onToggle(s)} label={`Complete set ${s.warmup ? 'warm-up' : n}`} />
            </div>
            {(s.pb?.length || (s.done && e1 && !s.warmup) || s.note || s.rpe) && (
              <div className="xs muted" style={{ paddingLeft: 36, marginTop: -2 }}>
                {s.pb?.length ? <span className="accent">★ {s.pb.join(' · ')} </span> : null}
                {s.done && e1 && !s.warmup && ex.loadType !== 'bodyweight' ? `est. 1RM ${e1} kg (estimate) ` : ''}
                {s.rpe ? `RPE ${s.rpe} ` : ''}
                {s.note ? `· ${s.note}` : ''}
              </div>
            )}
          </div>
        );
      })}
      <div className="row gap6 mt8">
        <button
          className="btn sm grow"
          onClick={() =>
            upd((e) => {
              const lastW = [...e.sets].reverse().find((y) => !y.warmup);
              e.sets.push(newSet({ weight: lastW?.weight ?? null, reps: lastW?.reps ?? null, seconds: lastW?.seconds ?? null }));
            })
          }
        >
          <IPlus size={16} /> Set
        </button>
        <button
          className="btn sm grow"
          onClick={() =>
            upd((e) => {
              const first = e.sets.find((y) => !y.warmup);
              const idx = e.sets.findIndex((y) => !y.warmup);
              const ws = newSet({ warmup: true, weight: first?.weight ? Math.round(first.weight * 0.5 * 2) / 2 : null, reps: 8 });
              if (idx < 0) e.sets.push(ws);
              else e.sets.splice(idx, 0, ws);
            })
          }
        >
          <IPlus size={16} /> Warm-up
        </button>
        <button className="btn sm grow" onClick={() => setOpen(!open)}>
          {ex.region === 'lower' ? 'Knee & setup' : 'Notes'}
        </button>
      </div>
      {open && (
        <div className="col mt12">
          {ex.region === 'lower' && (
            <>
              <div className="upper">Knee discomfort during exercise (0–10)</div>
              <Scale value={ex.kneeDiscomfort} onChange={(v) => upd((e) => void (e.kneeDiscomfort = v))} label="Knee discomfort" />
              <div className="grid2">
                <Field label="Squat depth">
                  <input className="input" value={ex.setup?.depth ?? ''} placeholder="e.g. parallel, box" onChange={(e2) => upd((e) => void (e.setup = { ...e.setup, depth: e2.target.value }))} />
                </Field>
                <Field label="Box height (cm)">
                  <NumInput className="input" value={ex.setup?.boxHeightCm} onChange={(v) => upd((e) => void (e.setup = { ...e.setup, boxHeightCm: v }))} />
                </Field>
                <Field label="Start height (cm)">
                  <NumInput className="input" value={ex.setup?.startHeightCm} onChange={(v) => upd((e) => void (e.setup = { ...e.setup, startHeightCm: v }))} />
                </Field>
                <Field label="ROM restriction">
                  <input className="input" value={ex.setup?.romRestriction ?? ''} placeholder="e.g. 0–60°" onChange={(e2) => upd((e) => void (e.setup = { ...e.setup, romRestriction: e2.target.value }))} />
                </Field>
              </div>
              <Field label="Resistance / equipment note">
                <input className="input" value={ex.setup?.resistanceNote ?? ''} placeholder="e.g. band, machine setting 4" onChange={(e2) => upd((e) => void (e.setup = { ...e.setup, resistanceNote: e2.target.value }))} />
              </Field>
            </>
          )}
          <div className="row between">
            <span className="small">Technique broke down (holds progression)</span>
            <Toggle on={!!ex.techniqueFlag} onChange={(v) => upd((e) => void (e.techniqueFlag = v))} label="Technique flag" />
          </div>
          <Field label="Exercise notes">
            <input className="input" value={ex.notes ?? ''} onChange={(e2) => upd((e) => void (e.notes = e2.target.value))} />
          </Field>
        </div>
      )}
    </div>
  );
}

export function InfoSheet({ ex, name, onClose }: { ex?: Exercise; name: string; onClose: () => void }) {
  return (
    <Sheet title={name} onClose={onClose}>
      {ex ? (
        <div className="col">
          {ex.caution && <div className="card alert small">{ex.caution}</div>}
          <p style={{ margin: 0 }}>{ex.instructions}</p>
          {ex.cues?.length ? (
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {ex.cues.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          ) : null}
          {ex.demoUrl ? (
            <a className="btn" href={ex.demoUrl} target="_blank" rel="noreferrer">
              <ILink size={18} /> Open demonstration
            </a>
          ) : (
            <div className="xs muted">
              No demonstration saved. PERFORM does not bundle videos it cannot verify — add a link approved by your physio or coach in the{' '}
              <a href={`#/library/${ex.id}`}>exercise library</a>.
            </div>
          )}
          <div className="xs muted">Adjust range of motion, load and selection to professional advice. The app cannot determine whether an exercise is safe for your knees.</div>
        </div>
      ) : (
        <p>Exercise not in library.</p>
      )}
    </Sheet>
  );
}

export function SwapSheet({ current, exercises, onPick, onClose, use = 'strength' }: { current?: SessionExercise; exercises: Exercise[]; onPick: (e: Exercise, permanent: boolean) => void; onClose: () => void; use?: Exercise['uses'][number] }) {
  const [q, setQ] = useState('');
  const [chosen, setChosen] = useState<Exercise | null>(null);
  const cur = current ? exercises.find((e) => e.id === current.exerciseId) : undefined;
  const groups = new Set(cur?.groups ?? []);
  const pool = exercises.filter((e) => !e.archived && e.id !== current?.exerciseId && (e.uses.includes(use) || q));
  const related = pool.filter((e) => e.groups.some((g) => groups.has(g)));
  const filtered = (q ? pool.filter((e) => e.name.toLowerCase().includes(q.toLowerCase())) : current ? related : pool).sort((a, b) => a.name.localeCompare(b.name));
  if (chosen && current)
    return (
      <Sheet title="Substitute" onClose={onClose}>
        <p>
          Replace <b>{current.name}</b> with <b>{chosen.name}</b>
        </p>
        {chosen.caution && <div className="card alert small mb8">{chosen.caution}</div>}
        <p className="xs muted">Each variation keeps its own history and personal bests — they are never compared as if identical.</p>
        <div className="col">
          <button className="btn primary block" onClick={() => onPick(chosen, false)} data-testid="swap-once">
            This session only
          </button>
          <button className="btn block" onClick={() => onPick(chosen, true)} data-testid="swap-permanent">
            Change my programme permanently
          </button>
        </div>
      </Sheet>
    );
  return (
    <Sheet title={current ? 'Substitute exercise' : 'Add exercise'} onClose={onClose}>
      <input className="input" placeholder="Search all exercises" value={q} onChange={(e) => setQ(e.target.value)} />
      {current && !q && <div className="upper mt12">Alternatives for {current.name}</div>}
      <div className="list">
        {filtered.map((e) => (
          <button key={e.id} className="li" style={{ background: 'none', border: 'none', borderBottom: '1px solid var(--line)', textAlign: 'left' }} onClick={() => (current ? setChosen(e) : onPick(e, false))}>
            <div className="grow">
              <div style={{ fontWeight: 600 }}>{e.name}</div>
              <div className="xs muted">
                {e.region} · {e.loadType.replace('_', ' ')}
              </div>
            </div>
            {e.caution && <span className="tag bad">Clearance</span>}
          </button>
        ))}
        {!filtered.length && <div className="muted small mt12">No matches.</div>}
      </div>
    </Sheet>
  );
}

function SummarySheet({ w, history, onClose, onKnee, onAmrap, hasAmrap }: { w: Workout; history: Workout[]; onClose: () => void; onKnee: () => void; onAmrap: () => void; hasAmrap: boolean }) {
  const pbs = w.exercises.flatMap((e) => e.sets.filter((s) => s.pb?.length && s.done).map((s) => ({ e, s })));
  const prevSame = history.filter((h) => h.templateId === w.templateId && h.status === 'completed' && h.id !== w.id && h.startedAt < w.startedAt).sort((a, b) => b.startedAt - a.startedAt)[0];
  const vol = workoutVolume(w);
  return (
    <Sheet title="Workout complete" onClose={onClose}>
      <div className="grid3">
        <div className="stat">
          <div className="num">{fmtMin((w.endedAt ?? Date.now()) - w.startedAt)}</div>
          <div className="lbl">Duration</div>
        </div>
        <div className="stat">
          <div className="num">{doneWorkingSets(w)}</div>
          <div className="lbl">Working sets</div>
        </div>
        <div className="stat">
          <div className="num">{Math.round(vol).toLocaleString()}</div>
          <div className="lbl">Volume kg</div>
        </div>
      </div>
      {prevSame && <div className="small muted mt8">Previous {w.name}: {Math.round(workoutVolume(prevSame)).toLocaleString()} kg · {doneWorkingSets(prevSame)} sets</div>}
      <div className="xs muted mt8">Volume counts both dumbbells for dumbbell exercises. Warm-ups excluded.</div>
      {pbs.length > 0 && (
        <div className="card accentc mt12">
          <div className="h3">
            <ITrophy size={16} /> {pbs.length} personal best{pbs.length > 1 ? 's' : ''}
          </div>
          {pbs.map(({ e, s }) => (
            <div key={s.id} className="small">
              {e.name}: {fmtSet(s, e.loadType)} — {s.pb!.join(', ')}
            </div>
          ))}
        </div>
      )}
      <div className="list mt12">
        {w.exercises.map((e) => (
          <div key={e.uid} className="li small">
            <div className="grow">
              <b>{e.name}</b>
              <div className="muted">{e.sets.filter((s) => s.done && !s.warmup).map((s) => fmtSet(s, e.loadType)).join(', ') || 'not completed'}</div>
            </div>
            <span className="num">{Math.round(exerciseVolume(e))}</span>
          </div>
        ))}
      </div>
      <div className="col mt12">
        {hasAmrap && (
          <button className="btn primary lg block" onClick={onAmrap} data-testid="offer-amrap">
            <IFlame /> Start 15-min AMRAP
          </button>
        )}
        <button className="btn block" onClick={onKnee}>
          <IKnee /> Post-training knee check
        </button>
        <button className="btn ghost block" onClick={() => go('home')}>
          Done
        </button>
      </div>
    </Sheet>
  );
}
