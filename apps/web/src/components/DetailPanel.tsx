import {
  altitude,
  compassName,
  compassPoint,
  duration,
  navModeLabel,
  SOURCE_LABELS,
  speed,
  squawkMeaning,
  type AircraftDetails,
  type UnitSystem,
} from '@flight-tracker/shared';
import clsx from 'clsx';
import {
  Camera,
  Crosshair,
  ExternalLink,
  Eye,
  IdCard,
  Gauge,
  Hash,
  Clock,
  LocateFixed,
  MoveRight,
  Navigation,
  PlaneLanding,
  PlaneTakeoff,
  Radio,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, type ReactNode } from 'react';
import { useTicker } from '../hooks/useTicker';
import { airportCode, placeName, routeProgress, summarize, type Summary } from '../lib/aircraft';
import { altText, clockTime, distText, nf, speedText, timeAgo, vrateText, vrateTrend } from '../lib/format';
import { lookHint, skyGeometry, type SkyGeometry } from '../lib/sky';
import { useTheme } from '../lib/theme';
import { live, serverNow, type Track } from '../live/store';
import { flyToAircraft } from '../map/controller';
import { altitudeColor, rgbCss } from '../map/palette';
import { useDetails, useTrace } from '../state/enrich';
import { useSetting } from '../state/settings';
import { getUi, useUi } from '../state/ui';
import { TraceChart, type ChartPoint } from './TraceChart';
import { Flag, Glyph, IconButton, Pill, SectionTitle, Shimmer, Stat } from './ui';
import { AircraftArt } from './ui/AircraftArt';

