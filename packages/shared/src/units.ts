import { FEET_PER_METER, METERS_PER_NM } from './geo';

export type UnitSystem = 'aviation' | 'metric';

export interface Quantity {
  value: number;
  unit: string;
  text: string;
}

const fmt = (n: number, digits = 0): string =>
  n.toLocaleString('en-AU', { maximumFractionDigits: digits, minimumFractionDigits: digits });

const q = (value: number, unit: string, digits = 0): Quantity => ({
  value,
  unit,
  text: `${fmt(value, digits)} ${unit}`,
});

export function altitude(ft: number, units: UnitSystem): Quantity {
  if (units === 'metric') return q(Math.round(ft / FEET_PER_METER), 'm');
  return q(Math.round(ft), 'ft');
}

/** Flight level string (FL350) for altitudes above the typical transition altitude. */
export function flightLevel(ft: number): string {
  return `FL${String(Math.round(ft / 100)).padStart(3, '0')}`;
}

export function speed(kt: number, units: UnitSystem): Quantity {
  if (units === 'metric') return q(Math.round(kt * 1.852), 'km/h');
  return q(Math.round(kt), 'kt');
}

export function distance(meters: number, units: UnitSystem): Quantity {
  if (units === 'metric') {
    const km = meters / 1000;
    return km < 10 ? q(km, 'km', 1) : q(Math.round(km), 'km');
  }
  const nm = meters / METERS_PER_NM;
  return nm < 10 ? q(nm, 'nm', 1) : q(Math.round(nm), 'nm');
}

export function verticalRate(fpm: number, units: UnitSystem): Quantity {
  if (units === 'metric') return q(fpm / FEET_PER_METER / 60, 'm/s', 1);
  return q(Math.round(fpm / 10) * 10, 'ft/min');
}

export function radiusLabel(nm: number, units: UnitSystem): string {
  if (units === 'metric') return `${fmt(Math.round(nm * 1.852))} km`;
  return `${fmt(nm)} nm`;
}

export const nmToM = (nm: number): number => nm * METERS_PER_NM;
export const ftToM = (ft: number): number => ft / FEET_PER_METER;
export const mToFt = (m: number): number => m * FEET_PER_METER;
export const mpsToKt = (mps: number): number => (mps * 3600) / METERS_PER_NM;
export const mpsToFpm = (mps: number): number => mps * FEET_PER_METER * 60;

/** Formats a duration in seconds as `1h 04m`, `3m 12s` or `45s`. */
export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}s`;
  return `${sec}s`;
}
