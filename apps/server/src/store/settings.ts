import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from '@flight-tracker/shared';

type Listener = (settings: Settings) => void;

/** Persisted user preferences, cached in memory. */
export class SettingsStore {
  private current: Settings;
  private readonly listeners = new Set<Listener>();

  constructor(private readonly db: DatabaseSync) {
    const row = db.prepare("SELECT value FROM settings WHERE key = 'settings'").get() as
      | { value: string }
      | undefined;
    let stored: unknown;
    try {
      stored = row ? JSON.parse(row.value) : undefined;
    } catch {
      stored = undefined;
    }
    this.current = sanitizeSettings(stored, DEFAULT_SETTINGS);
  }

  get(): Settings {
    return this.current;
  }

  update(patch: unknown): Settings {
    this.current = sanitizeSettings(patch, this.current);
    this.db
      .prepare(
        "INSERT INTO settings (key, value) VALUES ('settings', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      )
      .run(JSON.stringify(this.current));
    for (const l of this.listeners) l(this.current);
    return this.current;
  }

  reset(): Settings {
    this.db.prepare("DELETE FROM settings WHERE key = 'settings'").run();
    this.current = { ...DEFAULT_SETTINGS };
    for (const l of this.listeners) l(this.current);
    return this.current;
  }

  onChange(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
