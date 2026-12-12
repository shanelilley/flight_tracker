import type { UnitSystem } from './units';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ViewMode = '2d' | '3d';
export type LabelMode = 'none' | 'callsign' | 'detailed';
export type RouteMode = 'none' | 'selected' | 'all';
/** Map aircraft as airline-livery scale models, or as silhouettes coloured by altitude. */
export type AircraftStyle = 'livery' | 'altitude';

export interface Settings {
  theme: ThemePreference;
  units: UnitSystem;
  defaultView: ViewMode;
  /** Live position refresh interval in seconds. */
  refreshIntervalS: number;
  /** How long aircraft/route enrichment stays cached, in hours. */
  enrichmentTtlH: number;
  /** Length of the breadcrumb trail drawn behind each aircraft, in minutes. */
  trailMinutes: number;
  /** Prediction horizon for the projected path, in minutes. */
  predictionMinutes: number;
  /** Aircraft disappear after this many seconds without a position. */
  staleTimeoutS: number;
  defaultRadiusNm: number;
  labelMode: LabelMode;
  aircraftStyle: AircraftStyle;
  showAirports: boolean;
  showGround: boolean;
  showRangeRings: boolean;
  showPredictions: boolean;
  showRoutes: RouteMode;
  reliefShading: boolean;
  buildings3d: boolean;
  terrain3d: boolean;
  /** Vertical exaggeration for aircraft altitudes in 3D mode. */
  altitudeScale3d: number;
  overheadAlerts: boolean;
  /** Elevation angle above which an aircraft counts as "overhead". */
  overheadElevationDeg: number;
  alertSound: boolean;
  reducedMotion: boolean;
  /** Ordered list of live data provider ids. */
  providerOrder: string[];
  disabledProviders: string[];
  /** Observer height above sea level, metres (improves elevation angles). */
  observerElevationM: number;
}

export const DEFAULT_PROVIDER_ORDER = ['adsbfi', 'adsblol', 'opensky'];

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  units: 'aviation',
  defaultView: '2d',
  refreshIntervalS: 5,
  enrichmentTtlH: 24,
  trailMinutes: 10,
  predictionMinutes: 1,
  staleTimeoutS: 60,
  defaultRadiusNm: 25,
  labelMode: 'callsign',
  aircraftStyle: 'livery',
  showAirports: true,
  showGround: false,
  showRangeRings: true,
  showPredictions: true,
  showRoutes: 'selected',
  reliefShading: true,
  buildings3d: true,
  terrain3d: false,
  altitudeScale3d: 1,
  overheadAlerts: true,
  overheadElevationDeg: 45,
  alertSound: false,
  reducedMotion: false,
  providerOrder: DEFAULT_PROVIDER_ORDER,
  disabledProviders: [],
  observerElevationM: 0,
};

export const RADIUS_OPTIONS_NM = [5, 10, 15, 25, 40, 60, 100, 150, 250] as const;
export const MAX_RADIUS_NM = 250;

const clamp = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

const stringList = (v: unknown, fallback: string[]): string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string') ? [...new Set(v as string[])] : fallback;

/** Merges a partial, untrusted settings object onto `base`, clamping every field to a safe range. */
export function sanitizeSettings(input: unknown, base: Settings = DEFAULT_SETTINGS): Settings {
  const s = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const d = base;
  return {
    theme: oneOf(s.theme, ['system', 'light', 'dark'] as const, d.theme),
    units: oneOf(s.units, ['aviation', 'metric'] as const, d.units),
    defaultView: oneOf(s.defaultView, ['2d', '3d'] as const, d.defaultView),
    refreshIntervalS: Math.round(clamp(s.refreshIntervalS, 2, 60, d.refreshIntervalS)),
    enrichmentTtlH: Math.round(clamp(s.enrichmentTtlH, 1, 168, d.enrichmentTtlH)),
    trailMinutes: clamp(s.trailMinutes, 0, 60, d.trailMinutes),
    predictionMinutes: clamp(s.predictionMinutes, 0, 10, d.predictionMinutes),
    staleTimeoutS: Math.round(clamp(s.staleTimeoutS, 15, 300, d.staleTimeoutS)),
    defaultRadiusNm: clamp(s.defaultRadiusNm, 1, MAX_RADIUS_NM, d.defaultRadiusNm),
    labelMode: oneOf(s.labelMode, ['none', 'callsign', 'detailed'] as const, d.labelMode),
    aircraftStyle: oneOf(s.aircraftStyle, ['livery', 'altitude'] as const, d.aircraftStyle),
    showAirports: bool(s.showAirports, d.showAirports),
    showGround: bool(s.showGround, d.showGround),
    showRangeRings: bool(s.showRangeRings, d.showRangeRings),
    showPredictions: bool(s.showPredictions, d.showPredictions),
    showRoutes: oneOf(s.showRoutes, ['none', 'selected', 'all'] as const, d.showRoutes),
    reliefShading: bool(s.reliefShading, d.reliefShading),
    buildings3d: bool(s.buildings3d, d.buildings3d),
    terrain3d: bool(s.terrain3d, d.terrain3d),
    altitudeScale3d: clamp(s.altitudeScale3d, 0.1, 3, d.altitudeScale3d),
    overheadAlerts: bool(s.overheadAlerts, d.overheadAlerts),
    overheadElevationDeg: clamp(s.overheadElevationDeg, 10, 85, d.overheadElevationDeg),
    alertSound: bool(s.alertSound, d.alertSound),
    reducedMotion: bool(s.reducedMotion, d.reducedMotion),
    providerOrder: stringList(s.providerOrder, d.providerOrder),
    disabledProviders: stringList(s.disabledProviders, d.disabledProviders),
    observerElevationM: clamp(s.observerElevationM, -500, 9000, d.observerElevationM),
  };
}
