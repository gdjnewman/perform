import { useEffect, useState, type ReactNode } from 'react';
import { IBack, ICheck, IX } from './Icons';

// ---------------- router (hash based – works on any static host) ----------------
export function useRoute(): string[] {
  const get = () => (location.hash.replace(/^#\/?/, '') || 'home').split('/').filter(Boolean);
  const [r, setR] = useState(get);
  useEffect(() => {
    const f = () => {
      setR(get());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return r;
}
export const go = (path: string) => {
  location.hash = `#/${path}`;
};
export const back = (fallback = 'home') => {
  if (history.length > 1 && document.referrer !== '' ? true : history.length > 1) history.back();
  else go(fallback);
};

// ---------------- toast / celebration bus ----------------
type Toast = { id: number; text: string; kind?: 'pb' | 'info' };
let toasts: Toast[] = [];
const subs = new Set<(t: Toast[]) => void>();
let confettiOn = 0;
const cSubs = new Set<(n: number) => void>();
export function toast(text: string, kind: Toast['kind'] = 'info', ms = 2600) {
  const t = { id: Date.now() + Math.random(), text, kind };
  toasts = [...toasts, t];
  subs.forEach((f) => f(toasts));
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    subs.forEach((f) => f(toasts));
  }, ms);
}
export function celebrate() {
  confettiOn = Date.now();
  cSubs.forEach((f) => f(confettiOn));
}
export function Toasts() {
  const [t, setT] = useState<Toast[]>(toasts);
  const [c, setC] = useState(0);
  useEffect(() => {
    subs.add(setT);
    cSubs.add(setC);
    return () => {
      subs.delete(setT);
      cSubs.delete(setC);
    };
  }, []);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!c) return;
    setShow(true);
    const x = setTimeout(() => setShow(false), 1800);
    return () => clearTimeout(x);
  }, [c]);
  return (
    <>
      <div className="toasts" role="status" aria-live="polite">
        {t.map((x) => (
          <div key={x.id} className={`toast ${x.kind ?? ''}`}>
            {x.text}
          </div>
        ))}
      </div>
      {show && (
        <div className="confetti" key={c}>
          {Array.from({ length: 36 }, (_, i) => (
            <i
              key={i}
              style={{
                left: `${(i * 37) % 100}%`,
                background: i % 3 ? 'var(--accent)' : i % 2 ? '#fff' : '#7a7a7a',
                animationDelay: `${(i % 9) * 0.06}s`,
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}

// ---------------- confirm dialog ----------------
type Ask = { text: string; ok: string; danger?: boolean; resolve: (v: boolean) => void } | null;
let askSet: ((a: Ask) => void) | null = null;
export function confirmDialog(text: string, ok = 'Confirm', danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    if (!askSet) return resolve(window.confirm(text));
    askSet({ text, ok, danger, resolve });
  });
}
export function ConfirmHost() {
  const [a, setA] = useState<Ask>(null);
  useEffect(() => {
    askSet = setA;
    return () => {
      askSet = null;
    };
  }, []);
  if (!a) return null;
  const done = (v: boolean) => {
    a.resolve(v);
    setA(null);
  };
  return (
    <Sheet onClose={() => done(false)}>
      <p style={{ fontSize: 17, fontWeight: 600, marginTop: 4 }}>{a.text}</p>
      <div className="grid2 mt16">
        <button className="btn" onClick={() => done(false)}>
          Cancel
        </button>
        <button className={`btn ${a.danger ? 'danger' : 'primary'}`} onClick={() => done(true)} data-testid="confirm-ok">
          {a.ok}
        </button>
      </div>
    </Sheet>
  );
}

// ---------------- primitives ----------------
export function Sheet({ title, onClose, children }: { title?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" />
        {title && (
          <div className="row between">
            <h2 className="sheet-title">{title}</h2>
            <button className="icon-btn sm plain" onClick={onClose} aria-label="Close">
              <IX />
            </button>
          </div>
        )}
        {children}
      </div>
    </>
  );
}

export function TopBar({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="topbar">
      {onBack && (
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <IBack />
        </button>
      )}
      <div className="title">{title}</div>
      {right}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`toggle ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />;
}

export function Check({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={label} className={`check ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      {on && <ICheck size={24} strokeWidth={3} />}
    </button>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={o.id === value} className={o.id === value ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Scale({ value, onChange, max = 10, min = 0, label }: { value: number | null | undefined; onChange: (v: number | null) => void; max?: number; min?: number; label?: string }) {
  const n = max - min + 1;
  return (
    <div className={`scale ${n === 5 ? 'five' : ''}`} role="radiogroup" aria-label={label} style={n !== 11 && n !== 5 ? { gridTemplateColumns: `repeat(${n}, 1fr)` } : undefined}>
      {Array.from({ length: n }, (_, i) => i + min).map((v) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(value === v ? null : v)}>
          {v}
        </button>
      ))}
    </div>
  );
}

/** Numeric text field: keeps a local string so decimals like "22." type naturally. */
export function NumInput({ value, onChange, placeholder, className, step, ariaLabel, integer }: { value: number | null | undefined; onChange: (v: number | null) => void; placeholder?: string; className?: string; step?: number; ariaLabel?: string; integer?: boolean }) {
  const [s, setS] = useState(value == null ? '' : String(value));
  useEffect(() => {
    const parsed = s === '' ? null : Number(s.replace(',', '.'));
    if (parsed !== value) setS(value == null ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  void step;
  return (
    <input
      className={className}
      inputMode={integer ? 'numeric' : 'decimal'}
      enterKeyHint="done"
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={s}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const v = e.target.value.replace(/[^0-9.,-]/g, '');
        setS(v);
        if (v === '' || v === '-') return onChange(null);
        const n = Number(v.replace(',', '.'));
        if (!Number.isNaN(n)) onChange(n);
      }}
    />
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Bar({ pct }: { pct: number }) {
  return (
    <div className="bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export function Ring({ pct, size = 64, stroke = 7, children }: { pct: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} className="ring">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--card2)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--accent)" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, pct / 100)))} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{children}</div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card center muted small">{children}</div>;
}

/** Re-render on an interval (for timers). Timers always compute from timestamps. */
export function useNow(ms = 250, active = true) {
  const [n, setN] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setN(Date.now()), ms);
    const vis = () => setN(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [ms, active]);
  return n;
}
