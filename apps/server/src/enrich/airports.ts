import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Airport } from '@flight-tracker/shared';

type Row = [string, string, string, number, number, number | null, string, string, string];

const TYPE_NAMES: Record<string, Airport['type']> = {
  L: 'large_airport',
  M: 'medium_airport',
  S: 'small_airport',
  H: 'heliport',
};

export interface BBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** In-memory OurAirports index; rows are pre-sorted by importance (large → small). */
export class AirportIndex {
  private rows?: Row[];
  private byCode?: Map<string, Row>;

  constructor(private readonly file: string) {}

  static fromAssets(assetsDir: string): AirportIndex {
    return new AirportIndex(resolve(assetsDir, 'airports.json'));
  }

  private load(): Row[] {
    if (!this.rows) {
      try {
        this.rows = (JSON.parse(readFileSync(this.file, 'utf8')) as { rows: Row[] }).rows;
      } catch {
        this.rows = [];
      }
    }
    return this.rows;
  }

  get size(): number {
    return this.load().length;
  }

  /** Airports inside the box, most important first. Boxes may cross the antimeridian (west > east). */
  query(b: BBox, limit = 1500, includeSmall = true): Airport[] {
    const out: Airport[] = [];
    const wraps = b.west > b.east;
    for (const r of this.load()) {
      const [, type, , lat, lon] = r;
      if (lat < b.south || lat > b.north) continue;
      if (wraps ? lon < b.west && lon > b.east : lon < b.west || lon > b.east) continue;
      if (!includeSmall && (type === 'S' || type === 'H')) continue;
      out.push(toAirport(r));
      if (out.length >= limit) break;
    }
    return out;
  }

  find(code: string): Airport | undefined {
    if (!this.byCode) {
      this.byCode = new Map();
      for (const r of this.load()) {
        this.byCode.set(r[0].toUpperCase(), r);
        if (r[6] && !this.byCode.has(r[6].toUpperCase())) this.byCode.set(r[6].toUpperCase(), r);
      }
    }
    const r = this.byCode.get(code.toUpperCase());
    return r ? toAirport(r) : undefined;
  }
}

function toAirport(r: Row): Airport {
  return {
    ident: r[0],
    type: TYPE_NAMES[r[1]] ?? r[1],
    name: r[2],
    lat: r[3],
    lon: r[4],
    elevationFt: r[5] ?? undefined,
    iata: r[6] || undefined,
    municipality: r[7] || undefined,
    country: r[8] || undefined,
  };
}
