import type { LatLon } from './geo';

const isValid = (p: LatLon): boolean =>
  Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

function parseDms(part: string): number | null {
  const sign = /^\s*-/.test(part) ? -1 : 1;
  const nums = part.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0 || nums.length > 3) return null;
  const [d, m = '0', s = '0'] = nums;
  const deg = Number(d);
  const min = Number(m);
  const sec = Number(s);
  if (min >= 60 || sec >= 60) return null;
  if (nums.length > 1 && !Number.isInteger(deg)) return null;
  if (nums.length > 2 && !Number.isInteger(min)) return null;
  return sign * (deg + min / 60 + sec / 3600);
}

function withHemisphere(part: string, letter: string): number | null {
  const v = parseDms(part.replace(/[NSEW]/g, ''));
  if (v === null) return null;
  return letter === 'S' || letter === 'W' ? -Math.abs(v) : Math.abs(v);
}

/**
 * Parses free-form coordinates. Supports decimal (`-33.86, 151.21`), hemisphere suffix/prefix
 * (`33.86S 151.21E`, `S33 51.6 E151 12.6`), DMS (`33°52'07.7"S 151°12'33.5"E`) and map URLs
 * containing `@lat,lon`. Returns `null` when the input is not a coordinate pair.
 */
export function parseCoordinates(input: string): LatLon | null {
  if (!input) return null;
  const url = input.match(/@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (url) {
    const p = { lat: Number(url[1]), lon: Number(url[2]) };
    return isValid(p) ? p : null;
  }

  const s = input
    .toUpperCase()
    .replace(/[′’‘`´]/g, "'")
    .replace(/[″”“]/g, '"')
    .replace(/''/g, '"')
    .replace(/º|˚/g, '°')
    .replace(/\bDEG\b/g, '°')
    .trim();

  if (!/^[\d\s.,;:+\-°'"NSEW/]+$/.test(s)) return null;

  const letters = [...s.matchAll(/[NSEW]/g)];
  if (letters.length === 2) {
    const [first, second] = letters as [RegExpMatchArray, RegExpMatchArray];
    const prefixStyle = s.indexOf(first[0]) === 0;
    const splitAt = prefixStyle ? (second.index ?? 0) : (first.index ?? 0) + 1;
    const partA = s.slice(0, splitAt);
    const partB = s.slice(splitAt);
    const la = first[0];
    const lb = second[0];
    const aIsLat = la === 'N' || la === 'S';
    const bIsLat = lb === 'N' || lb === 'S';
    if (aIsLat === bIsLat) return null;
    const a = withHemisphere(partA.replace(/^[\s,;]+|[\s,;]+$/g, ''), la);
    const b = withHemisphere(partB.replace(/^[\s,;]+|[\s,;]+$/g, ''), lb);
    if (a === null || b === null) return null;
    const p = aIsLat ? { lat: a, lon: b } : { lat: b, lon: a };
    return isValid(p) ? p : null;
  }
  if (letters.length !== 0) return null;

  const parts = s
    .split(/[,;/]/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (parts.length === 2) {
    const lat = parseDms(parts[0] ?? '');
    const lon = parseDms(parts[1] ?? '');
    if (lat === null || lon === null) return null;
    const p = { lat, lon };
    return isValid(p) ? p : null;
  }
  const nums = s.match(/[+-]?\d+(?:\.\d+)?/g);
  if (nums && nums.length === 2 && parts.length <= 1) {
    const p = { lat: Number(nums[0]), lon: Number(nums[1]) };
    return isValid(p) ? p : null;
  }
  return null;
}

/** Formats a coordinate pair in decimal degrees with hemisphere letters. */
export function formatCoordinates(p: LatLon, digits = 4): string {
  const lat = `${Math.abs(p.lat).toFixed(digits)}° ${p.lat >= 0 ? 'N' : 'S'}`;
  const lon = `${Math.abs(p.lon).toFixed(digits)}° ${p.lon >= 0 ? 'E' : 'W'}`;
  return `${lat}, ${lon}`;
}
