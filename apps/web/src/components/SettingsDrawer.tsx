import { radiusLabel, RADIUS_OPTIONS_NM, type ProviderStatus, type Settings } from '@flight-tracker/shared';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import {
  Bell,
  ChevronDown,
  ChevronUp,
  Database,
  Eye,
  Layers,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { chime } from '../lib/chime';
import { timeAgo } from '../lib/format';
import { useLive } from '../live/store';
import { useSettings } from '../state/settings';
import { toast } from '../state/toasts';
import { getUi, useUi } from '../state/ui';
import { IconButton, Pill, Segmented, Slider, Switch } from './ui';

export function SettingsDrawer() {
  const open = useUi((s) => s.settingsOpen);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Capture phase + stopPropagation so Escape closes only the drawer, not the panels underneath.
      e.stopPropagation();
      getUi().setSettingsOpen(false);
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="scrim"
            className="absolute inset-0 z-40 bg-black/25 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => getUi().setSettingsOpen(false)}
          />
          <motion.aside
            key="drawer"
            role="dialog"
            aria-label="Settings"
            initial={{ x: 480 }}
            animate={{ x: 0 }}
            exit={{ x: 480 }}
            transition={{ type: 'spring', stiffness: 300, damping: 34 }}
            className="glass absolute top-3 right-3 bottom-3 z-50 flex w-[440px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-3xl"
          >
            <Drawer />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function Drawer() {
  const s = useSettings((st) => st.settings);
  const update = useSettings((st) => st.update);
  const saving = useSettings((st) => st.saving);
  const error = useSettings((st) => st.error);
  const set =
    <K extends keyof Settings>(k: K) =>
    (v: Settings[K]) =>
      update({ [k]: v } as Partial<Settings>);

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 className="text-lg font-black tracking-tight">Settings</h2>
          <p className="text-[11.5px] text-muted">
            {error ? (
              <span className="text-danger">{error}</span>
            ) : saving ? (
              'Saving…'
            ) : (
              'Changes save automatically'
            )}
          </p>
        </div>
        <IconButton label="Close settings" className="ml-auto" onClick={() => getUi().setSettingsOpen(false)}>
          <X className="size-5" />
        </IconButton>
      </header>
      <div className="scroll-thin flex-1 space-y-6 overflow-y-auto px-5 py-5">
        <Section icon={<Palette className="size-4" />} title="Appearance">
          <Field label="Theme">
            <Segmented
              size="sm"
              value={s.theme}
              onChange={set('theme')}
              options={[
                {
                  value: 'light',
                  label: (
                    <>
                      <Sun className="size-3.5" /> Light
                    </>
                  ),
                },
                {
                  value: 'dark',
                  label: (
                    <>
                      <Moon className="size-3.5" /> Dark
                    </>
                  ),
                },
                {
                  value: 'system',
                  label: (
                    <>
                      <Monitor className="size-3.5" /> Auto
                    </>
                  ),
                },
              ]}
            />
          </Field>
          <Field
            label="Units"
            hint={s.units === 'aviation' ? 'feet, knots, nautical miles' : 'metres, km/h, kilometres'}
          >
            <Segmented
              size="sm"
              value={s.units}
              onChange={set('units')}
              options={[
                { value: 'aviation', label: 'Aviation' },
                { value: 'metric', label: 'Metric' },
              ]}
            />
          </Field>
          <Field label="Start in" hint="Map mode when the app opens">
            <Segmented
              size="sm"
              value={s.defaultView}
              onChange={set('defaultView')}
              options={[
                { value: '2d', label: '2D map' },
                { value: '3d', label: '3D view' },
              ]}
            />
          </Field>
          <Toggle
            label="Terrain shading"
            hint="Hillshade relief under the map"
            value={s.reliefShading}
            onChange={set('reliefShading')}
          />
          <Toggle
            label="3D buildings"
            hint="Extruded buildings when zoomed in (3D view)"
            value={s.buildings3d}
            onChange={set('buildings3d')}
          />
          <Toggle
            label="3D terrain"
            hint="Real elevation in 3D view (uses more data)"
            value={s.terrain3d}
            onChange={set('terrain3d')}
          />
          <Range
            label="3D altitude exaggeration"
            value={s.altitudeScale3d}
            min={0.1}
            max={3}
            step={0.1}
            fmt={(v) => `${v.toFixed(1)}×`}
            onChange={set('altitudeScale3d')}
          />
          <Toggle
            label="Reduce motion"
            hint="Calmer animations, lower frame rate"
            value={s.reducedMotion}
            onChange={set('reducedMotion')}
          />
        </Section>

        <Section icon={<RefreshCw className="size-4" />} title="Updates & refreshes">
          <Range
            label="Refresh live positions every"
            hint="Free data sources allow roughly one request per second; 5 s is a good balance."
            value={s.refreshIntervalS}
            min={2}
            max={60}
            fmt={(v) => `${v} s`}
            onChange={set('refreshIntervalS')}
          />
          <Range
            label="Drop aircraft not seen for"
            value={s.staleTimeoutS}
            min={15}
            max={300}
            step={5}
            fmt={(v) => (v >= 60 ? `${(v / 60).toFixed(v % 60 ? 1 : 0)} min` : `${v} s`)}
            onChange={set('staleTimeoutS')}
          />
          <Range
            label="Refresh aircraft details & routes after"
            value={s.enrichmentTtlH}
            min={1}
            max={168}
            fmt={(v) => (v >= 48 ? `${Math.round(v / 24)} days` : `${v} h`)}
            onChange={set('enrichmentTtlH')}
          />
        </Section>

        <Section icon={<Layers className="size-4" />} title="Map & flight paths">
          <Field label="Search radius" hint="Default for new locations">
            <select
              value={s.defaultRadiusNm}
              onChange={(e) => update({ defaultRadiusNm: Number(e.target.value) })}
              className="h-8 rounded-lg bg-fg/[0.06] px-2 text-[13px] font-semibold ring-1 ring-line outline-none ring-inset focus:ring-accent"
            >
              {RADIUS_OPTIONS_NM.map((nm) => (
                <option key={nm} value={nm}>
                  {radiusLabel(nm, s.units)}
                </option>
              ))}
            </select>
          </Field>
          <Range
            label="Trail history"
            hint="Where each aircraft has been"
            value={s.trailMinutes}
            min={0}
            max={60}
            fmt={(v) => (v ? `${v} min` : 'Off')}
            onChange={set('trailMinutes')}
          />
          <Range
            label="Predicted path"
            hint="Where each aircraft is heading"
            value={s.predictionMinutes}
            min={0}
            max={10}
            fmt={(v) => (v ? `${v} min` : 'Off')}
            onChange={(v) => update({ predictionMinutes: v, showPredictions: v > 0 })}
          />
          <Field label="Flight routes" hint="Origin → destination arcs">
            <Segmented
              size="sm"
              value={s.showRoutes}
              onChange={set('showRoutes')}
              options={[
                { value: 'none', label: 'Off' },
                { value: 'selected', label: 'Selected' },
                { value: 'all', label: 'All' },
              ]}
            />
          </Field>
          <Field label="Aircraft" hint="Airline livery models, or silhouettes coloured by altitude">
            <Segmented
              size="sm"
              value={s.aircraftStyle}
              onChange={set('aircraftStyle')}
              options={[
                { value: 'livery', label: 'Livery' },
                { value: 'altitude', label: 'Altitude' },
              ]}
            />
          </Field>
          <Field label="Labels">
            <Segmented
              size="sm"
              value={s.labelMode}
              onChange={set('labelMode')}
              options={[
                { value: 'none', label: 'Off' },
                { value: 'callsign', label: 'Callsign' },
                { value: 'detailed', label: 'Detailed' },
              ]}
            />
          </Field>
          <Toggle label="Airports & heliports" value={s.showAirports} onChange={set('showAirports')} />
          <Toggle label="Range rings & compass" value={s.showRangeRings} onChange={set('showRangeRings')} />
          <Toggle
            label="Ground traffic"
            hint="Aircraft taxiing or parked"
            value={s.showGround}
            onChange={set('showGround')}
          />
        </Section>

        <Section icon={<Eye className="size-4" />} title="Overhead alerts">
          <Toggle
            label="Alert when something is overhead"
            value={s.overheadAlerts}
            onChange={set('overheadAlerts')}
          />
          <Range
            label="Counts as overhead above"
            hint="Angle above the horizon"
            value={s.overheadElevationDeg}
            min={10}
            max={85}
            fmt={(v) => `${v}°`}
            onChange={set('overheadElevationDeg')}
          />
          <Field label="Alert sound">
            <div className="flex items-center gap-2">
              <IconButton label="Test sound" size="sm" onClick={chime}>
                <Volume2 className="size-4" />
              </IconButton>
              <Switch checked={s.alertSound} onChange={set('alertSound')} label="Alert sound" />
            </div>
          </Field>
          <Field label="Your elevation" hint="Height above sea level, for accurate angles">
            <NumberInput
              value={s.observerElevationM}
              min={-500}
              max={9000}
              suffix="m"
              onChange={set('observerElevationM')}
            />
          </Field>
          <button
            type="button"
            onClick={() =>
              toast({
                tone: 'overhead',
                title: 'QFA1 overhead',
                body: 'Look NE — 62° up · Airbus A380-800 (test alert)',
              })
            }
            className="flex items-center gap-1.5 text-[12px] font-semibold text-accent hover:underline"
          >
            <Bell className="size-3.5" /> Preview an alert
          </button>
        </Section>

        <Providers />
        <About />
      </div>
    </>
  );
}

function Providers() {
  const s = useSettings((st) => st.settings);
  const update = useSettings((st) => st.update);
  const live = useLive((st) => st.providers);
  const polling = useLive((st) => st.polling);
  const config = useQuery({ queryKey: ['config'], queryFn: api.config, staleTime: 5 * 60_000 });
  const fetched = useQuery({ queryKey: ['providers'], queryFn: api.providers, refetchInterval: 10_000 });
  const list = live.length ? live : (fetched.data ?? config.data?.providers ?? []);
  const order = (p: ProviderStatus) => {
    const i = s.providerOrder.indexOf(p.id);
    return i < 0 ? 99 : i;
  };
  const sorted = [...list].sort((a, b) => order(a) - order(b));
  const move = (id: string, dir: -1 | 1) => {
    const ids = sorted.map((p) => p.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    update({ providerOrder: ids });
  };
  return (
    <Section icon={<Database className="size-4" />} title="Live data sources">
      <p className="-mt-1 text-[11.5px] leading-relaxed text-muted">
        Flight Tracker tries these in order and fails over automatically. None need an account; a free OpenSky
        API client (set <code className="rounded bg-fg/10 px-1">OPENSKY_CLIENT_ID</code> /{' '}
        <code className="rounded bg-fg/10 px-1">OPENSKY_CLIENT_SECRET</code> on the container) raises its
        limits.
      </p>
      <ul className="space-y-2">
        {sorted.map((p, i) => {
          const disabled = s.disabledProviders.includes(p.id);
          const active = polling?.provider === p.id;
          const quota = p.quotaLimit ? Math.min(1, (p.quotaUsed ?? 0) / p.quotaLimit) : undefined;
          return (
            <li
              key={p.id}
              className={clsx(
                'rounded-2xl bg-fg/[0.04] p-3 ring-1 ring-line ring-inset transition-opacity',
                active && 'ring-accent/50',
                disabled && 'opacity-55',
              )}
            >
              <div className="flex items-center gap-2">
                <div className="flex flex-col">
                  <button
                    type="button"
                    aria-label={`Move ${p.name} up`}
                    disabled={i === 0}
                    onClick={() => move(p.id, -1)}
                    className="text-faint hover:text-fg disabled:opacity-30"
                  >
                    <ChevronUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${p.name} down`}
                    disabled={i === sorted.length - 1}
                    onClick={() => move(p.id, 1)}
                    className="text-faint hover:text-fg disabled:opacity-30"
                  >
                    <ChevronDown className="size-3.5" />
                  </button>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-[13.5px] font-bold hover:underline"
                    >
                      {p.name}
                    </a>
                    {active && <Pill tone="accent">In use</Pill>}
                    <StateDot state={disabled ? 'disabled' : p.state} />
                  </div>
                  <div className="truncate text-[11px] text-faint">
                    {!p.configured
                      ? 'Not configured'
                      : p.lastError && p.lastErrorAt && (!p.lastSuccessAt || p.lastErrorAt > p.lastSuccessAt)
                        ? p.lastError
                        : p.lastSuccessAt
                          ? `OK ${timeAgo(Date.now() - p.lastSuccessAt)}${p.latencyMs ? ` · ${p.latencyMs} ms` : ''}`
                          : 'Standby'}
                  </div>
                </div>
                <Switch
                  checked={!disabled}
                  label={`Use ${p.name}`}
                  onChange={(on) =>
                    update({
                      disabledProviders: on
                        ? s.disabledProviders.filter((id) => id !== p.id)
                        : [...s.disabledProviders, p.id],
                    })
                  }
                />
              </div>
              {quota !== undefined && (
                <div className="mt-2">
                  <div className="h-1 rounded-full bg-fg/10">
                    <div
                      className={clsx(
                        'h-full rounded-full',
                        quota > 0.85 ? 'bg-danger' : quota > 0.6 ? 'bg-warn' : 'bg-ok',
                      )}
                      style={{ width: `${quota * 100}%` }}
                    />
                  </div>
                  <div className="tabular mt-1 text-[10.5px] text-faint">
                    {p.quotaUsed ?? 0} / {p.quotaLimit} requests
                    {p.quotaResetsAt ? ` · resets ${new Date(p.quotaResetsAt).toLocaleTimeString()}` : ''}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function StateDot({ state }: { state: ProviderStatus['state'] }) {
  const map: Record<ProviderStatus['state'], [string, string]> = {
    ok: ['bg-ok', 'Healthy'],
    degraded: ['bg-warn', 'Degraded'],
    down: ['bg-danger', 'Down'],
    disabled: ['bg-fg/30', 'Disabled'],
    idle: ['bg-fg/30', 'Idle'],
  };
  const [cls, label] = map[state];
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1 text-[10.5px] font-semibold text-muted">
      <span className={clsx('size-1.5 rounded-full', cls)} />
      {label}
    </span>
  );
}

function About() {
  const reset = useSettings((st) => st.reset);
  const config = useQuery({ queryKey: ['config'], queryFn: api.config, staleTime: 5 * 60_000 });
  const [confirm, setConfirm] = useState(false);
  return (
    <section className="space-y-3 border-t border-line pt-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[13px] font-bold">
            Flight Tracker{' '}
            {config.data?.version && <span className="text-faint">v{config.data.version}</span>}
          </div>
          <div className="text-[11px] text-muted">Live sky radar · single-user, no sign-in</div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!confirm) return setConfirm(true);
            void reset().then(() => toast({ tone: 'success', title: 'Settings reset to defaults' }));
            setConfirm(false);
          }}
          onBlur={() => setConfirm(false)}
          className={clsx(
            'flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold ring-1 transition-colors ring-inset',
            confirm ? 'bg-danger/15 text-danger ring-danger/40' : 'text-muted ring-line hover:text-fg',
          )}
        >
          <RotateCcw className="size-3.5" /> {confirm ? 'Click again to reset' : 'Reset all'}
        </button>
      </div>
      <div className="flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-faint">
        {(config.data?.attributions ?? []).map((a) => (
          <a
            key={a.label}
            href={a.url}
            target="_blank"
            rel="noreferrer"
            className="hover:text-fg hover:underline"
          >
            {a.label}
          </a>
        ))}
      </div>
    </section>
  );
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-2 text-[12px] font-bold tracking-[0.1em] text-accent uppercase">
        {icon}
        {title}
      </h3>
      <div className="space-y-3.5">{children}</div>
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{label}</div>
        {hint && <div className="text-[11px] text-faint">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Field label={label} hint={hint}>
      <Switch checked={value} onChange={onChange} label={label} />
    </Field>
  );
}

function Range({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  fmt,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  fmt: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium">{label}</span>
        <span className="tabular text-[13px] font-bold text-accent">{fmt(value)}</span>
      </div>
      <Slider value={value} min={min} max={max} step={step} onChange={onChange} label={label} />
      {hint && <div className="mt-1 text-[11px] text-faint">{hint}</div>}
    </div>
  );
}

function NumberInput({
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (v: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text);
    if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, Math.round(n))));
    else setText(String(value));
  };
  return (
    <label className="flex h-8 items-center gap-1 rounded-lg bg-fg/[0.06] px-2 ring-1 ring-line ring-inset focus-within:ring-accent">
      <input
        inputMode="numeric"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        className="tabular w-16 bg-transparent text-right text-[13px] font-semibold outline-none"
      />
      <span className="text-[11px] text-faint">{suffix}</span>
    </label>
  );
}
