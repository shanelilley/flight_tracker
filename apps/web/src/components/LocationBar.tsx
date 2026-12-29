import {
  formatCoordinates,
  parseCoordinates,
  radiusLabel,
  RADIUS_OPTIONS_NM,
  type GeocodeResult,
  type SavedLocation,
} from '@flight-tracker/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import {
  Check,
  ChevronDown,
  Clock,
  Crosshair,
  LoaderCircle,
  LocateFixed,
  MapPin,
  Pencil,
  Search,
  Star,
  Trash,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { api } from '../lib/api';
import { timeAgo } from '../lib/format';
import { matchDisaster } from '../disasters/search';
import { getDisasters } from '../disasters/store';
import { isMh370EasterEgg } from '../memorial/mh370';
import { getMemorial } from '../memorial/store';
import { useSetting } from '../state/settings';
import { toast } from '../state/toasts';
import { useUi } from '../state/ui';

interface Candidate {
  key: string;
  label: string;
  detail?: string;
  lat: number;
  lon: number;
  kind: 'coords' | 'place' | 'recent' | 'gps';
  saved?: SavedLocation;
}

const fromGeocode = (r: GeocodeResult, i: number): Candidate => ({
  key: `g${i}-${r.lat}-${r.lon}`,
  label: r.label,
  detail: r.detail,
  lat: r.lat,
  lon: r.lon,
  kind: 'place',
});

const fromSaved = (s: SavedLocation): Candidate => ({
  key: `s${s.id}`,
  label: s.label,
  detail: formatCoordinates(s, 4),
  lat: s.lat,
  lon: s.lon,
  kind: 'recent',
  saved: s,
});

