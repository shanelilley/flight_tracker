/**
 * First-person cockpit view.
 *
 * A full-screen overlay that renders the pilot's eye view: a windscreen
 * frame, a model-aware instrument panel (six-pack for light aircraft,
 * glass-cockpit style for airliners), a head-up strip with live flight data,
 * and mouse look-around (handled by the map camera controller). Esc exits.
 */

import { compassPoint, flightLevel, type Aircraft, type UnitSystem } from '@flight-tracker/shared';
import { motion } from 'motion/react';
import { useEffect, useMemo } from 'react';
import { useTicker } from '../hooks/useTicker';
import { altText, nf, speedText, vrateText } from '../lib/format';
import { zoneInfoAt, localTime, formatOffset, daypart } from '../lib/timezones';
import { currentPose, live, serverNow, type Track } from '../live/store';
import type { Kinematics, Pose } from '../live/motion';
import { airframeFor, type Airframe } from '../map/airframes';
import { startTerrainCache, stopTerrainCache, setCorridorTarget } from '../map/terrainCache';
import { useSetting } from '../state/settings';
import { getUi, useUi } from '../state/ui';
import { clsx } from 'clsx';

export function CockpitView() {
  const open = useUi((s) => s.cockpit);
  const selected = useUi((s) => s.selected);
  const track = selected ? live.tracks.get(selected) : undefined;

  // Esc exits the cockpit (the DetailPanel handler ignores Esc while the cockpit is open).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement)) {
        e.stopPropagation();
        getUi().setCockpit(false);
      }
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [open]);

  // Warm the terrain cache while the cockpit is open.
  useEffect(() => {
    if (!open) return;
    startTerrainCache();
    return () => {
      stopTerrainCache();
      setCorridorTarget(undefined);
    };
  }, [open]);

  if (!open || !track) return null;
  return <Cockpit track={track} />;
}

function Cockpit({ track }: { track: Track }) {
  const units = useSetting('units');
  useTicker(4); // 4 Hz instrument refresh
  const now = serverNow();
  const pose = currentPose(track, now);
  const ac = track.ac;

  // Feed the terrain prefetcher.
  useEffect(() => {
    setCorridorTarget({ lat: pose.lat, lon: pose.lon, heading: pose.trackDeg ?? 0 });
  }, [pose.lat, pose.lon, pose.trackDeg]);

  const airframe = useMemo(
    () => airframeFor(ac.typeCode, track.cls),
    [ac.typeCode, track.cls],
  );
  const zone = zoneInfoAt(pose.lat, pose.lon, now);
  const local = localTime(zone, now);
  const hour = Number(local.slice(0, 2));
  const day = daypart(hour);

  const glass = isGlassCockpit(track, airframe);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45 }}
      className="pointer-events-none absolute inset-0 z-40 select-none"
    >
      <WindscreenFrame />
      <HudStrip ac={ac} pose={pose} units={units} local={local} offset={formatOffset(zone.offsetMinutes)} day={day} />
      <div className="absolute inset-x-0 bottom-0 flex justify-center pb-3">
        {glass ? (
          <GlassPanel track={track} airframe={airframe} units={units} />
        ) : (
          <SixPack track={track} airframe={airframe} units={units} />
        )}
      </div>
      <div className="absolute top-[84px] left-1/2 -translate-x-1/2 rounded-full bg-black/45 px-3 py-1 text-[11px] font-medium text-white/85 backdrop-blur">
        Drag to look around · Esc to exit cockpit
      </div>
    </motion.div>
  );
}

function isGlassCockpit(track: Track, airframe: Airframe | undefined): boolean {
  if (track.cls === 'light' || track.cls === 'turboprop') return false;
  return !!airframe;
}

// --- Windscreen ------------------------------------------------------------------------------

