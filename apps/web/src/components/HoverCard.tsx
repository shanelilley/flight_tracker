import {
  compassPoint,
  duration,
  SOURCE_LABELS,
  squawkMeaning,
  type AircraftDetails,
} from '@flight-tracker/shared';
import clsx from 'clsx';
import { ArrowUp, Camera, Eye, Gauge, MoveRight, Mountain, Navigation, Radio, Ruler } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTicker } from '../hooks/useTicker';
import { airportCode, placeName, routeProgress, summarize } from '../lib/aircraft';
import { altText, distText, nf, speedText, timeAgo, vrateText, vrateTrend } from '../lib/format';
import { lookHint, skyGeometry } from '../lib/sky';
import { useTheme } from '../lib/theme';
import { live, serverNow, type Track } from '../live/store';
import { altitudeColor, rgbCss } from '../map/palette';
import { useDetails } from '../state/enrich';
import { useSetting } from '../state/settings';
import { useUi } from '../state/ui';
import { Flag, Pill, Shimmer } from './ui';
import { AircraftArt } from './ui/AircraftArt';

const W = 348;

export function HoverCard() {
  const hovered = useUi((s) => s.hovered);
  const selected = useUi((s) => s.selected);
  const track = hovered ? live.tracks.get(hovered.hex) : undefined;
  const show = !!hovered && !!track && hovered.hex !== selected;
  return (
    <AnimatePresence>
      {show && <Card key="hover" track={track} x={hovered.x} y={hovered.y} />}
    </AnimatePresence>
  );
}

function Card({ track, x, y }: { track: Track; x: number; y: number }) {
  useTicker(2);
  const [armed, setArmed] = useState<string>();
  useEffect(() => {
    const id = setTimeout(() => setArmed(track.hex), 220);
    return () => clearTimeout(id);
  }, [track.hex]);
  const details = useDetails(armed === track.hex ? track.hex : undefined, track.ac.callsign);
  const left = x + W + 28 > innerWidth ? x - W - 22 : x + 22;
  const below = y < innerHeight * 0.45;
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94, y: below ? -6 : 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
      transition={{ type: 'spring', stiffness: 520, damping: 34 }}
      className="pointer-events-none fixed z-40"
      style={{
        left: Math.max(8, left),
        top: below ? Math.max(84, y - 30) : undefined,
        bottom: below ? undefined : Math.max(12, innerHeight - y - 30),
        width: W,
        transformOrigin: left < x ? 'right center' : 'left center',
      }}
    >
      <CardBody track={track} details={details.data} loading={details.isLoading || armed !== track.hex} />
    </motion.div>
  );
}

