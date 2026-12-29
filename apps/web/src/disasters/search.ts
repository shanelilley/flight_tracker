import type { Disaster } from './types';
import { DISASTERS } from './curated';

export type { Disaster };
export { DISASTERS };

/**
 * Resolves a search-box entry to a disaster. Accepts, in priority order:
 * - the canonical flight number ("JT610", "Lion Air JT610", "ps752")
 * - an alias ("ethiopian 302", "boeing 787 ahmedabad")
 * - the event date ("2020-01-08", "8 january 2020")
 *
 * Returns undefined for ordinary location searches; the caller falls through to geocoding.
 */
export function matchDisaster(text: string): Disaster | undefined {
  const q = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return undefined;
  const compact = q.replace(/\s+/g, '');
  return DISASTERS.find(
    (d) =>
      normalise(d.flight) === q ||
      normalise(`lion air ${d.flight}`) === q ||
      // "J2-8243" normalises to "j2 8243"; also accept the compact form "j28243".
      normalise(d.flight).replace(/\s+/g, '') === compact ||
      d.flight.toLowerCase().replace(/[^a-z0-9]/g, '') === compact ||
      d.aliases.some((a) => a.toLowerCase().replace(/\s+/g, ' ') === q || normalise(a) === q),
  );
}

/** Strips operator words and separators so "Lion Air JT610", "lion-air jt610" and "jt610" all match. */
function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(?:malaysia airlines|lion air|ethiopian airlines|china eastern|pakistan international|air india|ukraine international|flydubai)\s+/, '');
}