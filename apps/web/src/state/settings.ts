import {
  DEFAULT_SETTINGS,
  sanitizeSettings,
  type Settings,
  type ThemePreference,
} from '@flight-tracker/shared';
import { create } from 'zustand';
import { api } from '../lib/api';

const THEME_KEY = 'ft.theme';
const PENDING_KEY = 'ft.settings.pending';

function storedTheme(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : DEFAULT_SETTINGS.theme;
  } catch {
    return DEFAULT_SETTINGS.theme;
  }
}

function persistTheme(theme: ThemePreference): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage may be unavailable (private mode); the server copy still persists.
  }
}

interface SettingsStore {
  settings: Settings;
  loaded: boolean;
  saving: boolean;
  error?: string;
  load(): Promise<void>;
  update(patch: Partial<Settings>): void;
  reset(): Promise<void>;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Changes not yet acknowledged by the server. They are mirrored to localStorage so a reload or
 * closed tab inside the save debounce cannot lose them; the next load re-applies and re-sends them.
 */
let pending: Partial<Settings> = readPending();

function readPending(): Partial<Settings> {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : undefined;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Partial<Settings>)
      : {};
  } catch {
    return {};
  }
}

function setPending(next: Partial<Settings>): void {
  pending = next;
  try {
    if (Object.keys(next).length === 0) localStorage.removeItem(PENDING_KEY);
    else localStorage.setItem(PENDING_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: changes are still saved by the debounced request.
  }
}

function scheduleFlush(): void {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void flush(), 350);
}

async function flush(): Promise<void> {
  const body = pending;
  if (Object.keys(body).length === 0) return;
  setPending({});
  useSettings.setState({ saving: true });
  try {
    const saved = await api.saveSettings(body);
    // Only adopt the server copy when nothing changed locally while the request was in flight.
    if (Object.keys(pending).length === 0) useSettings.setState({ settings: saved, error: undefined });
  } catch (err) {
    // Keep the failed changes so the next edit or page load retries them.
    setPending({ ...body, ...pending });
    useSettings.setState({ error: err instanceof Error ? err.message : 'Could not save settings' });
  } finally {
    useSettings.setState({ saving: false });
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (Object.keys(pending).length === 0) return;
    clearTimeout(saveTimer);
    void api.saveSettings(pending, { keepalive: true }).catch(() => undefined);
  });
}

export const useSettings = create<SettingsStore>((set, get) => ({
  settings: sanitizeSettings({ ...DEFAULT_SETTINGS, theme: storedTheme(), ...pending }, DEFAULT_SETTINGS),
  loaded: false,
  saving: false,
  async load() {
    try {
      const server = await api.settings();
      const local = Object.keys(pending).length > 0;
      const settings = local ? sanitizeSettings({ ...server, ...pending }, server) : server;
      persistTheme(settings.theme);
      set({ settings, loaded: true, error: undefined });
      if (local) scheduleFlush();
    } catch (err) {
      set({ loaded: true, error: err instanceof Error ? err.message : 'Could not load settings' });
    }
  },
  update(patch) {
    const next = sanitizeSettings({ ...get().settings, ...patch }, get().settings);
    if (patch.theme) persistTheme(next.theme);
    set({ settings: next });
    setPending({ ...pending, ...patch });
    scheduleFlush();
  },
  async reset() {
    clearTimeout(saveTimer);
    setPending({});
    const settings = await api.resetSettings();
    persistTheme(settings.theme);
    set({ settings });
  },
}));

export const getSettings = (): Settings => useSettings.getState().settings;

/** Subscribes to a single setting with a stable selector. */
export function useSetting<K extends keyof Settings>(key: K): Settings[K] {
  return useSettings((s) => s.settings[key]);
}
