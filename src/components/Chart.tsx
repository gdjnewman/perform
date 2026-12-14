import { useMemo, useRef, useState } from 'react';
import { fmtDate } from '../lib/dates';

export interface Series {
  name: string;
  color: string;
  points: { x: string; y: number | null }[];
  dashed?: boolean;
}

const W = 340;
const H = 170;
const PAD = { l: 34, r: 10, t: 10, b: 22 };

function niceTicks(min: number, max: number, n = 4) {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const step0 = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) ?? mag * 10;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
const fmtV = (v: number) => (Math.abs(v) >= 10000 ? `${Math.round(v / 1000)}k` : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v * 10) / 10}`);

/** Line chart with crosshair + tooltip. One y-axis only. */
export function LineChart({ series, unit = '', yMin, yMax, height = H, table = true, zeroIsEmpty = false }: { series: Series[]; unit?: string; yMin?: number; yMax?: number; height?: number; table?: boolean; zeroIsEmpty?: boolean }) {
  const xs = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort(), [series]);
  const ys = series.flatMap((s) => s.points.map((p) => p.y)).filter((y): y is number => y != null);
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  if (!ys.length || (zeroIsEmpty && ys.every((y) => y === 0))) return <div className="muted small center" style={{ padding: 20 }}>No data in this period yet.</div>;
  const lo0 = yMin ?? Math.min(...ys);
  const ticks = niceTicks(lo0 >= 0 && Math.max(...ys) === lo0 ? 0 : lo0, yMax ?? Math.max(...ys, lo0 >= 0 && Math.max(...ys) === lo0 ? lo0 + 1 : -Infinity));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const iw = W - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const xAt = (i: number) => PAD.l + (xs.length === 1 ? iw / 2 : (i / (xs.length - 1)) * iw);
  const yAt = (v: number) => PAD.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const onMove = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const x = ((clientX - r.left) / r.width) * W;
    let best = 0;
    xs.forEach((_, i) => {
      if (Math.abs(xAt(i) - x) < Math.abs(xAt(best) - x)) best = i;
    });
    setHover(best);
  };
  const labelIdx = xs.length <= 2 ? xs.map((_, i) => i) : [0, Math.floor((xs.length - 1) / 2), xs.length - 1];
  return (
    <div>
      {series.length > 1 && (
        <div className="chart-legend">
          {series.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <svg
        ref={ref}
        className="chart"
        viewBox={`0 0 ${W} ${height}`}
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerDown={(e) => onMove(e.clientX)}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Chart: ${series.map((s) => s.name).join(', ')}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={yAt(t)} y2={yAt(t)} />
            <text x={PAD.l - 6} y={yAt(t) + 3} textAnchor="end">
              {fmtV(t)}
            </text>
          </g>
        ))}
        {labelIdx.map((i) => (
          <text key={i} x={xAt(i)} y={height - 6} textAnchor={i === 0 && xs.length > 1 ? 'start' : i === xs.length - 1 && xs.length > 1 ? 'end' : 'middle'}>
            {fmtDate(xs[i], { day: 'numeric', month: 'short' })}
          </text>
        ))}
        {hover != null && <line x1={xAt(hover)} x2={xAt(hover)} y1={PAD.t} y2={PAD.t + ih} stroke="var(--dim)" strokeDasharray="3 3" />}
        {series.map((s) => {
          const pts = s.points
            .filter((p) => p.y != null)
            .map((p) => ({ x: xAt(xs.indexOf(p.x)), y: yAt(p.y as number) }));
          const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
          return (
            <g key={s.name}>
              <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? '5 4' : undefined} strokeLinejoin="round" />
              {pts.length <= 40 && pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3.2} fill={s.color} stroke="var(--card)" strokeWidth={1.5} />)}
            </g>
          );
        })}
        {hover != null &&
          series.map((s) => {
            const p = s.points.find((p) => p.x === xs[hover]);
            return p?.y != null ? <circle key={s.name} cx={xAt(hover)} cy={yAt(p.y)} r={5} fill={s.color} stroke="var(--card)" strokeWidth={2} /> : null;
          })}
      </svg>
      <div className="chart-tip">
        {hover != null ? (
          <>
            {fmtDate(xs[hover])}:{' '}
            {series.map((s, i) => {
              const p = s.points.find((p) => p.x === xs[hover]);
              return (
                <span key={s.name}>
                  {i > 0 && ' · '}
                  {series.length > 1 && `${s.name} `}
                  <b>{p?.y != null ? `${Math.round(p.y * 10) / 10}${unit}` : '–'}</b>
                </span>
              );
            })}
          </>
        ) : (
          <span className="dim">Tap the chart for values</span>
        )}
      </div>
      {table && <DataTable xs={xs} series={series} unit={unit} />}
    </div>
  );
}

function DataTable({ xs, series, unit }: { xs: string[]; series: Series[]; unit: string }) {
  return (
    <details>
      <summary>Table view</summary>
      <table className="data">
        <thead>
          <tr>
            <th>Date</th>
            {series.map((s) => (
              <th key={s.name}>{s.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...xs].reverse().map((x) => (
            <tr key={x}>
              <td>{fmtDate(x)}</td>
              {series.map((s) => {
                const y = s.points.find((p) => p.x === x)?.y;
                return <td key={s.name}>{y != null ? `${Math.round(y * 10) / 10}${unit}` : '–'}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Bar chart (single series, optional target line). */
export function BarChart({ data, unit = '', target, height = 150, color = 'var(--accent)', labelFmt }: { data: { x: string; y: number }[]; unit?: string; target?: number; height?: number; color?: string; labelFmt?: (x: string) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length || data.every((d) => d.y === 0)) return <div className="muted small center" style={{ padding: 20 }}>No data in this period yet.</div>;
  const max = Math.max(...data.map((d) => d.y), target ?? 0);
  const ticks = niceTicks(0, max, 3);
  const hi = ticks[ticks.length - 1];
  const iw = W - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const bw = iw / data.length;
  const yAt = (v: number) => PAD.t + ih - (v / (hi || 1)) * ih;
  const lf = labelFmt ?? ((x: string) => fmtDate(x, { day: 'numeric', month: 'short' }));
  const labelIdx = data.length <= 4 ? data.map((_, i) => i) : [0, Math.floor((data.length - 1) / 2), data.length - 1];
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${height}`} onPointerLeave={() => setHover(null)} role="img" aria-label="Bar chart">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={yAt(t)} y2={yAt(t)} />
            <text x={PAD.l - 6} y={yAt(t) + 3} textAnchor="end">
              {fmtV(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = PAD.l + i * bw + 1;
          const w = Math.max(2, bw - 2);
          const y = yAt(d.y);
          const h = PAD.t + ih - y;
          const r = Math.min(4, w / 2, h);
          return (
            <g key={d.x} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={PAD.l + i * bw} y={PAD.t} width={bw} height={ih} fill="transparent" />
              {d.y > 0 && (
                <path
                  d={`M${x},${PAD.t + ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${PAD.t + ih} Z`}
                  fill={color}
                  opacity={hover == null || hover === i ? 1 : 0.45}
                />
              )}
            </g>
          );
        })}
        {target != null && <line x1={PAD.l} x2={W - PAD.r} y1={yAt(target)} y2={yAt(target)} stroke="var(--text)" strokeDasharray="4 4" strokeWidth={1} />}
        {labelIdx.map((i) => (
          <text key={i} x={PAD.l + i * bw + bw / 2} y={height - 6} textAnchor="middle">
            {lf(data[i].x)}
          </text>
        ))}
      </svg>
      <div className="chart-tip">
        {hover != null ? (
          <>
            {lf(data[hover].x)}: <b>{Math.round(data[hover].y * 10) / 10}{unit}</b>
            {target != null && <span className="dim"> · target {target}{unit}</span>}
          </>
        ) : (
          <span className="dim">Tap a bar for values{target != null ? ' · dashed line = target' : ''}</span>
        )}
      </div>
    </div>
  );
}
