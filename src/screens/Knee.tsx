import { useState } from 'react';
import { db } from '../db/db';
import { useKneeLogs, useWorkouts } from '../lib/hooks';
import { addDays, dateKey, fmtDate, periodStart } from '../lib/dates';
import { exerciseAssociations, redFlags } from '../lib/knee';
import { kneeDaily } from '../lib/stats';
import { LineChart } from '../components/Chart';
import { TopBar, go, confirmDialog, Empty } from '../components/ui';
import { IKnee, ITrash } from '../components/Icons';
import { CONTEXT_LABEL, KneeCheckin, RedFlagNotice } from './KneeCheckin';

export function KneeCharts({ from }: { from: string }) {
  const logs = useKneeLogs();
  const workouts = useWorkouts() ?? [];
  const days = kneeDaily(logs, from);
  const n = days.length;
  const swell = days.filter((d) => d.swelling).length;
  const inst = days.filter((d) => d.instability).length;
  const assoc = exerciseAssociations(workouts.filter((w) => w.dateKey >= from), logs);
  return (
    <>
      <div className="h2">Knee pain (daily max)</div>
      <div className="card">
        <LineChart yMin={0} yMax={10} series={[
          { name: 'Left', color: 'var(--series-l)', points: days.map((d) => ({ x: d.date, y: d.leftPain })) },
          { name: 'Right', color: 'var(--series-r)', points: days.map((d) => ({ x: d.date, y: d.rightPain })) },
        ]} />
      </div>
      <div className="card">
        <div className="upper mb8">Stiffness</div>
        <LineChart yMin={0} yMax={10} series={[
          { name: 'Left', color: 'var(--series-l)', points: days.map((d) => ({ x: d.date, y: d.leftStiff })) },
          { name: 'Right', color: 'var(--series-r)', points: days.map((d) => ({ x: d.date, y: d.rightStiff })) },
        ]} />
      </div>
      <div className="grid2">
        <div className="stat"><div className="num">{n ? Math.round((swell / n) * 100) : 0}%</div><div className="lbl">Days with swelling ({swell}/{n})</div></div>
        <div className="stat"><div className="num">{n ? Math.round((inst / n) * 100) : 0}%</div><div className="lbl">Days with giving way ({inst}/{n})</div></div>
      </div>
      {days.some((d) => d.leftFlex != null || d.rightFlex != null) && (
        <div className="card mt12">
          <div className="upper mb8">Comfortable flexion (°)</div>
          <LineChart unit="°" series={[
            { name: 'Left', color: 'var(--series-l)', points: days.map((d) => ({ x: d.date, y: d.leftFlex })) },
            { name: 'Right', color: 'var(--series-r)', points: days.map((d) => ({ x: d.date, y: d.rightFlex })) },
          ]} />
        </div>
      )}
      <div className="h2">Exercises & symptoms</div>
      <div className="card">
        <p className="xs muted" style={{ marginTop: 0 }}>
          Pain change = highest post-session / next-morning pain minus pre-session pain. This shows <b>association, not cause</b> — sleep, activity and other factors also affect symptoms. Discuss patterns with your physiotherapist.
        </p>
        {assoc.length ? (
          <table className="data">
            <thead><tr><th>Exercise</th><th>Sessions</th><th>Pain Δ with</th><th>Pain Δ without</th><th>During</th></tr></thead>
            <tbody>
              {assoc.map((a) => (
                <tr key={a.exerciseId} style={a.repeated ? { color: 'var(--warn)' } : undefined}>
                  <td>{a.repeated ? '⚠ ' : ''}{a.name}</td>
                  <td>{a.sessions}</td>
                  <td>{a.avgChangeWith != null ? `${a.avgChangeWith > 0 ? '+' : ''}${a.avgChangeWith} (n=${a.nWithChange})` : '–'}</td>
                  <td>{a.avgChangeWithout != null ? `${a.avgChangeWithout > 0 ? '+' : ''}${a.avgChangeWithout} (n=${a.nWithoutChange})` : '–'}</td>
                  <td>{a.avgDiscomfort != null ? `${a.avgDiscomfort}/10` : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="small muted">Log pre- and post-session or next-morning knee check-ins to see patterns.</div>
        )}
        {assoc.some((a) => a.repeated) && <div className="small warn mt8">⚠ = repeatedly coincided with worsening symptoms (pain up ≥2 or discomfort ≥4 on 2+ sessions).</div>}
      </div>
    </>
  );
}

export function KneeDashboard() {
  const logs = useKneeLogs();
  const [open, setOpen] = useState(false);
  const sorted = [...logs].sort((a, b) => b.at - a.at);
  const latest = sorted[0];
  const prevOf = (i: number) => sorted[i + 1] ?? null;
  const flags = latest ? redFlags(latest, prevOf(0)) : [];
  const avg = (from: string, to: string, side: 'left' | 'right') => {
    const v = logs.filter((l) => l.dateKey >= from && l.dateKey <= to).map((l) => l[side].pain).filter((x): x is number => x != null);
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
  };
  const today = dateKey();
  const l7 = { l: avg(addDays(today, -6), today, 'left'), r: avg(addDays(today, -6), today, 'right') };
  const p7 = { l: avg(addDays(today, -13), addDays(today, -7), 'left'), r: avg(addDays(today, -13), addDays(today, -7), 'right') };
  return (
    <div className="fade-in">
      <TopBar title="Knee health" onBack={() => go('progress')} right={<button className="btn sm primary" onClick={() => setOpen(true)} data-testid="knee-new"><IKnee size={16} /> Check in</button>} />
      {flags.length > 0 && <RedFlagNotice flags={flags} />}
      <div className="grid2 mt12">
        <div className="stat">
          <div className="lbl">Left · 7-day avg pain</div>
          <div className="num">{l7.l ?? '–'}</div>
          <div className="xs muted">previous 7 days {p7.l ?? '–'}</div>
        </div>
        <div className="stat">
          <div className="lbl">Right · 7-day avg pain</div>
          <div className="num">{l7.r ?? '–'}</div>
          <div className="xs muted">previous 7 days {p7.r ?? '–'}</div>
        </div>
      </div>
      <KneeCharts from={periodStart('3m')} />
      <div className="h2">Check-ins</div>
      {sorted.length ? (
        <div className="card">
          {sorted.slice(0, 40).map((l) => (
            <div key={l.id} className="li small">
              <div className="grow">
                <b>{CONTEXT_LABEL[l.context]}</b> · {fmtDate(l.dateKey)} {new Date(l.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                <div className="xs muted">
                  L pain {l.left.pain ?? '–'} stiff {l.left.stiffness ?? '–'}{l.left.swelling !== 'none' ? ` swell ${l.left.swelling}` : ''}{l.left.locking ? ' locking' : ''}{l.left.givingWay ? ' giving-way' : ''}{l.left.clicking ? ' clicking' : ''}{l.left.fullExtension === false ? ' no-full-ext' : ''}
                  {' · '}R pain {l.right.pain ?? '–'} stiff {l.right.stiffness ?? '–'}{l.right.swelling !== 'none' ? ` swell ${l.right.swelling}` : ''}{l.right.locking ? ' locking' : ''}{l.right.givingWay ? ' giving-way' : ''}{l.right.clicking ? ' clicking' : ''}{l.right.fullExtension === false ? ' no-full-ext' : ''}
                </div>
                {l.notes && <div className="xs">{l.notes}</div>}
              </div>
              <button className="icon-btn sm plain" aria-label="Delete check-in" onClick={async () => { if (await confirmDialog('Delete this check-in?', 'Delete', true)) await db.kneeLogs.delete(l.id); }}>
                <ITrash size={16} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <Empty>No check-ins yet. They're quick and optional — before/after training, after evening rehab, or the next morning.</Empty>
      )}
      <p className="xs muted mt12">PERFORM records symptoms for you and your clinician. It does not diagnose injuries or determine whether an exercise is medically safe.</p>
      {open && <KneeCheckin context="adhoc" onClose={() => setOpen(false)} />}
    </div>
  );
}
