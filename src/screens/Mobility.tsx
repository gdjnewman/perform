import { useEffect, useRef, useState } from 'react';
import { db } from '../db/db';
import type { MobilitySession, Prescription } from '../db/types';
import { useExercises, useMobility, useOverrides, useRoutines, useSettings } from '../lib/hooks';
import { startMobility } from '../lib/actions';
import { dateKey, fmtClock, fmtDate, weekDays } from '../lib/dates';
import { adherence, dayStatus, mobilityDone, mobilityStreak } from '../lib/schedule';
import { alertDone, beep, keepAwake, primeAudio } from '../lib/alerts';
import { uid } from '../lib/calc';
import { Bar, Check, Field, NumInput, Seg, Sheet, TopBar, confirmDialog, go, toast, useNow } from '../components/ui';
import { IChevron, IFlame, IList, IPlay, IPlus, ISkip, ISwap, IEdit, IBack } from '../components/Icons';
import { KneeCheckin } from './KneeCheckin';
import { InfoSheet } from './Workout';

export function prescLabel(p: Prescription) {
  const side = p.perSide ? ' each side' : '';
  let s = '';
  if (p.holdSec && p.reps) s = `${p.reps} × ${p.holdSec}s${side}`;
  else if (p.durationSec) s = `${p.durationSec}s${side}`;
  else if (p.reps) s = `${p.reps}${p.perSide ? ' each side' : ' reps'}`;
  return p.sets > 1 ? `${p.sets} sets · ${s}` : s;
}

export function MobilityTab() {
  const routines = useRoutines();
  const mobility = useMobility();
  const settings = useSettings()!;
  const overrides = useOverrides();
  const today = dateKey();
  const week = weekDays(today).map((d) => dayStatus(d, { settings, overrides, workouts: [], amraps: [], mobility, cardio: [], routines }, today));
  const mobAdh = adherence(week.map((d) => d.mobility));
  const rehabAdh = adherence(week.map((d) => d.rehab));
  const streak = mobilityStreak(mobility, today);
  const active = mobility.filter((m) => m.status === 'active').sort((a, b) => b.startedAt - a.startedAt)[0];
  const todays = week.find((d) => d.date === today)!;
  const recent = [...mobility].filter((m) => m.status === 'completed').sort((a, b) => b.startedAt - a.startedAt).slice(0, 8);

  const begin = async (rid: string) => go(`mob/${await startMobility(rid)}`);
  const newRoutine = async () => {
    const id = uid();
    await db.routines.add({ id, name: 'Custom routine', kind: 'custom', custom: true, updatedAt: Date.now(), blocks: [{ name: 'Block 1', targetMin: 5, items: [] }] });
    go(`routine/${id}`);
  };

  return (
    <div className="fade-in">
      <h1 className="h1">Mobility</h1>
      <div className="muted small">Evening mobility & knee rehabilitation</div>
      <div className="grid3 mt12">
        <div className="stat">
          <div className="num">
            {streak}
            <IFlame size={18} className="accent" />
          </div>
          <div className="lbl">Day streak</div>
        </div>
        <div className="stat">
          <div className="num">{mobAdh.pct ?? '–'}{mobAdh.pct != null && '%'}</div>
          <div className="lbl">Week adherence</div>
        </div>
        <div className="stat">
          <div className="num">{rehabAdh.pct ?? '–'}{rehabAdh.pct != null && '%'}</div>
          <div className="lbl">Rehab adherence</div>
        </div>
      </div>
      {active && (
        <div className="card accentc mt12 row between click" onClick={() => go(`mob/${active.id}`)}>
          <div>
            <div className="upper">In progress</div>
            <div className="h3">{active.name}</div>
            <div className="small muted">{active.items.filter((i) => i.done).length}/{active.items.length} done</div>
          </div>
          <button className="btn primary sm">Continue</button>
        </div>
      )}
      <div className="h2">Routines</div>
      {routines.map((r) => {
        const mins = r.blocks.reduce((a, b) => a + b.targetMin, 0);
        const count = r.blocks.reduce((a, b) => a + b.items.length, 0);
        const isToday = todays.plan.evening === r.id;
        return (
          <div key={r.id} className={`card ${isToday ? 'hero' : ''}`}>
            <div className="row between top">
              <div className="grow">
                {isToday && <div className="tag acc mb8">Tonight</div>}
                <div className="h3">{r.name}</div>
                <div className="small muted">
                  {mins} min · {count} exercises · {r.kind === 'rehab' ? 'Full rehabilitation' : r.kind === 'mobility' ? 'Mobility only' : r.kind}
                </div>
              </div>
              <button className="icon-btn sm" aria-label="Edit routine" onClick={() => go(`routine/${r.id}`)}>
                <IEdit size={16} />
              </button>
            </div>
            <div className="small muted mt8">{r.blocks.map((b) => b.name).join(' · ')}</div>
            <button className="btn primary block mt12" onClick={() => begin(r.id)} data-testid={`start-${r.id}`}>
              <IPlay size={18} /> Start
            </button>
          </div>
        );
      })}
      <button className="btn block mt12" onClick={newRoutine}>
        <IPlus /> New custom routine
      </button>
      <div className="h2">Recent</div>
      {recent.length ? (
        <div className="card">
          {recent.map((m) => (
            <div key={m.id} className="li click" onClick={() => go(`history/m/${m.id}`)}>
              <div className="grow">
                <div style={{ fontWeight: 600 }}>{m.name}</div>
                <div className="xs muted">{fmtDate(m.dateKey)} · {m.items.filter((i) => i.done).length}/{m.items.length}</div>
              </div>
              {mobilityDone(m) ? <span className="tag acc">Done</span> : <span className="tag">Partial</span>}
            </div>
          ))}
        </div>
      ) : (
        <div className="card muted small center">No mobility sessions yet.</div>
      )}
    </div>
  );
}