function WindscreenFrame() {
  return (
    <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
      {/* A-pillars */}
      <path d="M0,0 L14,0 L4,100 L0,100 Z" fill="rgba(10,12,16,0.88)" />
      <path d="M100,0 L86,0 L96,100 L100,100 Z" fill="rgba(10,12,16,0.88)" />
      {/* Centre strut */}
      <path d="M49.6,0 L50.4,0 L50.2,26 L49.8,26 Z" fill="rgba(10,12,16,0.55)" />
      {/* Glareshade */}
      <path d="M0,0 L100,0 L100,7 Q50,13 0,7 Z" fill="rgba(10,12,16,0.9)" />
      {/* Coaming shadow */}
      <path d="M0,100 L100,100 L100,96 Q50,90 0,96 Z" fill="rgba(10,12,16,0.6)" />
    </svg>
  );
}

// --- HUD strip ---------------------------------------------------------------------------------

function HudStrip({
  ac,
  pose,
  units,
  local,
  offset,
  day,
}: {
  ac: Aircraft;
  pose: Pose;
  units: UnitSystem;
  local: string;
  offset: string;
  day: string;
}) {
  const hdg = pose.trackDeg ?? 0;
  const alt = pose.altFt;
  return (
    <div className="absolute top-[84px] right-3 flex flex-col items-end gap-1.5 text-right">
      <div className="rounded-2xl bg-black/45 px-3 py-1.5 backdrop-blur">
        <div className="text-[22px] leading-none font-black text-white tabular">{local}</div>
        <div className="mt-0.5 text-[10px] font-medium text-white/70">
          {offset} · {day}
        </div>
      </div>
      <div className="flex gap-1.5">
        <HudChip label="GS" value={speedText(ac.gsKt ?? 0, units)} />
        <HudChip label="ALT" value={alt == null ? '—' : altText(alt, units, ac.onGround).text} />
        <HudChip label="HDG" value={`${nf(hdg).padStart(3, '0')}° ${compassPoint(hdg)}`} />
        <HudChip label="V/S" value={vrateText(ac.baroRateFpm ?? ac.geomRateFpm ?? 0, units)} />
      </div>
      {ac.squawk && (
        <div className="rounded-xl bg-black/45 px-2.5 py-1 text-[11px] font-bold text-amber-300 backdrop-blur tabular">
          SQWK {ac.squawk}
        </div>
      )}
    </div>
  );
}

function HudChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-black/45 px-2.5 py-1 backdrop-blur">
      <div className="text-[9px] font-semibold tracking-widest text-white/55">{label}</div>
      <div className="text-[13px] leading-tight font-bold text-white tabular">{value}</div>
    </div>
  );
}

// --- Instrument panels --------------------------------------------------------------------------

function PanelShell({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={clsx(
        'pointer-events-auto flex items-end gap-2 rounded-3xl border border-white/10 bg-[#14171c]/92 p-2.5 shadow-2xl backdrop-blur-md',
        className,
      )}
    >
      {children}
    </div>
  );
}

function Bezel({
  label,
  size = 108,
  children,
}: {
  label: string;
  size?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className="relative rounded-full border-[3px] border-[#2a2f38] bg-[#0b0d10] shadow-[inset_0_2px_10px_rgba(0,0,0,0.8)]"
        style={{ width: size, height: size }}
      >
        {children}
      </div>
      <div className="text-[9px] font-semibold tracking-widest text-white/50">{label}</div>
    </div>
  );
}

