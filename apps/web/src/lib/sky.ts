import {
  bearingDeg,
  closestApproach,
  distanceM,
  elevationAngleDeg,
  ftToM,
  slantRangeM,
  type Aircraft,
  type ClosestApproach,
  type LatLon,
} from '@flight-tracker/shared';
import type { Pose } from '../live/motion';

export interface SkyGeometry {
  distM: number;
  bearingDeg: number;
  /** Angle above the horizon as seen by the observer (degrees). */
  elevationDeg: number;
  slantM: number;
  approach: ClosestApproach;
}

/** Where to look: bearing, elevation and range of an aircraft from the observer. */
export function skyGeometry(observer: LatLon, observerElevM: number, pose: Pose, ac: Aircraft): SkyGeometry {
  const distM = distanceM(observer, pose);
  const altFt = ac.onGround ? 0 : (ac.altGeomFt ?? pose.altFt ?? 0);
  const altM = ftToM(altFt);
  return {
    distM,
    bearingDeg: bearingDeg(observer, pose),
    elevationDeg: elevationAngleDeg(distM, altM, observerElevM),
    slantM: slantRangeM(distM, altM, observerElevM),
    approach: closestApproach(observer, {
      lat: pose.lat,
      lon: pose.lon,
      gsKt: ac.onGround ? 0 : (ac.gsKt ?? 0),
      trackDeg: pose.trackDeg,
    }),
  };
}

/** Plain-language hint for spotting at a given elevation angle. */
export function lookHint(elevationDeg: number): string {
  if (elevationDeg >= 75) return 'Directly overhead';
  if (elevationDeg >= 50) return 'High overhead';
  if (elevationDeg >= 25) return 'Mid-sky';
  if (elevationDeg >= 10) return 'Low in the sky';
  if (elevationDeg >= 0) return 'Near the horizon';
  return 'Below the horizon';
}