function useMobDoc(id: string) {
  const [s, setS] = useState<MobilitySession | null | undefined>(undefined);
  const ref = useRef<MobilitySession | null>(null);
  useEffect(() => {
    void db.mobility.get(id).then((x) => {
      ref.current = x ?? null;
      setS(x ?? null);
    });
  }, [id]);
  const update = (fn: (s: MobilitySession) => void) => {
    if (!ref.current) return;
    const next = structuredClone(ref.current);
    fn(next);
    next.updatedAt = Date.now();
    ref.current = next;
    setS(next);
    void db.mobility.put(next);
  };
  return [s, update] as const;
}

export function MobilitySessionScreen({ id }: { id: string }) {
  const [s, update] = useMobDoc(id);
  const exercises = useExercises();
  const [mode, setMode] = useState<'list' | 'guided'>('list');
  const [idx, setIdx] = useState(0);
  const [sheet, setSheet] = useState<{ k: 'swap' | 'edit' | 'info'; i: number } | { k: 'knee' } | null>(null);

  useEffect(() => {
    void keepAwake(mode === 'guided');
    return () => void keepAwake(false);
  }, [mode]);

  if (s === undefined) return null;
  if (!s) return <div className="card">Session not found.</div>;
  const done = s.items.filter((i) => i.done).length;
  const pct = (done / Math.max(1, s.items.filter((i) => !i.skipped).length)) * 100;
  const blocks = [...new Set(s.items.map((i) => i.block))];

  const finish = async () => {
    const left = s.items.filter((i) => !i.done && !i.skipped).length;
    if (left && !(await confirmDialog(`${left} exercise${left > 1 ? 's' : ''} not ticked. Finish anyway?`, 'Finish'))) return;
    update((x) => {
      x.status = 'completed';
      x.endedAt = Date.now();
    });
    toast('Mobility logged');
    setSheet({ k: 'knee' });
  };

  const markDone = (i: number, v = true) =>
    update((x) => {
      x.items[i].done = v;
      if (v) x.items[i].skipped = false;
    });

  return (
    <div className="fade-in">
      <TopBar title={s.name} onBack={() => go('mobility')} right={s.status === 'active' ? <button className="btn sm primary" onClick={finish} data-testid="mob-finish">Finish</button> : <span className="tag acc">Done</span>} />
      <div className="card">
        <div className="row between">
          <span className="upper">{done}/{s.items.length} complete</span>
          <span className="xs muted">{fmtClock(Date.now() - s.startedAt)} elapsed · target {s.kind === 'rehab' ? 20 : '~15'} min — take longer if needed</span>
        </div>
        <Bar pct={pct} />
      </div>
      <div className="mt12">
        <Seg value={mode} onChange={(m) => { setMode(m); if (m === 'guided') setIdx(Math.max(0, s.items.findIndex((i) => !i.done && !i.skipped))); }} options={[{ id: 'list', label: 'Checklist' }, { id: 'guided', label: 'Guided' }]} />
      </div>

      {mode === 'list' &&
        blocks.map((b) => (
          <div key={b}>
            <div className="h2">{b}</div>
            <div className="card">
              {s.items.map((it, i) =>
                it.block !== b ? null : (
                  <div key={i} className="li" style={{ opacity: it.skipped ? 0.45 : 1 }}>
                    <Check on={it.done} onChange={(v) => markDone(i, v)} label={`Done ${it.name}`} />
                    <div className="grow" onClick={() => setSheet({ k: 'info', i })} style={{ cursor: 'pointer' }}>
                      <div style={{ fontWeight: 600, textDecoration: it.skipped ? 'line-through' : undefined }}>{it.name}</div>
                      <div className="xs muted">{prescLabel(it.presc)}{it.substitutedFrom ? ' · substitute' : ''}</div>
                    </div>
                    <button className="icon-btn sm plain" aria-label="Customise" onClick={() => setSheet({ k: 'edit', i })}>
                      <IEdit size={16} />
                    </button>
                    <button className="icon-btn sm plain" aria-label="Substitute" onClick={() => setSheet({ k: 'swap', i })}>
                      <ISwap size={16} />
                    </button>
                    <button className="icon-btn sm plain" aria-label="Skip" onClick={() => update((x) => { x.items[i].skipped = !x.items[i].skipped; if (x.items[i].skipped) x.items[i].done = false; })}>
                      <ISkip size={16} />
                    </button>
                  </div>
                ),
              )}
            </div>
          </div>
        ))}

      {mode === 'guided' && s.items[idx] && (
        <Guided
          key={idx}
          item={s.items[idx]}
          pos={idx}
          total={s.items.length}
          instructions={exercises.find((e) => e.id === s.items[idx].exerciseId)?.instructions}
          onPrev={() => setIdx(Math.max(0, idx - 1))}
          onSkip={() => {
            update((x) => void (x.items[idx].skipped = true));
            setIdx(Math.min(s.items.length - 1, idx + 1));
          }}
          onSwap={() => setSheet({ k: 'swap', i: idx })}
          onDone={() => {
            markDone(idx);
            const nxt = s.items.findIndex((it, j) => j > idx && !it.done && !it.skipped);
            if (nxt >= 0) setIdx(nxt);
            else {
              toast('Routine complete');
              setMode('list');
            }
          }}
        />
      )}

      <Field label="Notes">
        <textarea className="input mt8" value={s.notes ?? ''} onChange={(e) => update((x) => void (x.notes = e.target.value))} />
      </Field>
      <button className="btn ghost block mt12" onClick={() => setSheet({ k: 'knee' })}>Knee check-in</button>

      {sheet?.k === 'info' && <InfoSheet ex={exercises.find((e) => e.id === s.items[sheet.i].exerciseId)} name={s.items[sheet.i].name} onClose={() => setSheet(null)} />}
      {sheet?.k === 'swap' && (
        <Sheet title="Substitute" onClose={() => setSheet(null)}>
          <div className="list">
            {exercises
              .filter((e) => e.uses.includes('mobility') && !e.archived && e.id !== s.items[sheet.i].exerciseId)
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((e) => (
                <button key={e.id} className="li" style={{ background: 'none', border: 'none', borderBottom: '1px solid var(--line)', textAlign: 'left' }}
                  onClick={() => {
                    update((x) => {
                      const it = x.items[sheet.i];
                      it.substitutedFrom = it.substitutedFrom ?? it.exerciseId;
                      it.exerciseId = e.id;
                      it.name = e.name;
                      it.presc = { ...it.presc, exerciseId: e.id };
                    });
                    setSheet(null);
                  }}>
                  <div className="grow">{e.name}</div>
                  <IChevron size={16} />
                </button>
              ))}
          </div>
        </Sheet>
      )}
      {sheet?.k === 'edit' && (
        <Sheet title={`Customise · ${s.items[sheet.i].name}`} onClose={() => setSheet(null)}>
          <PrescEditor p={s.items[sheet.i].presc} onChange={(p) => update((x) => void (x.items[sheet.i].presc = p))} />
          <p className="xs muted">Changes apply to this session. Edit the routine to change it permanently.</p>
          <button className="btn primary block" onClick={() => setSheet(null)}>Done</button>
        </Sheet>
      )}
      {sheet?.k === 'knee' && <KneeCheckin context="evening" onClose={() => { setSheet(null); if (s.status === 'completed') go('mobility'); }} />}
    </div>
  );
}