/** Classic six-pack: airspeed, attitude, altimeter, turn coordinator (light/turboprop). */
function SixPack({ track, airframe, units }: { track: Track; airframe: Airframe | undefined; units: UnitSystem }) {
  const ac = track.ac;
  const k = track.k;
  const ias = ac.iasKt ?? k.gsKt ?? 0;
  const alt = k.altFt ?? 0;
  const hdg = k.trackDeg ?? 0;
  const vrate = k.vrateFpm ?? 0;
  const pitch = pitchFromVrate(k);
  const roll = rollOf(ac);

  return (
    <PanelShell>
      <Bezel label="AIRSPEED">
        <DialSvg size={102}>
          <RadialScale ticks={9} label={speedText(ias, units)} unit="KT" />
        </DialSvg>
      </Bezel>
      <Bezel label="ATTITUDE">
        <AttitudeBall pitch={pitch} roll={roll} />
      </Bezel>
      <Bezel label="ALTIMETER">
        <Altimeter altFt={alt} units={units} />
      </Bezel>
      <Bezel label="HEADING">
        <HeadingDial hdg={hdg} />
      </Bezel>
      <Bezel label="VERT SPEED" size={92}>
        <VsiDial vrate={vrate} units={units} />
      </Bezel>
      <div className="mb-6 flex flex-col gap-1 pl-1">
        <MiniReadout label="TYPE" value={airframe ? airframe.id : (ac.typeCode ?? '—')} />
        <MiniReadout label="MACH" value={ac.mach != null ? ac.mach.toFixed(2) : '—'} />
        <MiniReadout label="TAS" value={ac.tasKt != null ? `${nf(ac.tasKt)} kt` : '—'} />
      </div>
    </PanelShell>
  );
}

