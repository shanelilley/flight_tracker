import clsx from 'clsx';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ExternalLink,
  List,
  Pause,
  Play,
  RotateCcw,
  Route,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { setThemeOverride } from '../lib/theme';
import { flyToDisaster } from '../map/controller';
import { Flag, IconButton, Pill, SectionTitle, Segmented, Stat } from '../components/ui';
import { DISASTERS } from './curated';
import { cueAt, cueIndexAt, Narrator, speechSupported } from './narration';
import { eventIndexAt, formatUtc, phaseAt, sampleAt } from './sample';
import { SPEEDS, getDisasters, useDisasters } from './store';
import { CAUSE_LABELS, type Disaster, type PathStatus, type TimelineEvent } from './types';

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

const narrator = new Narrator();

const find = (id: string | undefined): Disaster | undefined =>
  id ? DISASTERS.find((d) => d.id === id) : undefined;

/** The "Great airline disasters" section: browse index, briefing panel and replay bar. */
export function Disasters() {
  const indexOpen = useDisasters((s) => s.indexOpen);
  const openId = useDisasters((s) => s.openId);
  const d = find(openId);

  // A night sky suits a disaster briefing, whatever the user's theme; theirs returns on close.
  useEffect(() => {
    if (!indexOpen && !d) return;
    setThemeOverride('dark');
    return () => setThemeOverride(undefined);
  }, [indexOpen, d]);

  useEffect(() => {
    if (!indexOpen && !d) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement)) {
        const s = getDisasters();
        if (s.openId) s.close();
        else if (s.indexOpen) s.closeIndex();
      }
      if (
        e.key === ' ' &&
        d &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        const s = getDisasters();
        if (s.playing) s.pause();
        else s.play();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [indexOpen, d]);

  return (
    <AnimatePresence>
      {indexOpen && <Index key="disasters-index" />}
      {d && <Briefing key={`disasters-briefing-${d.id}`} d={d} />}
      {d && <ReplayBar key="disasters-replay" d={d} />}
    </AnimatePresence>
  );
}

// --- Browse index ------------------------------------------------------------------------------

