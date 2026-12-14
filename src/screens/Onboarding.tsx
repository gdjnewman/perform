import { useState } from 'react';
import { CONSIDERATION_OPTIONS } from '../db/seed';
import { updateSettings, useSettings } from '../lib/hooks';
import { startBlock } from '../lib/actions';
import { Toggle } from '../components/ui';

export function Onboarding() {
  const settings = useSettings();
  const [name, setName] = useState('');
  const [cons, setCons] = useState<string[]>([]);
  const [block, setBlock] = useState(true);
  if (!settings) return null;
  return (
    <main className="app fade-in" style={{ paddingBottom: 140 }}>
      <div className="center" style={{ marginTop: 40 }}>
        <img src="icons/icon-192.png" width={84} height={84} alt="" style={{ borderRadius: 20 }} />
        <div className="h1" style={{ fontSize: 46, letterSpacing: 4, marginTop: 14 }}>PERFORM</div>
        <div className="muted">Strength · Conditioning · Rehabilitation</div>
      </div>
      <div className="card mt16 col">
        <label className="field">
          <span>Your name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="First name" data-testid="onb-name" />
        </label>
        <div className="upper mt8">Physical considerations (optional)</div>
        <div className="chips wrap">
          {CONSIDERATION_OPTIONS.map((c) => (
            <button key={c} className={`chip ${cons.includes(c) ? 'on' : ''}`} onClick={() => setCons(cons.includes(c) ? cons.filter((x) => x !== c) : [...cons, c])}>
              {c}
            </button>
          ))}
        </div>
        <div className="row between mt8">
          <span>Start 8-week training block this week</span>
          <Toggle on={block} onChange={setBlock} label="Start block" />
        </div>
      </div>
      <div className="card mt12 small muted">
        Your profile, health notes and training history are stored <b>only on this device</b> (IndexedDB). Nothing is uploaded. Make regular backups from Profile → Data.
        <br />
        <br />
        PERFORM is a training log, not medical advice. It cannot tell whether an exercise is safe for your knees — follow your physiotherapist's guidance.
      </div>
      <div className="floatbar"><div className="floatbar-inner"><button
        className="btn primary lg block"
        data-testid="onb-start"
        onClick={async () => {
          if (block) await startBlock();
          await updateSettings({ onboarded: true, profile: { ...settings.profile, name: name.trim(), considerations: cons } });
        }}
      >
        Get started
      </button></div></div>
    </main>
  );
}
