import {
  CATEGORY_LABELS,
  CLASS_LABELS,
  countryFromHex,
  distanceM,
  type AircraftDetails,
  type FlightRoute,
  type LatLon,
} from '@flight-tracker/shared';
import type { Track } from '../live/store';
import { displayName, titleCase } from './format';

export interface Summary {
  name: string;
  callsign?: string;
  registration?: string;
  typeCode?: string;
  /** e.g. "Boeing 737-800" */
  model: string;
  /** e.g. "Narrow-body jet" */
  classLabel: string;
  category?: string;
  operator?: string;
  airlineIcao?: string;
  countryIso?: string;
  country?: string;
  route?: FlightRoute;
  military: boolean;
  privacy: boolean;
}

const tidy = (s?: string): string | undefined => (s ? (s === s.toUpperCase() ? titleCase(s) : s) : undefined);

export function summarize(t: Track, d?: AircraftDetails): Summary {
  const ac = t.ac;
  const hexCountry = countryFromHex(ac.hex);
  const route = d?.route ?? undefined;
  const model =
    (d?.manufacturer && d.type && !d.type.toLowerCase().includes(d.manufacturer.toLowerCase())
      ? `${tidy(d.manufacturer)} ${d.type}`
      : (d?.type ?? tidy(ac.typeDesc))) ??
    ac.typeCode ??
    CLASS_LABELS[t.cls];
  const callsign = ac.callsign?.trim() || undefined;
  const airline = route?.airline?.name;
  return {
    name: displayName(ac),
    callsign,
    registration: ac.registration ?? d?.registration,
    typeCode: ac.typeCode ?? d?.typeCode,
    model,
    classLabel: CLASS_LABELS[t.cls],
    category: ac.category ? CATEGORY_LABELS[ac.category] : undefined,
    operator: airline ?? tidy(d?.owner) ?? tidy(ac.operator),
    airlineIcao:
      route?.airline?.icao ??
      d?.operatorFlagCode ??
      (callsign && /^[A-Z]{3}\d/.test(callsign) ? callsign.slice(0, 3) : undefined),
    countryIso: d?.ownerCountryIso ?? d?.hexCountryIso ?? hexCountry?.iso,
    country: d?.ownerCountry ?? d?.hexCountry ?? hexCountry?.country ?? ac.originCountry,
    route,
    military: !!ac.flags.military,
    privacy: !!(ac.flags.pia || ac.flags.ladd),
  };
}

export interface RouteProgress {
  /** 0..1 along the great circle. */
  fraction: number;
  flownM: number;
  remainingM: number;
  /** Seconds to destination at current ground speed. */
  etaS?: number;
}

export function routeProgress(
  route: FlightRoute | undefined,
  pos: LatLon,
  gsKt?: number,
): RouteProgress | undefined {
  if (!route?.origin || !route.destination) return undefined;
  const flownM = distanceM(route.origin, pos);
  const remainingM = distanceM(pos, route.destination);
  const fraction = Math.max(0, Math.min(1, flownM / Math.max(1, flownM + remainingM)));
  const etaS = gsKt && gsKt > 60 ? remainingM / (gsKt * 0.514444) : undefined;
  return { fraction, flownM, remainingM, etaS };
}

export const airportCode = (a?: { iata?: string; icao?: string }): string => a?.iata ?? a?.icao ?? '—';

export const placeName = (a?: { municipality?: string; name?: string }): string =>
  a?.municipality ?? a?.name?.replace(/ (International )?Airport$/i, '') ?? '';
