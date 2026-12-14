import { useEffect, useState } from 'react';
import { db } from '../db/db';
import { CONSIDERATION_OPTIONS, DEFAULT_GOALS } from '../db/seed';
import type { Profile as P } from '../db/types';
import { updateSettings, useSettings, useRoutines, useTemplates } from '../lib/hooks';
import { buildIcs, csvExports, download, exportBackup, restoreBackup } from '../lib/backup';
import { dateKey } from '../lib/dates';
import { Field, NumInput, Seg, Toggle, confirmDialog, go, toast } from '../components/ui';
import { IChevron, IKnee, IScale, ITrophy } from '../components/Icons';

export function Profile() {
  const settings = useSettings();
  const templates = useTemplates();
  const routines = useRoutines();
  const [p, setP] = useState<P | null>(null);
  const [newGoal, setNewGoal] = useState('');
  const [newCon, setNewCon] = useState('');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string>('');
  const [photosInBackup, setPhotosInBackup] = useState(true);
  useEffect(() => {
    if (settings && !p) setP(settings.profile);
  }, [settings, p]);
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
    void navigator.storage?.estimate?.().then((e) => setUsage(e.usage != null ? `${(e.usage / 1048576).toFixed(1)} MB used` : ''));
  }, []);
  if (!settings || !p) return null;

  const saveProfile = async (np: P) => {
    setP(np);
    await updateSettings({ profile: np });
  };

  const age = p.dob ? Math.floor((Date.now() - new Date(p.dob).getTime()) / (365.25 * 864e5)) : null;

  return (
    <div className="fade-in">
      <h1 className="h1">Profile</h1>
      <div className="card mt12 col">
        <Field label="Name"><input className="input" value={p.name} onChange={(e) => saveProfile({ ...p, name: e.target.value })} data-testid="profile-name" /></Field>
        <div className="grid2">
          <Field label="Date of birth"><input type="date" className="input" value={p.dob ?? ''} onChange={(e) => saveProfile({ ...p, dob: e.target.value || undefined })} /></Field>
          <Field label="Height (cm)"><NumInput className="input" value={p.heightCm} onChange={(v) => saveProfile({ ...p, heightCm: v })} /></Field>
        </div>
      </div>
      <div className="card">
        <div className="li click" onClick={() => go('body')}><IScale /><div className="grow">Body measurements & photos</div><IChevron /></div>
        <div className="li click" onClick={() => go('knee')}><IKnee /><div className="grow">Knee health</div><IChevron /></div>
        <div className="li click" onClick={() => go('achievements')}><ITrophy /><div className="grow">Achievements</div><IChevron /></div>
      </div>

      <div className="h2">Goals</div>
      <div className="card">
        <div className="chips wrap">
          {[...new Set([...DEFAULT_GOALS, ...p.goals])].map((g) => (
            <button key={g} className={`chip ${p.goals.includes(g) ? 'on' : ''}`} onClick={() => saveProfile({ ...p, goals: p.goals.includes(g) ? p.goals.filter((x) => x !== g) : [...p.goals, g] })}>{g}</button>
          ))}
        </div>
        <div className="row mt12">
          <input className="input grow" placeholder="Add a goal" value={newGoal} onChange={(e) => setNewGoal(e.target.value)} />
          <button className="btn" onClick={() => { if (newGoal.trim()) { void saveProfile({ ...p, goals: [...p.goals, newGoal.trim()] }); setNewGoal(''); } }}>Add</button>
        </div>
      </div>

      <div className="h2">Physical considerations</div>
      <div className="card">
        <div className="chips wrap">
          {[...new Set([...CONSIDERATION_OPTIONS, ...p.considerations])].map((g) => (
            <button key={g} className={`chip ${p.considerations.includes(g) ? 'on' : ''}`} onClick={() => saveProfile({ ...p, considerations: p.considerations.includes(g) ? p.considerations.filter((x) => x !== g) : [...p.considerations, g] })}>{g}</button>
          ))}
        </div>
        <div className="row mt12">
          <input className="input grow" placeholder="Add a consideration" value={newCon} onChange={(e) => setNewCon(e.target.value)} />
          <button className="btn" onClick={() => { if (newCon.trim()) { void saveProfile({ ...p, considerations: [...p.considerations, newCon.trim()] }); setNewCon(''); } }}>Add</button>
        </div>
        <Field label="Physiotherapist guidance">
          <textarea className="input mt8" value={p.physioNotes ?? ''} onChange={(e) => saveProfile({ ...p, physioNotes: e.target.value })} placeholder="Approved exercises, range limits, load guidance…" />
        </Field>
        <Field label="Notes">
          <textarea className="input mt8" value={p.notes ?? ''} onChange={(e) => saveProfile({ ...p, notes: e.target.value })} />
        </Field>
        <p className="xs muted">Stored only on this device. Not used to decide what is medically safe.</p>
      </div>

      <div className="h2">Heart rate & cardio</div>
      <div className="card col">
        <div className="grid2">
          <Field label="Zone 2 HR min"><NumInput className="input" integer value={settings.hrZone2Min} onChange={(v) => updateSettings({ hrZone2Min: v })} /></Field>
          <Field label="Zone 2 HR max"><NumInput className="input" integer value={settings.hrZone2Max} onChange={(v) => updateSettings({ hrZone2Max: v })} /></Field>
          <Field label="Session target (min)"><NumInput className="input" integer value={settings.zone2TargetMin} onChange={(v) => updateSettings({ zone2TargetMin: v ?? 30 })} /></Field>
          <Field label="Weekly target (min)"><NumInput className="input" integer value={settings.zone2WeeklyTargetMin} onChange={(v) => updateSettings({ zone2WeeklyTargetMin: v ?? 60 })} /></Field>
        </div>
        {age != null && (
          <button className="btn sm" onClick={() => updateSettings({ hrZone2Min: 180 - age - 10, hrZone2Max: 180 - age })}>
            Fill rough estimate ({180 - age - 10}–{180 - age} bpm, “180 − age” formula)
          </button>
        )}
        <p className="xs muted" style={{ margin: 0 }}>Formula-based zones are generic estimates and may not suit you (medication, fitness and individual variation all matter). A lab test or clinician advice is more reliable.</p>
      </div>

      <div className="h2">Settings</div>
      <div className="card col">
        <div className="row between"><span>Theme</span>
          <div style={{ width: 170 }}><Seg value={settings.theme} onChange={(t) => updateSettings({ theme: t })} options={[{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }]} /></div>
        </div>
        <div className="row between"><span>Timer sounds</span><Toggle on={settings.sound} onChange={(v) => updateSettings({ sound: v })} label="Sounds" /></div>
        <div className="row between"><span>Vibration (Android)</span><Toggle on={settings.vibration} onChange={(v) => updateSettings({ vibration: v })} label="Vibration" /></div>
        <div className="row between"><span>Evening mobility reminder (in-app)</span><Toggle on={settings.remindersOn} onChange={(v) => updateSettings({ remindersOn: v })} label="Reminders" /></div>
        <Field label="Reminder time"><input type="time" className="input" value={settings.eveningReminderTime} onChange={(e) => updateSettings({ eveningReminderTime: e.target.value })} /></Field>
        <button
          className="btn"
          onClick={() => {
            const ev: { title: string; weekday: number; time: string; minutes: number }[] = [];
            for (let d = 0; d < 7; d++) {
              const s = settings.schedule[d];
              if (!s) continue;
              const t = templates.find((x) => x.id === s.day);
              if (t) ev.push({ title: `PERFORM · ${t.name} + AMRAP`, weekday: d, time: '07:00', minutes: 60 });
              const r = routines.find((x) => x.id === s.evening);
              if (r) ev.push({ title: `PERFORM · ${r.name}`, weekday: d, time: settings.eveningReminderTime, minutes: 20 });
            }
            download('perform-reminders.ics', buildIcs(ev), 'text/calendar');
            toast('Open the file to add reminders to your calendar');
          }}
        >
          Add reminders to phone calendar (.ics)
        </button>
        <p className="xs muted" style={{ margin: 0 }}>
          Web apps can't reliably schedule notifications while closed. Calendar reminders are delivered by your phone. Timers alert with sound/vibration while PERFORM is open; if the screen locks, timers stay accurate and catch up when you return.
        </p>
      </div>

      <div className="h2">Data</div>
      <div className="card col">
        <div className="small">
          Storage: {persisted ? <span className="accent">persistent ✓</span> : <span className="warn">best-effort</span>} {usage && `· ${usage}`}
        </div>
        {!persisted && <p className="xs muted" style={{ margin: 0 }}>Installing PERFORM to the home screen makes the browser far less likely to clear data. Keep regular backups.</p>}
        <div className="row between"><span className="small">Include photos in backup</span><Toggle on={photosInBackup} onChange={setPhotosInBackup} label="Include photos" /></div>
        <button className="btn primary" data-testid="backup" onClick={async () => { const b = await exportBackup(photosInBackup); download(`perform-backup-${dateKey()}.json`, JSON.stringify(b)); toast('Backup downloaded'); }}>
          Download backup (JSON)
        </button>
        <label className="btn">
          Restore from backup
          <input
            type="file"
            accept="application/json,.json"
            hidden
            data-testid="restore"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (!(await confirmDialog('Restoring replaces ALL data on this device with the backup. Continue?', 'Restore', true))) return;
              try {
                const res = await restoreBackup(JSON.parse(await f.text()));
                toast(`Restored ${res.counts.workouts ?? 0} workouts`);
                setP(null);
              } catch (err) {
                toast(`Restore failed: ${(err as Error).message}`, 'info', 5000);
              }
            }}
          />
        </label>
        <button className="btn" onClick={async () => { const files = await csvExports(); for (const [n, c] of Object.entries(files)) download(n, c, 'text/csv'); toast('CSV files downloaded'); }}>
          Export CSV spreadsheets
        </button>
      </div>

      <div className="h2">About</div>
      <div className="card small muted">
        PERFORM v{__APP_VERSION__}. Local-first: all data lives in this browser's IndexedDB on this device — no account, no server.
        <br /><br />
        PERFORM is a training log and decision aid. It does not diagnose injuries or determine whether any exercise is medically safe for you. Stop movements that cause locking, giving way, significant swelling or worsening pain, and seek professional assessment.
      </div>
      <button
        className="btn danger block mt16"
        onClick={async () => {
          if (!(await confirmDialog('Erase ALL PERFORM data on this device? Download a backup first. This cannot be undone.', 'Erase everything', true))) return;
          await db.delete();
          location.reload();
        }}
      >
        Erase all data
      </button>
    </div>
  );
}