export function PrescEditor({ p, onChange }: { p: Prescription; onChange: (p: Prescription) => void }) {
  return (
    <div className="col">
      <div className="grid2">
        <Field label="Sets">
          <NumInput className="input" integer value={p.sets} onChange={(v) => onChange({ ...p, sets: Math.max(1, v ?? 1) })} />
        </Field>
        <Field label="Reps">
          <NumInput className="input" integer value={p.reps} onChange={(v) => onChange({ ...p, reps: v ?? undefined })} />
        </Field>
        <Field label="Hold per rep (s)">
          <NumInput className="input" integer value={p.holdSec} onChange={(v) => onChange({ ...p, holdSec: v ?? undefined })} />
        </Field>
        <Field label="Duration (s)">
          <NumInput className="input" integer value={p.durationSec} onChange={(v) => onChange({ ...p, durationSec: v ?? undefined })} />
        </Field>
      </div>
      <div className="row between">
        <span>Each side</span>
        <button className={`toggle ${p.perSide ? 'on' : ''}`} role="switch" aria-checked={p.perSide} onClick={() => onChange({ ...p, perSide: !p.perSide })} />
      </div>
      <Field label="Physio note">
        <input className="input" value={p.note ?? ''} onChange={(e) => onChange({ ...p, note: e.target.value })} />
      </Field>
    </div>
  );
}

