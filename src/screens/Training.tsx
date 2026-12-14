import { useState } from 'react';
import { db } from '../db/db';
import { useAmraps, useAmrapTemplates, useBlocks, useCardio, useExercises, useMobility, useOverrides, useRoutines, useSettings, useTemplates, useWorkouts } from '../lib/hooks';
import { addDays, dateKey, DAY_LONG, DAY_SHORT, fmtDate, parseKey, weekDays, weekStart } from '../lib/dates';
import { dayStatus, planFor, planLabel } from '../lib/schedule';
import { blockEndDate, blockWeek, currentBlock, PHASE_INFO, phaseFor } from '../lib/block';
import { startAmrap, startBlock, startWorkout } from '../lib/actions';
import { fmtTarget } from '../lib/amrap';
import { uid } from '../lib/calc';
import { Bar, Sheet, confirmDialog, go, toast } from '../components/ui';
import { IBike, ICalendar, IChevron, IDumbbell, IEdit, IFlame, IList, IPlay, IPlus, ISearch } from '../components/Icons';
import { Dot } from './Home';

export function Training() {
  const settings = useSettings()!;
  const templates = useTemplates().filter((t) => !t.archived).sort((a, b) => a.name.localeCompare(b.name));
  const amrapTemplates = useAmrapTemplates();
  const exercises = useExercises();
  const workouts = useWorkouts() ?? [];
  const amraps = useAmraps();
  const mobility = useMobility();
  const cardio = useCardio();
  const routines = useRoutines();
  const overrides = useOverrides();
  const blocks = useBlocks();
  const [moveFrom, setMoveFrom] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const today = dateKey();
  const ref = addDays(weekStart(today), offset * 7);
  const ctx = { settings, overrides, workouts, amraps, mobility, cardio, routines };
  const week = weekDays(ref).map((d) => dayStatus(d, ctx, today));
  const block = currentBlock(blocks);
  const bw = block ? blockWeek(block) : 0;
  const phase = block ? phaseFor(bw, block) : 'none';
  const exName = (id: string) => exercises.find((e) => e.id === id)?.name ?? id;
  const z2Week = cardio.filter((c) => weekStart(c.dateKey) === weekStart(today)).reduce((a, c) => a + c.durationMin, 0);
  const active = workouts.find((w) => w.status === 'active');

  const start = async (tid: string) => {
    if (active && !(await confirmDialog('You have an unfinished workout. Start a new one anyway? The unfinished one is kept.', 'Start new'))) return;
    go(`workout/${await startWorkout(tid)}`);
  };

  const doMove = async (to: string) => {
    if (!moveFrom || to === moveFrom) return setMoveFrom(null);
    const a = planFor(moveFrom, settings, overrides);
    const b = planFor(to, settings, overrides);
    await db.overrides.bulkPut([
      { dateKey: to, plan: { day: a.day, evening: b.evening } },
      { dateKey: moveFrom, plan: { day: b.day, evening: a.evening } },
    ]);
    toast(`Moved to ${fmtDate(to)}`);
    setMoveFrom(null);
  };

  const newTemplate = async () => {
    const id = uid();
    await db.templates.add({ id, short: 'X', name: 'Custom workout', focus: '', exercises: [], targetMin: 45, custom: true, updatedAt: Date.now() });
    go(`template/${id}`);
  };

  return (
    <div className="fade-in">
      <h1 className="h1">Training</h1>

      {/* Block */}
      <div className="card hero mt12">
        {block ? (
          <>
            <div className="row between">
              <div>
                <div className="upper">{block.name} · started {fmtDate(block.startDate)}</div>
                <div className="h1" style={{ fontSize: 30 }}>
                  Week {Math.min(bw, block.length)} of {block.deloadWeek}
                </div>
              </div>
              <span className={`tag ${phase === 'deload' ? 'warn' : 'acc'}`}>{PHASE_INFO[phase].label}</span>
            </div>
            <Bar pct={(Math.min(bw, block.deloadWeek) / block.deloadWeek) * 100} />
            <div className="small muted mt8">{PHASE_INFO[phase].tip}</div>
            <div className="xs muted mt8">Weeks 1–2 baseline · 3–4 build reps · 5–7 progress load · week {block.deloadWeek} deload</div>
            <div className="row gap6 mt12 wrapf">
              {phase !== 'deload' && phase !== 'complete' && (
                <button
                  className="btn sm"
                  onClick={async () => {
                    if (await confirmDialog(`Make this week (week ${bw}) the deload week? Use this if fatigue or knee symptoms need it.`, 'Deload now')) {
                      await db.blocks.update(block.id, { deloadWeek: Math.max(1, bw) });
                      toast('Deload moved to this week');
                    }
                  }}
                >
                  Deload this week
                </button>
              )}
              <button className="btn sm" onClick={() => go(`report/${block.id}`)}>Block report</button>
              <button
                className="btn sm"
                onClick={async () => {
                  if (await confirmDialog('Start a new 8-week block from this Monday? All previous data is kept.', 'Start block')) {
                    await startBlock();
                    toast('New block started');
                  }
                }}
              >
                New block
              </button>
            </div>
            {phase === 'complete' && <div className="card accentc mt12 small">Block finished on {fmtDate(blockEndDate(block))}. Review the report, then start a new block.</div>}
          </>
        ) : (
          <>
            <div className="h3">Start an 8-week training block</div>
            <div className="small muted mt8">Weeks 1–2 baseline · 3–4 build reps · 5–7 progress load · 8 deload. All data is kept between blocks.</div>
            <button className="btn primary block mt12" onClick={async () => { await startBlock(); toast('Block started'); }} data-testid="start-block">
              Start block this week
            </button>
          </>
        )}
      </div>
      {blocks.filter((b) => b.endedAt).length > 0 && (
        <div className="chips mt8">
          {blocks.filter((b) => b.endedAt).sort((a, b) => b.startDate.localeCompare(a.startDate)).map((b) => (
            <button key={b.id} className="chip" onClick={() => go(`report/${b.id}`)}>{b.name} report</button>
          ))}
        </div>
      )}

      {/* Week schedule */}
      <div className="h2">
        <span>{offset === 0 ? 'This week' : offset > 0 ? 'Next week' : 'Last week'}</span>
        <div className="row gap4">
          <button className="btn sm" onClick={() => setOffset(offset - 1)} aria-label="Previous week">‹</button>
          <button className="btn sm" onClick={() => setOffset(0)}>Now</button>
          <button className="btn sm" onClick={() => setOffset(offset + 1)} aria-label="Next week">›</button>
        </div>
      </div>
      <div className="card">
        {week.map((d) => {
          const isTraining = d.plan.day !== 'rest' && d.plan.day !== 'zone2';
          const moved = overrides.some((o) => o.dateKey === d.date);
          return (
            <div key={d.date} className="li" style={d.date === today ? { background: 'var(--accent-soft)', margin: '0 -16px', padding: '12px 16px' } : undefined}>
              <div style={{ width: 42 }}>
                <div className="upper" style={{ fontSize: 10.5 }}>{DAY_SHORT[parseKey(d.date).getDay()]}</div>
                <div className="num" style={{ fontSize: 20 }}>{parseKey(d.date).getDate()}</div>
              </div>
              <div className="grow">
                <div style={{ fontWeight: 650 }}>
                  {planLabel(d.plan.day, templates)} {moved && <span className="tag">moved</span>}
                </div>
                <div className="xs muted">Evening: {routines.find((r) => r.id === d.plan.evening)?.name ?? '—'}</div>
                <div className="row gap6 mt8">
                  {isTraining && <Dot s={d.strength} label="Strength" />}
                  {isTraining && <Dot s={d.amrap} label="AMRAP" />}
                  {d.plan.evening && <Dot s={d.mobility} label="Mobility" />}
                  {d.plan.day === 'zone2' && <Dot s={d.cardio} label="Zone 2" />}
                </div>
              </div>
              {d.date >= today && (
                <button className="btn sm" onClick={() => setMoveFrom(d.date)} aria-label={`Reschedule ${d.date}`}>
                  Move
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="row gap6 mt8">
        <button className="btn sm grow" onClick={() => go('schedule')}><ICalendar size={16} /> Weekly schedule</button>
        {overrides.some((o) => weekDays(ref).includes(o.dateKey)) && (
          <button className="btn sm grow" onClick={async () => { await db.overrides.bulkDelete(weekDays(ref)); toast('Week reset to default schedule'); }}>
            Reset week
          </button>
        )}
      </div>

      {/* Programme */}
      <div className="h2">
        Programme
        <button className="btn sm ghost" onClick={newTemplate}><IPlus size={16} /> Custom</button>
      </div>
      {templates.map((t) => (
        <div key={t.id} className="card">
          <div className="row between top">
            <div className="grow">
              <div className="h3" style={{ fontSize: 18 }}>{t.name}</div>
              <div className="xs muted">{t.focus}</div>
            </div>
            <button className="icon-btn sm" aria-label={`Edit ${t.name}`} onClick={() => go(`template/${t.id}`)}><IEdit size={16} /></button>
          </div>
          <div className="mt8">
            {t.exercises.map((e, i) => (
              <div key={i} className="row between small" style={{ padding: '5px 0', borderBottom: '1px solid var(--line)' }}>
                <span className="grow wrap">{exName(e.exerciseId)}</span>
                <span className="muted num" style={{ fontSize: 15 }}>{e.sets}×{e.repMin}–{e.repMax}</span>
              </div>
            ))}
          </div>
          <button className="btn primary block mt12" onClick={() => start(t.id)} data-testid={`start-template-${t.id}`}>
            <IPlay size={18} /> Start {t.short !== 'X' ? t.short : 'workout'}
          </button>
        </div>
      ))}

      {/* AMRAPs */}
      <div className="h2">AMRAP conditioning</div>
      {amrapTemplates.map((a) => (
        <div key={a.id} className="card">
          <div className="row between">
            <div className="h3">{a.name}</div>
            <button className="icon-btn sm" aria-label={`Edit ${a.name}`} onClick={() => go(`amrap-edit/${a.id}`)}><IEdit size={16} /></button>
          </div>
          <div className="small muted mt8">{a.items.map((i) => `${exName(i.exerciseId)} ${fmtTarget(i)}`).join(' · ')}</div>
          <button className="btn block mt12" onClick={async () => go(`amrap/${await startAmrap(a.id)}`)}>
            <IFlame size={18} /> Start {a.durationSec / 60}-min AMRAP
          </button>
        </div>
      ))}

      {/* Zone 2 */}
      <div className="h2">Zone 2 cardio</div>
      <div className="card click" onClick={() => go('zone2')}>
        <div className="row between">
          <div className="row">
            <IBike />
            <div>
              <div className="h3">{z2Week} / {settings.zone2WeeklyTargetMin} min this week</div>
              <div className="xs muted">Optional · default {settings.zone2TargetMin} min stationary bike</div>
            </div>
          </div>
          <IChevron />
        </div>
        <div className="mt8"><Bar pct={(z2Week / Math.max(1, settings.zone2WeeklyTargetMin)) * 100} /></div>
      </div>

      <div className="h2">More</div>
      <div className="card">
        <div className="li click" onClick={() => go('history')}><IList /><div className="grow">Workout history</div><IChevron /></div>
        <div className="li click" onClick={() => go('library')}><ISearch /><div className="grow">Exercise library</div><IChevron /></div>
        <div className="li click" onClick={() => go('schedule')}><ICalendar /><div className="grow">Training days & evenings</div><IChevron /></div>
        <div className="li click" onClick={() => go('progress')}><IDumbbell /><div className="grow">Progress & analytics</div><IChevron /></div>
      </div>

      {moveFrom && (
        <Sheet title="Reschedule" onClose={() => setMoveFrom(null)}>
          <p className="small muted" style={{ marginTop: -6 }}>
            Move <b>{planLabel(planFor(moveFrom, settings, overrides).day, templates)}</b> from {DAY_LONG[parseKey(moveFrom).getDay()]} to… (the two days swap). History is never changed.
          </p>
          <div className="list">
            {Array.from({ length: 10 }, (_, i) => addDays(today, i)).filter((d) => d !== moveFrom).map((d) => (
              <button key={d} className="li" style={{ background: 'none', border: 'none', borderBottom: '1px solid var(--line)', textAlign: 'left' }} onClick={() => doMove(d)}>
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>{fmtDate(d, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
                  <div className="xs muted">Currently: {planLabel(planFor(d, settings, overrides).day, templates)}</div>
                </div>
                <IChevron size={16} />
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
