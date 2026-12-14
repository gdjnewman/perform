import { useMemo, useState } from 'react';
import { useAmraps, useAmrapTemplates, useBlocks, useBody, useCardio, useExercises, useMobility, useWorkouts } from '../lib/hooks';
import { addDays, dateKey, fmtDate, PERIODS, periodStart, weekStart, type Period } from '../lib/dates';
import { exerciseSeries, pbTimeline, weeklyCardio, weeklyStrength, achievements } from '../lib/stats';
import { amrapScore, fmtScore } from '../lib/amrap';
import { mobilityDone } from '../lib/schedule';
import { BarChart, LineChart } from '../components/Chart';
import { Seg, go } from '../components/ui';
import { IChevron, ITrophy, IKnee, IScale } from '../components/Icons';
import { BodyCharts } from './Body';
import { KneeCharts } from './Knee';

const FEATURED = [
  ['conventional-deadlift', 'Deadlift'],
  ['romanian-deadlift', 'RDL'],
  ['goblet-squat-box', 'Goblet sq. box'],
  ['goblet-squat', 'Goblet squat'],
  ['seated-leg-extension', 'Leg ext.'],
  ['lying-leg-curl', 'Leg curl'],
  ['incline-bench-press', 'Incline bench'],
  ['db-bench-press', 'DB bench'],
  ['military-press', 'Military press'],
  ['chest-supported-row', 'Chest-sup. row'],
  ['close-grip-cable-row', 'Cable row'],
] as const;

type Tab = 'strength' | 'conditioning' | 'body' | 'knee';