/** Guided exercise with timestamp-based timers. */
function Guided({ item, pos, total, instructions, onPrev, onSkip, onSwap, onDone }: { item: MobilitySession['items'][number]; pos: number; total: number; instructions?: string; onPrev: () => void; onSkip: () => void; onSwap: () => void; onDone: () => void }) {
  const p = item.presc;
  const sides = p.perSide ? 2 : 1;
  const [side, setSide] = useState(0);
  const [setNo, setSetNo] = useState(0);
  const [rep, setRep] = useState(0);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const now = useNow(200, endsAt != null);
  const timerMs = p.durationSec ? p.durationSec * 1000 : p.holdSec ? p.holdSec * 1000 : 0;
  const left = endsAt != null ? endsAt - now : timerMs;
  const fired = useRef<number | null>(null);

  useEffect(() => {
    if (endsAt != null && left <= 0 && fired.current !== endsAt) {
      fired.current = endsAt;
      setEndsAt(null);
      if (p.holdSec) {
        beep([0], 880);
        const r = rep + 1;
        if (r >= (p.reps ?? 1)) advance();
        else setRep(r);
      } else {
        alertDone();
        advance();
      }
    }
  });

  const finished = side >= sides;
  function advance() {
    setRep(0);
    if (setNo + 1 < p.sets) setSetNo(setNo + 1);
    else {
      setSetNo(0);
      setSide((x) => x + 1);
    }
  }

  return (
    <div className="mt12">
      <div className="amrap-now">
        <div className="upper">{item.block} · {pos + 1} of {total}</div>
        <div className="name mt8">{item.name}</div>
        <div className="target">{prescLabel(p)}</div>
        {p.note && <div className="small muted">{p.note}</div>}
        {!finished && (
          <div className="small mt8" style={{ fontWeight: 700 }}>
            {[sides > 1 ? (side === 0 ? 'Left side' : 'Right side') : null, p.sets > 1 ? `Set ${setNo + 1}/${p.sets}` : null, p.holdSec ? `Rep ${rep + 1}/${p.reps}` : null].filter(Boolean).join(' · ')}
          </div>
        )}
        {timerMs > 0 && !finished && (
          <>
            <div className="amrap-clock" style={{ fontSize: 72 }}>{fmtClock(Math.max(0, left))}</div>
            <button className="btn primary block" onClick={() => { primeAudio(); setEndsAt(endsAt ? null : Date.now() + (left > 0 ? left : timerMs)); }}>
              {endsAt ? 'Pause' : p.holdSec ? 'Start hold' : 'Start timer'}
            </button>
          </>
        )}
        {timerMs === 0 && !finished && sides > 1 && (
          <button className="btn block mt12" onClick={advance}>{side === 0 ? 'Left done → right side' : 'Right side done'}</button>
        )}
        {finished && <div className="accent mt12" style={{ fontWeight: 700 }}>All sides complete ✓</div>}
      </div>
      {instructions && <div className="card small muted mt8">{instructions}</div>}
      <div className="grid3 mt12">
        <button className="btn" onClick={onPrev} disabled={pos === 0}><IBack size={18} /> Prev</button>
        <button className="btn" onClick={onSwap}><ISwap size={18} /> Swap</button>
        <button className="btn" onClick={onSkip}><ISkip size={18} /> Skip</button>
      </div>
      <button className="bigtap mt12" onClick={onDone} data-testid="guided-done">Done ✓</button>
      <div className="xs muted center mt8"><IList size={12} /> Take extra time whenever you need it.</div>
    </div>
  );
}
