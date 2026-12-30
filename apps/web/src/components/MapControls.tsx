import type { Settings } from '@flight-tracker/shared';
import clsx from 'clsx';
import { Box, Globe2, Layers, LocateFixed, Map as MapIcon, Minus, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMedia } from '../hooks/useTicker';
import { getMap, recenter, resetNorth, zoomBy } from '../map/controller';
import { useSettings } from '../state/settings';
import { getUi, useUi } from '../state/ui';
import { Legend } from './Legend';
import { IconButton, Segmented, Switch } from './ui';

export function MapControls() {
  const view = useUi((s) => s.view);
  const ready = useUi((s) => s.mapReady);
  const location = useUi((s) => s.location);
  const selected = useUi((s) => s.selected);
  const tzOverlay = useUi((s) => s.timezoneOverlay);
  const wide = useMedia('(min-width: 900px)');
  const [bearing, setBearing] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [layersOpen, setLayersOpen] = useState(false);

  useEffect(() => {
    const m = getMap();
    if (!ready || !m) return;
    const onRotate = () => {
      setBearing(m.getBearing());
      setPitch(m.getPitch());
    };
    m.on('rotate', onRotate);
    m.on('pitch', onRotate);
    return () => {
      m.off('rotate', onRotate);
      m.off('pitch', onRotate);
    };
  }, [ready]);

  if (!location) return null;
  return (
    <motion.div
      className="absolute bottom-12 z-20 flex items-end gap-3"
      initial={false}
      animate={{ right: selected && wide ? 444 : 12 }}
      transition={{ type: 'spring', stiffness: 260, damping: 30 }}
    >
      <Legend />
      <div className="relative flex flex-col items-end gap-2">
        <AnimatePresence>
          {layersOpen && <LayersPopover onClose={() => setLayersOpen(false)} />}
        </AnimatePresence>
        <div className="glass flex flex-col rounded-2xl p-1">
          <IconButton label="Map layers" active={layersOpen} onClick={() => setLayersOpen((v) => !v)}>
            <Layers className="size-[18px]" />
          </IconButton>
          <IconButton
            label={view === '3d' ? 'Switch to 2D map' : 'Switch to 3D view'}
            active={view === '3d'}
            onClick={() => getUi().setView(view === '3d' ? '2d' : '3d')}
          >
            {view === '3d' ? <MapIcon className="size-[18px]" /> : <Box className="size-[18px]" />}
          </IconButton>
          <IconButton label="Back to my location" onClick={recenter}>
            <LocateFixed className="size-[18px]" />
          </IconButton>
          <IconButton
            label="Time-zone overlay — local time across the map"
            active={tzOverlay}
            onClick={() => getUi().setTimezoneOverlay()}
          >
            <Globe2 className="size-[18px]" />
          </IconButton>
        </div>
        <div className="glass flex flex-col rounded-2xl p-1">
          <IconButton label="Reset to north" onClick={resetNorth}>
            <svg
              viewBox="0 0 24 24"
              className="size-[22px] transition-transform duration-100"
              style={{ transform: `rotateX(${pitch * 0.6}deg) rotate(${-bearing}deg)` }}
              aria-hidden
            >
              <path d="M12 2.5 L15.5 12 L8.5 12 Z" fill="var(--ft-danger)" />
              <path d="M12 21.5 L8.5 12 L15.5 12 Z" fill="currentColor" opacity="0.45" />
              <circle cx="12" cy="12" r="1.6" fill="var(--ft-solid)" />
            </svg>
          </IconButton>
          <div className="mx-2 h-px bg-line" />
          <IconButton label="Zoom in" onClick={() => zoomBy(1)}>
            <Plus className="size-[18px]" />
          </IconButton>
          <IconButton label="Zoom out" onClick={() => zoomBy(-1)}>
            <Minus className="size-[18px]" />
          </IconButton>
        </div>
      </div>
    </motion.div>
  );
}

function LayersPopover({ onClose }: { onClose: () => void }) {
  const s = useSettings((st) => st.settings);
  const update = useSettings((st) => st.update);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement;
      if (ref.current && !ref.current.contains(el) && !el.closest('[aria-label="Map layers"]')) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('pointerdown', onDown);
    addEventListener('keydown', onKey);
    return () => {
      removeEventListener('pointerdown', onDown);
      removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  const toggle = (
    key: keyof Settings &
      ('showPredictions' | 'showAirports' | 'showRangeRings' | 'showGround' | 'reliefShading'),
    label: string,
    hint?: string,
  ) => (
    <Row label={label} hint={hint}>
      <Switch checked={s[key]} onChange={(v) => update({ [key]: v })} label={label} />
    </Row>
  );
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, scale: 0.94, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: 6 }}
      transition={{ type: 'spring', stiffness: 480, damping: 34 }}
      className="glass absolute right-14 bottom-0 w-[300px] origin-bottom-right rounded-2xl p-4"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[13px] font-bold">Map layers</div>
        <IconButton label="Close layers" size="sm" onClick={onClose}>
          <X className="size-4" />
        </IconButton>
      </div>
      <div className="space-y-3">
        <div>
          <div className="mb-1.5 text-[11px] font-semibold text-muted">Aircraft</div>
          <Segmented
            size="sm"
            className="w-full"
            value={s.aircraftStyle}
            onChange={(v) => update({ aircraftStyle: v })}
            options={[
              { value: 'livery', label: 'Airline livery' },
              { value: 'altitude', label: 'Altitude colour' },
            ]}
          />
        </div>
        <div>
          <div className="mb-1.5 text-[11px] font-semibold text-muted">Labels</div>
          <Segmented
            size="sm"
            className="w-full"
            value={s.labelMode}
            onChange={(v) => update({ labelMode: v })}
            options={[
              { value: 'none', label: 'Off' },
              { value: 'callsign', label: 'Callsign' },
              { value: 'detailed', label: 'Detailed' },
            ]}
          />
        </div>
        <div>
          <div className="mb-1.5 text-[11px] font-semibold text-muted">Flight routes</div>
          <Segmented
            size="sm"
            className="w-full"
            value={s.showRoutes}
            onChange={(v) => update({ showRoutes: v })}
            options={[
              { value: 'none', label: 'Off' },
              { value: 'selected', label: 'Selected' },
              { value: 'all', label: 'All' },
            ]}
          />
        </div>
        <Row label="Trails" hint={s.trailMinutes ? `${s.trailMinutes} min of history` : 'off'}>
          <Switch
            checked={s.trailMinutes > 0}
            onChange={(v) => update({ trailMinutes: v ? 10 : 0 })}
            label="Trails"
          />
        </Row>
        {toggle('showPredictions', 'Predicted path', `${s.predictionMinutes} min ahead`)}
        {toggle('showAirports', 'Airports & heliports')}
        {toggle('showRangeRings', 'Range rings')}
        {toggle('showGround', 'Ground traffic')}
        {toggle('reliefShading', 'Terrain shading')}
      </div>
    </motion.div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className={clsx('flex items-center justify-between gap-3')}>
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{label}</div>
        {hint && <div className="text-[11px] text-faint">{hint}</div>}
      </div>
      {children}
    </div>
  );
}
