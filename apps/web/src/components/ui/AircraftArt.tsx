import clsx from 'clsx';
import { useMemo } from 'react';
import type { Track } from '../../live/store';
import { useSetting } from '../../state/settings';
import { lookFor } from '../../map/look';
import { artUrl } from '../../map/planeArt';
import { Glyph } from '.';

/** Bitmap sizes the art is rendered at, so a handful of cached images serve every slot. */
const BUCKETS = [64, 128, 256];

/**
 * The aircraft as drawn on the map: a scale model of its type in its airline's livery, glowing in
 * `color`. Falls back to the class silhouette for helicopters and other unmodelled classes, or when
 * the altitude-colour style is selected.
 */
export function AircraftArt({
  track,
  airlineIcao,
  color,
  rotate = 0,
  size = 22,
  rotor,
  className,
}: {
  track: Track;
  airlineIcao?: string;
  color: string;
  rotate?: number;
  size?: number;
  rotor?: boolean;
  className?: string;
}) {
  const style = useSetting('aircraftStyle');
  const look = style === 'livery' ? lookFor(track, airlineIcao) : undefined;
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  // The model fills ~80% of its canvas; draw it a little larger than the glyph so it reads.
  const box = Math.round(size * 1.3);
  const px = BUCKETS.find((b) => b >= box * dpr) ?? BUCKETS[BUCKETS.length - 1]!;
  const url = useMemo(() => (look ? artUrl(look.airframe, look.livery, px) : undefined), [look, px]);
  if (!look || !url) {
    return (
      <Glyph cls={track.cls} color={color} rotate={rotate} size={size} rotor={rotor} className={className} />
    );
  }
  return (
    <img
      src={url}
      alt=""
      aria-hidden
      draggable={false}
      width={box}
      height={box}
      data-livery={look.livery.id}
      className={clsx('pointer-events-none shrink-0 select-none', className)}
      style={{
        margin: (size - box) / 2,
        transform: `rotate(${rotate}deg)`,
        filter: `drop-shadow(0 0 ${Math.max(2, size / 9)}px ${color})`,
      }}
    />
  );
}
