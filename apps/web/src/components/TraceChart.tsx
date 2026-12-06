import clsx from 'clsx';
import { useId, useMemo, useState } from 'react';
import { clockTime } from '../lib/format';

export interface ChartPoint {
  t: number;
  v: number | null;
}

/** Compact SVG area chart with a hover read-out. */
export function TraceChart({
  points,
  format,
  color = 'var(--ft-accent)',
  color2 = 'var(--ft-accent-2)',
  height = 86,
  label,
  current,
}: {
  points: ChartPoint[];
  format: (v: number) => string;
  color?: string;
  color2?: string;
  height?: number;
  label: string;
  current?: string;
}) {
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | undefined>();
  const data = useMemo(
    () => points.filter((p): p is { t: number; v: number } => p.v !== null && Number.isFinite(p.v)),
    [points],
  );
  const geom = useMemo(() => {
    if (data.length < 2) return undefined;
    const t0 = data[0]!.t;
    const t1 = data[data.length - 1]!.t;
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of data) {
      lo = Math.min(lo, p.v);
      hi = Math.max(hi, p.v);
    }
    lo = Math.min(lo, 0);
    if (hi - lo < 1) hi = lo + 1;
    hi *= 1.08;
    const W = 1000;
    const H = 100;
    const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * W;
    const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
    let line = '';
    data.forEach((p, i) => {
      line += `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`;
    });
    const area = `${line}L${W} ${H}L0 ${H}Z`;
    return { line, area, t0, t1, hi, lo, W, H, x, y };
  }, [data]);

  if (!geom) return null;
  const hp = hover !== undefined ? data[hover] : undefined;
  return (
    <div className="rounded-xl bg-fg/[0.04] px-3 pt-2.5 pb-2 ring-1 ring-line ring-inset">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[10px] font-bold tracking-[0.1em] text-faint uppercase">{label}</span>
        <span className="tabular text-xs font-semibold text-fg">
          {hp ? (
            <>
              {format(hp.v)} <span className="text-faint">at {clockTime(hp.t)}</span>
            </>
          ) : (
            current
          )}
        </span>
      </div>
      <div
        className="relative"
        style={{ height }}
        onPointerLeave={() => setHover(undefined)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const f = (e.clientX - r.left) / r.width;
          const t = geom.t0 + f * (geom.t1 - geom.t0);
          let best = 0;
          for (let i = 1; i < data.length; i++)
            if (Math.abs(data[i]!.t - t) < Math.abs(data[best]!.t - t)) best = i;
          setHover(best);
        }}
      >
        <svg
          viewBox={`0 0 ${geom.W} ${geom.H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.38" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${id}-line`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor={color2} />
              <stop offset="1" stopColor={color} />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1="0"
              x2={geom.W}
              y1={geom.H * f}
              y2={geom.H * f}
              stroke="var(--ft-line)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={geom.area} fill={`url(#${id}-fill)`} />
          <path
            d={geom.line}
            fill="none"
            stroke={`url(#${id}-line)`}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
          {hp && (
            <line
              x1={geom.x(hp.t)}
              x2={geom.x(hp.t)}
              y1="0"
              y2={geom.H}
              stroke="var(--ft-fg)"
              strokeOpacity="0.35"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {hp && (
          <span
            className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-solid"
            style={{
              left: `${(geom.x(hp.t) / geom.W) * 100}%`,
              top: `${(geom.y(hp.v) / geom.H) * 100}%`,
              borderColor: color,
            }}
          />
        )}
        <span className={clsx('tabular pointer-events-none absolute top-0 right-0 text-[9.5px] text-faint')}>
          {format(geom.hi / 1.08)}
        </span>
      </div>
      <div className="tabular mt-1 flex justify-between text-[9.5px] text-faint">
        <span>{clockTime(geom.t0)}</span>
        <span>{clockTime(geom.t1)}</span>
      </div>
    </div>
  );
}