export function LocationBar({ hero = false }: { hero?: boolean }) {
  const qc = useQueryClient();
  const location = useUi((s) => s.location);
  const setLocation = useUi((s) => s.setLocation);
  const units = useSetting('units');
  const defaultRadius = useSetting('defaultRadiusNm');
  const [text, setText] = useState(location?.label ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<Candidate | undefined>();
  const [radius, setRadius] = useState(location?.radiusNm ?? defaultRadius);
  const [radiusOpen, setRadiusOpen] = useState(false);
  const [results, setResults] = useState<Candidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [applying, setApplying] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const saved = useQuery({ queryKey: ['locations'], queryFn: api.locations, staleTime: 30_000 });

  // Keep the field in sync when the location changes elsewhere (e.g. from the recent list).
  useEffect(() => {
    if (location) {
      setText(location.label);
      setRadius(location.radiusNm);
      setPicked(undefined);
    }
  }, [location]);

  useEffect(() => {
    if (!location) setRadius(defaultRadius);
  }, [defaultRadius, location]);

  const query = text.trim();
  const editing = query !== '' && query !== location?.label;
  const coords = useMemo(() => (editing ? parseCoordinates(query) : null), [editing, query]);

  // Debounced geocoding.
  useEffect(() => {
    if (!editing || coords || query.length < 3 || picked?.label === query) {
      setResults([]);
      setSearching(false);
      return;
    }
    const ac = new AbortController();
    setSearching(true);
    const timer = setTimeout(() => {
      api
        .geocode(query, location, ac.signal)
        .then((r) => setResults(r.map(fromGeocode)))
        .catch(() => undefined)
        .finally(() => !ac.signal.aborted && setSearching(false));
    }, 260);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [query, editing, coords, location, picked]);

  const candidates = useMemo<Candidate[]>(() => {
    const list: Candidate[] = [];
    if (coords)
      list.push({
        key: 'coords',
        label: formatCoordinates(coords, 5),
        detail: 'GPS coordinates',
        lat: coords.lat,
        lon: coords.lon,
        kind: 'coords',
      });
    if (editing) list.push(...results);
    const all = saved.data ?? [];
    const filtered = editing ? all.filter((s) => s.label.toLowerCase().includes(query.toLowerCase())) : all;
    list.push(...filtered.slice(0, editing ? 4 : 12).map(fromSaved));
    if (!editing && isSecureContext && 'geolocation' in navigator)
      list.unshift({
        key: 'gps',
        label: 'Use my current location',
        detail: 'From this device',
        lat: 0,
        lon: 0,
        kind: 'gps',
      });
    return list;
  }, [coords, editing, results, saved.data, query]);

  useEffect(() => setActive(0), [candidates.length, open]);

  // Close the dropdown on outside clicks.
  useEffect(() => {
    if (!open && !radiusOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setRadiusOpen(false);
      }
    };
    addEventListener('pointerdown', onDown);
    return () => removeEventListener('pointerdown', onDown);
  }, [open, radiusOpen]);

  async function commit(c: Candidate): Promise<void> {
    setApplying(true);
    try {
      const label = c.kind === 'coords' ? await reverseLabel(c) : c.label;
      const savedLoc = await api.useLocation({
        label,
        query: c.kind === 'place' ? query || c.label : label,
        lat: c.lat,
        lon: c.lon,
        radiusNm: radius,
      });
      void qc.invalidateQueries({ queryKey: ['locations'] });
      setLocation({
        lat: savedLoc.lat,
        lon: savedLoc.lon,
        label: savedLoc.label,
        radiusNm: savedLoc.radiusNm,
      });
      setOpen(false);
      setPicked(undefined);
      inputRef.current?.blur();
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Could not use that location',
        body: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setApplying(false);
    }
  }

  async function reverseLabel(c: Candidate): Promise<string> {
    try {
      const r = await api.reverse(c.lat, c.lon);
      return r.label ? `${r.label}` : c.label;
    } catch {
      return c.label;
    }
  }

  function choose(c: Candidate): void {
    if (c.kind === 'gps') {
      setApplying(true);
      navigator.geolocation.getCurrentPosition(
        (p) => {
          setApplying(false);
          void commit({
            key: 'gps',
            kind: 'coords',
            label: formatCoordinates({ lat: p.coords.latitude, lon: p.coords.longitude }, 5),
            lat: p.coords.latitude,
            lon: p.coords.longitude,
          });
        },
        (e) => {
          setApplying(false);
          toast({ tone: 'warn', title: 'Location unavailable', body: e.message });
        },
        { enableHighAccuracy: true, timeout: 12_000 },
      );
      return;
    }
    if (c.kind === 'recent' && c.saved) {
      const s = c.saved;
      setText(s.label);
      setLocation({ lat: s.lat, lon: s.lon, label: s.label, radiusNm: s.radiusNm });
      setOpen(false);
      setPicked(undefined);
      inputRef.current?.blur();
      // A saved place is already resolved, so switch at once and record the use in the background.
      api
        .useLocation({ label: s.label, query: s.query, lat: s.lat, lon: s.lon, radiusNm: s.radiusNm })
        .then(() => qc.invalidateQueries({ queryKey: ['locations'] }))
        .catch(() => undefined);
      return;
    }
    setPicked(c);
    setText(c.label);
    setOpen(false);
  }

  async function apply(): Promise<void> {
    if (picked) return commit(picked);
    if (coords)
      return commit({
        key: 'coords',
        kind: 'coords',
        label: formatCoordinates(coords, 5),
        lat: coords.lat,
        lon: coords.lon,
      });
    if (!editing && location) {
      if (radius !== location.radiusNm)
        return commit({
          key: 'cur',
          kind: 'place',
          label: location.label,
          lat: location.lat,
          lon: location.lon,
        });
      setLocation({ ...location });
      return;
    }
    if (!query) {
      inputRef.current?.focus();
      setOpen(true);
      return;
    }
    const first = results[0];
    if (first) return commit(first);
    setApplying(true);
    try {
      const r = await api.geocode(query, location);
      if (r[0]) await commit(fromGeocode(r[0], 0));
      else
        toast({
          tone: 'warn',
          title: 'No match found',
          body: `Couldn't find “${query}”. Try a fuller address or paste coordinates.`,
        });
    } catch (err) {
      toast({ tone: 'danger', title: 'Search failed', body: err instanceof Error ? err.message : undefined });
    } finally {
      setApplying(false);
    }
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>): void {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(candidates.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const c = candidates[active];
      if (open && c && editing && !picked) choose(c);
      else void apply();
    } else if (e.key === 'Escape') {
      if (open) setOpen(false);
      else inputRef.current?.blur();
    }
  }

  const radiusChanged = !!location && radius !== location.radiusNm;
  const ready = !!picked || !!coords || (editing && query.length > 1) || radiusChanged;

  return (
    <div ref={rootRef} className={clsx('relative w-full', hero ? 'max-w-2xl' : 'max-w-[640px]')}>
      <div
        className={clsx(
          'glass flex items-center gap-1 rounded-2xl transition-shadow duration-300 focus-within:glow',
          hero ? 'h-16 pr-2 pl-5' : 'h-12 pr-1.5 pl-3.5',
        )}
      >
        {searching || applying ? (
          <LoaderCircle className={clsx('shrink-0 animate-spin text-accent', hero ? 'size-5' : 'size-4')} />
        ) : coords ? (
          <Crosshair className={clsx('shrink-0 text-accent', hero ? 'size-5' : 'size-4')} />
        ) : (
          <Search className={clsx('shrink-0 text-muted', hero ? 'size-5' : 'size-4')} />
        )}
        <input
          ref={inputRef}
          value={text}
          spellCheck={false}
          autoComplete="off"
          placeholder="Search an address or place, or paste GPS coordinates…"
          aria-label="Location"
          aria-expanded={open}
          aria-autocomplete="list"
          role="combobox"
          onFocus={(e) => {
            setOpen(true);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            if (isMh370EasterEgg(e.target.value)) {
              setText(location?.label ?? '');
              setPicked(undefined);
              setOpen(false);
              inputRef.current?.blur();
              getMemorial().start();
              return;
            }
            const disaster = matchDisaster(e.target.value);
            if (disaster) {
              setText('');
              setPicked(undefined);
              setOpen(false);
              inputRef.current?.blur();
              getDisasters().open(disaster.id);
              return;
            }
            setText(e.target.value);
            setPicked(undefined);
            setOpen(true);
          }}
          onKeyDown={onKey}
          className={clsx(
            'min-w-0 flex-1 bg-transparent px-2 font-medium text-fg outline-none placeholder:text-faint',
            hero ? 'text-lg' : 'text-[14px]',
          )}
        />
        {text && (
          <button
            type="button"
            aria-label="Clear"
            onClick={() => {
              setText('');
              setPicked(undefined);
              inputRef.current?.focus();
            }}
            className="grid size-7 place-items-center rounded-lg text-faint hover:bg-hover hover:text-fg"
          >
            <X className="size-3.5" />
          </button>
        )}
        <div className="relative">
          <button
            type="button"
            onClick={() => setRadiusOpen((o) => !o)}
            className={clsx(
              'tabular flex items-center gap-1 rounded-xl px-2.5 font-semibold whitespace-nowrap text-muted transition-colors hover:bg-hover hover:text-fg',
              hero ? 'h-11 text-sm' : 'h-9 text-[13px]',
              radiusChanged && 'text-accent',
            )}
            title="Coverage radius"
          >
            <span className="hidden text-faint sm:inline">within</span> {radiusLabel(radius, units)}
            <ChevronDown className="size-3.5" />
          </button>
          <AnimatePresence>
            {radiusOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.16 }}
                className="glass absolute top-full right-0 z-50 mt-2 grid w-48 grid-cols-3 gap-1 rounded-2xl p-2"
              >
                {RADIUS_OPTIONS_NM.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRadius(r);
                      setRadiusOpen(false);
                    }}
                    className={clsx(
                      'tabular rounded-lg py-1.5 text-xs font-semibold transition-colors',
                      r === radius ? 'bg-accent text-accent-fg' : 'text-muted hover:bg-hover hover:text-fg',
                    )}
                  >
                    {radiusLabel(r, units)}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <button
          type="button"
          onClick={() => void apply()}
          disabled={applying}
          className={clsx(
            'relative flex items-center gap-1.5 overflow-hidden rounded-xl font-bold whitespace-nowrap transition-all duration-300 active:scale-95',
            hero ? 'h-12 px-6 text-[15px]' : 'h-9 px-4 text-[13px]',
            ready || hero
              ? 'bg-linear-to-r from-accent to-accent-2 text-accent-fg shadow-[0_6px_24px_-6px_var(--ft-accent)]'
              : 'bg-fg/[0.07] text-muted hover:text-fg',
          )}
        >
          {ready && <span className="ft-ping absolute inset-0 rounded-xl bg-white/25" aria-hidden />}
          <span className="relative">Apply</span>
        </button>
      </div>

      <AnimatePresence>
        {open && candidates.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.985 }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            className="glass scroll-thin absolute inset-x-0 top-full z-40 mt-2 max-h-[min(70vh,520px)] overflow-y-auto rounded-2xl p-1.5"
            role="listbox"
          >
            <CandidateList
              candidates={candidates}
              active={active}
              setActive={setActive}
              choose={choose}
              units={units}
              editing={editing}
              onChanged={() => void qc.invalidateQueries({ queryKey: ['locations'] })}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function CandidateList({
  candidates,
  active,
  setActive,
  choose,
  units,
  editing,
  onChanged,
}: {
  candidates: Candidate[];
  active: number;
  setActive: (i: number) => void;
  choose: (c: Candidate) => void;
  units: 'aviation' | 'metric';
  editing: boolean;
  onChanged: () => void;
}) {
  const firstRecent = candidates.findIndex((c) => c.kind === 'recent');
  const hasRecent = firstRecent >= 0;
  const clear = useMutation({ mutationFn: api.clearRecent, onSuccess: onChanged });
  return (
    <>
      {candidates.map((c, i) => (
        <div key={c.key}>
          {i === firstRecent && (
            <div className="flex items-center justify-between px-3 pt-2.5 pb-1.5">
              <span className="text-[10.5px] font-bold tracking-[0.12em] text-faint uppercase">
                {editing ? 'Saved matches' : 'Pinned & recent'}
              </span>
              {!editing && (
                <button
                  type="button"
                  onClick={() => clear.mutate()}
                  className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-faint hover:bg-hover hover:text-danger"
                >
                  Clear recent
                </button>
              )}
            </div>
          )}
          {c.kind === 'recent' && c.saved ? (
            <SavedRow
              c={c}
              saved={c.saved}
              on={i === active}
              onHover={() => setActive(i)}
              choose={choose}
              units={units}
              onChanged={onChanged}
            />
          ) : (
            <button
              type="button"
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(c)}
              className={clsx(
                'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                i === active && 'bg-hover',
              )}
            >
              <span
                className={clsx(
                  'grid size-8 shrink-0 place-items-center rounded-lg',
                  c.kind === 'place' ? 'bg-accent/12 text-accent' : 'bg-accent-2/15 text-accent-2',
                )}
              >
                {c.kind === 'coords' ? (
                  <Crosshair className="size-4" />
                ) : c.kind === 'gps' ? (
                  <LocateFixed className="size-4" />
                ) : (
                  <MapPin className="size-4" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-semibold text-fg">{c.label}</span>
                {c.detail && <span className="block truncate text-xs text-muted">{c.detail}</span>}
              </span>
              {i === active && <span className="text-[10.5px] font-semibold text-faint">↵</span>}
            </button>
          )}
        </div>
      ))}
      {!hasRecent && !editing && (
        <div className="px-3 py-4 text-center text-xs text-faint">
          Locations you apply will appear here for one-click reuse.
        </div>
      )}
    </>
  );
}

function SavedRow({
  c,
  saved,
  on,
  onHover,
  choose,
  units,
  onChanged,
}: {
  c: Candidate;
  saved: SavedLocation;
  on: boolean;
  onHover: () => void;
  choose: (c: Candidate) => void;
  units: 'aviation' | 'metric';
  onChanged: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(saved.label);
  const patch = useMutation({
    mutationFn: (p: { label?: string; pinned?: boolean }) => api.patchLocation(saved.id, p),
    onSuccess: onChanged,
  });
  const del = useMutation({ mutationFn: () => api.deleteLocation(saved.id), onSuccess: onChanged });

  if (renaming)
    return (
      <form
        className="flex items-center gap-2 rounded-xl bg-hover px-3 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) patch.mutate({ label: name.trim() });
          setRenaming(false);
        }}
      >
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setRenaming(false)}
          className="min-w-0 flex-1 rounded-lg bg-solid px-2.5 py-1.5 text-[13px] font-semibold text-fg ring-1 ring-line outline-none focus:ring-accent"
        />
        <button
          type="submit"
          className="grid size-8 place-items-center rounded-lg bg-accent text-accent-fg"
          aria-label="Save name"
        >
          <Check className="size-4" />
        </button>
      </form>
    );

  return (
    <div
      role="option"
      aria-selected={on}
      onMouseEnter={onHover}
      className={clsx(
        'group flex items-center gap-3 rounded-xl px-3 py-2 transition-colors',
        on && 'bg-hover',
      )}
    >
      <button
        type="button"
        onClick={() => choose(c)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span
          className={clsx(
            'grid size-8 shrink-0 place-items-center rounded-lg',
            saved.pinned ? 'bg-warn/15 text-warn' : 'bg-fg/[0.06] text-muted',
          )}
        >
          {saved.pinned ? <Star className="size-4 fill-current" /> : <Clock className="size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-semibold text-fg">{saved.label}</span>
          <span className="tabular block truncate text-xs text-muted">
            {radiusLabel(saved.radiusNm, units)} · {c.detail} · {timeAgo(Date.now() - saved.lastUsedAt)}
          </span>
        </span>
      </button>
      <div
        className={clsx(
          'flex items-center gap-0.5 transition-opacity',
          on ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
        )}
      >
        <RowAction
          label={saved.pinned ? 'Unpin' : 'Pin to top'}
          onClick={() => patch.mutate({ pinned: !saved.pinned })}
        >
          <Star className={clsx('size-3.5', saved.pinned && 'fill-warn text-warn')} />
        </RowAction>
        <RowAction label="Rename" onClick={() => setRenaming(true)}>
          <Pencil className="size-3.5" />
        </RowAction>
        <RowAction label="Remove" danger onClick={() => del.mutate()}>
          <Trash className="size-3.5" />
        </RowAction>
      </div>
    </div>
  );
}

function RowAction({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={clsx(
        'grid size-7 place-items-center rounded-lg text-faint hover:bg-fg/[0.08]',
        danger ? 'hover:text-danger' : 'hover:text-fg',
      )}
    >
      {children}
    </button>
  );
}
