import type { ThemePreference } from '@flight-tracker/shared';
import { flushSync } from 'react-dom';
import { create } from 'zustand';
import { getSettings, useSettings } from '../state/settings';

export type ResolvedTheme = 'light' | 'dark';

const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : undefined;

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  if (pref === 'system') return media?.matches ? 'dark' : 'light';
  return pref;
}

interface ThemeStore {
  theme: ResolvedTheme;
}

export const useTheme = create<ThemeStore>(() => ({ theme: resolveTheme(getSettings().theme) }));

/** Temporarily forces a theme regardless of the setting (e.g. the dark MH370 memorial). */
let override: ResolvedTheme | undefined;
const desired = (): ResolvedTheme => override ?? resolveTheme(getSettings().theme);

export function setThemeOverride(theme: ResolvedTheme | undefined): void {
  override = theme;
  if (typeof document !== 'undefined') applyResolved(desired());
}

/** Hooks invoked while the theme changes (e.g. to wait for the map style) so the reveal captures the new look. */
const pendingWork = new Set<() => Promise<void>>();
export function onThemeApplied(fn: () => Promise<void>): () => void {
  pendingWork.add(fn);
  return () => pendingWork.delete(fn);
}

function commit(theme: ResolvedTheme): void {
  document.documentElement.dataset.theme = theme;
  useTheme.setState({ theme });
}

let lastClick: { x: number; y: number } | undefined;

/** Remembers where the user clicked so the theme reveal can expand from that point. */
export function setThemeOrigin(x: number, y: number): void {
  lastClick = { x, y };
}

function applyResolved(theme: ResolvedTheme): void {
  if (theme === useTheme.getState().theme) return;
  const doc = document as Document & {
    startViewTransition?: (cb: () => Promise<void> | void) => { ready: Promise<void> };
  };
  const reduce = getSettings().reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!doc.startViewTransition || reduce) {
    commit(theme);
    return;
  }
  const origin = lastClick ?? { x: innerWidth - 40, y: 30 };
  lastClick = undefined;
  const transition = doc.startViewTransition(async () => {
    flushSync(() => commit(theme));
    const timeout = new Promise<void>((r) => setTimeout(r, 450));
    await Promise.race([Promise.all([...pendingWork].map((fn) => fn())).then(() => undefined), timeout]);
  });
  const radius = Math.hypot(
    Math.max(origin.x, innerWidth - origin.x),
    Math.max(origin.y, innerHeight - origin.y),
  );
  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${origin.x}px ${origin.y}px)`,
            `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
          ],
        },
        {
          duration: 650,
          easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    .catch(() => undefined);
}

/** Keeps the resolved theme in sync with the setting and the OS preference. */
export function startThemeSync(): () => void {
  const sync = () => applyResolved(desired());
  const unsub = useSettings.subscribe((s, prev) => {
    if (s.settings.theme !== prev.settings.theme) sync();
    if (s.settings.reducedMotion !== prev.settings.reducedMotion)
      document.documentElement.dataset.reducedMotion = String(s.settings.reducedMotion);
  });
  media?.addEventListener('change', sync);
  document.documentElement.dataset.reducedMotion = String(getSettings().reducedMotion);
  sync();
  return () => {
    unsub();
    media?.removeEventListener('change', sync);
  };
}
