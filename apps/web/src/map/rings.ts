import type { UnitSystem } from '@flight-tracker/shared';

const NICE = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200];
const KM_PER_NM = 1.852;

export interface RangeRing {
  nm: number;
  label: string;
  outer: boolean;
}

/** Evenly spaced range rings (about four) in round numbers of the display unit, plus the outer edge. */
export function rangeRings(radiusNm: number, units: UnitSystem): RangeRing[] {
  const toUnit = units === 'metric' ? KM_PER_NM : 1;
  const unit = units === 'metric' ? 'km' : 'nm';
  const radius = radiusNm * toUnit;
  let step = NICE[0]!;
  let best = Infinity;
  for (const s of NICE) {
    const score = Math.abs(radius / s - 4);
    if (score < best - 1e-9) {
      best = score;
      step = s;
    }
  }
  const rings: RangeRing[] = [];
  for (let d = step; d < radius - step * 0.35; d += step) {
    rings.push({ nm: d / toUnit, label: `${+d.toFixed(1)} ${unit}`, outer: false });
  }
  rings.push({ nm: radiusNm, label: `${+radius.toFixed(units === 'metric' ? 0 : 1)} ${unit}`, outer: true });
  return rings;
}
