import { useEffect, useRef, useState } from 'react';
import { db } from '../db/db';
import type { AmrapSession } from '../db/types';
import { useAmraps, useExercises } from '../lib/hooks';
import * as A from '../lib/amrap';
import { fmtClock, fmtDate } from '../lib/dates';
import { alertDone, alertTick, beep, buzz, keepAwake, primeAudio } from '../lib/alerts';
import { Field, NumInput, Scale, Sheet, TopBar, confirmDialog, go, toast, useNow, celebrate } from '../components/ui';
import { IPause, IPlay, IUndo, ISwap, ITrophy } from '../components/Icons';

function useAmrapDoc(id: string) {
  const [s, setS] = useState<AmrapSession | null | undefined>(undefined);
  const ref = useRef<AmrapSession | null>(null);
  useEffect(() => {
    void db.amraps.get(id).then((x) => {
      ref.current = x ?? null;
      setS(x ?? null);
    });
  }, [id]);
  const update = (p: Partial<AmrapSession> | ((s: AmrapSession) => Partial<AmrapSession>)) => {
    if (!ref.current) return;
    const patch = typeof p === 'function' ? p(ref.current) : p;
    const next = { ...ref.current, ...patch, updatedAt: Date.now() };
    ref.current = next;
    setS(next);
    void db.amraps.put(next);
  };
  return [s, update, ref] as const;
}

