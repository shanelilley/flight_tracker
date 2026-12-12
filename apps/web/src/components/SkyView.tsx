import { bearingDeg, compassPoint, distanceM, elevationAngleDeg, ftToM } from '@flight-tracker/shared';
import clsx from 'clsx';
import { Eye, Telescope } from 'lucide-react';
import { useMemo } from 'react';
import { useLiveVersion, useTicker } from '../hooks/useTicker';
import { displayName, distText, nf } from '../lib/format';
import { lookHint, skyGeometry, type SkyGeometry } from '../lib/sky';
import { useTheme } from '../lib/theme';
import { visibleTracks, type Track } from '../live/store';
import { altitudeColor, rgbCss } from '../map/palette';
import { useSetting } from '../state/settings';
import { getUi, useUi } from '../state/ui';
import { SectionTitle } from './ui';
import { AircraftArt } from './ui/AircraftArt';

const SIZE = 320;
const C = SIZE / 2;
const R = C - 26;

const polar = (bearing: number, elevation: number): [number, number] => {
  const r = R * (1 - Math.max(0, Math.min(90, elevation)) / 90);
  const a = (bearing * Math.PI) / 180;
  return [C + Math.sin(a) * r, C - Math.cos(a) * r];
};

interface Item {
  t: Track;
  g: SkyGeometry;
  color: string;
}

