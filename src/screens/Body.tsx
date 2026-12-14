import { useEffect, useMemo, useState } from 'react';
import { db } from '../db/db';
import type { BodyMetric, Photo } from '../db/types';
import { useBody, usePhotos } from '../lib/hooks';
import { uid } from '../lib/calc';
import { dateKey, fmtDate } from '../lib/dates';
import { firstLast, pctChange } from '../lib/stats';
import { LineChart } from '../components/Chart';
import { Field, NumInput, TopBar, confirmDialog, go, toast } from '../components/ui';
import { ITrash, IPlus } from '../components/Icons';

const METRICS: { k: keyof BodyMetric; label: string; unit: string }[] = [
  { k: 'weight', label: 'Body weight', unit: ' kg' },
  { k: 'bodyFat', label: 'Body fat', unit: '%' },
  { k: 'waist', label: 'Waist', unit: ' cm' },
  { k: 'chest', label: 'Chest', unit: ' cm' },
  { k: 'arm', label: 'Arm', unit: ' cm' },
  { k: 'thigh', label: 'Thigh', unit: ' cm' },
];

export function BodyCharts({ from }: { from: string }) {
  const body = useBody();
  const rows = [...body].filter((b) => b.dateKey >= from).sort((a, b) => a.at - b.at);
  return (
    <>
      {METRICS.map((m) => {
        const pts = rows.map((r) => ({ x: r.dateKey, y: (r[m.k] as number | null | undefined) ?? null })).filter((p) => p.y != null);
        if (!pts.length && m.k !== 'weight') return null;
        const fl = firstLast(rows, (r) => r[m.k] as number | null | undefined);
        const pc = fl ? pctChange(fl.first, fl.last) : null;
        return (
          <div key={m.k} className="card mt12">
            <div className="row between mb8">
              <span className="upper">{m.label}</span>
              {fl && (
                <span className="small">
                  {fl.first}{m.unit} → <b>{fl.last}{m.unit}</b>{' '}
                  <span className="muted">({Math.round((fl.last - fl.first) * 10) / 10 > 0 ? '+' : ''}{Math.round((fl.last - fl.first) * 10) / 10}{m.unit}{pc != null ? `, ${pc > 0 ? '+' : ''}${pc}%` : ''})</span>
                </span>
              )}
            </div>
            <LineChart unit={m.unit} series={[{ name: m.label, color: 'var(--accent)', points: pts }]} />
            {!fl && pts.length > 0 && <div className="xs muted">Trends appear after two or more entries.</div>}
          </div>
        );
      })}
    </>
  );
}

async function compress(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.82));
  } catch {
    return file;
  }
}

function PhotoThumb({ p }: { p: Photo }) {
  const url = useMemo(() => URL.createObjectURL(p.blob), [p.blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <div style={{ position: 'relative' }}>
      <img src={url} alt={`Progress photo ${p.dateKey}`} />
      <div className="xs muted">{fmtDate(p.dateKey, { day: 'numeric', month: 'short', year: '2-digit' })}</div>
      <button className="icon-btn sm" style={{ position: 'absolute', top: 4, right: 4 }} aria-label="Delete photo" onClick={async () => { if (await confirmDialog('Delete this photo?', 'Delete', true)) await db.photos.delete(p.id); }}>
        <ITrash size={14} />
      </button>
    </div>
  );
}

export function BodyScreen() {
  const body = useBody();
  const photos = usePhotos();
  const [m, setM] = useState<BodyMetric>({ id: uid(), dateKey: dateKey(), at: Date.now() });
  const save = async () => {
    if (METRICS.every((x) => m[x.k] == null)) return toast('Enter at least one measurement');
    await db.body.put({ ...m, at: Date.now() });
    toast('Measurements saved');
    setM({ id: uid(), dateKey: dateKey(), at: Date.now() });
  };
  return (
    <div className="fade-in">
      <TopBar title="Body composition" onBack={() => go('progress')} />
      <div className="card col">
        <Field label="Date">
          <input type="date" className="input" value={m.dateKey} onChange={(e) => e.target.value && setM({ ...m, dateKey: e.target.value })} />
        </Field>
        <div className="grid2">
          {METRICS.map((x) => (
            <Field key={x.k} label={`${x.label} (${x.unit.trim()})`}>
              <NumInput className="input" value={m[x.k] as number | null | undefined} onChange={(v) => setM({ ...m, [x.k]: v })} />
            </Field>
          ))}
        </div>
        <Field label="Notes"><input className="input" value={m.notes ?? ''} onChange={(e) => setM({ ...m, notes: e.target.value })} /></Field>
        <button className="btn primary lg block" onClick={save} data-testid="body-save">Save</button>
      </div>

      <BodyCharts from="0000-01-01" />

      <div className="h2">
        Progress photos
        <label className="btn sm">
          <IPlus size={16} /> Add
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              await db.photos.add({ id: uid(), dateKey: dateKey(), at: Date.now(), blob: await compress(f) });
              toast('Photo stored on this device only');
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <p className="xs muted" style={{ marginTop: -4 }}>Photos never leave your phone unless you include them in a backup file.</p>
      {photos.length ? (
        <div className="photo-grid">
          {[...photos].sort((a, b) => b.at - a.at).map((p) => <PhotoThumb key={p.id} p={p} />)}
        </div>
      ) : (
        <div className="card small muted center">No photos yet.</div>
      )}

      <div className="h2">Entries</div>
      <div className="card">
        {[...body].sort((a, b) => b.at - a.at).map((b) => (
          <div key={b.id} className="li small">
            <div className="grow">
              <b>{fmtDate(b.dateKey)}</b>
              <div className="xs muted">{METRICS.filter((x) => b[x.k] != null).map((x) => `${x.label} ${b[x.k]}${x.unit}`).join(' · ')}</div>
            </div>
            <button className="icon-btn sm plain" aria-label="Delete entry" onClick={async () => { if (await confirmDialog('Delete this entry?', 'Delete', true)) await db.body.delete(b.id); }}>
              <ITrash size={16} />
            </button>
          </div>
        ))}
        {!body.length && <div className="small muted">No measurements yet.</div>}
      </div>
    </div>
  );
}
