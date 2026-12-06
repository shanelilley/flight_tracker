import {
  DEFAULT_SETTINGS,
  sanitizeSettings,
  type Settings,
  type ThemePreference,
} from '@flight-tracker/shared';
import { create } from 'zustand';
import { api } from '../lib/api';

const THEME_KEY = 'ft.theme';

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
let pending: Partial<Settings> = {};

async function flush(): Promise<void> {
  const body = pending;
  pending = {};
  if (Object.keys(body).length === 0) return;
  useSettings.setState({ saving: true });
  try {
    const saved = await api.saveSettings(body);
    // Only adopt the server copy when nothing changed locally while the request was in flight.
    if (Object.keys(pending).length === 0) useSettings.setState({ settings: saved, error: undefined });
  } catch (err) {
    useSettings.setState({ error: err instanceof Error ? err.message : 'Could not save settings' });
  } finally {
    useSettings.setState({ saving: false });
  }
}

export const useSettings = create<SettingsStore>((set, get) => ({
  settings: { ...DEFAULT_SETTINGS, theme: storedTheme() },
  loaded: false,
  saving: false,
  async load() {
    try {
      const settings = await api.settings();
      persistTheme(settings.theme);
      set({ settings, loaded: true, error: undefined });
    } catch (err) {
      set({ loaded: true, error: err instanceof Error ? err.message : 'Could not load settings' });
    }
  },
  update(patch) {
    const next = sanitizeSettings({ ...get().settings, ...patch }, get().settings);
    if (patch.theme) persistTheme(next.theme);
    set({ settings: next });
    pending = { ...pending, ...patch };
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void flush(), 350);
  },
  async reset() {
    clearTimeout(saveTimer);
    pending = {};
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