export function CardBody({
  track,
  details,
  loading,
}: {
  track: Track;
  details?: AircraftDetails;
  loading: boolean;
}) {
  const theme = useTheme((s) => s.theme);
  const units = useSetting('units');
  const observerElev = useSetting('observerElevationM');
  const location = useUi((s) => s.location);
  const ac = track.ac;
  const pose = track.pose;
  const s = summarize(track, details);
  const color = track.emergency ? 'var(--ft-danger)' : rgbCss(altitudeColor(theme, pose.altFt, ac.onGround));
  const alt = altText(pose.altFt, units, ac.onGround);
  const sky = location ? skyGeometry(location, observerElev, pose, ac) : undefined;
  const progress = routeProgress(s.route, pose, ac.gsKt);
  const squawk = squawkMeaning(ac.squawk);
  const trend = vrateTrend(ac.baroRateFpm ?? ac.geomRateFpm);
  const age = Math.max(0, serverNow() - ac.posTime);
  const photo = details?.photoThumbUrl ?? details?.photoUrl;

  return (
    <div className="glass overflow-hidden rounded-2xl">
      {(photo || loading) && (
        <div className="relative h-[120px] overflow-hidden">
          {photo ? (
            <img src={photo} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            <Shimmer className="size-full rounded-none" />
          )}
          <div className="absolute inset-0 bg-linear-to-t from-[var(--ft-solid)] via-transparent to-transparent opacity-90" />
          {details?.photoCredit && (
            <div className="absolute right-2 bottom-1.5 flex items-center gap-1 text-[9.5px] font-medium text-white/80 drop-shadow">
              <Camera className="size-3" /> {details.photoCredit}
            </div>
          )}
        </div>
      )}
      <div className={clsx('px-4 pb-3.5', photo || loading ? '-mt-7 relative' : 'pt-3.5')}>
        <div className="flex items-center gap-2.5">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-solid/80 ring-1 ring-line">
            <AircraftArt
              track={track}
              airlineIcao={s.airlineIcao}
              color={color}
              rotate={pose.trackDeg}
              size={26}
              rotor
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-[19px] leading-tight font-extrabold tracking-tight">
                {s.name}
              </span>
              {s.registration && s.registration !== s.name && <Pill>{s.registration}</Pill>}
              <Flag iso={s.countryIso} className="ml-auto text-[15px]" />
            </div>
            <div className="truncate text-[12.5px] font-medium text-muted">
              {[s.operator, s.model].filter(Boolean).join(' · ') || s.classLabel}
            </div>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap gap-1">
          {track.emergency && <Pill tone="danger">{squawk?.label ?? 'Emergency'}</Pill>}
          {s.military && <Pill tone="warn">Military</Pill>}
          {s.privacy && <Pill tone="muted">Privacy</Pill>}
          {ac.onGround && <Pill tone="muted">On ground</Pill>}
          {s.typeCode && <Pill tone="accent">{s.typeCode}</Pill>}
          {s.category && <Pill>{s.category}</Pill>}
        </div>

        {s.route?.origin && s.route.destination ? (
          <div className="mt-3 rounded-xl bg-fg/[0.04] px-3 py-2.5 ring-1 ring-line ring-inset">
            <div className="flex items-center justify-between gap-2">
              <RouteEnd
                code={airportCode(s.route.origin)}
                name={placeName(s.route.origin)}
                iso={s.route.origin.countryIso}
              />
              <MoveRight className="size-4 shrink-0 text-faint" />
              <RouteEnd
                code={airportCode(s.route.destination)}
                name={placeName(s.route.destination)}
                iso={s.route.destination.countryIso}
                right
              />
            </div>
            {progress && (
              <>
                <div className="relative mt-2 h-1.5 rounded-full bg-fg/10">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-accent-2 to-accent"
                    style={{ width: `${progress.fraction * 100}%` }}
                  />
                  <div
                    className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-solid shadow-[0_0_10px_var(--ft-accent)]"
                    style={{ left: `${progress.fraction * 100}%` }}
                  />
                </div>
                <div className="tabular mt-1.5 flex justify-between text-[11px] text-muted">
                  <span>{distText(progress.flownM, units)} flown</span>
                  <span>
                    {distText(progress.remainingM, units)} to go
                    {progress.etaS ? ` · ~${duration(progress.etaS)}` : ''}
                  </span>
                </div>
              </>
            )}
            {s.route.confidence === 'suspect' && (
              <div className="mt-1 text-[10.5px] font-medium text-warn">
                Route unconfirmed — aircraft is off the expected track
              </div>
            )}
          </div>
        ) : loading && ac.callsign ? (
          <Shimmer className="mt-3 h-[58px]" />
        ) : null}

        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <Metric
            icon={<Mountain className="size-3" />}
            label="Altitude"
            value={alt.fl ?? alt.text}
            sub={alt.fl ? `${alt.text} ${alt.unit}` : alt.unit}
            color={color}
          />
          <Metric
            icon={<Gauge className="size-3" />}
            label="Speed"
            value={speedText(ac.gsKt, units).replace(/ .*/, '')}
            sub={speedText(ac.gsKt, units).replace(/^[^ ]+ /, '') + ' ground'}
          />
          <Metric
            icon={<ArrowUp className={clsx('size-3', trend === 'descend' && 'rotate-180')} />}
            label="Vertical"
            value={vrateText(ac.baroRateFpm ?? ac.geomRateFpm, units).replace(/ (ft\/min|m\/s)$/, '')}
            sub={trend === 'level' ? 'steady' : (units === 'metric' ? 'm/s ' : 'ft/min ') + trend}
            tone={trend === 'climb' ? 'ok' : trend === 'descend' ? 'warn' : undefined}
          />
          {sky && (
            <Metric
              icon={<Ruler className="size-3" />}
              label="From you"
              value={distText(sky.distM, units)}
              sub={`${compassPoint(sky.bearingDeg)} · ${nf(sky.bearingDeg)}°`}
            />
          )}
          {sky && (
            <Metric
              icon={<Eye className="size-3" />}
              label="Look"
              value={`${nf(Math.max(0, sky.elevationDeg))}° up`}
              sub={lookHint(sky.elevationDeg)}
              tone={sky.elevationDeg >= 45 ? 'accent' : undefined}
            />
          )}
          <Metric
            icon={<Navigation className="size-3" style={{ transform: `rotate(${pose.trackDeg - 45}deg)` }} />}
            label="Heading"
            value={`${nf(pose.trackDeg)}°`}
            sub={compassPoint(pose.trackDeg)}
          />
        </div>

        <div className="tabular mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11.5px]">
          {ac.squawk && (
            <Kv
              k="Squawk"
              v={`${ac.squawk}${squawk && !squawk.emergency ? ` · ${squawk.label}` : ''}`}
              warn={track.emergency}
            />
          )}
          {ac.mach !== undefined && <Kv k="Mach" v={ac.mach.toFixed(2)} />}
          {ac.iasKt !== undefined && (
            <Kv k="IAS / TAS" v={`${nf(ac.iasKt)} / ${ac.tasKt !== undefined ? nf(ac.tasKt) : '—'} kt`} />
          )}
          {ac.navAltitudeMcpFt !== undefined && (
            <Kv
              k="Selected alt"
              v={
                altText(ac.navAltitudeMcpFt, units).fl ??
                `${altText(ac.navAltitudeMcpFt, units).text} ${altText(ac.navAltitudeMcpFt, units).unit}`
              }
            />
          )}
          {sky && sky.approach.inS > 0 && !sky.approach.receding && (
            <Kv
              k="Closest pass"
              v={`${distText(sky.approach.distM, units)} in ${duration(sky.approach.inS)}`}
              accent
            />
          )}
          {sky && sky.approach.receding && <Kv k="Status" v="Moving away" />}
          {ac.windKt !== undefined && ac.windDirDeg !== undefined && (
            <Kv k="Wind" v={`${nf(ac.windDirDeg)}° / ${nf(ac.windKt)} kt`} />
          )}
          {ac.oatC !== undefined && <Kv k="Outside air" v={`${nf(ac.oatC)} °C`} />}
          {ac.year && <Kv k="Built" v={String(ac.year)} />}
        </div>

        <div className="mt-3 flex items-center gap-1.5 border-t border-line pt-2.5 text-[10.5px] font-medium text-faint">
          <Radio className="size-3" />
          <span className="font-semibold text-muted">{SOURCE_LABELS[ac.source] ?? ac.source}</span>
          <span>·</span>
          <span>{ac.provider}</span>
          <span>·</span>
          <span>{timeAgo(age)}</span>
          <span className="ml-auto font-mono tracking-wide uppercase">{ac.hex}</span>
        </div>
        <div className="mt-1.5 text-center text-[10.5px] font-semibold tracking-wide text-accent/80">
          Click for full details & history
        </div>
      </div>
    </div>
  );
}

