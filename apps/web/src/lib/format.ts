import {
  altitude,
  distance,
  flightLevel,
  speed,
  verticalRate,
  type Aircraft,
  type UnitSystem,
} from '@flight-tracker/shared';

export const nf = (n: number, digits = 0): string =>
  n.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function displayName(ac: Pick<Aircraft, 'callsign' | 'registration' | 'hex'>): string {
  return ac.callsign?.trim() || ac.registration || ac.hex.toUpperCase();
}

export interface AltText {
  text: string;
  unit: string;
  /** Flight level when above the transition layer. */
  fl?: string;
}

export function altText(ft: number | null | undefined, units: UnitSystem, onGround = false): AltText {
  if (onGround) return { text: 'GND', unit: '' };
  if (ft === null || ft === undefined || !Number.isFinite(ft)) return { text: '—', unit: '' };
  const q = altitude(ft, units);
  return { text: nf(q.value), unit: q.unit, fl: ft >= 10_000 ? flightLevel(ft) : undefined };
}

export const speedText = (kt: number | undefined, units: UnitSystem): string =>
  kt === undefined ? '—' : speed(kt, units).text;

export const distText = (m: number, units: UnitSystem): string => distance(m, units).text;

export function vrateText(fpm: number | undefined, units: UnitSystem): string {
  if (fpm === undefined) return '—';
  if (Math.abs(fpm) < 64) return 'Level';
  return `${fpm > 0 ? '▲' : '▼'} ${verticalRate(Math.abs(fpm), units).text}`;
}

export function vrateTrend(fpm: number | undefined): 'climb' | 'descend' | 'level' {
  if (fpm === undefined || Math.abs(fpm) < 300) return 'level';
  return fpm > 0 ? 'climb' : 'descend';
}

export function timeAgo(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 2) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export const clockTime = (epochMs: number): string =>
  new Date(epochMs).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

export const flagClass = (iso?: string): string | undefined =>
  iso && /^[a-z]{2}$/i.test(iso) ? `fi fi-${iso.toLowerCase()}` : undefined;

export const titleCase = (s: string): string =>
  s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Ltd|Llc|Inc|Plc|Pty|Gmbh|Sa|Ag)\b/gi, (m) => m.toUpperCase())
    .replace(/\b(Ii|Iii|Iv)\b/g, (m) => m.toUpperCase());
