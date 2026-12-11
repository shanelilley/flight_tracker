import clsx from 'clsx';
import {
  BookOpen,
  Crosshair,
  ExternalLink,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Route,
  Satellite,
  Search,
  Users,
  Waves,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { setThemeOverride } from '../lib/theme';
import { flyToMemorial } from '../map/controller';
import { altitudeGradientCss } from '../map/palette';
import { Flag, IconButton, Pill, SectionTitle, Segmented, Stat } from '../components/ui';
import {
  AFTERMATH,
  DEBRIS,
  END,
  FACTS,
  HANDSHAKES,
  KEY_POINTS,
  LEGACY,
  NATIONALITIES,
  SEARCH_AREAS,
  SOURCES,
  START,
  STATUS_LABEL,
  TIMELINE,
  formatMyt,
  formatUtc,
  phaseAt,
  sampleAt,
  type PathStatus,
  type TimelineEvent,
} from './mh370';
import { ALT_EXAGGERATION } from './scene';
import { SPEEDS, getMemorial, useMemorial } from './store';
import { wreckImageUrl } from './wreck';

const STATUS_COLOR: Record<PathStatus, string> = {
  recorded: 'var(--ft-accent)',
  radar: 'var(--ft-warn)',
  reconstructed: 'var(--ft-accent-2)',
  speculative: 'var(--ft-danger)',
};
const STATUS_DASH: Record<PathStatus, string | undefined> = {
  recorded: undefined,
  radar: '10 5',
  reconstructed: '5 5',
  speculative: '2 4',
};
const TONE_COLOR = {
  accent: 'var(--ft-accent)',
  warn: 'var(--ft-warn)',
  danger: 'var(--ft-danger)',
} as const;

const SOULS = NATIONALITIES.reduce((n, c) => n + c.count, 0);

/** Index of the last timeline event at or before t. */
const eventIndexAt = (t: number): number => {
  let idx = -1;
  TIMELINE.forEach((e, i) => {
    if (e.t <= t) idx = i;
  });
  return idx;
};

function selectEvent(ev: TimelineEvent): void {
  const m = getMemorial();
  m.pause();
  m.seek(ev.t);
  m.setFocus(ev.id);
  if (ev.pos) flyToMemorial(ev.pos);
}

/** The MH370 memorial: panel, replay bar, legend and opening title. */
export function Memorial() {
  const open = useMemorial((s) => s.open);
  const nonce = useMemorial((s) => s.nonce);

  // A night ocean suits a memorial, whatever the user's theme; theirs returns on close.
  useEffect(() => {
    if (!open) return;
    setThemeOverride('dark');
    return () => setThemeOverride(undefined);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement)) getMemorial().close();
      if (
        e.key === ' ' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        const m = getMemorial();
        if (m.playing) m.pause();
        else m.play();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <AnimatePresence>
      {open && <MemorialPanel key="memorial-panel" />}
      {open && <ReplayBar key="memorial-replay" />}
      {open && <Legend key="memorial-legend" />}
      {open && <Intro key={`memorial-intro-${nonce}`} />}
    </AnimatePresence>
  );
}

function Intro() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setShow(false), 5200);
    return () => clearTimeout(id);
  }, []);
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 1.6 } }}
          transition={{ duration: 1.4 }}
          className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-[radial-gradient(ellipse_at_center,rgb(2_6_16/0.55),transparent_70%)] px-6 text-center"
          aria-hidden
        >
          <div>
            <motion.div
              initial={{ opacity: 0, letterSpacing: '0.6em' }}
              animate={{ opacity: 1, letterSpacing: '0.32em' }}
              transition={{ duration: 2.4, ease: [0.2, 0.8, 0.2, 1] }}
              className="text-[11px] font-bold text-white/70 uppercase"
            >
              8 March 2014 · Kuala Lumpur → Beijing
            </motion.div>
            <motion.h2
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.6, delay: 0.5 }}
              className="mt-3 text-[clamp(28px,5vw,54px)] leading-none font-black tracking-tight text-white drop-shadow-[0_4px_30px_rgb(0_0_0/0.8)]"
            >
              In memory of the 239
            </motion.h2>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1.6, delay: 1.3 }}
              className="mt-3 text-sm font-medium text-white/80"
            >
              passengers and crew of Malaysia Airlines Flight 370
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function MemorialPanel() {
  const hero = useMemo(() => wreckImageUrl(560), []);
  return (
    <motion.aside
      initial={{ x: 480, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 480, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 200, damping: 30, delay: 0.3 }}
      aria-label="MH370 memorial"
      className={clsx(
        'glass absolute z-30 flex flex-col overflow-hidden rounded-3xl',
        'inset-x-3 top-[52vh] bottom-[148px]',
        'min-[900px]:inset-x-auto min-[900px]:top-[76px] min-[900px]:right-3 min-[900px]:bottom-12 min-[900px]:w-[440px]',
      )}
    >
      <div className="relative h-[210px] shrink-0 overflow-hidden bg-[radial-gradient(ellipse_at_50%_55%,#12304a,#050b16_75%)]">
        <motion.img
          src={hero}
          alt="Artist's impression of the wreckage of 9M-MRO on the ocean surface"
          initial={{ opacity: 0, scale: 1.25, rotate: -4 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ duration: 2.2, ease: [0.2, 0.8, 0.2, 1] }}
          className="absolute top-1/2 left-1/2 size-[300px] -translate-x-1/2 -translate-y-[52%] object-contain"
        />
        <div className="absolute inset-0 bg-linear-to-t from-[var(--ft-solid)] via-transparent to-transparent" />
        <div className="absolute top-3 left-3 flex flex-col items-start gap-1">
          <Pill tone="danger">
            <Heart className="size-3" /> In memoriam
          </Pill>
          <span className="rounded-full bg-black/40 px-2 py-0.5 text-[9.5px] font-medium text-white/70 italic backdrop-blur">
            Artist’s impression · never found
          </span>
        </div>
        <div className="absolute top-2.5 right-2.5 flex gap-1">
          <IconButton
            label="Fly to presumed resting place"
            size="sm"
            className="bg-black/35 text-white backdrop-blur hover:bg-black/55 hover:text-white"
            onClick={() => flyToMemorial('wreck')}
          >
            <Crosshair className="size-4" />
          </IconButton>
          <IconButton
            label="Show the whole route"
            size="sm"
            className="bg-black/35 text-white backdrop-blur hover:bg-black/55 hover:text-white"
            onClick={() => flyToMemorial('route')}
          >
            <Route className="size-4" />
          </IconButton>
          <IconButton
            label="Close memorial"
            size="sm"
            className="bg-black/35 text-white backdrop-blur hover:bg-black/55 hover:text-white"
            onClick={() => getMemorial().close()}
          >
            <X className="size-4" />
          </IconButton>
        </div>
        <div className="absolute inset-x-0 bottom-0 px-5 pb-3">
          <h2 className="text-[30px] leading-none font-black tracking-tight">MH370</h2>
          <div className="mt-1 text-[13px] font-medium text-muted">
            Malaysia Airlines · Boeing 777-200ER · 9M-MRO
          </div>
        </div>
      </div>

      <div className="scroll-thin flex-1 space-y-5 overflow-y-auto px-5 pt-3 pb-6">
        <p className="text-[13px] leading-relaxed text-muted">
          On 8 March 2014, Malaysia Airlines Flight 370 left Kuala Lumpur for Beijing with{' '}
          <strong className="text-fg">239 people</strong> on board. Less than forty minutes later it fell
          silent over the South China Sea. Military radar and seven satellite “handshakes” show it turned back
          and flew on for about seven more hours, ending in the remote southern Indian Ocean. Despite the
          largest search in aviation history, the main wreckage has never been found.
        </p>

        <div className="grid grid-cols-2 gap-2">
          {FACTS.map((f) => (
            <Stat
              key={f.label}
              label={f.label}
              value={f.value}
              sub={f.sub}
              tone={f.label === 'On board' ? 'danger' : undefined}
            />
          ))}
        </div>

        <Souls />
        <Timeline />
        <AltitudeProfile />
        <Handshakes />
        <DebrisList />
        <TheSearch />

        <section>
          <SectionTitle>What changed</SectionTitle>
          <ul className="space-y-1.5 text-[12.5px] leading-snug text-muted">
            {LEGACY.map((l) => (
              <li key={l} className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                {l}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <SectionTitle right={<BookOpen className="size-3.5 text-faint" />}>Read more</SectionTitle>
          <div className="space-y-1">
            {SOURCES.map((s) => (
              <a
                key={s.url}
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className="group flex items-start gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-hover"
              >
                <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-faint group-hover:text-accent" />
                <span className="min-w-0">
                  <span className="block text-[12.5px] leading-snug font-semibold group-hover:text-accent">
                    {s.title}
                  </span>
                  <span className="block text-[11px] text-faint">{s.by}</span>
                </span>
              </a>
            ))}
          </div>
        </section>

        <Candle />
      </div>
    </motion.aside>
  );
}

function Souls() {
  const max = NATIONALITIES[0]!.count;
  return (
    <section>
      <SectionTitle right={<Users className="size-3.5 text-faint" />}>
        {SOULS} souls · {NATIONALITIES.length} nations
      </SectionTitle>
      <div className="space-y-1">
        {NATIONALITIES.map((n, i) => (
          <div key={n.iso} className="flex items-center gap-2 text-[12px]">
            <Flag iso={n.iso} className="text-[13px]" />
            <span className="w-[92px] shrink-0 truncate font-medium">{n.name}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fg/[0.06]">
              <motion.div
                className="h-full rounded-full bg-linear-to-r from-accent to-accent-2"
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(2, (n.count / max) * 100)}%` }}
                transition={{ duration: 1.1, delay: 0.6 + i * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
              />
            </div>
            <span className="tabular w-7 text-right font-semibold">{n.count}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-faint">
        227 passengers and 12 Malaysian crew. Counts by nationality as published by Malaysia Airlines; some
        travelled on another country’s passport.
      </p>
    </section>
  );
}

function Timeline() {
  const current = useMemorial((s) => eventIndexAt(s.t));
  const focus = useMemorial((s) => s.focus);
  return (
    <section>
      <SectionTitle right={<span className="text-[10.5px] text-faint">Times in UTC · MYT = UTC+8</span>}>
        The last flight
      </SectionTitle>
      <ol className="relative space-y-0.5 before:absolute before:top-2 before:bottom-2 before:left-[7px] before:w-px before:bg-line">
        {TIMELINE.map((e, i) => {
          const past = i <= current;
          const active = focus ? focus === e.id : i === current;
          const color = e.tone ? TONE_COLOR[e.tone] : 'var(--ft-muted)';
          return (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => selectEvent(e)}
                className={clsx(
                  'relative flex w-full gap-3 rounded-xl py-1.5 pr-2 pl-0 text-left transition-colors hover:bg-hover',
                  active && 'bg-fg/[0.05]',
                )}
              >
                <span
                  className="relative z-10 mt-1 size-[15px] shrink-0 rounded-full border-2 border-[var(--ft-solid)] transition-all"
                  style={{
                    background: past ? color : 'var(--ft-line)',
                    boxShadow: active
                      ? `0 0 0 3px color-mix(in oklab, ${color} 30%, transparent)`
                      : undefined,
                  }}
                />
                <span className="min-w-0">
                  <span className="flex items-baseline gap-2">
                    <span
                      className="tabular text-[11px] font-bold"
                      style={{ color: past ? color : undefined }}
                    >
                      {e.time}
                    </span>
                    <span className={clsx('text-[12.5px] leading-snug font-semibold', !past && 'text-muted')}>
                      {e.title}
                    </span>
                  </span>
                  <AnimatePresence initial={false}>
                    {active && (
                      <motion.span
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="block overflow-hidden text-[12px] leading-snug text-muted"
                      >
                        <span className="block pt-1">{e.body}</span>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const CHART_W = 1000;
const CHART_H = 120;
const MAX_FT = 40000;
const cx = (t: number) => ((t - START) / (END - START)) * CHART_W;
const cy = (ft: number) => CHART_H - (ft / MAX_FT) * CHART_H;

function AltitudeProfile() {
  const segments = useMemo(() => {
    const out: Array<{ status: PathStatus; d: string }> = [];
    for (let i = 1; i < KEY_POINTS.length; i++) {
      const a = KEY_POINTS[i - 1]!;
      const b = KEY_POINTS[i]!;
      const seg = `M${cx(a.t).toFixed(1)} ${cy(a.altFt).toFixed(1)}L${cx(b.t).toFixed(1)} ${cy(b.altFt).toFixed(1)}`;
      const last = out[out.length - 1];
      if (last && last.status === b.status) last.d += seg.replace(/^M[^L]+/, '');
      else out.push({ status: b.status, d: seg });
    }
    return out;
  }, []);
  const area = useMemo(
    () =>
      `M0 ${CHART_H}` +
      KEY_POINTS.map((p) => `L${cx(p.t).toFixed(1)} ${cy(p.altFt).toFixed(1)}`).join('') +
      `L${CHART_W} ${CHART_H}Z`,
    [],
  );
  const hours = useMemo(() => {
    const out: number[] = [];
    const first = Math.ceil(START / 3_600_000) * 3_600_000;
    for (let t = first; t <= END; t += 3_600_000) out.push(t);
    return out;
  }, []);
  return (
    <section>
      <SectionTitle right={<span className="text-[10.5px] text-faint">feet · click to replay from</span>}>
        Altitude profile
      </SectionTitle>
      <div className="relative rounded-xl bg-fg/[0.04] p-2 pb-6 pl-8 ring-1 ring-line ring-inset">
        {[10000, 20000, 30000, 40000].map((ft) => (
          <span
            key={ft}
            className="tabular absolute left-2 -translate-y-1/2 text-[9.5px] text-faint"
            style={{ top: `calc(8px + ${((cy(ft) + 8) / (CHART_H + 8)) * 102}px)` }}
          >
            {ft / 1000}k
          </span>
        ))}
        <svg
          viewBox={`0 -8 ${CHART_W} ${CHART_H + 8}`}
          className="h-[102px] w-full cursor-crosshair overflow-visible"
          preserveAspectRatio="none"
          role="img"
          aria-label="Altitude of MH370 over time"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            getMemorial().seek(START + ((e.clientX - r.left) / r.width) * (END - START));
          }}
        >
          <defs>
            <linearGradient id="mh370-alt" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--ft-accent)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--ft-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[10000, 20000, 30000, 40000].map((ft) => (
            <g key={ft}>
              <line
                x1={0}
                x2={CHART_W}
                y1={cy(ft)}
                y2={cy(ft)}
                stroke="var(--ft-line)"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
          <path d={area} fill="url(#mh370-alt)" />
          {segments.map((s, i) => (
            <path
              key={i}
              d={s.d}
              fill="none"
              stroke={STATUS_COLOR[s.status]}
              strokeWidth={2.2}
              strokeDasharray={STATUS_DASH[s.status]}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          ))}
          <ChartCursor />
        </svg>
        <div className="absolute right-2 bottom-1.5 left-8">
          {hours.map((t) => (
            <span
              key={t}
              className="tabular absolute -translate-x-1/2 text-[9.5px] text-faint"
              style={{ left: `${(cx(t) / CHART_W) * 100}%` }}
            >
              {new Date(t).toISOString().slice(11, 16)}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-faint">
        Only the first 39 minutes are known precisely. Military radar heights were unreliable, and the cruise
        level after the turn back is an assumption. Fuel ran out shortly before 00:19 UTC; frequency data from
        the final handshake indicate a steep, accelerating descent. On the globe, altitude is exaggerated ×
        {ALT_EXAGGERATION}.
      </p>
    </section>
  );
}

function ChartCursor() {
  const t = useMemorial((s) => s.t);
  const s = sampleAt(t);
  return (
    <g pointerEvents="none">
      <line
        x1={cx(t)}
        x2={cx(t)}
        y1={0}
        y2={CHART_H}
        stroke="var(--ft-fg)"
        strokeOpacity={0.45}
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={cx(t)}
        cy={cy(s.altFt)}
        r={5}
        fill={STATUS_COLOR[s.status]}
        stroke="var(--ft-solid)"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

function Handshakes() {
  return (
    <section>
      <SectionTitle right={<Satellite className="size-3.5 text-faint" />}>Satellite handshakes</SectionTitle>
      <p className="mb-2 text-[12px] leading-snug text-muted">
        After the radar lost it, the only trace of MH370 is seven automatic exchanges with the Inmarsat-3 F1
        satellite. The signal’s timing (BTO) gives the distance to the satellite, placing the aircraft on an
        arc; the frequency offset (BFO) showed it went south.
      </p>
      <div className="overflow-hidden rounded-xl ring-1 ring-line ring-inset">
        <table className="tabular w-full text-[12px]">
          <thead className="bg-fg/[0.04] text-[10px] tracking-[0.08em] text-faint uppercase">
            <tr>
              <th className="px-2.5 py-1.5 text-left font-bold">Arc</th>
              <th className="px-2.5 py-1.5 text-left font-bold">UTC</th>
              <th className="px-2.5 py-1.5 text-right font-bold">BTO µs</th>
              <th className="px-2.5 py-1.5 text-right font-bold">BFO Hz</th>
            </tr>
          </thead>
          <tbody>
            {HANDSHAKES.map((h) => (
              <tr
                key={h.n}
                onClick={() => {
                  const m = getMemorial();
                  m.pause();
                  m.seek(h.t);
                }}
                className={clsx(
                  'cursor-pointer border-t border-line hover:bg-hover',
                  h.n === 7 && 'text-danger',
                )}
              >
                <td className="px-2.5 py-1.5 font-bold">{h.n}</td>
                <td className="px-2.5 py-1.5">{formatUtc(h.t, true).replace(' UTC', '')}</td>
                <td className="px-2.5 py-1.5 text-right">{h.btoUs.toLocaleString('en-GB')}</td>
                <td className="px-2.5 py-1.5 text-right">{h.bfoHz}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DebrisList() {
  return (
    <section>
      <SectionTitle right={<Waves className="size-3.5 text-faint" />}>Washed ashore</SectionTitle>
      <p className="mb-2 text-[12px] leading-snug text-muted">
        Since 2015, debris has washed ashore around the western Indian Ocean. Several pieces were confirmed or
        judged almost certain to come from 9M-MRO, and their drift supports a crash site near the 7th arc. The
        most significant:
      </p>
      <div className="space-y-1.5">
        {DEBRIS.map((d) => (
          <div
            key={d.item}
            className="flex items-start gap-2 rounded-xl bg-fg/[0.04] px-3 py-2 ring-1 ring-line ring-inset"
          >
            <span
              className={clsx(
                'mt-1 size-2.5 shrink-0 rounded-full bg-warn',
                d.status !== 'confirmed' && 'opacity-60',
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] leading-snug font-semibold">{d.item}</div>
              <div className="text-[11px] text-muted">
                {d.place} · {d.date}
              </div>
            </div>
            <Pill tone={d.status === 'confirmed' ? 'warn' : 'muted'}>{d.status}</Pill>
          </div>
        ))}
      </div>
    </section>
  );
}

function TheSearch() {
  return (
    <section>
      <SectionTitle right={<Search className="size-3.5 text-faint" />}>The search</SectionTitle>
      <div className="mb-3 grid gap-1.5">
        {SEARCH_AREAS.map((a) => (
          <div
            key={a.id}
            className="flex items-center gap-2.5 rounded-xl bg-fg/[0.04] px-3 py-2 ring-1 ring-line ring-inset"
          >
            <span
              className="h-6 w-1.5 shrink-0 rounded-full"
              style={{ background: `rgb(${a.color.join(' ')})` }}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-semibold">{a.name}</div>
              <div className="text-[11px] text-muted">{a.period}</div>
            </div>
            <span className="tabular text-[12px] font-semibold">{a.areaKm2.toLocaleString('en-GB')} km²</span>
          </div>
        ))}
      </div>
      <ol className="space-y-2 border-l border-line pl-3">
        {AFTERMATH.map((a) => (
          <li key={a.date + a.text} className="text-[12px] leading-snug">
            <div className="text-[10.5px] font-bold tracking-wide text-faint uppercase">{a.date}</div>
            <div className="text-muted">{a.text}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Candle() {
  const [lit, setLit] = useState(false);
  return (
    <section className="rounded-2xl bg-[radial-gradient(ellipse_at_top,rgb(255_170_60/0.12),transparent_70%)] px-4 pt-4 pb-5 text-center ring-1 ring-line ring-inset">
      <svg viewBox="0 0 40 64" className="mx-auto h-16 w-10" aria-hidden>
        <AnimatePresence>
          {lit && (
            <motion.g
              initial={{ opacity: 0, scale: 0.3 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              style={{ transformOrigin: '20px 22px' }}
            >
              <circle cx={20} cy={14} r={13} fill="rgb(255 180 80 / 0.18)" />
              <motion.path
                d="M20 4C24 11 25 15 25 18a5 5 0 0 1-10 0c0-3 1-7 5-14Z"
                fill="url(#mh370-flame)"
                animate={{ scaleY: [1, 1.08, 0.96, 1.05, 1], scaleX: [1, 0.95, 1.04, 0.97, 1] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                style={{ transformOrigin: '20px 22px' }}
              />
            </motion.g>
          )}
        </AnimatePresence>
        <defs>
          <linearGradient id="mh370-flame" x1="0" x2="0" y1="1" y2="0">
            <stop offset="0" stopColor="#fff6d5" />
            <stop offset="0.45" stopColor="#ffc04d" />
            <stop offset="1" stopColor="#ff6a2a" />
          </linearGradient>
        </defs>
        <line x1={20} x2={20} y1={21} y2={25} stroke="var(--ft-fg)" strokeWidth={1.2} />
        <rect x={13} y={25} width={14} height={34} rx={2.5} fill="var(--ft-fg)" fillOpacity={0.85} />
      </svg>
      <p className="mt-2 text-[13px] font-semibold">
        {lit ? 'Your candle is lit.' : 'We remember the 227 passengers and 12 crew.'}
      </p>
      <p className="mt-1 text-[11.5px] leading-snug text-muted">
        {lit
          ? 'For the families who still wait for answers.'
          : 'Their families have now waited more than a decade for answers.'}
      </p>
      <button
        type="button"
        onClick={() => setLit((v) => !v)}
        className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-fg/[0.07] px-3 py-1.5 text-[12px] font-semibold transition-colors hover:bg-fg/[0.12]"
      >
        <Heart className={clsx('size-3.5', lit && 'fill-danger text-danger')} />
        {lit ? 'Lit in remembrance' : 'Light a candle'}
      </button>
    </section>
  );
}

function ReplayBar() {
  const t = useMemorial((s) => s.t);
  const playing = useMemorial((s) => s.playing);
  const speed = useMemorial((s) => s.speed);
  const s = sampleAt(t);
  const fill = `${((t - START) / (END - START)) * 100}%`;
  return (
    <motion.div
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 40, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 220, damping: 30, delay: 0.5 }}
      className={clsx(
        'glass absolute inset-x-3 bottom-12 z-30 rounded-2xl px-3 pt-2 pb-2.5',
        'min-[900px]:right-[467px]',
      )}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={playing ? 'Pause replay' : 'Replay the flight'}
          title={playing ? 'Pause (Space)' : 'Replay the flight (Space)'}
          onClick={() => (playing ? getMemorial().pause() : getMemorial().play())}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-fg shadow-[0_0_24px_-4px_var(--ft-accent)] transition-transform hover:scale-105 active:scale-95"
        >
          {playing ? (
            <Pause className="size-4.5 fill-current" />
          ) : (
            <Play className="ml-0.5 size-4.5 fill-current" />
          )}
        </button>
        <IconButton
          label="Restart replay"
          size="sm"
          onClick={() => {
            const m = getMemorial();
            m.seek(START);
            m.setFocus(undefined);
            m.play();
          }}
        >
          <RotateCcw className="size-4" />
        </IconButton>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2 whitespace-nowrap">
            <span className="tabular text-[15px] font-bold">{formatUtc(t, true)}</span>
            <span className="tabular text-[11px] text-faint">{formatMyt(t)}</span>
            <span className="ml-auto hidden truncate text-[11.5px] font-medium text-muted sm:block">
              {phaseAt(t)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full" style={{ background: STATUS_COLOR[s.status] }} />
              {STATUS_LABEL[s.status]}
            </span>
            <span className="tabular">
              · {s.status === 'recorded' ? '' : '~'}
              {Math.round(s.altFt / 100) * 100 > 0
                ? `${(Math.round(s.altFt / 100) * 100).toLocaleString('en-GB')} ft`
                : 'sea level'}
            </span>
          </div>
        </div>
        <div className="hidden shrink-0 md:block">
          <Segmented
            size="sm"
            value={String(speed)}
            options={SPEEDS.map((v) => ({
              value: String(v),
              label: `${v}×`,
              title: `Replay at ${v}× real time`,
            }))}
            onChange={(v) => getMemorial().setSpeed(Number(v))}
          />
        </div>
      </div>
      <div className="relative mt-2">
        <div className="pointer-events-none absolute inset-x-0 -top-0.5 h-2">
          {TIMELINE.map((e) => (
            <span
              key={e.id}
              className="absolute top-0 h-2 w-0.5 -translate-x-1/2 rounded-full"
              style={{
                left: `${((e.t - START) / (END - START)) * 100}%`,
                background: e.tone ? TONE_COLOR[e.tone] : 'var(--ft-faint)',
              }}
            />
          ))}
        </div>
        <input
          type="range"
          aria-label="Replay time"
          className="ft-range mt-1.5"
          min={START}
          max={END}
          step={1000}
          value={t}
          style={{ ['--fill' as string]: fill }}
          onChange={(e) => getMemorial().seek(Number(e.target.value))}
        />
      </div>
    </motion.div>
  );
}

function LegendRow({ children, swatch }: { children: ReactNode; swatch: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex w-6 shrink-0 justify-center">{swatch}</span>
      <span>{children}</span>
    </div>
  );
}

const line = (color: string, dash?: string) => (
  <svg width="24" height="6" aria-hidden>
    <line
      x1="1"
      x2="23"
      y1="3"
      y2="3"
      stroke={color}
      strokeWidth="2.5"
      strokeDasharray={dash}
      strokeLinecap="round"
    />
  </svg>
);

function Legend() {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ delay: 1.2 }}
      className="glass absolute top-[76px] left-3 z-20 hidden w-[236px] space-y-1.5 rounded-2xl px-3.5 py-3 text-[11.5px] text-muted min-[900px]:block"
    >
      <div className="mb-1 text-[10px] font-bold tracking-[0.12em] text-faint uppercase">Legend</div>
      <LegendRow swatch={line('var(--ft-fg)')}>Air traffic control radar</LegendRow>
      <LegendRow swatch={line('var(--ft-fg)', '7 3')}>Military radar (transponder off)</LegendRow>
      <LegendRow swatch={line('var(--ft-fg)', '3 3')}>Reconstructed from satellite data</LegendRow>
      <LegendRow swatch={line('#ff4d6d', '1 4')}>Final descent (unknown)</LegendRow>
      <LegendRow swatch={line('#ff4d6d')}>7th arc · last handshake</LegendRow>
      <LegendRow swatch={line('rgb(56 225 255 / 0.6)', '4 3')}>Handshake arcs 1–6</LegendRow>
      <LegendRow swatch={<span className="size-2.5 rounded-full bg-[#a78bfa] ring-2 ring-white/80" />}>
        Inmarsat-3 F1 satellite
      </LegendRow>
      <LegendRow swatch={<span className="size-2.5 rounded-full bg-[#ffb547]" />}>
        Debris found ashore
      </LegendRow>
      <LegendRow
        swatch={
          <span className="flex h-2.5 w-5 overflow-hidden rounded-sm">
            {SEARCH_AREAS.map((a) => (
              <span key={a.id} className="flex-1" style={{ background: `rgb(${a.color.join(' ')} / 0.6)` }} />
            ))}
          </span>
        }
      >
        Seabed search areas
      </LegendRow>
      <div className="pt-1">
        <div className="h-1.5 rounded-full" style={{ background: altitudeGradientCss('dark') }} />
        <div className="tabular mt-0.5 flex justify-between text-[10px] text-faint">
          <span>0 ft</span>
          <span>altitude</span>
          <span>45k</span>
        </div>
      </div>
      <div className="text-[10.5px] leading-snug text-faint">
        Click a dot on the globe to jump to that moment.
      </div>
    </motion.div>
  );
}
