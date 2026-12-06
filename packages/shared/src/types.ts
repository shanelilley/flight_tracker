/** How an aircraft position was obtained. */
export type PositionSource = 'adsb' | 'mlat' | 'tisb' | 'adsr' | 'modes' | 'other';

export interface AircraftFlags {
  military?: boolean;
  interesting?: boolean;
  /** Privacy ICAO Address (FAA PIA programme) — identity is masked. */
  pia?: boolean;
  /** Limiting Aircraft Data Displayed — owner requested privacy. */
  ladd?: boolean;
}

/** A normalised live aircraft state, independent of the upstream provider. */
export interface Aircraft {
  /** Lowercase ICAO 24-bit address (hex). Non-ICAO addresses are prefixed with `~`. */
  hex: string;
  callsign?: string;
  registration?: string;
  /** ICAO type designator, e.g. `B738`. */
  typeCode?: string;
  /** Long type description, e.g. `BOEING 737-800`. */
  typeDesc?: string;
  /** Operator / owner name as published by the registry. */
  operator?: string;
  /** Year built. */
  year?: number;
  /** ADS-B emitter category, e.g. `A3`, `A7`. */
  category?: string;
  /** Country inferred from the provider (OpenSky) — otherwise derive from the hex range. */
  originCountry?: string;

  lat: number;
  lon: number;
  /** Barometric altitude in feet. */
  altBaroFt?: number;
  /** Geometric (GNSS) altitude in feet. */
  altGeomFt?: number;
  onGround: boolean;

  gsKt?: number;
  iasKt?: number;
  tasKt?: number;
  mach?: number;
  /** True track over ground in degrees. */
  trackDeg?: number;
  /** Rate of change of track, degrees/second (positive = right turn). */
  trackRateDps?: number;
  rollDeg?: number;
  magHeadingDeg?: number;
  trueHeadingDeg?: number;
  baroRateFpm?: number;
  geomRateFpm?: number;

  squawk?: string;
  emergency?: string;

  navAltitudeMcpFt?: number;
  navAltitudeFmsFt?: number;
  navHeadingDeg?: number;
  navQnhHpa?: number;
  navModes?: string[];

  windDirDeg?: number;
  windKt?: number;
  oatC?: number;
  tatC?: number;

  source: PositionSource;
  /** Epoch milliseconds at which the position was valid. */
  posTime: number;
  /** Seconds since any message was received (at fetch time). */
  seenS?: number;
  rssi?: number;
  messages?: number;
  flags: AircraftFlags;
  /** Provider that produced this record. */
  provider: string;
}

/** Breadcrumb: [lon, lat, altitudeFt | null, epochMs]. */
export type TrailPoint = [number, number, number | null, number];

export interface ObserverLocation {
  lat: number;
  lon: number;
  /** Human readable label. */
  label: string;
  radiusNm: number;
}

export interface SavedLocation {
  id: number;
  label: string;
  query: string;
  lat: number;
  lon: number;
  radiusNm: number;
  pinned: boolean;
  useCount: number;
  createdAt: number;
  lastUsedAt: number;
}

export interface GeocodeResult {
  label: string;
  /** Secondary line, e.g. suburb / state / country. */
  detail?: string;
  lat: number;
  lon: number;
  kind?: string;
  source: 'photon' | 'nominatim' | 'coordinates' | 'mock';
}

export interface Airport {
  ident: string;
  type: 'large_airport' | 'medium_airport' | 'small_airport' | 'heliport' | 'seaplane_base' | string;
  name: string;
  lat: number;
  lon: number;
  elevationFt?: number;
  iata?: string;
  municipality?: string;
  country?: string;
}

export interface RouteAirport {
  icao?: string;
  iata?: string;
  name?: string;
  municipality?: string;
  countryIso?: string;
  countryName?: string;
  lat: number;
  lon: number;
  elevationFt?: number;
}

export interface FlightRoute {
  callsign: string;
  callsignIata?: string;
  airline?: {
    name?: string;
    icao?: string;
    iata?: string;
    country?: string;
    countryIso?: string;
    callsign?: string;
  };
  origin?: RouteAirport;
  destination?: RouteAirport;
  /** `plausible` if the aircraft is near the origin→destination great circle. */
  confidence?: 'plausible' | 'suspect' | 'unknown';
  source: string;
}

export interface AircraftDetails {
  hex: string;
  registration?: string;
  typeCode?: string;
  type?: string;
  manufacturer?: string;
  owner?: string;
  ownerCountry?: string;
  ownerCountryIso?: string;
  operatorFlagCode?: string;
  photoUrl?: string;
  photoThumbUrl?: string;
  photoCredit?: string;
  photoLink?: string;
  route?: FlightRoute;
  /** Country inferred from the ICAO address block. */
  hexCountry?: string;
  hexCountryIso?: string;
  sources: string[];
  fetchedAt: number;
}

/** Historic track point from a full trace. */
export interface TracePoint {
  t: number;
  lat: number;
  lon: number;
  altFt: number | null;
  gsKt?: number;
  trackDeg?: number;
  vrateFpm?: number;
  /** Indicates the start of a new flight leg. */
  newLeg?: boolean;
}

export interface AircraftTrace {
  hex: string;
  points: TracePoint[];
  source: string;
  fetchedAt: number;
}

export type ProviderState = 'ok' | 'degraded' | 'down' | 'disabled' | 'idle';

export interface ProviderStatus {
  id: string;
  name: string;
  url: string;
  state: ProviderState;
  configured: boolean;
  enabled: boolean;
  lastSuccessAt?: number;
  lastErrorAt?: number;
  lastError?: string;
  /** Requests counted in the current quota window. */
  quotaUsed?: number;
  quotaLimit?: number;
  quotaResetsAt?: number;
  latencyMs?: number;
}