export function SkyView() {
  useTicker(4);
  useLiveVersion();
  const location = useUi((s) => s.location);
  const selected = useUi((s) => s.selected);
  const highlight = useUi((s) => s.highlight);
  const elevM = useSetting('observerElevationM');
  const threshold = useSetting('overheadElevationDeg');
  const units = useSetting('units');
  const theme = useTheme((s) => s.theme);
  const stars = useMemo(() => starfield(70), []);

  if (!location) return null;
  const items: Item[] = [];
  for (const t of visibleTracks()) {
    if (t.ac.onGround) continue;
    const g = skyGeometry(location, elevM, t.pose, t.ac);
    if (g.elevationDeg < 0) continue;
    items.push({
      t,
      g,
      color: t.emergency ? 'var(--ft-danger)' : rgbCss(altitudeColor(theme, t.pose.altFt)),
    });
  }
  items.sort((a, b) => b.g.elevationDeg - a.g.elevationDeg);
  const labelled = pickLabels(items, selected, highlight);

  const arc = (t: Track): string | undefined => {
    let d = '';
    for (const p of t.pred) {
      if (p[2] === null) continue;
      const pos = { lat: p[1], lon: p[0] };
      const el = elevationAngleDeg(distanceM(location, pos), ftToM(p[2]), elevM);
      if (el < 0) break;
      const [x, y] = polar(bearingDeg(location, pos), el);
      d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return d || undefined;
  };

  return (
    <div className="scroll-thin h-full overflow-y-auto px-3 pt-3 pb-3">
      <div className="relative mx-auto aspect-square w-full max-w-[340px]">
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="size-full overflow-visible"
          role="img"
          aria-label="Sky view: aircraft above you"
        >
          <defs>
            <radialGradient id="sky-dome" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor={theme === 'dark' ? '#0d1b3d' : '#d8ecff'} />
              <stop offset="0.75" stopColor={theme === 'dark' ? '#081127' : '#bfdcff'} />
              <stop offset="1" stopColor={theme === 'dark' ? '#1c2b55' : '#f3e6d8'} />
            </radialGradient>
            <radialGradient id="sky-zone">
              <stop offset="0" stopColor="var(--ft-accent)" stopOpacity="0.2" />
              <stop offset="1" stopColor="var(--ft-accent)" stopOpacity="0.04" />
            </radialGradient>
          </defs>
          <circle cx={C} cy={C} r={R} fill="url(#sky-dome)" stroke="var(--ft-line)" strokeWidth="1.5" />
          {theme === 'dark' &&
            stars.map((s, i) => (
              <circle key={i} cx={C + s.x * R} cy={C + s.y * R} r={s.r} fill="#fff" opacity={s.o} />
            ))}
          <circle
            cx={C}
            cy={C}
            r={R * (1 - threshold / 90)}
            fill="url(#sky-zone)"
            stroke="var(--ft-accent)"
            strokeOpacity="0.45"
            strokeDasharray="4 4"
          />
          {[30, 60].map((e) => (
            <circle
              key={e}
              cx={C}
              cy={C}
              r={R * (1 - e / 90)}
              fill="none"
              stroke="var(--ft-line)"
              strokeDasharray="2 4"
            />
          ))}
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * 30 * Math.PI) / 180;
            return (
              <line
                key={i}
                x1={C}
                y1={C}
                x2={C + Math.sin(a) * R}
                y2={C - Math.cos(a) * R}
                stroke="var(--ft-line)"
                strokeOpacity={i % 3 === 0 ? 0.9 : 0.4}
              />
            );
          })}
          {[30, 60].map((e) => (
            <text
              key={e}
              x={C + 3}
              y={C - R * (1 - e / 90) - 3}
              className="fill-[var(--ft-faint)] text-[9px] font-semibold"
            >
              {e}°
            </text>
          ))}
          <text
            x={C}
            y={C + R * (1 - threshold / 90) - 5}
            textAnchor="middle"
            className="fill-accent text-[9px] font-bold"
          >
            overhead {threshold}°+
          </text>
          {(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const).map((c, i) => {
            const a = (i * 45 * Math.PI) / 180;
            const major = i % 2 === 0;
            return (
              <text
                key={c}
                x={C + Math.sin(a) * (R + 14)}
                y={C - Math.cos(a) * (R + 14) + 4}
                textAnchor="middle"
                className={clsx(
                  'font-bold',
                  major ? 'text-[12px]' : 'text-[9px]',
                  c === 'N' ? 'fill-accent' : major ? 'fill-[var(--ft-muted)]' : 'fill-[var(--ft-faint)]',
                )}
              >
                {c}
              </text>
            );
          })}
          {items.map(({ t, color }) => {
            const hot = t.hex === selected || t.hex === highlight;
            const d = arc(t);
            return d ? (
              <path
                key={`arc-${t.hex}`}
                d={d}
                fill="none"
                stroke={color}
                strokeOpacity={hot ? 0.95 : 0.35}
                strokeWidth={hot ? 2 : 1.2}
                strokeDasharray="3 3"
                strokeLinecap="round"
              />
            ) : null;
          })}
          <circle cx={C} cy={C} r="3.5" fill="var(--ft-fg)" opacity="0.7" />
        </svg>
        {items.map(({ t, g, color }) => {
          const [x, y] = polar(g.bearingDeg, g.elevationDeg);
          const hot = t.hex === selected || t.hex === highlight;
          return (
            <button
              key={t.hex}
              type="button"
              onMouseEnter={() => getUi().setHighlight(t.hex)}
              onMouseLeave={() => getUi().setHighlight(undefined)}
              onClick={() => getUi().select(t.hex)}
              className="group absolute -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-300 ease-linear"
              style={{ left: `${(x / SIZE) * 100}%`, top: `${(y / SIZE) * 100}%`, zIndex: hot ? 2 : 1 }}
              aria-label={`${displayName(t.ac)}, ${nf(g.elevationDeg)} degrees up, ${compassPoint(g.bearingDeg)}`}
            >
              {hot && (
                <span
                  className="ft-ping absolute inset-[-6px] rounded-full ring-2"
                  style={{ color, ['--tw-ring-color' as string]: color }}
                />
              )}
              <AircraftArt track={t} color={color} rotate={t.pose.trackDeg} size={hot ? 26 : 20} rotor />
              <span
                className={clsx(
                  'pointer-events-none absolute top-full left-1/2 mt-0.5 -translate-x-1/2 rounded-md px-1 text-[9.5px] font-bold whitespace-nowrap',
                  hot
                    ? 'bg-solid/90 text-fg ring-1 ring-line'
                    : labelled.has(t.hex)
                      ? 'text-muted opacity-80 group-hover:opacity-100'
                      : 'bg-solid/90 text-fg opacity-0 ring-1 ring-line group-hover:opacity-100',
                )}
              >
                {displayName(t.ac)}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-center text-[10.5px] text-faint">
        Zenith at the centre · horizon at the edge · north up
      </p>

      <div className="mt-4">
        <SectionTitle
          right={<span className="tabular text-[11px] text-faint">{items.length} above horizon</span>}
        >
          <span className="flex items-center gap-1.5">
            <Eye className="size-3.5" /> Look up
          </span>
        </SectionTitle>
        {items.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center text-xs text-muted">
            <Telescope className="mb-2 size-6 text-faint" />
            Nothing above your horizon right now.
          </div>
        ) : (
          <ul className="space-y-1">
            {items.slice(0, 12).map(({ t, g, color }) => {
              const over = g.elevationDeg >= threshold;
              return (
                <li key={t.hex}>
                  <button
                    type="button"
                    onMouseEnter={() => getUi().setHighlight(t.hex)}
                    onMouseLeave={() => getUi().setHighlight(undefined)}
                    onClick={() => getUi().select(t.hex)}
                    className={clsx(
                      'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-hover',
                      over && 'bg-accent/10 ring-1 ring-accent/40 ring-inset',
                      t.hex === selected && 'bg-accent/15',
                    )}
                  >
                    <ElevationGauge deg={g.elevationDeg} color={color} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold">{displayName(t.ac)}</div>
                      <div className="truncate text-[11px] text-muted">
                        {lookHint(g.elevationDeg)} · {distText(g.distM, units)}
                      </div>
                    </div>
                    <div className="tabular shrink-0 text-right">
                      <div className={clsx('text-[15px] font-black', over ? 'text-accent' : 'text-fg')}>
                        {nf(g.elevationDeg)}°
                      </div>
                      <div className="text-[10.5px] font-semibold text-muted">
                        {compassPoint(g.bearingDeg)} {nf(g.bearingDeg)}°
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

const MAX_LABELS = 7;

/** Greedy label placement: selected/hovered first, then highest in the sky, skipping any that would overlap. */
function pickLabels(items: Item[], selected?: string, highlight?: string): Set<string> {
  const order = [...items].sort((a, b) => rank(b) - rank(a));
  function rank(i: Item): number {
    return (i.t.hex === selected || i.t.hex === highlight ? 1000 : 0) + i.g.elevationDeg;
  }
  const boxes: Array<[number, number, number, number]> = [];
  const out = new Set<string>();
  for (const { t, g } of order) {
    if (out.size >= MAX_LABELS) break;
    const [x, y] = polar(g.bearingDeg, g.elevationDeg);
    const w = displayName(t.ac).length * 6 + 8;
    const box: [number, number, number, number] = [x - w / 2, y + 9, x + w / 2, y + 22];
    if (boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
    boxes.push(box);
    out.add(t.hex);
  }
  return out;
}

function ElevationGauge({ deg, color }: { deg: number; color: string }) {
  const a = (Math.max(0, Math.min(90, deg)) * Math.PI) / 180;
  const x = 4 + Math.cos(a) * 26;
  const y = 30 - Math.sin(a) * 26;
  return (
    <svg viewBox="0 0 34 34" className="size-9 shrink-0" aria-hidden>
      <path d="M4 30 L30 30 A26 26 0 0 0 4 4 Z" fill="var(--ft-fg)" opacity="0.05" />
      <path d="M30 30 A26 26 0 0 0 4 4" fill="none" stroke="var(--ft-line)" strokeWidth="1.5" />
      <line x1="4" y1="30" x2={x} y2={y} stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx={x} cy={y} r="2.6" fill={color} />
      <circle cx="4" cy="30" r="2" fill="var(--ft-muted)" />
    </svg>
  );
}

function starfield(n: number): Array<{ x: number; y: number; r: number; o: number }> {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const out = [];
  while (out.length < n) {
    const x = rand() * 2 - 1;
    const y = rand() * 2 - 1;
    if (x * x + y * y > 0.92) continue;
    out.push({ x, y, r: 0.4 + rand() * 0.9, o: 0.15 + rand() * 0.55 });
  }
  return out;
}
