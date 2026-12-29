import { bearingDeg, compassPoint, distanceM, type UnitSystem } from '@flight-tracker/shared';
import clsx from 'clsx';
import { ArrowDownUp, ChevronLeft, List, Navigation, Plane, Radar, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useDeferredValue, useLayoutEffect, useRef, useState } from 'react';
import { useLiveVersion, useTicker } from '../hooks/useTicker';
import { altText, displayName, distText, speedText } from '../lib/format';
import { useTheme, type ResolvedTheme } from '../lib/theme';
import { visibleTracks, type Track } from '../live/store';
import { flyToAircraft } from '../map/controller';
import { altitudeColor, rgbCss } from '../map/palette';
import { matchDisaster } from '../disasters/search';
import { getDisasters } from '../disasters/store';
import { isMh370EasterEgg } from '../memorial/mh370';
import { getMemorial } from '../memorial/store';
import { routeCache } from '../state/enrich';
import { useSetting } from '../state/settings';
import { getUi, useUi } from '../state/ui';
import { SkyView } from './SkyView';
import { IconButton, Segmented } from './ui';
import { AircraftArt } from './ui/AircraftArt';

type SortKey = 'dist' | 'alt' | 'name';

/** Row pitch in the windowed aircraft list: a 56px row plus a 2px gap. */
const ROW_H = 58;
const OVERSCAN = 6;

