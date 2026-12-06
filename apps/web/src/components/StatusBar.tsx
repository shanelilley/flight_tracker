import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Activity, Radio } from 'lucide-react';
import { useLiveVersion, useTicker } from '../hooks/useTicker';
import { api } from '../lib/api';
import { timeAgo } from '../lib/format';
import { serverNow, useLive } from '../live/store';
import { useUi } from '../state/ui';

export function StatusBar() {
  useTicker(4);
  useLiveVersion();
  const location = useUi((s) => s.location);
  const socket = useLive((s) => s.socket);
  const polling = useLive((s) => s.polling);
  const providers = useLive((s) => s.providers);
  const latency = useLive((s) => s.latencyMs);
  const config = useQuery({ queryKey: ['config'], queryFn: api.config, staleTime: 5 * 60_000 });
  const allProviders = providers.length ? providers : (config.data?.providers ?? []);
  const provider = allProviders.find((p) => p.id === polling?.provider);
  const last = polling?.lastUpdateAt;
  const interval = polling?.intervalMs ?? 0;
  const since = last ? Math.max(0, serverNow() - last) : undefined;
  const frac = since !== undefined && interval ? Math.min(1, since / interval) : 0;
  const failing = (polling?.failures ?? 0) > 0;

  return (
    <footer className="glass absolute inset-x-0 bottom-0 z-20 flex h-9 items-center gap-4 rounded-none border-x-0 border-b-0 px-4 text-[11.5px] text-muted">
      {location && (
        <>
          <span className="flex items-center gap-1.5">
            <Radio className={clsx('size-3.5', socket === 'open' ? 'text-ok' : 'text-warn')} />
            <span className="font-semibold text-fg">
              {provider?.name ?? polling?.provider ?? (socket === 'open' ? 'Connecting…' : 'Offline')}
            </span>
            {config.data?.mock && (
              <span className="rounded bg-warn/15 px-1.5 text-[10px] font-bold text-warn uppercase">
                demo data
              </span>
            )}
          </span>
          {interval > 0 && (
            <span className="hidden items-center gap-1.5 sm:flex" title="Time until the next refresh">
              <Countdown frac={frac} />
              <span className="tabular">
                {since !== undefined ? `updated ${timeAgo(since)}` : 'waiting…'}
              </span>
              <span className="text-faint">· every {Math.round(interval / 1000)}s</span>
            </span>
          )}
          {failing && (
            <span className="truncate font-semibold text-warn" title={polling?.lastError}>
              ⚠ {polling?.lastError ?? 'Provider error'} — retrying
            </span>
          )}
          {latency !== undefined && (
            <span
              className="tabular hidden items-center gap-1 md:flex"
              title="Round-trip to the Flight Tracker server"
            >
              <Activity className="size-3.5" /> {latency} ms
            </span>
          )}
        </>
      )}
      <span className="ml-auto hidden min-w-0 items-center gap-1 truncate text-[10.5px] text-faint lg:flex">
        {(config.data?.attributions ?? []).map((a, i) => (
          <span key={a.label} className="truncate">
            {i > 0 && <span className="mx-1">·</span>}
            <a href={a.url} target="_blank" rel="noreferrer" className="hover:text-fg hover:underline">
              {a.label}
            </a>
          </span>
        ))}
      </span>
    </footer>
  );
}

function Countdown({ frac }: { frac: number }) {
  const r = 5.5;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 14 14" className="size-3.5 -rotate-90" aria-hidden>
      <circle cx="7" cy="7" r={r} fill="none" stroke="var(--ft-line)" strokeWidth="2" />
      <circle
        cx="7"
        cy="7"
        r={r}
        fill="none"
        stroke="var(--ft-accent)"
        strokeWidth="2"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - frac)}
        strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset 250ms linear' }}
      />
    </svg>
  );
}
