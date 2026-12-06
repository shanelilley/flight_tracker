import clsx from 'clsx';
import { useLiveVersion, useTicker } from '../hooks/useTicker';
import { useLive, visibleTracks } from '../live/store';

export function LiveBadge() {
  useLiveVersion();
  useTicker(1);
  const socket = useLive((s) => s.socket);
  const polling = useLive((s) => s.polling);
  const hasSnapshot = useLive((s) => s.hasSnapshot);
  const providers = useLive((s) => s.providers);
  const count = visibleTracks().length;
  const failing = (polling?.failures ?? 0) > 0;
  const state = socket !== 'open' ? 'offline' : !hasSnapshot ? 'loading' : failing ? 'degraded' : 'live';
  const providerName = providers.find((p) => p.id === polling?.provider)?.name ?? polling?.provider;
  const tone =
    state === 'live' ? 'bg-ok' : state === 'degraded' || state === 'loading' ? 'bg-warn' : 'bg-danger';
  const title =
    state === 'live'
      ? `Live via ${providerName ?? 'provider'}`
      : state === 'loading'
        ? 'Waiting for first data…'
        : state === 'degraded'
          ? `Provider trouble: ${polling?.lastError ?? 'retrying'}`
          : 'Disconnected — reconnecting…';
  return (
    <div title={title} className="mr-1 hidden h-9 items-center gap-2 rounded-xl px-2.5 sm:flex">
      <span className="relative grid size-2.5 place-items-center">
        {state === 'live' && <span className={clsx('ft-ping absolute inset-0 rounded-full', tone)} />}
        <span className={clsx('relative size-2.5 rounded-full', tone)} />
      </span>
      <span className="tabular text-[13px] font-bold text-fg">{hasSnapshot ? count : '—'}</span>
      <span className="text-[11px] font-semibold tracking-wide text-faint uppercase">
        {state === 'live'
          ? 'live'
          : state === 'loading'
            ? 'tuning'
            : state === 'degraded'
              ? 'retrying'
              : 'offline'}
      </span>
    </div>
  );
}