export function AmrapScreen({ id }: { id: string }) {
  const [s, update, ref] = useAmrapDoc(id);
  const all = useAmraps();
  const exercises = useExercises();
  const now = useNow(200, s?.status === 'running');
  const tickAlert = useRef<string>('');
  const [swapIdx, setSwapIdx] = useState<number | null>(null);

  const running = s?.status === 'running';
  const remaining = s ? A.amrapRemaining(s, now) : 0;

  useEffect(() => {
    void keepAwake(!!running);
  }, [running]);
  useEffect(() => () => void keepAwake(false), []);

  // Time-up: freeze at full duration.
  useEffect(() => {
    if (s?.status === 'running' && remaining <= 0) {
      update((x) => ({ status: 'finished', accumulatedMs: x.durationSec * 1000, runningSince: null, endedAt: Date.now() }));
      alertDone();
      setTimeout(() => beep([0, 0.3, 0.6, 0.9], 990), 50);
    }
    // countdown beeps for the final 3 seconds
    if (s?.status === 'running' && remaining > 0 && remaining <= 3000) {
      const k = `end${Math.ceil(remaining / 1000)}`;
      if (tickAlert.current !== k) {
        tickAlert.current = k;
        alertTick();
      }
    }
  });

  // Timed-item countdown alert.
  const item = s ? s.items[s.events.length % s.items.length] : undefined;
  const itemMs = s ? A.itemElapsed(s, now) : 0;
  useEffect(() => {
    if (!s || !running || !item || item.unit !== 'sec') return;
    const k = `item${s.events.length}`;
    if (itemMs >= item.target * 1000 && tickAlert.current !== k) {
      tickAlert.current = k;
      beep([0, 0.2], 990);
      buzz(300);
    }
  }, [itemMs, running, item, s]);

  if (s === undefined) return null;
  if (s === null) return <div className="card">AMRAP not found.</div>;

  const n = s.items.length;
  const prog = A.amrapProgress(s.events.length, n);
  const next = s.items[(s.events.length + 1) % n];
  const comparable = all.filter((a) => a.signature === s.signature && a.status === 'completed' && a.id !== s.id);
  const best = comparable.reduce<AmrapSession | null>((b, a) => (!b || A.amrapScore(a.rounds, a.partial, n) > A.amrapScore(b.rounds, b.partial, n) ? a : b), null);
  const prev = [...comparable].sort((a, b) => b.startedAt - a.startedAt)[0];

  // ---------- ready ----------
  if (s.status === 'ready') {
    return (
      <div className="fade-in">
        <TopBar title={s.name} onBack={() => go('home')} />
        <div className="card hero">
          <div className="upper">{s.durationSec / 60}-minute AMRAP</div>
          <p className="small muted" style={{ marginBottom: 0 }}>
            As many <b>quality</b> rounds as possible. Technique first — never trade form for speed.
          </p>
        </div>
        <div className="h2">Circuit</div>
        <div className="card">
          {s.items.map((it, i) => (
            <div key={i} className="li">
              <span className="num accent" style={{ fontSize: 22, width: 22 }}>{i + 1}</span>
              <div className="grow">
                <div style={{ fontWeight: 650 }}>{it.name}</div>
                <div className="xs muted">{A.fmtTarget(it)}</div>
                <input
                  className="input mt8"
                  style={{ minHeight: 38, fontSize: 14 }}
                  placeholder="Resistance (e.g. 12 kg DBs, level 6)"
                  value={it.resistance ?? ''}
                  onChange={(e) => update((x) => ({ items: x.items.map((y, j) => (j === i ? { ...y, resistance: e.target.value } : y)) }))}
                />
              </div>
              <button className="icon-btn sm" aria-label={`Substitute ${it.name}`} onClick={() => setSwapIdx(i)}>
                <ISwap size={16} />
              </button>
            </div>
          ))}
        </div>
        {(best || prev) && (
          <div className="card mt12 small">
            {best && (
              <div>
                <ITrophy size={14} /> Best: <b>{A.fmtScore(best.rounds, best.partial)} rounds</b> ({fmtDate(best.dateKey)})
              </div>
            )}
            {prev && <div className="muted">Last: {A.fmtScore(prev.rounds, prev.partial)} rounds ({fmtDate(prev.dateKey)})</div>}
          </div>
        )}
        <div className="floatbar">
          <div className="floatbar-inner">
            <button
              className="btn primary lg block"
              data-testid="amrap-start"
              onClick={() => {
                primeAudio();
                update((x) => A.start(x));
              }}
            >
              <IPlay /> Start {s.durationSec / 60}:00
            </button>
          </div>
        </div>
        {swapIdx != null && (
          <Sheet title="Substitute" onClose={() => setSwapIdx(null)}>
            <p className="xs muted">Low-impact options only. Substituting makes this session non-comparable with the standard circuit.</p>
            <div className="list">
              {exercises
                .filter((e) => e.uses.includes('conditioning') && !e.archived)
                .map((e) => (
                  <button
                    key={e.id}
                    className="li"
                    style={{ background: 'none', border: 'none', borderBottom: '1px solid var(--line)', textAlign: 'left' }}
                    onClick={() => {
                      update((x) => {
                        const items = x.items.map((y, j) => (j === swapIdx ? { ...y, exerciseId: e.id, name: e.name, unit: e.loadType === 'timed' || e.loadType === 'cardio' ? ('sec' as const) : y.unit === 'sec' ? ('reps' as const) : y.unit, target: e.loadType === 'timed' || e.loadType === 'cardio' ? 30 : y.unit === 'sec' ? 10 : y.target } : y));
                        return { items, signature: A.amrapSignature(items, x.durationSec) };
                      });
                      setSwapIdx(null);
                    }}
                  >
                    <div className="grow">{e.name}</div>
                  </button>
                ))}
            </div>
          </Sheet>
        )}
      </div>
    );
  }

  // ---------- finished: record results ----------
  if (s.status === 'finished' || s.status === 'completed') {
    const score = A.amrapScore(s.rounds, s.partial, n);
    const isPB = best ? score > A.amrapScore(best.rounds, best.partial, n) : false;
    return (
      <div className="fade-in">
        <TopBar title={`${s.name} result`} onBack={() => go('home')} />
        <div className="card hero center">
          <div className="upper">Rounds completed</div>
          <div className="amrap-clock" data-testid="amrap-score">{A.fmtScore(s.rounds, s.partial)}</div>
          <div className="small muted">{s.partial ? `${s.rounds} full rounds + ${s.partial} of ${n} exercises` : `${s.rounds} full rounds`}</div>
          {isPB && <div className="tag acc mt8">New AMRAP best</div>}
          {prev && <div className="small muted mt8">Last comparable: {A.fmtScore(prev.rounds, prev.partial)} · Best: {best ? A.fmtScore(best.rounds, best.partial) : '–'}</div>}
          {!comparable.length && <div className="small muted mt8">First session of this exact circuit.</div>}
        </div>
        <div className="card mt12 col">
          <div className="grid2">
            <Field label="Full rounds">
              <NumInput className="input" integer value={s.rounds} onChange={(v) => update({ rounds: Math.max(0, v ?? 0) })} />
            </Field>
            <Field label={`Partial (0–${n - 1})`}>
              <NumInput className="input" integer value={s.partial} onChange={(v) => update({ partial: Math.max(0, Math.min(n - 1, v ?? 0)) })} />
            </Field>
            <Field label="Avg heart rate">
              <NumInput className="input" integer value={s.avgHr} onChange={(v) => update({ avgHr: v })} placeholder="bpm" />
            </Field>
            <Field label="Max heart rate">
              <NumInput className="input" integer value={s.maxHr} onChange={(v) => update({ maxHr: v })} placeholder="bpm" />
            </Field>
          </div>
          <div className="upper">Perceived exertion (1–10)</div>
          <Scale min={1} max={10} value={s.rpe} onChange={(v) => update({ rpe: v })} label="RPE" />
          {s.items.map((it, i) => (
            <Field key={i} label={`${it.name} resistance`}>
              <input className="input" value={it.resistance ?? ''} onChange={(e) => update((x) => ({ items: x.items.map((y, j) => (j === i ? { ...y, resistance: e.target.value } : y)) }))} />
            </Field>
          ))}
          <Field label="Notes">
            <textarea className="input" value={s.notes ?? ''} onChange={(e) => update({ notes: e.target.value })} />
          </Field>
        </div>
        <div className="floatbar">
          <div className="floatbar-inner">
            <button
              className="btn primary lg block"
              data-testid="amrap-save"
              onClick={() => {
                update({ status: 'completed' });
                if (isPB) celebrate();
                toast(isPB ? 'New AMRAP best saved!' : 'AMRAP saved', isPB ? 'pb' : 'info');
                go('home');
              }}
            >
              {s.status === 'completed' ? 'Save changes' : 'Save result'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- running / paused ----------
  const totalPct = (A.amrapElapsed(s, now) / (s.durationSec * 1000)) * 100;
  const timedItem = item?.unit === 'sec';
  const itemLeft = timedItem ? item!.target * 1000 - itemMs : 0;
  return (
    <div className="fade-in">
      <TopBar
        title={s.name}
        onBack={() => go('home')}
        right={
          <button
            className="btn sm danger"
            onClick={async () => {
              if (await confirmDialog('End the AMRAP now and record your result?', 'End')) update((x) => ({ ...A.pause(x), status: 'finished', endedAt: Date.now() }));
            }}
          >
            End
          </button>
        }
      />
      <div className="amrap-clock" data-testid="amrap-clock" style={{ color: remaining < 60000 ? 'var(--warn)' : undefined }}>
        {fmtClock(remaining)}
      </div>
      <div className="bar mt8">
        <i style={{ width: `${totalPct}%` }} />
      </div>
      <div className="row between mt12">
        <div>
          <div className="upper">Rounds</div>
          <div className="num" style={{ fontSize: 40, lineHeight: 1 }} data-testid="amrap-rounds">
            {prog.rounds}
            <span className="muted" style={{ fontSize: 22 }}> + {prog.partial}/{n}</span>
          </div>
        </div>
        <div className="row gap6">
          <button className="icon-btn" aria-label="Undo last" disabled={!s.events.length} onClick={() => update((x) => A.undo(x))}>
            <IUndo />
          </button>
          <button className="icon-btn" aria-label={running ? 'Pause' : 'Resume'} data-testid="amrap-pause" onClick={() => update((x) => (running ? A.pause(x) : A.start(x)))}>
            {running ? <IPause /> : <IPlay />}
          </button>
        </div>
      </div>

      <div className="amrap-now mt12">
        <div className="upper">Now · {prog.current + 1} of {n}</div>
        <div className="name mt8" data-testid="amrap-current">{item?.name}</div>
        <div className="target">{item && A.fmtTarget(item)}</div>
        {item?.resistance && <div className="small muted">{item.resistance}</div>}
        <div className="num mt8" style={{ fontSize: 30, color: timedItem && itemLeft <= 0 ? 'var(--accent-text)' : undefined }}>
          {timedItem ? (itemLeft > 0 ? fmtClock(itemLeft) : 'Done ✓') : fmtClock(itemMs)}
        </div>
        <div className="xs muted">{timedItem ? 'exercise countdown' : 'time on this exercise'}</div>
      </div>
      <div className="card tight mt8 row between">
        <span className="small muted">Next</span>
        <span style={{ fontWeight: 650 }}>{next.name} · {A.fmtTarget(next)}</span>
      </div>
      {!running && <div className="card warnc mt8 center small">Paused — tap ▶ to resume</div>}

      <div className="floatbar">
        <div className="floatbar-inner">
          <button className="bigtap" disabled={!running} style={{ opacity: running ? 1 : 0.4 }} data-testid="amrap-done" onClick={() => {
            if (!ref.current) return;
            buzz(40);
            update((x) => A.complete(x));
          }}>
            Done ✓
          </button>
        </div>
      </div>
    </div>
  );
}
