import type { Track } from '../live/store';
import { routeCache } from '../state/enrich';
import { airframeFor, type Airframe } from './airframes';
import { liveryFor, type Livery } from './liveries';

export interface Look {
  airframe: Airframe;
  livery: Livery;
}

const cache = new WeakMap<Track, { sig: string; look: Look | undefined }>();

/** The scale model and livery to draw for a track, or undefined for classes without a model. */
export function lookFor(t: Track, airlineIcao?: string): Look | undefined {
  const ac = t.ac;
  const airline = airlineIcao ?? routeCache.get(t.hex)?.airline?.icao;
  const sig = `${t.cls}|${ac.typeCode}|${ac.callsign}|${ac.operator}|${airline}|${ac.flags.military}`;
  const hit = cache.get(t);
  if (hit?.sig === sig) return hit.look;
  const airframe = airframeFor(ac.typeCode, t.cls);
  const look = airframe
    ? {
        airframe,
        livery: liveryFor({
          hex: t.hex,
          callsign: ac.callsign,
          operator: ac.operator,
          registration: ac.registration,
          military: ac.flags.military,
          cls: t.cls,
          airlineIcao: airline,
        }),
      }
    : undefined;
  cache.set(t, { sig, look });
  return look;
}
