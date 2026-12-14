import { useMemo, useState } from 'react';
import { useAmraps, useBlocks, useBody, useCardio, useKneeLogs, useMobility, useOverrides, useReadiness, useRoutines, useSettings, useTemplates, useWorkouts } from '../lib/hooks';
import { addDays, dateKey, DAY_SHORT, fmtDate, fmtMin, parseKey, weekDays, weekStart } from '../lib/dates';
import { adherence, dayStatus, mobilityStreak, planLabel, type Status } from '../lib/schedule';
import { blockWeek, currentBlock, PHASE_INFO, phaseFor } from '../lib/block';
import { completionPct, doneWorkingSets, workoutVolume } from '../lib/calc';
import { redFlags } from '../lib/knee';
import { pbTimeline } from '../lib/stats';
import { readinessBand } from '../lib/readiness';
import { fmtScore } from '../lib/amrap';
import { startAmrap, startMobility, startWorkout } from '../lib/actions';
import { Bar, Ring, go } from '../components/ui';
import { IBike, IChevron, IFlame, IKnee, IMoon, IPlay, ITrophy } from '../components/Icons';
import { KneeCheckin, RedFlagNotice } from './KneeCheckin';
import { ReadinessResult, ReadinessSheet } from './Readiness';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function Dot({ s, label }: { s: Status; label: string }) {
  return <span className={`dot ${s}`} title={`${label}: ${s}`} aria-label={`${label}: ${s}`} />;
}

