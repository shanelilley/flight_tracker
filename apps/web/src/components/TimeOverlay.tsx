import clsx from 'clsx';
import { Clock, Globe2, Maximize2, Minimize2, Moon, Sunrise, Sunset } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { getMap } from '../map/controller';
import { useTicker } from '../hooks/useTicker';
import {
  DAYPART_LABEL,
  daypart,
  formatOffset,
  gridLines,
  gridStep,
  localTime,
  zoneInfoAt,
  type ZoneInfo,
} from '../lib/timezones';
import { useUi } from '../state/ui';
import { IconButton } from './ui';

const DAYPART_ICON = {
  night: Moon,
  dawn: Sunrise,
  day: Clock,
  dusk: Sunset,
} as const;

/** Compact local-time readout for the observer location, shown in the top bar. */
export function LocalTimeBadge() {
  const location = useUi((s) => s.location);
  useTicker(0.2, !!location);
  if (!location) return null;
  const zone = zoneInfoAt(location.lat, location.lon);
  const now = Date.now();
  const hour = Number(localTime(zone, now).slice(0, 2));
  const part = daypart(hour);
  const Icon = DAYPART_ICON[part];
  return (
    <div
      className="glass pointer-events-auto flex h-12 items-center gap-2.5 rounded-2xl px-3.5"
      title={`${zone.name} · ${DAYPART_LABEL[part]}`}
    >
      <span
        className={clsx(
          'grid size-7 shrink-0 place-items-center rounded-lg',
          part === 'night' ? 'bg-accent-2/15 text-accent-2' : 'bg-warn/15 text-warn',
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="leading-none">
        <div className="tabular text-[15px] font-extrabold tracking-tight">
          {localTime(zone, now)}
          <span className="ml-1.5 text-[10.5px] font-bold text-faint">
            {formatOffset(zone.offsetMinutes)}
          </span>
        </div>
        <div className="mt-1 max-w-[130px] truncate text-[9.5px] font-bold tracking-[0.14em] text-faint uppercase">
          {zone.name.split('/').pop()?.replace(/_/g, ' ')}
        </div>
      </div>
    </div>
  );
}

/** Fullscreen toggle: hides the browser chrome via the Fullscreen API. */
export function FullscreenToggle() {
  const [active, setActive] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const on = () => setActive(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggle = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // Fullscreen may be blocked (e.g. inside an iframe); fail silently.
    }
  };
  return (
    <IconButton
      label={active ? 'Exit full screen' : 'Full screen'}
      active={active}
      onClick={toggle}
    >
      {active ? <Minimize2 className="size-[18px]" /> : <Maximize2 className="size-[18px]" />}
    </IconButton>
  );
}

// --- Time-zone overlay ----------------------------------------------------------------------------

interface GridCell {
  key: string;
  kind: 'meridian' | 'parallel';
  value: number;
  offsetMinutes: number;
  /** IANA zone name for the sample point, when resolvable. */
  zone?: string;
  /** Screen position of the label. */
  x: number;
  y: number;
}

function computeCells(): GridCell[] {
  const m = getMap();
  if (!m) return [];
  const b = m.getBounds();
  if (!b) return [];
  const zoom = m.getZoom();
  const { lonStep, latStep } = gridStep(zoom);
  const west = b.getWest();
  const east = b.getEast();
  const south = b.getSouth();
  const north = b.getNorth();
  const size = { width: m.getContainer().clientWidth, height: m.getContainer().clientHeight };
  const cells: GridCell[] = [];
  for (const line of gridLines({ west, south, east, north }, lonStep, latStep)) {
    if (line.kind === 'meridian') {
      const p = m.project([line.value, (south + north) / 2]);
      if (p.x < 40 || p.x > size.width - 40) continue;
      cells.push({
        key: `m${line.value.toFixed(2)}`,
        kind: 'meridian',
        value: line.value,
        offsetMinutes: line.offsetMinutes,
        zone: line.zone,
        x: p.x,
        y: size.height * 0.42,
      });
    } else {
      const p = m.project([(west + east) / 2, line.value]);
      if (p.y < 90 || p.y > size.height - 70) continue;
      cells.push({
        key: `p${line.value.toFixed(2)}`,
        kind: 'parallel',
        value: line.value,
        offsetMinutes: line.offsetMinutes,
        zone: line.zone,
        x: size.width * 0.3,
        y: p.y,
      });
    }
  }
  return cells;
}

/**
 * Transparent overlay laying local time and UTC offset across the map:
 * meridian columns show the local time at that longitude, parallels show the
 * offset band, and the observer's own zone is highlighted.
 */
export function TimezoneOverlay() {
  const open = useUi((s) => s.timezoneOverlay);
  const location = useUi((s) => s.location);
  useTicker(0.2, open);
  const [cells, setCells] = useState<GridCell[]>([]);
  const raf = useRef(0);

  useEffect(() => {
    if (!open) return;
    const m = getMap();
    if (!m) return;
    const update = () => {
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(() => setCells(computeCells()));
    };
    update();
    m.on('move', update);
    m.on('resize', update);
    return () => {
      cancelAnimationFrame(raf.current);
      m.off('move', update);
      m.off('resize', update);
    };
  }, [open]);

  const zone: ZoneInfo | undefined = location ? zoneInfoAt(location.lat, location.lon) : undefined;
  const now = Date.now();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
          aria-hidden
        >
          {/* Meridian columns: local time at that longitude */}
          {cells
            .filter((c) => c.kind === 'meridian')
            .map((c) => {
              const isHome =
                zone !== undefined &&
                (c.zone === zone.name ||
                  (c.zone === undefined && Math.abs(c.offsetMinutes - zone.offsetMinutes) < 60));
              return (
                <div key={c.key} className="absolute" style={{ left: c.x, top: c.y }}>
                  <div
                    className={clsx(
                      'flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 backdrop-blur-[2px]',
                      isHome ? 'bg-accent/12 ring-1 ring-accent/40 ring-inset' : 'bg-fg/[0.04]',
                    )}
                  >
                    <span className="tabular text-[13px] leading-none font-extrabold tracking-tight">
                      {localTime({ name: '', offsetMinutes: c.offsetMinutes, dst: false }, now)}
                    </span>
                    <span className="tabular text-[9.5px] leading-none font-bold text-muted">
                      UTC{formatOffset(c.offsetMinutes)}
                    </span>
                    <span className="text-[8.5px] leading-none font-semibold text-faint">
                      {Math.abs(c.value).toFixed(c.value % 1 ? 1 : 0)}
                      {c.value === 0 ? '°' : c.value > 0 ? '°E' : '°W'}
                    </span>
                  </div>
                </div>
              );
            })}
          {/* Parallel bands: offset at that latitude */}
          {cells
            .filter((c) => c.kind === 'parallel')
            .map((c) => (
              <div key={c.key} className="absolute" style={{ left: c.x, top: c.y }}>
                <span className="tabular -translate-x-1/2 -translate-y-1/2 rounded-md bg-fg/[0.05] px-1.5 py-0.5 text-[9.5px] font-bold text-muted backdrop-blur-[2px]">
                  {Math.abs(c.value).toFixed(c.value % 1 ? 1 : 0)}
                  {c.value === 0 ? '°' : c.value > 0 ? '°N' : '°S'} · UTC
                  {formatOffset(c.offsetMinutes)}
                </span>
              </div>
            ))}
          {/* Observer zone banner */}
          {zone && (
            <div className="absolute top-[76px] left-1/2 -translate-x-1/2">
              <div className="glass flex items-center gap-2 rounded-full px-3.5 py-1.5">
                <Globe2 className="size-3.5 text-accent" />
                <span className="text-[11.5px] font-bold">{zone.name.replace(/_/g, ' ')}</span>
                <span className="tabular text-[11.5px] font-semibold text-muted">
                  {localTime(zone, now)} · UTC{formatOffset(zone.offsetMinutes)}
                </span>
                {zone.dst && (
                  <span className="rounded bg-warn/15 px-1.5 text-[9.5px] font-bold text-warn uppercase">
                    DST
                  </span>
                )}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