/** Glass-cockpit style: primary flight display + engine/autopilot readouts. */
function GlassPanel({ track, airframe, units }: { track: Track; airframe: Airframe | undefined; units: UnitSystem }) {
  const ac = track.ac;
  const k = track.k;
  const ias = ac.iasKt ?? k.gsKt ?? 0;
  const alt = k.altFt ?? 0;
  const hdg = k.trackDeg ?? 0;
  const vrate = k.vrateFpm ?? 0;
  const pitch = pitchFromVrate(k);
  const roll = rollOf(ac);
  const engines = airframe?.engines.length ?? 2;

  return (
    <PanelShell className="gap-3">
      {/* PFD */}
      <div className="relative h-[150px] w-[220px] overflow-hidden rounded-xl border border-[#2a2f38] bg-[#0b0d10]">
        <PfdSky pitch={pitch} roll={roll} />
        <div className="absolute top-1.5 left-1/2 -translate-x-1/2 rounded bg-[#0b0d10]/80 px-1.5 text-[11px] font-bold text-cyan-300 tabular">
          {nf(hdg).padStart(3, '0')}°
        </div>
        <div className="absolute top-1/2 left-1.5 -translate-y-1/2 rounded bg-[#0b0d10]/80 px-1.5 py-0.5 text-[12px] font-bold text-lime-300 tabular">
          {speedText(ias, units)}
        </div>
        <div className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded bg-[#0b0d10]/80 px-1.5 py-0.5 text-right text-[12px] font-bold text-lime-300 tabular">
          {alt == null ? '—' : alt >= 10000 ? flightLevel(alt) : nf(alt)}
          <div className="text-[8px] font-semibold text-white/50">{alt >= 10000 ? '' : 'FT'}</div>
        </div>
        <div className="absolute right-1.5 bottom-1.5 rounded bg-[#0b0d10]/80 px-1.5 text-[10px] font-bold text-amber-300 tabular">
          {vrateText(vrate, units)}
        </div>
      </div>
      {/* ND-ish column */}
      <div className="flex h-[150px] w-[150px] flex-col gap-1">
        <div className="grid flex-1 grid-cols-2 gap-1">
          <GlassCell label="MCP ALT" value={ac.navAltitudeMcpFt != null ? nf(ac.navAltitudeMcpFt) : '—'} />
          <GlassCell label="MCP HDG" value={ac.navHeadingDeg != null ? nf(ac.navHeadingDeg).padStart(3, '0') : '—'} />
          <GlassCell label="QNH" value={ac.navQnhHpa != null ? `${nf(ac.navQnhHpa)} hPa` : '—'} />
          <GlassCell label="SQUAWK" value={ac.squawk ?? '—'} tone={ac.squawk ? 'amber' : undefined} />
        </div>
        <div className="grid grid-cols-3 gap-1">
          <GlassCell label="WIND" value={ac.windDirDeg != null && ac.windKt != null ? `${nf(ac.windDirDeg).padStart(3, '0')}°/${nf(ac.windKt)}` : '—'} />
          <GlassCell label="OAT" value={ac.oatC != null ? `${nf(ac.oatC)}°C` : '—'} />
          <GlassCell label="TAT" value={ac.tatC != null ? `${nf(ac.tatC)}°C` : '—'} />
        </div>
        <div className="flex items-center justify-center gap-1 rounded-lg bg-[#0b0d10] py-1">
          {Array.from({ length: engines }, (_, i) => (
            <div key={i} className="size-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
          ))}
          <span className="ml-1 text-[9px] font-semibold tracking-widest text-white/50">
            {airframe ? airframe.id : 'ENG'}
          </span>
        </div>
      </div>
      {/* Autopilot modes */}
      <div className="flex h-[150px] w-[110px] flex-col gap-1 overflow-hidden">
        {(ac.navModes ?? []).slice(0, 6).map((m, i) => (
          <div key={i} className="rounded bg-[#0b0d10] px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
            {m}
          </div>
        ))}
        {(!ac.navModes || ac.navModes.length === 0) && (
          <div className="rounded bg-[#0b0d10] px-1.5 py-0.5 text-[10px] font-semibold text-white/40">
            MANUAL FLIGHT
          </div>
        )}
      </div>
    </PanelShell>
  );
}

function GlassCell({ label, value, tone }: { label: string; value: string; tone?: 'amber' }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg bg-[#0b0d10] px-1 py-0.5">
      <div className="text-[8px] font-semibold tracking-widest text-white/45">{label}</div>
      <div className={clsx('text-[11px] font-bold tabular', tone === 'amber' ? 'text-amber-300' : 'text-white')}>
        {value}
      </div>
    </div>
  );
}

function MiniReadout({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-[#0b0d10] px-2 py-1">
      <div className="text-[8px] font-semibold tracking-widest text-white/45">{label}</div>
      <div className="text-[11px] font-bold text-white tabular">{value}</div>
    </div>
  );
}

// --- Dial primitives ----------------------------------------------------------------------------

function DialSvg({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="absolute inset-0">
      {children}
    </svg>
  );
}

function RadialScale({ ticks, label, unit }: { ticks: number; label: string; unit: string }) {
  const marks = [];
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2 - Math.PI / 2;
    const x1 = 50 + Math.cos(a) * 40;
    const y1 = 50 + Math.sin(a) * 40;
    const x2 = 50 + Math.cos(a) * 45;
    const y2 = 50 + Math.sin(a) * 45;
    marks.push(<line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#8b93a1" strokeWidth={2} />);
  }
  return (
    <g>
      {marks}
      <text x={50} y={46} textAnchor="middle" fill="#e8ecf2" fontSize={16} fontWeight={800} className="tabular">
        {label}
      </text>
      <text x={50} y={60} textAnchor="middle" fill="#8b93a1" fontSize={9} fontWeight={700}>
        {unit}
      </text>
    </g>
  );
}

function AttitudeBall({ pitch, roll }: { pitch: number; roll: number }) {
  const p = Math.max(-30, Math.min(30, pitch));
  const shift = p * 1.4;
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0">
      <defs>
        <clipPath id="att-clip">
          <circle cx={50} cy={50} r={44} />
        </clipPath>
      </defs>
      <g clipPath="url(#att-clip)" transform={`rotate(${-roll} 50 50)`}>
        <rect x={-50} y={-60 + shift} width={200} height={110} fill="#3b82c4" />
        <rect x={-50} y={50 + shift} width={200} height={110} fill="#7a5230" />
        <line x1={-50} y1={50 + shift} x2={150} y2={50 + shift} stroke="#fff" strokeWidth={1.5} />
        {[-20, -10, 10, 20].map((d) => (
          <line
            key={d}
            x1={50 - (Math.abs(d) === 10 ? 10 : 16)}
            y1={50 + shift - d * 1.4}
            x2={50 + (Math.abs(d) === 10 ? 10 : 16)}
            y2={50 + shift - d * 1.4}
            stroke="#fff"
            strokeWidth={1}
          />
        ))}
      </g>
      {/* Fixed aircraft symbol */}
      <path d="M28,50 L42,50 L46,56 M72,50 L58,50 L54,56" stroke="#ffd400" strokeWidth={3} fill="none" strokeLinecap="round" />
      <circle cx={50} cy={50} r={2.5} fill="#ffd400" />
      <circle cx={50} cy={50} r={44} fill="none" stroke="#2a2f38" strokeWidth={3} />
    </svg>
  );
}

function Altimeter({ altFt, units }: { altFt: number; units: UnitSystem }) {
  const hundreds = ((altFt % 100) + 100) % 100;
  const thousands = ((altFt % 1000) + 1000) % 1000;
  const aLong = (hundreds / 100) * 360 - 90;
  const aShort = (thousands / 1000) * 360 - 90;
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0">
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        return (
          <text
            key={i}
            x={50 + Math.cos(a) * 34}
            y={50 + Math.sin(a) * 34 + 4}
            textAnchor="middle"
            fill="#e8ecf2"
            fontSize={11}
            fontWeight={700}
          >
            {i}
          </text>
        );
      })}
      <line
        x1={50}
        y1={50}
        x2={50 + Math.cos((aShort * Math.PI) / 180) * 22}
        y2={50 + Math.sin((aShort * Math.PI) / 180) * 22}
        stroke="#e8ecf2"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <line
        x1={50}
        y1={50}
        x2={50 + Math.cos((aLong * Math.PI) / 180) * 34}
        y2={50 + Math.sin((aLong * Math.PI) / 180) * 34}
        stroke="#e8ecf2"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <circle cx={50} cy={50} r={4} fill="#8b93a1" />
      <text x={50} y={72} textAnchor="middle" fill="#8b93a1" fontSize={8} fontWeight={700}>
        {units === 'metric' ? 'FT ×100' : 'FT'}
      </text>
    </svg>
  );
}

