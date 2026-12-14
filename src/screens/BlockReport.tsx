import { useAmraps, useBlocks, useBody, useCardio, useKneeLogs, useMobility, useOverrides, useRoutines, useSettings, useWorkouts } from '../lib/hooks';
import { addDays, dateKey, daysBetween, fmtDate } from '../lib/dates';
import { blockEndDate } from '../lib/block';
import { adherence, dayStatus } from '../lib/schedule';
import { exerciseSeries } from '../lib/stats';
import { amrapScore, fmtScore } from '../lib/amrap';
import { redFlags, maxPain } from '../lib/knee';
import { TopBar, go, Empty } from '../components/ui';

export function BlockReport({ id }: { id: string }) {
  const blocks = useBlocks();
  const settings = useSettings();
  const workouts = useWorkouts() ?? [];
  const amraps = useAmraps();
  const mobility = useMobility();
  const cardio = useCardio();
  const routines = useRoutines();
  const overrides = useOverrides();
  const body = useBody();
  const knee = useKneeLogs();
  const b = blocks.find((x) => x.id === id);
  if (!b || !settings) return <><TopBar title="Block report" onBack={() => go('training')} />{blocks.length ? <Empty>Block not found.</Empty> : null}</>;
  const today = dateKey();
  const end = [blockEndDate(b), today].sort()[0];
  const inBlock = (k: string) => k >= b.startDate && k <= end;
  const ws = workouts.filter((w) => w.status === 'completed' && inBlock(w.dateKey));
  const days = Array.from({ length: Math.max(0, daysBetween(b.startDate, end) + 1) }, (_, i) => addDays(b.startDate, i));
  const ctx = { settings, overrides, workouts, amraps, mobility, cardio, routines };
  const st = days.map((d) => dayStatus(d, ctx, today));
  const tAdh = adherence(st.map((s) => s.strength));
  const mAdh = adherence(st.map((s) => s.mobility));
  const rAdh = adherence(st.map((s) => s.rehab));

  const exIds = new Map<string, { name: string; region: string }>();
  for (const w of ws) for (const e of w.exercises) if (e.sets.some((s) => s.done && !s.warmup)) exIds.set(e.exerciseId, { name: e.name, region: e.region });
  const rows = [...exIds.entries()].map(([eid, info]) => {
    const s = exerciseSeries(ws, eid);
    return { eid, ...info, first: s[0], last: s[s.length - 1], n: s.length };
  });
  const lower = rows.filter((r) => r.region === 'lower');
  const upper = rows.filter((r) => r.region !== 'lower');

  const am = amraps.filter((a) => a.status === 'completed' && inBlock(a.dateKey));
  const sigs = [...new Set(am.map((a) => a.signature))].map((sg) => {
    const r = am.filter((a) => a.signature === sg).sort((a, b) => a.startedAt - b.startedAt);
    return { name: r[0].name, first: r[0], last: r[r.length - 1], n: r.length };
  });

  const bodyIn = body.filter((x) => inBlock(x.dateKey)).sort((a, b) => a.at - b.at);
  const bf = (k: 'weight' | 'bodyFat' | 'waist') => {
    const v = bodyIn.filter((x) => x[k] != null);
    return v.length >= 2 ? { a: v[0][k] as number, z: v[v.length - 1][k] as number } : null;
  };

  const kIn = knee.filter((k) => inBlock(k.dateKey)).sort((a, b) => a.at - b.at);
  const avgPain = (from: string, to: string) => {
    const v = kIn.filter((k) => k.dateKey >= from && k.dateKey <= to).map(maxPain).filter((x): x is number => x != null);
    return v.length ? Math.round((v.reduce((a, c) => a + c, 0) / v.length) * 10) / 10 : null;
  };
  const early = avgPain(b.startDate, addDays(b.startDate, 13));
  const late = avgPain(addDays(end, -13), end);
  const flagged = kIn.filter((k, i) => redFlags(k, kIn[i - 1]).length).length;

  const Row = ({ r }: { r: (typeof rows)[number] }) => {
    const e1a = r.first.e1rm;
    const e1z = r.last.e1rm;
    return (
      <tr>
        <td>{r.name}</td>
        <td>{r.first.top != null ? `${r.first.top}kg` : ''} · {r.first.reps}r</td>
        <td>{r.last.top != null ? `${r.last.top}kg` : ''} · {r.last.reps}r</td>
        <td className={e1a != null && e1z != null && e1z > e1a ? 'accent' : ''}>{r.n >= 2 && e1a != null && e1z != null ? `${e1z - e1a > 0 ? '+' : ''}${Math.round((e1z - e1a) * 10) / 10}` : '–'}</td>
      </tr>
    );
  };
  const Table = ({ list }: { list: typeof rows }) =>
    list.length ? (
      <table className="data">
        <thead><tr><th>Exercise</th><th>Start</th><th>Finish</th><th>Est. 1RM Δ</th></tr></thead>
        <tbody>{list.map((r) => <Row key={r.eid} r={r} />)}</tbody>
      </table>
    ) : (
      <div className="small muted">No recorded sessions.</div>
    );

  return (
    <div className="fade-in">
      <TopBar title={`${b.name} report`} onBack={() => go('training')} />
      <div className="muted small">{fmtDate(b.startDate)} – {fmtDate(end)}{end === today && !b.endedAt ? ' (in progress)' : ''} · only genuinely recorded data is used.</div>
      <div className="grid3 mt12">
        <div className="stat"><div className="num">{ws.length}</div><div className="lbl">Workouts</div></div>
        <div className="stat"><div className="num">{tAdh.pct ?? '–'}{tAdh.pct != null && '%'}</div><div className="lbl">Training adherence</div></div>
        <div className="stat"><div className="num">{mAdh.pct ?? '–'}{mAdh.pct != null && '%'}</div><div className="lbl">Mobility adherence</div></div>
      </div>
      <div className="xs muted mt8">Rehab adherence: {rAdh.pct ?? '–'}{rAdh.pct != null && '%'} · partial sessions count as half.</div>

      <div className="h2">Lower-body strength</div>
      <div className="card"><Table list={lower} /></div>
      <div className="h2">Upper-body strength</div>
      <div className="card"><Table list={upper} /></div>
      <div className="xs muted">Start/finish = top working-set weight · total reps in the first and last session of each variation. Est. 1RM is a mathematical estimate.</div>

      <div className="h2">AMRAP</div>
      <div className="card">
        {sigs.length ? sigs.map((s) => (
          <div key={s.name + s.n} className="li small">
            <div className="grow"><b>{s.name}</b> <span className="muted">({s.n} sessions)</span></div>
            <span>{fmtScore(s.first.rounds, s.first.partial)} → <b>{fmtScore(s.last.rounds, s.last.partial)}</b></span>
            <span className="muted">{s.n >= 2 ? `${Math.round((amrapScore(s.last.rounds, s.last.partial, s.last.items.length) - amrapScore(s.first.rounds, s.first.partial, s.first.items.length)) * 100) / 100 >= 0 ? '+' : ''}${Math.round((amrapScore(s.last.rounds, s.last.partial, s.last.items.length) - amrapScore(s.first.rounds, s.first.partial, s.first.items.length)) * 100) / 100}` : ''}</span>
          </div>
        )) : <div className="small muted">No AMRAPs recorded.</div>}
      </div>

      <div className="h2">Body composition</div>
      <div className="card small">
        {(['weight', 'bodyFat', 'waist'] as const).map((k) => {
          const v = bf(k);
          const unit = k === 'bodyFat' ? '%' : k === 'weight' ? ' kg' : ' cm';
          return (
            <div key={k} className="li">
              <div className="grow">{k === 'bodyFat' ? 'Body fat' : k[0].toUpperCase() + k.slice(1)}</div>
              {v ? <span>{v.a}{unit} → <b>{v.z}{unit}</b> ({v.z - v.a > 0 ? '+' : ''}{Math.round((v.z - v.a) * 10) / 10})</span> : <span className="muted">Not enough data</span>}
            </div>
          );
        })}
      </div>

      <div className="h2">Knee symptoms</div>
      <div className="card small">
        <div className="li"><div className="grow">Avg max pain, first 2 weeks</div><b>{early ?? '–'}</b></div>
        <div className="li"><div className="grow">Avg max pain, last 2 weeks</div><b>{late ?? '–'}</b></div>
        <div className="li"><div className="grow">Check-ins with warning symptoms</div><b>{flagged}</b></div>
        <div className="xs muted mt8">{kIn.length} check-ins recorded in this block.</div>
      </div>
    </div>
  );
}
