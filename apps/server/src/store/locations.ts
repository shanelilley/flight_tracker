import type { DatabaseSync } from 'node:sqlite';
import type { SavedLocation } from '@flight-tracker/shared';

interface Row {
  id: number;
  label: string;
  query: string;
  lat: number;
  lon: number;
  radius_nm: number;
  pinned: number;
  use_count: number;
  created_at: number;
  last_used_at: number;
}

const toLocation = (r: Row): SavedLocation => ({
  id: r.id,
  label: r.label,
  query: r.query,
  lat: r.lat,
  lon: r.lon,
  radiusNm: r.radius_nm,
  pinned: r.pinned === 1,
  useCount: r.use_count,
  createdAt: r.created_at,
  lastUsedAt: r.last_used_at,
});

/** ~11 m precision: the same place picked twice collapses into one history entry. */
const locationKey = (lat: number, lon: number): string => `${lat.toFixed(4)},${lon.toFixed(4)}`;

export interface LocationInput {
  label: string;
  query: string;
  lat: number;
  lon: number;
  radiusNm: number;
}

/** Previously used places. Pinned entries are kept forever; the rest are trimmed to `maxRecent`. */
export class LocationStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly maxRecent = 30,
    private readonly now: () => number = Date.now,
  ) {}

  list(): SavedLocation[] {
    const rows = this.db
      .prepare('SELECT * FROM locations ORDER BY pinned DESC, last_used_at DESC, id DESC')
      .all() as unknown as Row[];
    return rows.map(toLocation);
  }

  get(id: number): SavedLocation | undefined {
    const row = this.db.prepare('SELECT * FROM locations WHERE id = ?').get(id) as Row | undefined;
    return row ? toLocation(row) : undefined;
  }

  /** Records a use of a location, creating it or bumping its usage. */
  use(input: LocationInput): SavedLocation {
    const t = this.now();
    const key = locationKey(input.lat, input.lon);
    this.db
      .prepare(
        `INSERT INTO locations (key, label, query, lat, lon, radius_nm, created_at, last_used_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           label = excluded.label,
           query = excluded.query,
           radius_nm = excluded.radius_nm,
           use_count = use_count + 1,
           last_used_at = excluded.last_used_at`,
      )
      .run(key, input.label, input.query, input.lat, input.lon, input.radiusNm, t, t);
    this.trim();
    const row = this.db.prepare('SELECT * FROM locations WHERE key = ?').get(key) as unknown as Row;
    return toLocation(row);
  }

  update(
    id: number,
    patch: { label?: string; pinned?: boolean; radiusNm?: number },
  ): SavedLocation | undefined {
    const existing = this.get(id);
    if (!existing) return undefined;
    this.db
      .prepare('UPDATE locations SET label = ?, pinned = ?, radius_nm = ? WHERE id = ?')
      .run(
        patch.label ?? existing.label,
        (patch.pinned ?? existing.pinned) ? 1 : 0,
        patch.radiusNm ?? existing.radiusNm,
        id,
      );
    return this.get(id);
  }

  remove(id: number): boolean {
    return Number(this.db.prepare('DELETE FROM locations WHERE id = ?').run(id).changes) > 0;
  }

  /** Removes all unpinned history. */
  clearRecent(): number {
    return Number(this.db.prepare('DELETE FROM locations WHERE pinned = 0').run().changes);
  }

  private trim(): void {
    this.db
      .prepare(
        `DELETE FROM locations WHERE pinned = 0 AND id NOT IN (
           SELECT id FROM locations WHERE pinned = 0 ORDER BY last_used_at DESC, id DESC LIMIT ?
         )`,
      )
      .run(this.maxRecent);
  }
}