function HeadingDial({ hdg }: { hdg: number }) {
  const marks = [];
  for (let i = 0; i < 36; i++) {
    const a = ((i * 10 - hdg) * Math.PI) / 180 - Math.PI / 2;
    const major = i % 9 === 0;
    const r1 = major ? 36 : 40;
    marks.push(
      <line
        key={i}
        x1={50 + Math.cos(a) * r1}
        y1={50 + Math.sin(a) * r1}
        x2={50 + Math.cos(a) * 45}
        y2={50 + Math.sin(a) * 45}
        stroke={major ? '#e8ecf2' : '#5b6472'}
        strokeWidth={major ? 2 : 1}
      />,
    );
    if (major) {
      const label = ['N', '03', '06', '09', 'E', '12', '15', '18', 'S', '21', '24', '27', 'W', '30', '33'][i / 9];
      marks.push(
        <text
          key={`t${i}`}
          x={50 + Math.cos(a) * 28}
          y={50 + Math.sin(a) * 28 + 3.5}
          textAnchor="middle"
          fill={label === 'N' ? '#ffd400' : '#e8ecf2'}
          fontSize={9}
          fontWeight={800}
        >
          {label}
        </text>,
      );
    }
  }
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0">
      {marks}
      <path d="M50,14 L46,22 L54,22 Z" fill="#ffd400" />
      <path d="M50,86 L47,79 L53,79 Z" fill="#8b93a1" />
    </svg>
  );
}