function Index() {
  const closeIndex = useDisasters((s) => s.closeIndex);
  const open = useDisasters((s) => s.open);
  const [query, setQuery] = useState('');
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DISASTERS;
    return DISASTERS.filter((d) =>
      [d.flight, d.operator, d.localDate, d.summary, ...d.aliases]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [query]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-40 grid place-items-center bg-black/55 px-4 backdrop-blur-sm"
      onClick={closeIndex}
    >
      <motion.aside
        initial={{ y: 24, scale: 0.97, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 16, scale: 0.98, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        aria-label="Great airline disasters"
        className="glass flex max-h-[82dvh] w-full max-w-[640px] flex-col overflow-hidden rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 pt-5 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[22px] leading-tight font-black tracking-tight">
                Great airline disasters
              </h2>
              <p className="mt-1 text-[12.5px] leading-snug text-muted">
                Major accidents of the last three decades, reconstructed from official investigation reports. Choose
                one to replay its flight path, read its history and the facts of the crash.
              </p>
            </div>
            <IconButton label="Close" size="sm" onClick={closeIndex}>
              <X className="size-4" />
            </IconButton>
          </div>
          <label className="mt-3 flex h-10 items-center gap-2 rounded-xl bg-fg/[0.05] px-3 ring-1 ring-line transition-shadow ring-inset focus-within:ring-2 focus-within:ring-accent/60">
            <List className="size-4 shrink-0 text-faint" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by flight, airline, date…"
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint"
              autoFocus
            />
          </label>
        </div>
        <div className="scroll-thin min-h-0 flex-1 space-y-1.5 overflow-y-auto px-4 pb-4">
          {list.map((d, i) => (
            <motion.button
              key={d.id}
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.04 * i }}
              onClick={() => open(d.id)}
              className="group flex w-full items-center gap-3 rounded-2xl bg-fg/[0.04] px-3.5 py-3 text-left ring-1 ring-line ring-inset transition-colors hover:bg-fg/[0.08]"
            >
              <span
                className={clsx(
                  'grid size-10 shrink-0 place-items-center rounded-xl text-[11px] font-black',
                  d.status === 'final' ? 'bg-danger/15 text-danger' : 'bg-warn/15 text-warn',
                )}
              >
                {d.flight.replace(/^[A-Z]+-?/, '').slice(0, 4)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-[14px] font-bold group-hover:text-accent">{d.flight}</span>
                  <span className="text-[11.5px] text-muted">{d.operator}</span>
                  <span className="tabular text-[11px] text-faint">{d.localDate}</span>
                </span>
                <span className="mt-0.5 block truncate text-[11.5px] text-muted">{d.summary}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <Pill tone={d.status === 'final' ? 'danger' : 'warn'}>
                  {d.status === 'final' ? 'Final report' : 'Ongoing'}
                </Pill>
                <span className="tabular text-[11px] font-semibold text-muted">
                  {d.fatalities.toLocaleString('en-GB')} lost
                </span>
              </span>
            </motion.button>
          ))}
          {list.length === 0 && (
            <p className="px-2 py-6 text-center text-[12.5px] text-muted">
              No disaster matches “{query}”.
            </p>
          )}
        </div>
      </motion.aside>
    </motion.div>
  );
}

// --- Briefing panel ----------------------------------------------------------------------------

function selectEvent(_d: Disaster, ev: TimelineEvent): void {
  const s = getDisasters();
  s.pause();
  s.seek(ev.t);
  s.setFocus(ev.id);
  if (ev.pos) flyToDisaster(ev.pos);
}

function Briefing({ d }: { d: Disaster }) {
  const close = useDisasters((s) => s.close);
  const total = d.nationalities.reduce((n, c) => n + c.count, 0);
  return (
    <motion.aside
      initial={{ x: 480, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 480, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 200, damping: 30, delay: 0.2 }}
      aria-label={`${d.flight} briefing`}
      className={clsx(
        'glass absolute z-30 flex flex-col overflow-hidden rounded-3xl',
        'inset-x-3 top-[52vh] bottom-[148px]',
        'min-[900px]:inset-x-auto min-[900px]:top-[76px] min-[900px]:right-3 min-[900px]:bottom-12 min-[900px]:w-[440px]',
      )}
    >
      <div className="relative shrink-0 overflow-hidden bg-[radial-gradient(ellipse_at_50%_40%,#2a1220,#050b16_75%)] px-5 pt-4 pb-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone="danger">
              <AlertTriangle className="size-3" /> {d.localDate}
            </Pill>
            <Pill tone={d.status === 'final' ? 'muted' : 'warn'}>
              {d.status === 'final' ? 'Final report' : 'Investigation ongoing'}
            </Pill>
            <Pill tone="accent">{CAUSE_LABELS[d.causeClass]}</Pill>
          </div>
          <div className="flex gap-1">
            <IconButton
              label="Back to the disaster index"
              size="sm"
              className="bg-black/35 text-white backdrop-blur hover:bg-black/55 hover:text-white"
              onClick={() => getDisasters().openIndex()}
            >
              <List className="size-4" />
            </IconButton>
            <IconButton
              label="Show the whole flight path"
              size="sm"
              className="bg-black/35 text-white backdrop-blur hover:bg-black/55 hover:text-white"
              onClick={() => flyToDisaster('route')}
            >
              <Route className="size-4" />
            </IconButton>
            <IconButton
              label="Close briefing"
              size="sm"
              className="bg-black/35 text-white backdrop-blur hover:bg-black/55 hover:text-white"
              onClick={close}
            >
              <X className="size-4" />
            </IconButton>
          </div>
        </div>
        <h2 className="mt-3 text-[30px] leading-none font-black tracking-tight">{d.flight}</h2>
        <div className="mt-1 text-[13px] font-medium text-muted">
          {d.operator} · {d.aircraftType}
        </div>
        <div className="mt-1 text-[11.5px] text-faint">
          {d.origin.name} ({d.origin.code}) → {d.destination.name} ({d.destination.code})
        </div>
      </div>

      <div className="scroll-thin flex-1 space-y-5 overflow-y-auto px-5 pt-3 pb-6">
        <p className="text-[13px] leading-relaxed text-muted">{d.summary}</p>

        <div className="grid grid-cols-2 gap-2">
          <Stat label="Fatalities" value={d.fatalities.toLocaleString('en-GB')} tone="danger" />
          <Stat label="On board" value={d.occupants.toLocaleString('en-GB')} />
          <Stat label="Aircraft" value={d.aircraftType.split('·')[0]!.trim()} sub={d.aircraftType.split('·')[1]?.trim()} />
          <Stat label="Date" value={d.localDate} sub={d.status === 'final' ? 'Final report published' : 'Investigation ongoing'} />
        </div>

        <Nationalities d={d} total={total} />
        <Timeline d={d} />
        <AltitudeProfile d={d} />

        <section>
          <SectionTitle>What the investigation found</SectionTitle>
          <ul className="space-y-1.5 text-[12.5px] leading-snug text-muted">
            {d.findings.map((f) => (
              <li key={f} className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-danger" />
                {f}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <SectionTitle>Aftermath & safety legacy</SectionTitle>
          <ul className="space-y-1.5 text-[12.5px] leading-snug text-muted">
            {d.aftermath.map((a) => (
              <li key={a} className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                {a}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <SectionTitle right={<BookOpen className="size-3.5 text-faint" />}>Sources</SectionTitle>
          <div className="space-y-1">
            {d.sources.map((s) => (
              <a
                key={s.url + s.title}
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
      </div>
    </motion.aside>
  );
}

function Nationalities({ d, total }: { d: Disaster; total: number }) {
  const max = d.nationalities[0]?.count ?? 1;
  return (
    <section>
      <SectionTitle right={<Users className="size-3.5 text-faint" />}>
        {total.toLocaleString('en-GB')} people · {d.nationalities.length} nations
      </SectionTitle>
      <div className="space-y-1">
        {d.nationalities.map((n, i) => (
          <div key={n.iso} className="flex items-center gap-2 text-[12px]">
            <Flag iso={n.iso} className="text-[13px]" />
            <span className="w-[92px] shrink-0 truncate font-medium">{n.name}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fg/[0.06]">
              <motion.div
                className="h-full rounded-full bg-linear-to-r from-accent to-accent-2"
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(2, (n.count / max) * 100)}%` }}
                transition={{ duration: 1.1, delay: 0.4 + i * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
              />
            </div>
            <span className="tabular w-7 text-right font-semibold">{n.count}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Timeline({ d }: { d: Disaster }) {
  const current = useDisasters((s) => eventIndexAt(d, s.t));
  const focus = useDisasters((s) => s.focus);
  return (
    <section>
      <SectionTitle right={<span className="text-[10.5px] text-faint">Times in UTC</span>}>
        The last flight
      </SectionTitle>
      <ol className="relative space-y-0.5 before:absolute before:top-2 before:bottom-2 before:left-[7px] before:w-px before:bg-line">
        {d.timeline.map((e, i) => {
          const past = i <= current;
          const active = focus ? focus === e.id : i === current;
          const color = e.tone ? TONE_COLOR[e.tone] : 'var(--ft-muted)';
          return (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => selectEvent(d, e)}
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
                    <span className="tabular text-[11px] font-bold" style={{ color: past ? color : undefined }}>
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

function AltitudeProfile({ d }: { d: Disaster }) {
  const start = d.path[0]!.t;
  const end = d.path[d.path.length - 1]!.t;
  const maxFt = Math.max(1000, ...d.path.map((p) => p.altFt));
  const top = Math.ceil(maxFt / 5000) * 5000;
  const cx = (t: number) => ((t - start) / Math.max(1, end - start)) * CHART_W;
  const cy = (ft: number) => CHART_H - (ft / top) * CHART_H;
  const segments = useMemo(() => {
    const out: Array<{ status: PathStatus; d: string }> = [];
    for (let i = 1; i < d.path.length; i++) {
      const a = d.path[i - 1]!;
      const b = d.path[i]!;
      const seg = `M${cx(a.t).toFixed(1)} ${cy(a.altFt).toFixed(1)}L${cx(b.t).toFixed(1)} ${cy(b.altFt).toFixed(1)}`;
      const last = out[out.length - 1];
      if (last && last.status === b.status) last.d += seg.replace(/^M[^L]+/, '');
      else out.push({ status: b.status, d: seg });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.id]);
  const area = useMemo(
    () =>
      `M0 ${CHART_H}` +
      d.path.map((p) => `L${cx(p.t).toFixed(1)} ${cy(p.altFt).toFixed(1)}`).join('') +
      `L${CHART_W} ${CHART_H}Z`,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d.id],
  );
  const gridFt = useMemo(() => {
    const step = top > 20000 ? 10000 : top > 8000 ? 5000 : 2000;
    const out: number[] = [];
    for (let ft = step; ft <= top; ft += step) out.push(ft);
    return out;
  }, [top]);

  return (
    <section>
      <SectionTitle right={<span className="text-[10.5px] text-faint">feet · click to replay from</span>}>
        Altitude profile
      </SectionTitle>
      <div className="relative rounded-xl bg-fg/[0.04] p-2 pb-6 pl-8 ring-1 ring-line ring-inset">
        {gridFt.map((ft) => (
          <span
            key={ft}
            className="tabular absolute left-2 -translate-y-1/2 text-[9.5px] text-faint"
            style={{ top: `calc(8px + ${((cy(ft) + 8) / (CHART_H + 8)) * 102}px)` }}
          >
            {ft >= 1000 ? `${ft / 1000}k` : ft}
          </span>
        ))}
        <svg
          viewBox={`0 -8 ${CHART_W} ${CHART_H + 8}`}
          className="h-[102px] w-full cursor-crosshair overflow-visible"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Altitude of ${d.flight} over time`}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            getDisasters().seek(start + ((e.clientX - r.left) / r.width) * (end - start));
          }}
        >
          <defs>
            <linearGradient id={`dis-alt-${d.id}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--ft-accent)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--ft-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {gridFt.map((ft) => (
            <line
              key={ft}
              x1={0}
              x2={CHART_W}
              y1={cy(ft)}
              y2={cy(ft)}
              stroke="var(--ft-line)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill={`url(#dis-alt-${d.id})`} />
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
          <ChartCursor d={d} />
        </svg>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-faint">
        Dashed red segments are reconstructed or speculative. On the globe, altitude is exaggerated ×25.
      </p>
    </section>
  );
}

function ChartCursor({ d }: { d: Disaster }) {
  const t = useDisasters((s) => s.t);
  const start = d.path[0]!.t;
  const end = d.path[d.path.length - 1]!.t;
  const top = Math.ceil(Math.max(1000, ...d.path.map((p) => p.altFt)) / 5000) * 5000;
  const cx = (t: number) => ((t - start) / Math.max(1, end - start)) * CHART_W;
  const cy = (ft: number) => CHART_H - (ft / top) * CHART_H;
  const s = sampleAt(d, t);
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

// --- Replay bar ---------------------------------------------------------------------------------

function ReplayBar({ d }: { d: Disaster }) {
  const t = useDisasters((s) => s.t);
  const playing = useDisasters((s) => s.playing);
  const speed = useDisasters((s) => s.speed);
  const audio = useDisasters((s) => s.audio);
  const start = d.path[0]!.t;
  const end = d.path[d.path.length - 1]!.t;
  const s = sampleAt(d, t);
  const fill = `${((t - start) / Math.max(1, end - start)) * 100}%`;
  const cue = cueAt(d.narration, t);
  const canSpeak = speechSupported();

  // Drive spoken narration from the replay clock.
  const idx = cueIndexAt(d.narration, t);
  const resetRef = useRef<string>('');
  useEffect(() => {
    if (resetRef.current !== d.id) {
      resetRef.current = d.id;
      narrator.reset(d.narration);
    }
    narrator.setEnabled(audio && canSpeak);
    narrator.advance(idx);
  }, [d.id, d.narration, audio, canSpeak, idx]);
  useEffect(() => () => narrator.cancel(), []);

  return (
    <motion.div
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 40, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 220, damping: 30, delay: 0.4 }}
      className={clsx(
        'glass absolute inset-x-3 bottom-12 z-30 rounded-2xl px-3 pt-2 pb-2.5',
        'min-[900px]:right-[467px]',
      )}
    >
      {cue && (
        <div className="mb-1.5 truncate rounded-lg bg-fg/[0.05] px-2.5 py-1 text-[12px] leading-snug text-muted">
          {cue.text}
        </div>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={playing ? 'Pause replay' : 'Replay the flight'}
          title={playing ? 'Pause (Space)' : 'Replay the flight (Space)'}
          onClick={() => (playing ? getDisasters().pause() : getDisasters().play())}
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
            const m = getDisasters();
            m.seek(start);
            m.setFocus(undefined);
            m.play();
          }}
        >
          <RotateCcw className="size-4" />
        </IconButton>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2 whitespace-nowrap">
            <span className="tabular text-[15px] font-bold">{formatUtc(t, true)}</span>
            <span className="ml-auto hidden truncate text-[11.5px] font-medium text-muted sm:block">
              {phaseAt(d, t)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full" style={{ background: STATUS_COLOR[s.status] }} />
              {s.status}
            </span>
            <span className="tabular">
              · {Math.round(s.altFt / 100) * 100 > 0
                ? `${(Math.round(s.altFt / 100) * 100).toLocaleString('en-GB')} ft`
                : 'sea level'}
            </span>
          </div>
        </div>
        {canSpeak && (
          <IconButton
            label={audio ? 'Mute narration' : 'Speak the narration'}
            size="sm"
            active={audio}
            onClick={() => getDisasters().setAudio(!audio)}
          >
            {audio ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </IconButton>
        )}
        <div className="hidden shrink-0 md:block">
          <Segmented
            size="sm"
            value={String(speed)}
            options={SPEEDS.map((v) => ({
              value: String(v),
              label: `${v}×`,
              title: `Replay at ${v}× real time`,
            }))}
            onChange={(v) => getDisasters().setSpeed(Number(v))}
          />
        </div>
      </div>
      <div className="relative mt-2">
        <div className="pointer-events-none absolute inset-x-0 -top-0.5 h-2">
          {d.timeline.map((e) => (
            <span
              key={e.id}
              className="absolute top-0 h-2 w-0.5 -translate-x-1/2 rounded-full"
              style={{
                left: `${((e.t - start) / Math.max(1, end - start)) * 100}%`,
                background: e.tone ? TONE_COLOR[e.tone] : 'var(--ft-faint)',
              }}
            />
          ))}
        </div>
        <input
          type="range"
          aria-label="Replay time"
          className="ft-range mt-1.5"
          min={start}
          max={end}
          step={1000}
          value={t}
          style={{ ['--fill' as string]: fill }}
          onChange={(e) => getDisasters().seek(Number(e.target.value))}
        />
      </div>
    </motion.div>
  );
}

/**
 * Floating "Great airline disasters" control: a drop-down menu of the curated disasters plus a
 * button that opens the full browse index. Mounted by the app shell.
 */
export function DisastersButton() {
  const openIndex = useDisasters((s) => s.openIndex);
  const open = useDisasters((s) => s.open);
  const openId = useDisasters((s) => s.openId);
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Close the menu on outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    addEventListener('pointerdown', onDown);
    addEventListener('keydown', onKey);
    return () => {
      removeEventListener('pointerdown', onDown);
      removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <div ref={wrapRef} className="relative">
      <div
        className={clsx(
          'glass inline-flex h-12 items-center overflow-hidden rounded-2xl transition-shadow',
          menuOpen && 'glow',
        )}
      >
        <button
          type="button"
          onClick={openIndex}
          title="Great airline disasters — browse the full index"
          className="group inline-flex h-full items-center gap-2.5 pr-2 pl-3.5 transition-colors hover:bg-hover"
        >
          <span className="relative grid size-7 place-items-center rounded-xl bg-danger/12 ring-1 ring-danger/25">
            <span className="ft-ping absolute inset-0 rounded-xl bg-danger/20" aria-hidden />
            <AlertTriangle className="relative size-4 text-danger" />
          </span>
          <span className="leading-none">
            <span className="block text-[12.5px] font-extrabold tracking-tight text-fg">Disasters</span>
            <span className="mt-1 block text-[9px] font-bold tracking-[0.18em] text-faint uppercase">
              30 years of aviation
            </span>
          </span>
        </button>
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={menuOpen}
          aria-label="Choose a disaster to replay"
          title="Choose a disaster to replay"
          onClick={() => setMenuOpen((v) => !v)}
          className="grid h-full self-stretch place-items-center border-l border-line px-2.5 text-faint transition-colors hover:bg-hover hover:text-fg"
        >
          <ChevronDown className={clsx('size-4 transition-transform', menuOpen && 'rotate-180')} />
        </button>
      </div>
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            role="listbox"
            aria-label="Great airline disasters"
            className="glass scroll-thin absolute top-full right-0 z-50 mt-2 max-h-[min(60dvh,520px)] w-[340px] overflow-y-auto rounded-2xl p-1.5"
          >
            {DISASTERS.map((d) => (
              <button
                key={d.id}
                type="button"
                role="option"
                aria-selected={d.id === openId}
                onClick={() => {
                  setMenuOpen(false);
                  open(d.id);
                }}
                className={clsx(
                  'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-hover',
                  d.id === openId && 'bg-fg/[0.06]',
                )}
              >
                <span
                  className={clsx(
                    'grid size-8 shrink-0 place-items-center rounded-lg text-[10px] font-black',
                    d.status === 'final' ? 'bg-danger/15 text-danger' : 'bg-warn/15 text-warn',
                  )}
                >
                  {d.flight.replace(/^[A-Z]+-?/, '').slice(0, 4)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-1.5">
                    <span className="text-[12.5px] font-bold">{d.flight}</span>
                    <span className="tabular text-[10.5px] text-faint">{d.localDate}</span>
                  </span>
                  <span className="block truncate text-[11px] text-muted">
                    {d.origin.code} → {d.destination.code} · {d.fatalities.toLocaleString('en-GB')} lost
                  </span>
                </span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}