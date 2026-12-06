import { altitude, flightLevel } from '@flight-tracker/shared';
import { useTheme } from '../lib/theme';
import { altitudeGradientCss } from '../map/palette';
import { useSetting } from '../state/settings';

const MAX_FT = 45_000;
const TICKS = [0, 10_000, 20_000, 30_000, 40_000];

/** Altitude colour scale, matching the aircraft colours on the map. */
export function Legend() {
  const theme = useTheme((s) => s.theme);
  const units = useSetting('units');
  const label = (ft: number): string => {
    if (ft === 0) return 'GND';
    if (units === 'aviation') return flightLevel(ft);
    const q = altitude(ft, units);
    return `${Math.round(q.value / 1000)}k`;
  };
  return (
    <div className="glass hidden rounded-2xl px-3.5 pt-2 pb-1.5 sm:block">
      <div className="mb-1.5 flex items-center justify-between gap-6 text-[10px] font-bold tracking-[0.1em] text-faint uppercase">
        <span>Altitude</span>
        <span className="normal-case">{units === 'metric' ? 'metres' : 'flight level'}</span>
      </div>
      <div
        className="h-2 w-[220px] rounded-full shadow-[0_0_12px_-2px_rgb(0_0_0/0.4)]"
        style={{ background: altitudeGradientCss(theme) }}
      />
      <div className="tabular relative mt-1 h-3.5 w-[220px] text-[9.5px] font-semibold text-muted">
        {TICKS.map((ft) => (
          <span
            key={ft}
            className="absolute -translate-x-1/2 first:translate-x-0"
            style={{ left: `${(ft / MAX_FT) * 100}%` }}
          >
            {label(ft)}
          </span>
        ))}
      </div>
    </div>
  );
}