function RouteEnd({ code, name, iso, right }: { code: string; name: string; iso?: string; right?: boolean }) {
  return (
    <div className={clsx('min-w-0', right && 'text-right')}>
      <div
        className={clsx(
          'flex items-center gap-1.5 text-[17px] leading-none font-extrabold tracking-tight',
          right && 'justify-end',
        )}
      >
        {!right && <Flag iso={iso} className="text-[11px]" />}
        {code}
        {right && <Flag iso={iso} className="text-[11px]" />}
      </div>
      <div className="mt-0.5 truncate text-[11px] font-medium text-muted">{name}</div>
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
  sub,
  color,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  sub?: string;
  color?: string;
  tone?: 'ok' | 'warn' | 'accent';
}) {
  return (
    <div className="min-w-0 rounded-xl bg-fg/[0.045] px-2.5 py-2 ring-1 ring-line ring-inset">
      <div className="flex items-center gap-1 text-[9.5px] font-bold tracking-[0.1em] text-faint uppercase">
        {icon}
        {label}
      </div>
      <div
        className={clsx(
          'tabular mt-0.5 truncate text-[15px] leading-tight font-bold',
          tone === 'ok' && 'text-ok',
          tone === 'warn' && 'text-warn',
          tone === 'accent' && 'text-accent',
        )}
        style={color ? { color } : undefined}
      >
        {value}
      </div>
      {sub && <div className="tabular truncate text-[10.5px] text-muted">{sub}</div>}
    </div>
  );
}

function Kv({ k, v, warn, accent }: { k: string; v: string; warn?: boolean; accent?: boolean }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-2">
      <span className="shrink-0 text-faint">{k}</span>
      <span
        className={clsx('truncate font-semibold', warn ? 'text-danger' : accent ? 'text-accent' : 'text-fg')}
      >
        {v}
      </span>
    </div>
  );
}
