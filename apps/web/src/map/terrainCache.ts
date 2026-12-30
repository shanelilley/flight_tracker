/**
 * Terrain tile prefetch for the cockpit view.
 *
 * Warms the browser HTTP cache with the terrarium DEM tiles covering the
 * corridor ahead of the aircraft, so terrain renders instantly on future
 * cockpit runs. Bounded to a small number of tiles per pass and throttled
 * so it never competes with the live map tiles.
 */

const TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const MAX_ZOOM = 13;
const CORRIDOR_TILES = 6; // tiles ahead of the aircraft to warm
const SIDE_TILES = 2; // tiles to each side
const TILE_ZOOM = 11;
const PREFETCH_BUDGET = 48; // max tiles per corridor pass
const PASS_INTERVAL_MS = 4000;

let timer: ReturnType<typeof setInterval> | undefined;
let lastPass = 0;
let lastKey = '';

function tileXY(lat: number, lon: number, z: number): [number, number] {
  const n = Math.pow(2, z);
  const rad = (lat * Math.PI) / 180;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n,
  );
  return [x, y];
}

function tileUrl(z: number, x: number, y: number): string {
  const n = Math.pow(2, z);
  const wx = ((x % n) + n) % n;
  if (wx !== x) return ''; // wrapped: skip
  if (y < 0 || y >= n) return '';
  return `${TERRARIUM}/${z}/${x}/${y}.png`;
}

async function prefetchCorridor(lat: number, lon: number, headingDeg: number): Promise<void> {
  if (typeof fetch !== 'function') return;
  const z = Math.min(TILE_ZOOM, MAX_ZOOM);
  const [cx, cy] = tileXY(lat, lon, z);
  const rad = ((headingDeg - 90) * Math.PI) / 180; // 0° = north → screen-up
  const fx = Math.round(Math.cos(rad));
  const fy = Math.round(Math.sin(rad));
  const sx = fy; // perpendicular
  const sy = -fx;
  const urls = new Set<string>();
  for (let f = -1; f <= CORRIDOR_TILES; f++) {
    for (let s = -SIDE_TILES; s <= SIDE_TILES; s++) {
      const url = tileUrl(z, cx + fx * f + sx * s, cy + fy * f + sy * s);
      if (url) urls.add(url);
    }
  }
  let count = 0;
  for (const url of urls) {
    if (count++ >= PREFETCH_BUDGET) break;
    try {
      await fetch(url, { mode: 'cors', credentials: 'omit' });
    } catch {
      // Offline or blocked: silently skip.
    }
  }
}

function tick(): void {
  const now = Date.now();
  if (now - lastPass < PASS_INTERVAL_MS) return;
  // The caller supplies the latest aircraft pose via setCorridorTarget.
  const t = target;
  if (!t) return;
  const key = `${Math.round(t.lat * 20)},${Math.round(t.lon * 20)},${Math.round(t.heading / 15)}`;
  if (key === lastKey) return;
  lastKey = key;
  lastPass = now;
  void prefetchCorridor(t.lat, t.lon, t.heading);
}

let target: { lat: number; lon: number; heading: number } | undefined;

/** Point the prefetcher at the aircraft's current position; pass undefined to idle. */
export function setCorridorTarget(
  t: { lat: number; lon: number; heading: number } | undefined,
): void {
  target = t;
}

/** Start warming terrain tiles around the aircraft corridor. */
export function startTerrainCache(): void {
  if (timer) return;
  timer = setInterval(tick, 1000);
}

export function stopTerrainCache(): void {
  if (timer) clearInterval(timer);
  timer = undefined;
  target = undefined;
  lastKey = '';
}