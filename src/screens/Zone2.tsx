import { useEffect, useState } from 'react';
import { db } from '../db/db';
import type { CardioSession } from '../db/types';
import { useCardio, useSettings } from '../lib/hooks';
import { uid } from '../lib/calc';
import { dateKey, fmtClock, fmtDate, weekStart } from '../lib/dates';
import { weeklyCardio } from '../lib/stats';
import { addDays } from '../lib/dates';
import { BarChart } from '../components/Chart';
import { Field, NumInput, Scale, TopBar, confirmDialog, go, toast, useNow } from '../components/ui';
import { IPause, IPlay, ITrash } from '../components/Icons';

const ACTIVITIES = ['Stationary bike', 'Air bike', 'Seated SkiErg', 'Arm ergometer', 'Walking', 'Swimming', 'Rowing', 'Elliptical', 'Other'];
const TIMER_KEY = 'perform.zone2.timer';

export function Zone2({ id }: { id?: string }) {
  const settings = useSettings()!;
  const cardio = useCardio();
  const existing = id ? cardio.find((c) => c.id === id) : undefined;
  const [c, setC] = useState<CardioSession>(() => ({
    id: uid(),
    activity: 'Stationary bike',
    dateKey: dateKey(),
    startedAt: Date.now(),
    durationMin: settings.zone2TargetMin,
    updatedAt: Date.now(),
  }));
  useEffect(() => {
    if (existing) setC(existing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id]);
  // Optional live timer (timestamp-based, survives reloads).
  const [timer, setTimer] = useState<{ since: number | null; acc: number }>(() => JSON.parse(localStorage.getItem(TIMER_KEY) ?? 'null') ?? { since: null, acc: 0 });
  useEffect(() => localStorage.setItem(TIMER_KEY, JSON.stringify(timer)), [timer]);
  const now = useNow(1000, timer.since != null);
  const elapsed = timer.acc + (timer.since != null ? now - timer.since : 0);

  const u = (p: Partial<CardioSession>) => setC({ ...c, ...p });
  const save = async () => {
    await db.cardio.put({ ...c, updatedAt: Date.now() });
    localStorage.removeItem(TIMER_KEY);
    setTimer({ since: null, acc: 0 });
    toast('Cardio saved');
    go(id ? 'history' : 'training');
  };
  const weeks = weeklyCardio(cardio, [], addDays(weekStart(), -7 * 7));
  const hrSet = settings.hrZone2Min != null && settings.hrZone2Max != null;

  return (
    <div className="fade-in">
      <TopBar title={existing ? 'Edit cardio' : 'Zone 2 cardio'} onBack={() => go(id ? 'history' : 'training')} />
      {!existing && (
        <div className="card hero">
          <div className="upper">Session timer (optional)</div>
          <div className="amrap-clock" style={{ fontSize: 64 }}>{fmtClock(elapsed)}</div>
          <div className="row gap6">
            <button className="btn primary grow" onClick={() => setTimer(timer.since != null ? { since: null, acc: elapsed } : { ...timer, since: Date.now() })}>
              {timer.since != null ? <><IPause size={18} /> Pause</> : <><IPlay size={18} /> {elapsed ? 'Resume' : 'Start'}</>}
            </button>
            {elapsed > 0 && (
              <button className="btn" onClick={() => { u({ durationMin: Math.round(elapsed / 60000) }); setTimer({ since: null, acc: elapsed }); }}>
                Use {Math.round(elapsed / 60000)} min
              </button>
            )}
          </div>
          <div className="xs muted mt8">
            Target {settings.zone2TargetMin} min{hrSet ? ` · your HR range ${settings.hrZone2Min}–${settings.hrZone2Max} bpm` : ' · set your own heart-rate range in Profile'}
          </div>
        </div>
      )}
      <div className="card mt12 col">
        <Field label="Activity">
          <select className="input" value={c.activity} onChange={(e) => u({ activity: e.target.value })}>
            {ACTIVITIES.map((a) => <option key={a}>{a}</option>)}
          </select>
        </Field>
        <div className="grid2">
          <Field label="Date">
            <input type="date" className="input" value={c.dateKey} onChange={(e) => e.target.value && u({ dateKey: e.target.value })} />
          </Field>
          <Field label="Duration (min)">
            <NumInput className="input" integer value={c.durationMin} onChange={(v) => u({ durationMin: v ?? 0 })} />
          </Field>
          <Field label="Avg HR (bpm)">
            <NumInput className="input" integer value={c.avgHr} onChange={(v) => u({ avgHr: v })} />
          </Field>
          <Field label="Max HR (bpm)">
            <NumInput className="input" integer value={c.maxHr} onChange={(v) => u({ maxHr: v })} />
          </Field>
          <Field label="Distance (km)">
            <NumInput className="input" value={c.distanceKm} onChange={(v) => u({ distanceKm: v })} />
          </Field>
          <Field label="Avg power (W)">
            <NumInput className="input" integer value={c.avgPower} onChange={(v) => u({ avgPower: v })} />
          </Field>
        </div>
        {hrSet && c.avgHr != null && (
          <div className="xs muted">
            Avg HR {c.avgHr < settings.hrZone2Min! ? 'below' : c.avgHr > settings.hrZone2Max! ? 'above' : 'within'} your chosen range.
          </div>
        )}
        <div className="upper">Perceived exertion (1–10)</div>
        <Scale min={1} max={10} value={c.rpe} onChange={(v) => u({ rpe: v })} label="RPE" />
        <div className="upper">Knee discomfort (0–10)</div>
        <Scale value={c.kneeDiscomfort} onChange={(v) => u({ kneeDiscomfort: v })} label="Knee discomfort" />
        <Field label="Notes">
          <textarea className="input" value={c.notes ?? ''} onChange={(e) => u({ notes: e.target.value })} />
        </Field>
        <button className="btn primary lg block" onClick={save} data-testid="cardio-save">Save</button>
        {existing && (
          <button className="btn danger block" onClick={async () => { if (await confirmDialog('Delete this cardio session?', 'Delete', true)) { await db.cardio.delete(existing.id); go('history'); } }}>
            <ITrash size={18} /> Delete
          </button>
        )}
      </div>
      {!existing && (
        <>
          <div className="h2">Weekly Zone 2 minutes</div>
          <div className="card">
            <BarChart data={weeks.map((w) => ({ x: w.week, y: w.zone2 }))} unit=" min" target={settings.zone2WeeklyTargetMin} />
            <div className="xs muted">Recent: {cardio.slice(-3).reverse().map((x) => `${fmtDate(x.dateKey)} ${x.durationMin}m`).join(' · ') || 'none yet'}</div>
          </div>
        </>
      )}
    </div>
  );
}