export function DetailPanel() {
  const selected = useUi((s) => s.selected);
  useTicker(1, !!selected);
  const track = selected ? live.tracks.get(selected) : undefined;

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.target instanceof HTMLInputElement) return;
      // Esc exits the cockpit first; the cockpit overlay handles its own capture.
      if (getUi().cockpit) return;
      getUi().select(undefined);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [selected]);

  return (
    <AnimatePresence>
      {track && (
        <motion.aside
          key="detail"
          initial={{ x: 460, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 460, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 30 }}
          className="glass absolute top-[76px] right-3 bottom-12 z-30 flex w-[420px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-3xl"
        >
          <Panel key={track.hex} track={track} />
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function Panel({ track }: { track: Track }) {
  const units = useSetting('units');
  const observerElev = useSetting('observerElevationM');
  const theme = useTheme((s) => s.theme);
  const location = useUi((s) => s.location);
  const follow = useUi((s) => s.follow);
  const details = useDetails(track.hex, track.ac.callsign);
  const d = details.data;
  const s = summarize(track, d);
  const ac = track.ac;
  const pose = track.pose;
  const color = track.emergency ? 'var(--ft-danger)' : rgbCss(altitudeColor(theme, pose.altFt, ac.onGround));
  const sky = location ? skyGeometry(location, observerElev, pose, ac) : undefined;
  const photo = d?.photoUrl ?? d?.photoThumbUrl;

  return (
    <>
      <div className="relative shrink-0">
        <div className="relative h-[200px] overflow-hidden">
          {photo ? (
            <motion.img
              key={photo}
              initial={{ opacity: 0, scale: 1.08 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
              src={photo}
              alt={`${s.name} — ${s.model}`}
              referrerPolicy="no-referrer"
              className="size-full object-cover"
            />
          ) : details.isLoading ? (
            <Shimmer className="size-full rounded-none" />
          ) : (
            <NoPhoto track={track} color={color} />
          )}
          <div className="absolute inset-0 bg-linear-to-t from-[var(--ft-solid)] via-[color-mix(in_oklab,var(--ft-solid)_35%,transparent)] to-transparent" />
          {d?.photoCredit && (
            <a
              href={d.photoLink ?? 'https://www.airport-data.com'}
              target="_blank"
              rel="noreferrer"
              className="absolute top-3 left-3 flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur hover:bg-black/60"
            >
              <Camera className="size-3" /> {d.photoCredit}
            </a>
          )}
          <div className="absolute top-2.5 right-2.5 flex gap-1">
            <IconButton
              label={follow ? 'Stop following' : 'Follow this aircraft'}
              active={follow}
              size="sm"
              className="bg-black/35 text-white backdrop-blur hover:bg-black/55 hover:text-white"
              onClick={() => getUi().setFollow(!follow)}
            >
              <LocateFixed className="size-4" />
            </IconButton>
            <IconButton
              label="Centre on map"
              size="sm"
              className="bg-black/35 text-white backdrop-blur hover:bg-black/55 hover:text-white"
              onClick={() => flyToAircraft(track.hex)}
            >
              <Crosshair className="size-4" />
            </IconButton>
            <IconButton
              label="Cockpit view"
              size="sm"
              className="bg-black/35 text-white backdrop-blur hover:bg-black/55 hover:text-white"
              onClick={() => {
                getUi().setFollow(false);
                getUi().setCockpit(true);
              }}
            >
              <Eye className="size-4" />
            </IconButton>
            <IconButton
              label="Close"
              size="sm"
              className="bg-black/35 text-white backdrop-blur hover:bg-black/55 hover:text-white"
              onClick={() => getUi().select(undefined)}
            >
              <X className="size-4" />
            </IconButton>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 px-5 pb-3">
          <div className="flex items-end gap-3">
            <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-solid/85 shadow-lg ring-1 ring-line backdrop-blur">
              <AircraftArt
                track={track}
                airlineIcao={s.airlineIcao}
                color={color}
                rotate={pose.trackDeg}
                size={36}
                rotor
              />
            </div>
            <div className="min-w-0 flex-1 pb-0.5">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-[26px] leading-none font-black tracking-tight">{s.name}</h2>
                <Flag iso={s.countryIso} className="text-lg" />
              </div>
              <div className="mt-1 truncate text-[13px] font-medium text-muted">
                {[s.operator, s.model].filter(Boolean).join(' · ')}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="scroll-thin flex-1 space-y-4 overflow-y-auto px-5 pt-2 pb-5">
        <div className="flex flex-wrap gap-1.5">
          {track.emergency && <Pill tone="danger">{squawkMeaning(ac.squawk)?.label ?? 'Emergency'}</Pill>}
          {s.registration && <Pill tone="accent">{s.registration}</Pill>}
          {s.typeCode && <Pill>{s.typeCode}</Pill>}
          <Pill>{s.classLabel}</Pill>
          {s.military && <Pill tone="warn">Military</Pill>}
          {s.privacy && <Pill tone="muted">Privacy listed</Pill>}
          {ac.flags.interesting && <Pill tone="accent">Interesting</Pill>}
          {ac.onGround && <Pill tone="muted">On ground</Pill>}
        </div>

        <RouteCard s={s} track={track} units={units} loading={details.isLoading} />
        {sky && <SpotIt sky={sky} units={units} name={s.name} />}
        <Telemetry track={track} units={units} color={color} />
        <History_ track={track} units={units} />
        <Identity track={track} d={d} s={s} />
        <Links track={track} s={s} />
      </div>
    </>
  );
}

function NoPhoto({ track, color }: { track: Track; color: string }) {
  return (
    <div className="relative grid size-full place-items-center overflow-hidden bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--ft-accent)_18%,transparent),transparent_70%)]">
      <div className="absolute inset-0 opacity-40 [background-image:linear-gradient(var(--ft-line)_1px,transparent_1px),linear-gradient(90deg,var(--ft-line)_1px,transparent_1px)] [background-size:24px_24px]" />
      <AircraftArt track={track} color={color} rotate={45} size={110} rotor className="opacity-90" />
    </div>
  );
}

function RouteCard({
  s,
  track,
  units,
  loading,
}: {
  s: Summary;
  track: Track;
  units: UnitSystem;
  loading: boolean;
}) {
  const r = s.route;
  if (!r?.origin || !r.destination) {
    if (loading && track.ac.callsign) return <Shimmer className="h-[112px]" />;
    return null;
  }
  const p = routeProgress(r, track.pose, track.ac.gsKt);
  const eta = p?.etaS ? new Date(Date.now() + p.etaS * 1000) : undefined;
  return (
    <section className="relative overflow-hidden rounded-2xl bg-linear-to-br from-accent/12 via-transparent to-accent-2/10 p-4 ring-1 ring-line ring-inset">
      <div className="flex items-start justify-between gap-3">
        <Airport icon={<PlaneTakeoff className="size-3.5" />} a={r.origin} />
        <div className="mt-3 flex flex-1 flex-col items-center text-faint">
          <MoveRight className="size-5" />
          {r.callsignIata && (
            <span className="mt-0.5 text-[10px] font-bold tracking-wider">{r.callsignIata}</span>
          )}
        </div>
        <Airport icon={<PlaneLanding className="size-3.5" />} a={r.destination} right />
      </div>
      {p && (
        <>
          <div className="relative mt-4 h-2 rounded-full bg-fg/10">
            <motion.div
              className="absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-accent-2 to-accent shadow-[0_0_14px_-2px_var(--ft-accent)]"
              initial={{ width: 0 }}
              animate={{ width: `${p.fraction * 100}%` }}
              transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
            />
            <motion.div
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
              initial={{ left: 0 }}
              animate={{ left: `${p.fraction * 100}%` }}
              transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <Glyph cls={track.cls} color="var(--ft-accent)" rotate={90} size={20} />
            </motion.div>
          </div>
          <div className="tabular mt-2.5 grid grid-cols-3 text-[11.5px]">
            <div>
              <div className="font-semibold text-fg">{distText(p.flownM, units)}</div>
              <div className="text-faint">flown</div>
            </div>
            <div className="text-center">
              <div className="font-semibold text-fg">{nf(p.fraction * 100)}%</div>
              <div className="text-faint">complete</div>
            </div>
            <div className="text-right">
              <div className="font-semibold text-fg">{distText(p.remainingM, units)}</div>
              <div className="text-faint">
                {p.etaS ? `~${duration(p.etaS)} · ${clockTime(eta!.getTime())}` : 'to go'}
              </div>
            </div>
          </div>
        </>
      )}
      <div className="mt-2 flex items-center justify-between text-[10.5px] text-faint">
        <span>{r.airline?.name ?? s.operator}</span>
        <span>
          Route via {r.source}
          {r.confidence === 'suspect' && <span className="ml-1 font-semibold text-warn">· unconfirmed</span>}
        </span>
      </div>
    </section>
  );
}

function Airport({
  a,
  icon,
  right,
}: {
  a: NonNullable<Summary['route']>['origin'];
  icon: ReactNode;
  right?: boolean;
}) {
  return (
    <div className={clsx('min-w-0 flex-[2]', right && 'text-right')}>
      <div
        className={clsx(
          'flex items-center gap-1 text-[10px] font-bold tracking-[0.1em] text-faint uppercase',
          right && 'justify-end',
        )}
      >
        {icon}
        {right ? 'To' : 'From'}
      </div>
      <div
        className={clsx(
          'mt-1 flex items-center gap-2 text-[30px] leading-none font-black tracking-tight',
          right && 'justify-end',
        )}
      >
        {airportCode(a)}
      </div>
      <div
        className={clsx(
          'mt-1 flex items-center gap-1.5 text-xs font-semibold text-muted',
          right && 'justify-end',
        )}
      >
        <Flag iso={a?.countryIso} className="text-[10px]" />
        <span className="truncate">{placeName(a)}</span>
      </div>
      <div className="truncate text-[10.5px] text-faint">{a?.name}</div>
    </div>
  );
}

function SpotIt({ sky, units, name }: { sky: SkyGeometry; units: UnitSystem; name: string }) {
  const visible = sky.elevationDeg > 0;
  const elev = Math.max(0, Math.min(90, sky.elevationDeg));
  const r = 44;
  const er = r * (1 - elev / 90);
  const rad = ((sky.bearingDeg - 90) * Math.PI) / 180;
  const ax = 60 + Math.cos(rad) * er;
  const ay = 60 + Math.sin(rad) * er;
  return (
    <section className="rounded-2xl bg-fg/[0.035] p-4 ring-1 ring-line ring-inset">
      <SectionTitle
        right={<Pill tone={visible && elev >= 25 ? 'accent' : 'muted'}>{lookHint(sky.elevationDeg)}</Pill>}
      >
        <span className="flex items-center gap-1.5">
          <Eye className="size-3.5" /> Spot it in the sky
        </span>
      </SectionTitle>
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 120 120" className="size-[120px] shrink-0">
          <defs>
            <radialGradient id="spot-bg">
              <stop offset="0" stopColor="var(--ft-accent)" stopOpacity="0.18" />
              <stop offset="1" stopColor="var(--ft-accent)" stopOpacity="0.02" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="60" r={r} fill="url(#spot-bg)" stroke="var(--ft-line)" />
          <circle cx="60" cy="60" r={r * (2 / 3)} fill="none" stroke="var(--ft-line)" strokeDasharray="2 3" />
          <circle cx="60" cy="60" r={r / 3} fill="none" stroke="var(--ft-line)" strokeDasharray="2 3" />
          {Array.from({ length: 36 }, (_, i) => {
            const a = (i * 10 * Math.PI) / 180;
            const long = i % 9 === 0;
            return (
              <line
                key={i}
                x1={60 + Math.sin(a) * (r + 2)}
                y1={60 - Math.cos(a) * (r + 2)}
                x2={60 + Math.sin(a) * (r + (long ? 7 : 4))}
                y2={60 - Math.cos(a) * (r + (long ? 7 : 4))}
                stroke={long ? 'var(--ft-muted)' : 'var(--ft-line)'}
                strokeWidth={long ? 1.4 : 1}
              />
            );
          })}
          {(['N', 'E', 'S', 'W'] as const).map((c, i) => {
            const a = (i * 90 * Math.PI) / 180;
            return (
              <text
                key={c}
                x={60 + Math.sin(a) * (r + 13)}
                y={60 - Math.cos(a) * (r + 13) + 3.5}
                textAnchor="middle"
                className={clsx(
                  'text-[10px] font-bold',
                  c === 'N' ? 'fill-accent' : 'fill-[var(--ft-faint)]',
                )}
              >
                {c}
              </text>
            );
          })}
          <line
            x1="60"
            y1="60"
            x2={ax}
            y2={ay}
            stroke="var(--ft-accent)"
            strokeWidth="1.5"
            strokeDasharray="3 2"
            opacity={visible ? 1 : 0.4}
          />
          <circle cx="60" cy="60" r="3" fill="var(--ft-fg)" />
          <circle cx={ax} cy={ay} r="9" fill="var(--ft-accent)" opacity="0.18" className="ft-ping" />
          <circle
            cx={ax}
            cy={ay}
            r="4.5"
            fill="var(--ft-accent)"
            stroke="var(--ft-solid)"
            strokeWidth="1.5"
          />
        </svg>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-muted">Look</div>
          <div className="text-[22px] leading-tight font-black tracking-tight">
            {compassName(sky.bearingDeg)} <span className="text-accent">{nf(sky.bearingDeg)}°</span>
          </div>
          <div className="mt-0.5 text-[15px] font-bold">
            {visible ? (
              <>
                {nf(sky.elevationDeg)}° <span className="font-medium text-muted">above the horizon</span>
              </>
            ) : (
              <span className="text-muted">Below your horizon</span>
            )}
          </div>
          <div className="tabular mt-1.5 text-[11.5px] text-muted">
            {distText(sky.distM, units)} away · {distText(sky.slantM, units)} line of sight
          </div>
          {!sky.approach.receding && sky.approach.inS > 0 ? (
            <div className="mt-1 text-[11.5px] font-semibold text-accent">
              Closest pass {distText(sky.approach.distM, units)} in {duration(sky.approach.inS)}
            </div>
          ) : (
            <div className="mt-1 text-[11.5px] text-faint">{name} is moving away from you</div>
          )}
        </div>
      </div>
    </section>
  );
}

function Telemetry({ track, units, color }: { track: Track; units: UnitSystem; color: string }) {
  const ac = track.ac;
  const pose = track.pose;
  const alt = altText(pose.altFt, units, ac.onGround);
  const geom = altText(ac.altGeomFt, units);
  const vr = ac.baroRateFpm ?? ac.geomRateFpm;
  const trend = vrateTrend(vr);
  const sq = squawkMeaning(ac.squawk);
  const selAlt = ac.navAltitudeMcpFt ?? ac.navAltitudeFmsFt;
  return (
    <section>
      <SectionTitle
        right={
          <span className="text-[10.5px] text-faint">
            updated {timeAgo(Math.max(0, serverNow() - ac.posTime))}
          </span>
        }
      >
        Live telemetry
      </SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Stat
          label="Altitude"
          icon={<Gauge className="size-3" />}
          value={<span style={{ color }}>{alt.fl ?? `${alt.text} ${alt.unit}`}</span>}
          sub={
            alt.fl
              ? `${alt.text} ${alt.unit} baro${ac.altGeomFt !== undefined ? ` · ${geom.text} ${geom.unit} GPS` : ''}`
              : 'barometric'
          }
        />
        <Stat
          label="Vertical rate"
          value={vrateText(vr, units)}
          sub={trend === 'level' ? 'holding altitude' : trend === 'climb' ? 'climbing' : 'descending'}
          tone={trend === 'climb' ? 'ok' : trend === 'descend' ? 'warn' : undefined}
        />
        <Stat
          label="Ground speed"
          value={speedText(ac.gsKt, units)}
          sub={
            [
              ac.iasKt !== undefined && `IAS ${nf(ac.iasKt)} kt`,
              ac.tasKt !== undefined && `TAS ${nf(ac.tasKt)} kt`,
              ac.mach !== undefined && `M${ac.mach.toFixed(2)}`,
            ]
              .filter(Boolean)
              .join(' · ') || undefined
          }
        />
        <Stat
          label="Track"
          icon={<Navigation className="size-3" style={{ transform: `rotate(${pose.trackDeg - 45}deg)` }} />}
          value={`${nf(pose.trackDeg)}° ${compassPoint(pose.trackDeg)}`}
          sub={
            ac.trueHeadingDeg !== undefined
              ? `heading ${nf(ac.trueHeadingDeg)}° true`
              : ac.magHeadingDeg !== undefined
                ? `heading ${nf(ac.magHeadingDeg)}° mag`
                : ac.trackRateDps
                  ? `turning ${ac.trackRateDps > 0 ? 'right' : 'left'} ${Math.abs(ac.trackRateDps).toFixed(1)}°/s`
                  : undefined
          }
        />
        <Stat
          label="Squawk"
          icon={<Hash className="size-3" />}
          value={ac.squawk ?? '—'}
          sub={sq?.label ?? (ac.squawk ? 'assigned code' : 'not reported')}
          tone={track.emergency ? 'danger' : undefined}
        />
        <Stat
          label="Autopilot"
          value={
            selAlt !== undefined
              ? (altText(selAlt, units).fl ?? `${altText(selAlt, units).text} ${altText(selAlt, units).unit}`)
              : '—'
          }
          sub={
            [
              ac.navHeadingDeg !== undefined && `hdg ${nf(ac.navHeadingDeg)}°`,
              ac.navQnhHpa !== undefined && `QNH ${nf(ac.navQnhHpa)}`,
            ]
              .filter(Boolean)
              .join(' · ') || 'selected altitude'
          }
        />
        {(ac.windKt !== undefined || ac.oatC !== undefined) && (
          <>
            <Stat
              label="Wind aloft"
              icon={<Wind className="size-3" />}
              value={ac.windKt !== undefined ? `${nf(ac.windKt)} kt` : '—'}
              sub={
                ac.windDirDeg !== undefined
                  ? `from ${nf(ac.windDirDeg)}° ${compassPoint(ac.windDirDeg)}`
                  : undefined
              }
            />
            <Stat
              label="Air temp"
              icon={<Thermometer className="size-3" />}
              value={ac.oatC !== undefined ? `${nf(ac.oatC)} °C` : '—'}
              sub={ac.tatC !== undefined ? `total ${nf(ac.tatC)} °C` : 'outside air'}
            />
          </>
        )}
      </div>
      {ac.navModes && ac.navModes.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold tracking-[0.1em] text-faint uppercase">Modes</span>
          {ac.navModes.map((m) => (
            <Pill key={m} tone="accent">
              {navModeLabel(m)}
            </Pill>
          ))}
        </div>
      )}
    </section>
  );
}

function History_({ track, units }: { track: Track; units: UnitSystem }) {
  const trace = useTrace(track.hex);
  const altPoints = useMemo<ChartPoint[]>(() => {
    const pts = trace.data?.points;
    if (pts && pts.length > 1)
      return pts.map((p) => ({ t: p.t, v: p.altFt === null ? null : altitude(p.altFt, units).value }));
    return track.trail.map((p) => ({ t: p[3], v: p[2] === null ? null : altitude(p[2], units).value }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trace.data, units, track.trail.length]);
  const spdPoints = useMemo<ChartPoint[]>(
    () =>
      (trace.data?.points ?? []).map((p) => ({
        t: p.t,
        v: p.gsKt === undefined ? null : speed(p.gsKt, units).value,
      })),
    [trace.data, units],
  );
  const altUnit = units === 'metric' ? 'm' : 'ft';
  const spdUnit = speed(0, units).unit;
  const cur = altText(track.pose.altFt, units, track.ac.onGround);
  const since = trace.data?.points[0]?.t ?? track.trail[0]?.[3];
  return (
    <section>
      <SectionTitle
        right={
          since ? (
            <span className="text-[10.5px] text-faint">
              since {clockTime(since)} · {trace.data ? trace.data.source : 'live trail'}
            </span>
          ) : undefined
        }
      >
        <span className="flex items-center gap-1.5">
          <Clock className="size-3.5" /> Flight history
        </span>
      </SectionTitle>
      {trace.isLoading && altPoints.length < 2 ? (
        <Shimmer className="h-[130px]" />
      ) : altPoints.length < 2 ? (
        <div className="rounded-xl bg-fg/[0.04] px-3 py-4 text-center text-xs text-faint ring-1 ring-line ring-inset">
          Collecting history — the trail builds up while you watch.
        </div>
      ) : (
        <div className="space-y-2">
          <TraceChart
            label="Altitude"
            points={altPoints}
            current={`${cur.text} ${cur.unit}`}
            format={(v) => `${nf(v)} ${altUnit}`}
          />
          {spdPoints.filter((p) => p.v !== null).length > 1 && (
            <TraceChart
              label="Ground speed"
              points={spdPoints}
              height={60}
              color="var(--ft-accent-2)"
              color2="var(--ft-ok)"
              current={speedText(track.ac.gsKt, units)}
              format={(v) => `${nf(v)} ${spdUnit}`}
            />
          )}
        </div>
      )}
    </section>
  );
}

function Identity({ track, d, s }: { track: Track; d?: AircraftDetails; s: Summary }) {
  const ac = track.ac;
  const rows: Array<[string, ReactNode]> = [
    ['ICAO 24-bit', <span className="font-mono uppercase">{ac.hex}</span>],
    ['Registration', s.registration ?? '—'],
    ['Type', [s.typeCode, s.model !== s.typeCode ? s.model : undefined].filter(Boolean).join(' · ') || '—'],
    ['Category', s.category ?? s.classLabel],
    ['Operator', s.operator ?? '—'],
    [
      'Registered in',
      s.country ? (
        <span className="inline-flex items-center gap-1.5">
          <Flag iso={s.countryIso} className="text-[10px]" /> {s.country}
        </span>
      ) : (
        '—'
      ),
    ],
  ];
  if (ac.year) rows.push(['Year built', String(ac.year)]);
  if (d?.owner && d.owner !== s.operator) rows.push(['Owner', d.owner]);
  rows.push(['Data source', `${SOURCE_LABELS[ac.source] ?? ac.source} via ${ac.provider}`]);
  if (ac.messages !== undefined) rows.push(['Messages', nf(ac.messages)]);
  if (ac.rssi !== undefined) rows.push(['Signal', `${ac.rssi.toFixed(1)} dBFS`]);
  return (
    <section>
      <SectionTitle>
        <span className="flex items-center gap-1.5">
          <IdCard className="size-3.5" /> Identification
        </span>
      </SectionTitle>
      <dl className="divide-y divide-line overflow-hidden rounded-xl bg-fg/[0.035] ring-1 ring-line ring-inset">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-3 px-3 py-2 text-[12.5px]">
            <dt className="shrink-0 text-faint">{k}</dt>
            <dd className="min-w-0 truncate text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Links({ track, s }: { track: Track; s: Summary }) {
  const hex = track.hex.toLowerCase();
  const cs = s.callsign;
  const links: Array<[string, string]> = [
    ['ADSB.fi globe', `https://globe.adsb.fi/?icao=${hex}`],
    ['adsb.lol', `https://adsb.lol/?icao=${hex}`],
    [
      'FlightAware',
      cs
        ? `https://www.flightaware.com/live/flight/${encodeURIComponent(cs)}`
        : `https://www.flightaware.com/live/modes/${hex}/redirect`,
    ],
    [
      'Flightradar24',
      s.registration
        ? `https://www.flightradar24.com/data/aircraft/${encodeURIComponent(s.registration.toLowerCase())}`
        : `https://www.flightradar24.com/${encodeURIComponent(cs ?? hex)}`,
    ],
    ['Planespotters', `https://www.planespotters.net/hex/${hex.toUpperCase()}`],
  ];
  return (
    <section>
      <SectionTitle>
        <span className="flex items-center gap-1.5">
          <Radio className="size-3.5" /> More on the web
        </span>
      </SectionTitle>
      <div className="grid grid-cols-2 gap-1.5">
        {links.map(([label, href]) => (
          <a
            key={label}
            href={href}
            target="_blank"
            rel="noreferrer"
            className="group flex items-center justify-between rounded-xl bg-fg/[0.04] px-3 py-2 text-[12.5px] font-semibold ring-1 ring-line transition-all ring-inset hover:bg-accent/10 hover:text-accent hover:ring-accent/40"
          >
            {label}
            <ExternalLink className="size-3.5 opacity-50 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
          </a>
        ))}
      </div>
    </section>
  );
}