function VsiDial({ vrate, units }: { vrate: number; units: UnitSystem }) {
  // Map ±2000 fpm to a full circle; needle points right at level.
  const clamped = Math.max(-2000, Math.min(2000, vrate));
  const a = (clamped / 2000) * 180; // degrees, 0 = right (3 o'clock)
  const rad = (a * Math.PI) / 180;
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0">
      {[-90, -45, 0, 45, 90].map((d) => {
        const r = ((d - 90) * Math.PI) / 180;
        return (
          <text
            key={d}
            x={50 + Math.cos(r) * 34}
            y={50 + Math.sin(r) * 34 + 3}
            textAnchor="middle"
            fill="#8b93a1"
            fontSize={8}
            fontWeight={700}
          >
            {d === 0 ? '0' : d > 0 ? `↑${d / 45}` : `↓${-d / 45}`}
          </text>
        );
      })}
      <line
        x1={50}
        y1={50}
        x2={50 + Math.cos(rad) * 36}
        y2={50 + Math.sin(rad) * 36}
        stroke="#e8ecf2"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <circle cx={50} cy={50} r={3.5} fill="#8b93a1" />
      <text x={50} y={70} textAnchor="middle" fill="#8b93a1" fontSize={7} fontWeight={700}>
        {units === 'metric' ? 'M/MIN' : 'K/MIN'}
      </text>
    </svg>
  );
}

function PfdSky({ pitch, roll }: { pitch: number; roll: number }) {
  const p = Math.max(-25, Math.min(25, pitch));
  const shift = p * 2.2;
  return (
    <svg viewBox="0 0 220 150" className="absolute inset-0 size-full" preserveAspectRatio="none">
      <defs>
        <clipPath id="pfd-clip">
          <rect x={0} y={0} width={220} height={150} rx={10} />
        </clipPath>
      </defs>
      <g clipPath="url(#pfd-clip)" transform={`rotate(${-roll} 110 75)`}>
        <rect x={-110} y={-160 + shift} width={440} height={235} fill="#1d6fb8" />
        <rect x={-110} y={75 + shift} width={440} height={235} fill="#8a5a2b" />
        <line x1={-110} y1={75 + shift} x2={330} y2={75 + shift} stroke="#fff" strokeWidth={2} />
        {[-20, -10, 10, 20].map((d) => (
          <g key={d}>
            <line x1={85} y1={75 + shift - d * 2.2} x2={135} y2={75 + shift - d * 2.2} stroke="#fff" strokeWidth={1.2} />
            <text x={140} y={75 + shift - d * 2.2 + 3} fill="#fff" fontSize={8} fontWeight={700}>
              {Math.abs(d)}
            </text>
          </g>
        ))}
      </g>
      {/* Roll pointer */}
      <g transform={`rotate(${-roll} 110 75)`}>
        <path d="M110,10 L105,18 L115,18 Z" fill="#fff" />
      </g>
      {/* Flight path marker */}
      <circle cx={110} cy={75} r={5} fill="none" stroke="#ffd400" strokeWidth={2} />
      <line x1={92} y1={75} x2={105} y2={75} stroke="#ffd400" strokeWidth={2} />
      <line x1={115} y1={75} x2={128} y2={75} stroke="#ffd400" strokeWidth={2} />
      <line x1={110} y1={70} x2={110} y2={80} stroke="#ffd400" strokeWidth={2} />
    </svg>
  );
}

// --- Derived values ------------------------------------------------------------------------------

function pitchFromVrate(k: Kinematics): number {
  // Rough pitch estimate: 500 fpm ≈ 5° at typical climb speeds.
  const vr = k.vrateFpm ?? 0;
  const gs = Math.max(120, k.gsKt ?? 250);
  return Math.max(-20, Math.min(20, (vr / 100) * (250 / gs) * 2));
}

function rollOf(ac: Aircraft): number {
  if (ac.rollDeg != null) return Math.max(-45, Math.min(45, ac.rollDeg));
  return 0;
}