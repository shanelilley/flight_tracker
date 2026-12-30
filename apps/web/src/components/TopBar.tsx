import clsx from 'clsx';
import { Moon, Settings2, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { DisastersButton } from '../disasters/Disasters';
import { setThemeOrigin, useTheme } from '../lib/theme';
import { useSetting, useSettings } from '../state/settings';
import { useUi } from '../state/ui';
import { LiveBadge } from './LiveBadge';
import { LocationBar } from './LocationBar';
import { FullscreenToggle, LocalTimeBadge } from './TimeOverlay';
import { IconButton, Segmented } from './ui';

export function BrandMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={clsx('shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id="ft-brand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--ft-accent)" />
          <stop offset="1" stopColor="var(--ft-accent-2)" />
        </linearGradient>
        <radialGradient id="ft-brand-sweep" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--ft-accent)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--ft-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill="none" stroke="url(#ft-brand)" strokeWidth="2" opacity="0.9" />
      <circle
        cx="24"
        cy="24"
        r="14"
        fill="none"
        stroke="url(#ft-brand)"
        strokeWidth="1.2"
        opacity="0.45"
        strokeDasharray="2 3"
      />
      <g className="ft-sweep" style={{ transformOrigin: '24px 24px' }}>
        <path d="M24 24 L24 2 A22 22 0 0 1 43 13 Z" fill="url(#ft-brand-sweep)" />
      </g>
      <path
        transform="translate(12.5 11) scale(0.36) rotate(40 32 32)"
        d="M32 4C34 4 35 7 35 10L35 24L58 36L58 40L35 34L35 50L42 55L42 58L32 56L22 58L22 55L29 50L29 34L6 40L6 36L29 24L29 10C29 7 30 4 32 4Z"
        fill="url(#ft-brand)"
      />
    </svg>
  );
}

function Brand({ compact }: { compact: boolean }) {
  return (
    <div className="glass pointer-events-auto flex h-12 items-center gap-2.5 rounded-2xl pr-4 pl-2">
      <BrandMark size={34} />
      {!compact && (
        <div className="leading-none">
          <div className="ft-gradient-text text-[17px] font-extrabold tracking-tight">Flight Tracker</div>
          <div className="mt-1 text-[9.5px] font-bold tracking-[0.22em] text-faint uppercase">
            Live sky radar
          </div>
        </div>
      )}
    </div>
  );
}

export function ThemeToggle() {
  const theme = useTheme((s) => s.theme);
  const update = useSettings((s) => s.update);
  return (
    <IconButton
      label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={(e) => {
        setThemeOrigin(e.clientX, e.clientY);
        update({ theme: theme === 'dark' ? 'light' : 'dark' });
      }}
      className="relative overflow-hidden"
    >
      <motion.span
        key={theme}
        initial={{ rotate: -90, scale: 0.4, opacity: 0 }}
        animate={{ rotate: 0, scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 20 }}
        className="grid place-items-center"
      >
        {theme === 'dark' ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
      </motion.span>
    </IconButton>
  );
}

export function TopBar() {
  const location = useUi((s) => s.location);
  const setSettingsOpen = useUi((s) => s.setSettingsOpen);
  const units = useSetting('units');
  const update = useSettings((s) => s.update);
  return (
    <header className="pointer-events-none absolute inset-x-3 top-3 z-30 flex items-start gap-3">
      <Brand compact={!!location && innerWidth < 1100} />
      <div className="pointer-events-auto flex min-w-0 flex-1 items-center justify-center gap-3">
        {location && <LocationBar />}
        <DisastersButton />
        {location && <LocalTimeBadge />}
      </div>
      <div className="glass pointer-events-auto flex h-12 items-center gap-1 rounded-2xl px-1.5">
        {location && <LiveBadge />}
        <Segmented
          size="sm"
          value={units}
          onChange={(v) => update({ units: v })}
          options={[
            { value: 'aviation', label: 'ft · kt', title: 'Aviation units (feet, knots, nautical miles)' },
            { value: 'metric', label: 'm · km/h', title: 'Metric units (metres, km/h, kilometres)' },
          ]}
          className="hidden md:inline-flex"
        />
        <ThemeToggle />
        <FullscreenToggle />
        <IconButton label="Settings" onClick={() => setSettingsOpen(true)}>
          <Settings2 className="size-[18px]" />
        </IconButton>
      </div>
    </header>
  );
}