export function Home() {
  const settings = useSettings()!;
  const workouts = useWorkouts() ?? [];
  const amraps = useAmraps();
  const mobility = useMobility();
  const cardio = useCardio();
  const routines = useRoutines();
  const templates = useTemplates();
  const overrides = useOverrides();
  const kneeLogs = useKneeLogs();
  const readiness = useReadiness();
  const body = useBody();
  const blocks = useBlocks();
  const [sheet, setSheet] = useState<'knee' | 'ready' | null>(null);
  const [kneeCtx, setKneeCtx] = useState<'morning' | 'evening' | 'adhoc'>('adhoc');

  const today = dateKey();
  const ctx = { settings, overrides, workouts, amraps, mobility, cardio, routines };
  const week = weekDays(today).map((d) => dayStatus(d, ctx, today));
  const todayS = week.find((d) => d.date === today)!;
  const block = currentBlock(blocks);
  const bw = block ? blockWeek(block) : null;
  const phase = block && bw ? phaseFor(bw, block) : 'none';

  const active = workouts.find((w) => w.status === 'active');
  const activeAmrap = amraps.find((a) => a.status === 'running' || a.status === 'paused' || a.status === 'finished');
  const activeMob = mobility.find((m) => m.status === 'active' && m.dateKey === today);
  const todayWorkout = todayS.workouts.find((w) => w.status === 'completed');
  const todayAmrap = amraps.find((a) => a.dateKey === today && a.status === 'completed');
  const readyToday = readiness.find((r) => r.dateKey === today);
  const isStrengthDay = todayS.plan.day !== 'rest' && todayS.plan.day !== 'zone2';
  const template = templates.find((t) => t.id === todayS.plan.day);
  const routine = routines.find((r) => r.id === todayS.plan.evening);
  const yesterday = addDays(today, -1);
  const trainedYesterday = workouts.some((w) => w.dateKey === yesterday && w.status === 'completed');
  const morningDone = kneeLogs.some((l) => l.dateKey === today && l.context === 'morning');

  const recentFlags = useMemo(() => {
    const sorted = [...kneeLogs].sort((a, b) => a.at - b.at);
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (sorted[i].dateKey < addDays(today, -2)) break;
      const f = redFlags(sorted[i], sorted[i - 1]);
      if (f.length) return f;
    }
    return null;
  }, [kneeLogs, today]);

  const strengthAdh = adherence(week.map((d) => d.strength));
  const plannedStrength = week.filter((d) => d.plan.day !== 'rest' && d.plan.day !== 'zone2').length;
  const doneStrength = week.filter((d) => d.strength === 'done').length;
  const weekMs = workouts.filter((w) => weekStart(w.dateKey) === weekStart(today) && w.endedAt).reduce((a, w) => a + (w.endedAt! - w.startedAt), 0)
    + amraps.filter((a) => weekStart(a.dateKey) === weekStart(today) && a.status === 'completed').reduce((a, s) => a + s.durationSec * 1000, 0)
    + cardio.filter((c) => weekStart(c.dateKey) === weekStart(today)).reduce((a, c) => a + c.durationMin * 60000, 0);
  const streak = mobilityStreak(mobility, today);
  const mobAdh = adherence(week.map((d) => d.mobility));
  const pbs = pbTimeline(workouts);
  const latestPB = pbs[pbs.length - 1];
  const lastBody = [...body].filter((b) => b.weight != null).sort((a, b) => b.at - a.at)[0];
  const lastKnee = [...kneeLogs].sort((a, b) => b.at - a.at)[0];
  const afterReminder = settings.remindersOn && new Date().toTimeString().slice(0, 5) >= settings.eveningReminderTime;

  // weekly summary vs last week
  const thisW = workouts.filter((w) => w.status === 'completed' && weekStart(w.dateKey) === weekStart(today));
  const lastW = workouts.filter((w) => w.status === 'completed' && weekStart(w.dateKey) === addDays(weekStart(today), -7));
  const vol = (ws: typeof thisW) => ws.reduce((a, w) => a + workoutVolume(w), 0);
  const sets = (ws: typeof thisW) => ws.reduce((a, w) => a + doneWorkingSets(w), 0);

  const start = async () => {
    if (!template) return;
    const id = await startWorkout(template.id);
    go(`workout/${id}`);
  };

  return (
    <div className="fade-in">
      <div className="row between">
        <span className="brand">PERFORM</span>
        {block && bw ? (
          <span className="tag acc">
            Week {Math.min(bw, block.length)} · {PHASE_INFO[phase].label}
          </span>
        ) : (
          <button className="tag" onClick={() => go('training')}>No training block</button>
        )}
      </div>
      <h1 className="h1" style={{ marginTop: 14 }}>
        {greeting()}
        {settings.profile.name ? `, ${settings.profile.name}` : ''}
      </h1>
      <div className="muted">{parseKey(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div>

      {recentFlags && (
        <div className="mt12">
          <RedFlagNotice flags={recentFlags} />
        </div>
      )}

      {trainedYesterday && !morningDone && (
        <div className="card warnc mt12 row between click" onClick={() => { setKneeCtx('morning'); setSheet('knee'); }}>
          <div className="row">
            <IKnee />
            <div>
              <div className="h3">Morning knee check</div>
              <div className="small muted">How do your knees feel after yesterday?</div>
            </div>
          </div>
          <IChevron />
        </div>
      )}

      {/* Continue unfinished */}
      {active && (
        <div className="card accentc mt12 click" onClick={() => go(`workout/${active.id}`)} data-testid="continue-workout">
          <div className="row between">
            <div>
              <div className="upper">Unfinished workout</div>
              <div className="h3">{active.name}</div>
              <div className="small muted">{fmtDate(active.dateKey)} · {completionPct(active)}% complete</div>
            </div>
            <button className="btn primary">
              <IPlay size={18} /> Continue
            </button>
          </div>
        </div>
      )}
      {activeAmrap && (
        <div className="card accentc mt12 click" onClick={() => go(`amrap/${activeAmrap.id}`)}>
          <div className="row between">
            <div>
              <div className="upper">AMRAP in progress</div>
              <div className="h3">{activeAmrap.name}</div>
            </div>
            <button className="btn primary">Continue</button>
          </div>
        </div>
      )}

      {/* Today */}
      <div className="card hero mt12">
        <div className="upper">Today · {DAY_SHORT[parseKey(today).getDay()]}</div>
        <div className="h1" style={{ fontSize: 30 }}>{planLabel(todayS.plan.day, templates)}</div>
        {template && <div className="small muted">{template.focus}</div>}
        {isStrengthDay && template && (
          <div className="small muted mt8">
            {template.targetMin} min strength + 15 min AMRAP · {template.exercises.reduce((a, e) => a + e.sets, 0)} working sets
          </div>
        )}
        <div className="mt12 col">
          {isStrengthDay && template && !todayWorkout && !active && (
            <button className="btn primary lg block" onClick={start} data-testid="start-workout">
              <IPlay /> Start workout
            </button>
          )}
          {todayWorkout && (
            <div className="row between">
              <div>
                <div className="accent" style={{ fontWeight: 700 }}>✓ Strength complete</div>
                <div className="small muted">
                  {doneWorkingSets(todayWorkout)} sets · {Math.round(workoutVolume(todayWorkout)).toLocaleString()} kg volume
                </div>
              </div>
              <button className="btn sm" onClick={() => go(`history/w/${todayWorkout.id}`)}>Summary</button>
            </div>
          )}
          {todayWorkout && template?.amrapId && !todayAmrap && !activeAmrap && (
            <button className="btn primary block" onClick={async () => go(`amrap/${await startAmrap(template.amrapId!, todayWorkout.id)}`)}>
              <IFlame /> Start 15-min AMRAP
            </button>
          )}
          {todayAmrap && <div className="small"><span className="accent">✓ AMRAP</span> {fmtScore(todayAmrap.rounds, todayAmrap.partial)} rounds</div>}
          {todayS.plan.day === 'zone2' && (
            <button className="btn block" onClick={() => go('zone2')}>
              <IBike /> {todayS.cardio === 'done' ? 'Zone 2 logged ✓' : `Log Zone 2 (${settings.zone2TargetMin} min)`}
            </button>
          )}
          {todayS.plan.day === 'rest' && !active && <div className="small muted">Recovery day. Mobility this evening keeps the streak going.</div>}
        </div>
      </div>

      {/* Evening mobility */}
      {routine && (
        <div className={`card mt12 ${afterReminder && todayS.mobility !== 'done' ? 'accentc' : ''}`}>
          <div className="row between">
            <div className="row">
              <IMoon />
              <div>
                <div className="upper">Evening · {routine.blocks.reduce((a, b) => a + b.targetMin, 0)} min</div>
                <div className="h3">{routine.name}</div>
              </div>
            </div>
            {todayS.mobility === 'done' ? (
              <span className="tag acc">Done</span>
            ) : (
              <button className="btn sm primary" onClick={async () => go(`mob/${activeMob?.id ?? (await startMobility(routine.id))}`)}>
                {activeMob ? 'Continue' : 'Start'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Readiness */}
      <div className="card mt12">
        {readyToday ? (
          <div className="click" onClick={() => setSheet('ready')}>
            <div className="upper mb8">Readiness today</div>
            <ReadinessResult r={readyToday} />
          </div>
        ) : (
          <div className="row between">
            <div>
              <div className="h3">Daily readiness</div>
              <div className="small muted">Optional 30-second check-in</div>
            </div>
            <button className="btn sm" onClick={() => setSheet('ready')}>Check in</button>
          </div>
        )}
      </div>

      {/* Week */}
      <div className="h2">
        This week
        <button className="btn sm ghost" onClick={() => go('training')}>Schedule</button>
      </div>
      <div className="week" data-testid="week">
        {week.map((d) => (
          <div key={d.date} className={`day ${d.date === today ? 'today' : ''}`}>
            <div className="d">{DAY_SHORT[parseKey(d.date).getDay()]}</div>
            <div className="n">{parseKey(d.date).getDate()}</div>
            <div className="dots">
              <Dot s={d.strength} label="Strength" />
              <Dot s={d.amrap} label="AMRAP" />
              <Dot s={d.mobility} label="Mobility" />
              <Dot s={d.cardio === 'none' ? (d.rehab) : d.cardio} label={d.cardio === 'none' ? 'Rehab' : 'Zone 2'} />
            </div>
          </div>
        ))}
      </div>
      <div className="legend mt8">
        <span>Rows: strength · AMRAP · mobility · rehab/Zone 2</span>
      </div>
      <div className="legend mt8">
        <span><i className="dot done" />Done</span>
        <span><i className="dot partial" />Partial</span>
        <span><i className="dot missed" />Missed</span>
        <span><i className="dot upcoming" />Upcoming</span>
        <span><i className="dot rest" />Rest</span>
      </div>

      {/* Stats */}
      <div className="grid2 mt12">
        <div className="stat row">
          <Ring pct={plannedStrength ? (doneStrength / plannedStrength) * 100 : 0} size={52} stroke={6}>
            <span className="num" style={{ fontSize: 15 }}>{doneStrength}/{plannedStrength}</span>
          </Ring>
          <div className="lbl">Strength sessions{strengthAdh.pct != null ? ` · ${strengthAdh.pct}%` : ''}</div>
        </div>
        <div className="stat">
          <div className="num">
            {streak} <IFlame size={20} className="accent" />
          </div>
          <div className="lbl">Mobility streak{mobAdh.pct != null ? ` · ${mobAdh.pct}% wk` : ''}</div>
        </div>
        <div className="stat">
          <div className="num">{fmtMin(weekMs)}</div>
          <div className="lbl">Training time this week</div>
        </div>
        <div className="stat click" onClick={() => go('body')}>
          <div className="num">{lastBody ? `${lastBody.weight} kg` : '–'}</div>
          <div className="lbl">{lastBody ? `Body weight · ${fmtDate(lastBody.dateKey, { day: 'numeric', month: 'short' })}` : 'Log body weight'}</div>
        </div>
        <div className="stat click" onClick={() => go('progress')}>
          <div className="row gap6">
            <ITrophy size={18} className="accent" />
            <div className="small wrap" style={{ fontWeight: 700 }}>{latestPB ? latestPB.name : 'No PBs yet'}</div>
          </div>
          <div className="lbl">{latestPB ? `${latestPB.weight ?? ''}${latestPB.weight != null ? ' kg × ' : ''}${latestPB.reps ?? ''} · ${fmtDate(latestPB.date, { day: 'numeric', month: 'short' })}` : 'Latest personal best'}</div>
        </div>
        <div className="stat click" onClick={() => go('knee')}>
          <div className="num">{lastKnee ? `${lastKnee.left.pain ?? '–'} / ${lastKnee.right.pain ?? '–'}` : '–'}</div>
          <div className="lbl">Knee pain L / R{lastKnee ? ` · ${fmtDate(lastKnee.dateKey, { day: 'numeric', month: 'short' })}` : ''}</div>
        </div>
      </div>
      <button className="btn block mt12" onClick={() => { setKneeCtx('adhoc'); setSheet('knee'); }}>
        <IKnee /> Knee check-in
      </button>

      <div className="h2">Weekly summary</div>
      <div className="card">
        <div className="grid3">
          <div><div className="num" style={{ fontSize: 24 }}>{thisW.length}</div><div className="xs muted">Workouts (last wk {lastW.length})</div></div>
          <div><div className="num" style={{ fontSize: 24 }}>{sets(thisW)}</div><div className="xs muted">Working sets (last {sets(lastW)})</div></div>
          <div><div className="num" style={{ fontSize: 24 }}>{Math.round(vol(thisW) / 100) / 10}t</div><div className="xs muted">Volume (last {Math.round(vol(lastW) / 100) / 10}t)</div></div>
        </div>
        <div className="mt12 small muted">Mobility this week</div>
        <Bar pct={mobAdh.pct ?? 0} />
      </div>

      {sheet === 'knee' && <KneeCheckin context={kneeCtx} onClose={() => setSheet(null)} />}
      {sheet === 'ready' && <ReadinessSheet existing={readyToday} onClose={() => setSheet(null)} />}
      {readyToday && readinessBand(readyToday.score).tone === 'bad' && null}
    </div>
  );
}