export function Progress() {
  const [period, setPeriod] = useState<Period>('8w');
  const [tab, setTab] = useState<Tab>('strength');
  const workouts = useWorkouts() ?? [];
  const blocks = useBlocks();
  const amraps = useAmraps();
  const cardio = useCardio();
  const mobility = useMobility();
  const body = useBody();
  const from = periodStart(period);
  const badges = achievements({ workouts, amraps, mobility, cardio, body, blocksCompleted: blocks.filter((b) => b.endedAt).length });

  return (
    <div className="fade-in">
      <h1 className="h1">Progress</h1>
      <div className="chips mt12" role="tablist" aria-label="Time period">
        {PERIODS.map((p) => (
          <button key={p.id} className={`chip ${period === p.id ? 'on' : ''}`} onClick={() => setPeriod(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="mt12">
        <Seg<Tab> value={tab} onChange={setTab} options={[{ id: 'strength', label: 'Strength' }, { id: 'conditioning', label: 'Conditioning' }, { id: 'body', label: 'Body' }, { id: 'knee', label: 'Knee' }]} />
      </div>
      {tab === 'strength' && <StrengthTab from={from} />}
      {tab === 'conditioning' && <ConditioningTab from={from} />}
      {tab === 'body' && (
        <>
          <BodyCharts from={from} />
          <button className="btn block mt12" onClick={() => go('body')}><IScale size={18} /> Log measurements & photos</button>
        </>
      )}
      {tab === 'knee' && (
        <>
          <KneeCharts from={from} />
          <MobilityWeekly from={from} />
          <button className="btn block mt12" onClick={() => go('knee')}><IKnee size={18} /> Knee health dashboard</button>
        </>
      )}
      <div className="card mt16 row between click" onClick={() => go('achievements')}>
        <div className="row"><ITrophy className="accent" /><div><div className="h3">Achievements</div><div className="xs muted">{badges.filter((b) => b.earned).length} of {badges.length} earned</div></div></div>
        <IChevron />
      </div>
    </div>
  );
}

function StrengthTab({ from }: { from: string }) {
  const workouts = useWorkouts() ?? [];
  const exercises = useExercises();
  const done = workouts.filter((w) => w.status === 'completed');
  const withHistory = useMemo(() => {
    const ids = new Map<string, string>();
    for (const w of done) for (const e of w.exercises) if (e.sets.some((s) => s.done && !s.warmup)) ids.set(e.exerciseId, e.name);
    return ids;
  }, [done]);
  const [ex, setEx] = useState<string>(FEATURED[0][0]);
  const series = exerciseSeries(workouts, ex, from);
  const weekly = weeklyStrength(workouts, from === '0000-01-01' ? (done.map((w) => w.dateKey).sort()[0] ?? dateKey()) : from);
  const pbs = pbTimeline(workouts).filter((p) => p.date >= from).reverse();
  const lib = exercises.find((e) => e.id === ex);
  const perDb = lib?.loadType === 'dumbbell_pair' ? ' (per DB)' : '';
  const prog = [...withHistory.entries()].map(([id, name]) => {
    const s = exerciseSeries(workouts, id, from);
    return { id, name, first: s[0], last: s[s.length - 1], n: s.length };
  }).filter((r) => r.n >= 1).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <div className="h2">Exercise progression</div>
      <div className="chips">
        {FEATURED.map(([id, l]) => (
          <button key={id} className={`chip ${ex === id ? 'on' : ''}`} onClick={() => setEx(id)}>{l}</button>
        ))}
      </div>
      <select className="input mt8" value={ex} onChange={(e) => setEx(e.target.value)} aria-label="Any exercise">
        {[...new Set([...FEATURED.map((f) => f[0]), ...withHistory.keys()])].map((id) => (
          <option key={id} value={id}>{exercises.find((e) => e.id === id)?.name ?? withHistory.get(id) ?? id}</option>
        ))}
      </select>
      <div className="card mt8">
        <div className="upper mb8">Top set weight & estimated 1RM{perDb} (kg)</div>
        <LineChart
          unit=" kg"
          series={[
            { name: 'Top set', color: 'var(--series-l)', points: series.map((r) => ({ x: r.date, y: r.top })) },
            { name: 'Est. 1RM', color: 'var(--series-r)', dashed: true, points: series.map((r) => ({ x: r.date, y: r.e1rm })) },
          ]}
        />
        <div className="xs muted mt8">Estimated 1RM is a mathematical estimate (Epley) only — never a target to test. This variation only; other variations are tracked separately.</div>
      </div>
      <div className="card">
        <div className="upper mb8">Total working reps per session</div>
        <LineChart unit=" reps" series={[{ name: 'Reps', color: 'var(--accent)', points: series.map((r) => ({ x: r.date, y: r.reps })) }]} />
      </div>

      <div className="h2">Weekly volume</div>
      <div className="card">
        <BarChart data={weekly.map((w) => ({ x: w.week, y: w.volume }))} unit=" kg" />
      </div>
      <div className="card">
        <div className="upper mb8">Upper vs lower body volume (kg)</div>
        <LineChart
          unit=" kg"
          zeroIsEmpty
          series={[
            { name: 'Upper', color: 'var(--series-r)', points: weekly.map((w) => ({ x: w.week, y: w.upper })) },
            { name: 'Lower', color: 'var(--series-l)', points: weekly.map((w) => ({ x: w.week, y: w.lower })) },
          ]}
        />
      </div>
      <div className="card">
        <div className="upper mb8">Completed working sets per week (target 45 · 15 lower)</div>
        <BarChart data={weekly.map((w) => ({ x: w.week, y: w.sets }))} target={45} unit=" sets" />
      </div>

      <div className="h2">Personal records</div>
      {pbs.length ? (
        <div className="card">
          {pbs.slice(0, 15).map((p, i) => (
            <div key={i} className="li small">
              <ITrophy size={16} className="accent" />
              <div className="grow">
                <b>{p.name}</b>
                <div className="xs muted">{p.kinds.join(', ')}</div>
              </div>
              <div className="center">
                <div className="num" style={{ fontSize: 17 }}>{p.weight != null ? `${p.weight}×${p.reps}` : `${p.reps}`}</div>
                <div className="xs muted">{fmtDate(p.date, { day: 'numeric', month: 'short' })}</div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card small muted center">PBs appear once you beat a previous performance of the same variation.</div>
      )}

      <div className="h2">Progress by exercise</div>
      {prog.length ? (
        <div className="card">
          <table className="data">
            <thead><tr><th>Exercise</th><th>First</th><th>Latest</th><th>Δ</th></tr></thead>
            <tbody>
              {prog.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{r.first.top != null ? `${r.first.top}kg` : ''} {r.first.reps}r</td>
                  <td>{r.last.top != null ? `${r.last.top}kg` : ''} {r.last.reps}r</td>
                  <td className={r.last.top != null && r.first.top != null && r.last.top > r.first.top ? 'accent' : ''}>
                    {r.n < 2 ? '–' : r.last.top != null && r.first.top != null && r.last.top !== r.first.top ? `${r.last.top > r.first.top ? '+' : ''}${Math.round((r.last.top - r.first.top) * 10) / 10}kg` : `${r.last.reps - r.first.reps >= 0 ? '+' : ''}${r.last.reps - r.first.reps}r`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="xs muted mt8">Reps = total working reps in that session. Only genuinely recorded sessions are compared.</div>
        </div>
      ) : (
        <div className="card small muted center">No completed workouts in this period.</div>
      )}
    </>
  );
}

function ConditioningTab({ from }: { from: string }) {
  const amraps = useAmraps().filter((a) => a.status === 'completed' && a.dateKey >= from);
  const templates = useAmrapTemplates();
  const cardio = useCardio();
  const [sig, setSig] = useState<string | null>(null);
  const sigs = [...new Map(amraps.map((a) => [a.signature, a.name])).entries()];
  const active = sig ?? sigs[0]?.[0] ?? null;
  const rows = amraps.filter((a) => a.signature === active).sort((a, b) => a.startedAt - b.startedAt);
  const best = rows.reduce<(typeof rows)[number] | null>((b, a) => (!b || amrapScore(a.rounds, a.partial, a.items.length) > amrapScore(b.rounds, b.partial, b.items.length) ? a : b), null);
  const weeks = weeklyCardio(cardio.filter((c) => c.dateKey >= from), amraps, from === '0000-01-01' ? ([...cardio.map((c) => c.dateKey), ...amraps.map((a) => a.dateKey)].sort()[0] ?? dateKey()) : from);
  const z2Total = cardio.filter((c) => c.dateKey >= from).reduce((a, c) => a + c.durationMin, 0);
  const amrapTotal = amraps.reduce((a, s) => a + s.durationSec / 60, 0);
  void templates;
  return (
    <>
      <div className="grid3 mt12">
        <div className="stat"><div className="num">{amraps.length}</div><div className="lbl">AMRAPs</div></div>
        <div className="stat"><div className="num">{z2Total}</div><div className="lbl">Zone 2 min</div></div>
        <div className="stat"><div className="num">{Math.round(z2Total + amrapTotal)}</div><div className="lbl">Total cardio min</div></div>
      </div>
      <div className="h2">AMRAP rounds</div>
      {sigs.length > 1 && (
        <div className="chips">
          {sigs.map(([s, n]) => (
            <button key={s} className={`chip ${active === s ? 'on' : ''}`} onClick={() => setSig(s)}>{n}</button>
          ))}
        </div>
      )}
      <div className="card mt8">
        {best && <div className="small mb8"><ITrophy size={14} /> Best: <b>{fmtScore(best.rounds, best.partial)}</b> ({fmtDate(best.dateKey)})</div>}
        <LineChart unit=" rds" series={[{ name: 'Rounds', color: 'var(--accent)', points: rows.map((r) => ({ x: r.dateKey, y: Math.round(amrapScore(r.rounds, r.partial, r.items.length) * 100) / 100 })) }]} />
        <div className="xs muted">Only identical circuits are compared. Partial rounds shown as a fraction (e.g. 6.5 = 6 rounds + half the exercises).</div>
      </div>
      <div className="card">
        <div className="upper mb8">Average heart rate (bpm)</div>
        <LineChart unit=" bpm" series={[{ name: 'Avg HR', color: 'var(--series-r)', points: rows.map((r) => ({ x: r.dateKey, y: r.avgHr ?? null })) }]} />
      </div>
      <div className="card">
        <div className="upper mb8">Perceived exertion</div>
        <LineChart yMin={0} yMax={10} series={[{ name: 'RPE', color: 'var(--series-l)', points: rows.map((r) => ({ x: r.dateKey, y: r.rpe ?? null })) }]} />
      </div>
      <div className="h2">Zone 2 minutes / week</div>
      <div className="card">
        <BarChart data={weeks.map((w) => ({ x: w.week, y: w.zone2 }))} unit=" min" />
      </div>
    </>
  );
}

function MobilityWeekly({ from }: { from: string }) {
  const mobility = useMobility();
  const days = new Set(mobility.filter(mobilityDone).map((m) => m.dateKey));
  const rehab = new Set(mobility.filter((m) => m.kind === 'rehab' && mobilityDone(m)).map((m) => m.dateKey));
  const start = from === '0000-01-01' ? ([...days].sort()[0] ?? dateKey()) : from;
  const weeks: { x: string; y: number; r: number }[] = [];
  for (let w = weekStart(start); w <= dateKey(); w = addDays(w, 7)) {
    const keys = Array.from({ length: 7 }, (_, i) => addDays(w, i));
    weeks.push({ x: w, y: keys.filter((k) => days.has(k)).length, r: keys.filter((k) => rehab.has(k)).length });
  }
  return (
    <>
      <div className="h2">Mobility consistency</div>
      <div className="card">
        <div className="upper mb8">Mobility days per week (of 7)</div>
        <BarChart data={weeks.map((w) => ({ x: w.x, y: w.y }))} unit=" days" target={7} />
      </div>
      <div className="card">
        <div className="upper mb8">Full rehab sessions per week (of 3 scheduled)</div>
        <BarChart data={weeks.map((w) => ({ x: w.x, y: w.r }))} unit=" sessions" target={3} />
      </div>
    </>
  );
}
