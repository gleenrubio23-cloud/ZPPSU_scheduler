/**
 * A donut chart card: title, subtitle, a ring with the total in the middle, and a legend
 * listing every part's name, count and share (so nothing is read by color alone).
 * Server-rendered SVG; hovering a segment shows its figures.
 */
import { num } from '@/lib/format';

export type Slice = { label: string; value: number };

/** Categorical colors in fixed order (validated for color-blind separation); "Other" is gray. */
const COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#6250d6'];
const OTHER = '#8a8f98';
const MAX_SLICES = 6;

const SIZE = 180;
const STROKE = 30;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;
/** Surface gap between segments, in px along the ring. */
const GAP = 2;

export default function DonutCard({
  title, subtitle, slices, unit, empty, keepOrder = false,
}: {
  title: string;
  subtitle: string;
  slices: Slice[];
  /** Word under the total, e.g. "Students". */
  unit: string;
  /** Shown when there is nothing to chart. */
  empty: string;
  /** Keep the given order (e.g. year levels) instead of largest first. */
  keepOrder?: boolean;
}) {
  let parts = slices.filter((s) => s.value > 0);
  if (!keepOrder) parts = [...parts].sort((a, b) => b.value - a.value);
  // More than six parts: keep the five largest and fold the rest into "Other".
  if (parts.length > MAX_SLICES) {
    const head = (keepOrder ? [...parts].sort((a, b) => b.value - a.value) : parts).slice(0, MAX_SLICES - 1);
    const rest = parts.filter((p) => !head.includes(p));
    parts = [...parts.filter((p) => head.includes(p)), { label: 'Other', value: rest.reduce((t, p) => t + p.value, 0) }];
  }
  const total = parts.reduce((t, p) => t + p.value, 0);
  const colored = parts.map((p, i) => ({ ...p, color: p.label === 'Other' ? OTHER : COLORS[i % COLORS.length] }));
  // Legend also lists zero-value categories when the order is meaningful (e.g. a year level with no students).
  const legend = keepOrder
    ? slices.map((s) => colored.find((c) => c.label === s.label) ?? { ...s, color: '#d5dae0' })
    : colored;

  let offset = 0;
  const pct = (v: number) => (total > 0 ? Math.round((v / total) * 100) : 0);

  return (
    <div className="card donut-card">
      <h2>{title}</h2>
      <p className="muted">{subtitle}</p>
      {total === 0 ? <p className="muted">{empty}</p> : (
        <div className="donut-body">
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="donut" role="img" aria-label={`${title}: ${num(total)} ${unit.toLowerCase()}`}>
            <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
              {colored.map((p) => {
                const len = (p.value / total) * C;
                const dash = colored.length > 1 ? Math.max(len - GAP, 0.5) : len;
                const el = (
                  <circle key={p.label} cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke={p.color} strokeWidth={STROKE}
                    strokeDasharray={`${dash} ${C - dash}`} strokeDashoffset={-offset} className="donut-seg">
                    <title>{`${p.label}: ${num(p.value)} (${pct(p.value)}%)`}</title>
                  </circle>
                );
                offset += len;
                return el;
              })}
            </g>
            <text x="50%" y="48%" textAnchor="middle" className="donut-total">{num(total)}</text>
            <text x="50%" y="62%" textAnchor="middle" className="donut-unit">{unit}</text>
          </svg>
          <ul className="donut-legend">
            {legend.map((p) => (
              <li key={p.label}>
                <i style={{ background: p.color }} />
                <span className="name">{p.label}</span>
                <span className="val">{num(p.value)}</span>
                <b>{pct(p.value)}%</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