export function LeftPanel() {
  const open = useUi((s) => s.leftOpen);
  const tab = useUi((s) => s.leftPanel);
  const count = useAircraftCount();
  return (
    <>
      <AnimatePresence initial={false}>
        {open && (
          <motion.aside
            key="left"
            initial={{ x: -400, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -400, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 32 }}
            className="glass absolute top-[76px] bottom-12 left-3 z-20 flex w-[372px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-3xl"
          >
            <div className="flex items-center gap-2 px-3 pt-3">
              <Segmented
                className="flex-1"
                value={tab}
                onChange={(v) => getUi().setLeftPanel(v)}
                options={[
                  {
                    value: 'list',
                    label: (
                      <>
                        <List className="size-4" /> Aircraft
                        <span className="tabular rounded-md bg-accent/15 px-1.5 text-[11px] text-accent">
                          {count}
                        </span>
                      </>
                    ),
                  },
                  {
                    value: 'sky',
                    label: (
                      <>
                        <Radar className="size-4" /> Sky view
                      </>
                    ),
                  },
                ]}
              />
              <IconButton label="Hide panel" size="sm" onClick={() => getUi().toggleLeft(false)}>
                <ChevronLeft className="size-4" />
              </IconButton>
            </div>
            <div className="relative min-h-0 flex-1">{tab === 'list' ? <AircraftList /> : <SkyView />}</div>
          </motion.aside>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {!open && (
          <motion.button
            key="open-left"
            type="button"
            initial={{ x: -60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -60, opacity: 0 }}
            onClick={() => getUi().toggleLeft(true)}
            className="glass absolute top-[76px] left-3 z-20 flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[13px] font-semibold text-muted transition-colors hover:text-fg"
          >
            <Plane className="size-4 text-accent" />
            <span className="tabular">{count}</span> aircraft
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
}

function useAircraftCount(): number {
  useLiveVersion();
  return visibleTracks().length;
}

interface Row {
  t: Track;
  name: string;
  dist: number;
  bearing: number;
}

function AircraftList() {
  useTicker(1);
  useLiveVersion();
  const location = useUi((s) => s.location);
  const selected = useUi((s) => s.selected);
  const units = useSetting('units');
  const theme = useTheme((s) => s.theme);
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const [sort, setSort] = useState<SortKey>('dist');
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(800);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewH(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const tracks = visibleTracks();
  const rows: Row[] = tracks.map((t) => ({
    t,
    name: displayName(t.ac),
    dist: location ? distanceM(location, t.pose) : 0,
    bearing: location ? bearingDeg(location, t.pose) : 0,
  }));
  const filtered = q
    ? rows.filter(({ t, name }) => {
        const r = routeCache.get(t.hex);
        const hay = [
          name,
          t.hex,
          t.ac.registration,
          t.ac.typeCode,
          t.ac.typeDesc,
          t.ac.operator,
          t.ac.squawk,
          r?.origin?.iata,
          r?.destination?.iata,
          r?.airline?.name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
    : rows;
  filtered.sort((a, b) => {
    if (a.t.emergency !== b.t.emergency) return a.t.emergency ? -1 : 1;
    if (sort === 'alt') return (b.t.pose.altFt ?? -1) - (a.t.pose.altFt ?? -1);
    if (sort === 'name') return a.name.localeCompare(b.name);
    return a.dist - b.dist;
  });
  const first = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN);
  const last = Math.min(filtered.length, Math.ceil((scrollTop + viewH) / ROW_H) + OVERSCAN);

  const stats = { air: 0, heli: 0, ground: 0 };
  for (const t of tracks) {
    if (t.ac.onGround) stats.ground++;
    else stats.air++;
    if (t.cls === 'helicopter') stats.heli++;
  }

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 px-3 pt-3 pb-2">
        <label className="flex h-10 items-center gap-2 rounded-xl bg-fg/[0.05] px-3 ring-1 ring-line transition-shadow ring-inset focus-within:ring-2 focus-within:ring-accent/60">
          <Search className="size-4 shrink-0 text-faint" />
          <input
            value={query}
            onChange={(e) => {
              if (isMh370EasterEgg(e.target.value)) {
                setQuery('');
                e.currentTarget.blur();
                getMemorial().start();
                return;
              }
              const disaster = matchDisaster(e.target.value);
              if (disaster) {
                setQuery('');
                e.currentTarget.blur();
                getDisasters().open(disaster.id);
                return;
              }
              setQuery(e.target.value);
            }}
            placeholder="Filter by callsign, type, airline, route…"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear filter"
              onClick={() => setQuery('')}
              className="text-faint hover:text-fg"
            >
              <X className="size-3.5" />
            </button>
          )}
        </label>
        <div className="flex items-center justify-between gap-2">
          <div className="tabular flex gap-3 text-[11px] font-medium text-muted">
            <span>
              <b className="text-fg">{stats.air}</b> airborne
            </span>
            {stats.heli > 0 && (
              <span>
                <b className="text-fg">{stats.heli}</b> heli
              </span>
            )}
            {stats.ground > 0 && (
              <span>
                <b className="text-fg">{stats.ground}</b> ground
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <ArrowDownUp className="size-3.5 text-faint" />
            <Segmented
              size="sm"
              value={sort}
              onChange={setSort}
              options={[
                { value: 'dist', label: 'Near', title: 'Sort by distance' },
                { value: 'alt', label: 'High', title: 'Sort by altitude' },
                { value: 'name', label: 'A–Z', title: 'Sort by callsign' },
              ]}
            />
          </div>
        </div>
      </div>
      <div
        ref={scrollRef}
        className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-2"
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        onMouseLeave={() => getUi().setHighlight(undefined)}
      >
        {filtered.length === 0 ? (
          <Empty filtered={!!q} />
        ) : (
          // Windowed: only rows near the viewport render, so hundreds of aircraft stay cheap.
          <ul className="relative" style={{ height: filtered.length * ROW_H }}>
            {filtered.slice(first, last).map((r, i) => (
              <AircraftRow
                key={r.t.hex}
                r={r}
                y={(first + i) * ROW_H}
                units={units}
                theme={theme}
                active={r.t.hex === selected}
                hasLocation={!!location}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function AircraftRow({
  r,
  y,
  units,
  theme,
  active,
  hasLocation,
}: {
  r: Row;
  y: number;
  units: UnitSystem;
  theme: ResolvedTheme;
  active: boolean;
  hasLocation: boolean;
}) {
  const { t } = r;
  const ac = t.ac;
  const color = t.emergency ? 'var(--ft-danger)' : rgbCss(altitudeColor(theme, t.pose.altFt, ac.onGround));
  const alt = altText(t.pose.altFt, units, ac.onGround);
  const route = routeCache.get(t.hex);
  const sub =
    route?.origin && route.destination
      ? `${route.origin.iata ?? route.origin.icao} → ${route.destination.iata ?? route.destination.icao}`
      : (ac.typeDesc ?? ac.operator);
  return (
    <motion.li
      className="absolute inset-x-0 top-0"
      initial={false}
      animate={{ y }}
      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
    >
      <button
        type="button"
        onMouseEnter={() => getUi().setHighlight(t.hex)}
        onFocus={() => getUi().setHighlight(t.hex)}
        onClick={() => {
          getUi().select(t.hex);
          flyToAircraft(t.hex);
        }}
        className={clsx(
          'group relative flex h-14 w-full items-center gap-3 rounded-2xl px-2.5 text-left transition-colors',
          active ? 'bg-accent/12 ring-1 ring-accent/50 ring-inset' : 'hover:bg-hover',
          t.emergency && 'bg-danger/10 ring-1 ring-danger/50 ring-inset',
        )}
      >
        <div className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-fg/[0.05]">
          <AircraftArt track={t} color={color} rotate={t.pose.trackDeg} size={24} rotor />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span
              className={clsx('truncate text-[14px] font-bold tracking-tight', t.emergency && 'text-danger')}
            >
              {r.name}
            </span>
            {ac.typeCode && (
              <span className="shrink-0 text-[10.5px] font-semibold text-faint">{ac.typeCode}</span>
            )}
          </div>
          <div className="truncate text-[11.5px] text-muted">{sub ?? (ac.registration || '—')}</div>
        </div>
        <div className="tabular shrink-0 text-right">
          <div className="text-[13px] font-bold" style={{ color }}>
            {alt.fl ?? alt.text}
            {!alt.fl && alt.unit && (
              <span className="ml-0.5 text-[10px] font-semibold opacity-75">{alt.unit}</span>
            )}
          </div>
          <div className="text-[10.5px] text-faint">{speedText(ac.gsKt, units)}</div>
        </div>
        {hasLocation && (
          <div className="tabular flex w-[52px] shrink-0 flex-col items-end">
            <span className="flex items-center gap-1 text-[12px] font-semibold text-fg">
              <Navigation
                className="size-3 text-accent"
                style={{ transform: `rotate(${r.bearing - 45}deg)` }}
              />
              {compassPoint(r.bearing)}
            </span>
            <span className="text-[10.5px] text-faint">{distText(r.dist, units)}</span>
          </div>
        )}
      </button>
    </motion.li>
  );
}

function Empty({ filtered }: { filtered: boolean }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="relative mb-4 grid size-16 place-items-center rounded-full bg-accent/10">
        <Radar className="size-7 text-accent" />
        <span className="ft-ping absolute inset-0 rounded-full ring-2 ring-accent/40" />
      </div>
      <div className="text-sm font-semibold">{filtered ? 'No matches' : 'Scanning the sky…'}</div>
      <div className="mt-1 text-xs text-muted">
        {filtered
          ? 'Try a different callsign, type or airline.'
          : `Aircraft within range will appear here as soon as they're seen.`}
      </div>
    </div>
  );
}
