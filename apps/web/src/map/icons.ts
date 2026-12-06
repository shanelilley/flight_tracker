import type { AircraftClass } from '@flight-tracker/shared';

/**
 * Top-down silhouettes in a 64×64 box, nose pointing up (north). Shared by the WebGL icon atlas
 * and the React UI so every view uses the same artwork.
 */
export const SILHOUETTES: Record<AircraftClass | 'rotor' | 'airport', string> = {
  widebody:
    'M32 2C35 2 36.5 5 36.5 9L36.5 22L61 35L61 39.5L36.5 33L36.5 50L44 56L44 59L32 57L20 59L20 56L27.5 50L27.5 33L3 39.5L3 35L27.5 22L27.5 9C27.5 5 29 2 32 2Z M14.5 25h4.5v8h-4.5Z M45 25h4.5v8h-4.5Z',
  narrowbody:
    'M32 4C34 4 35 7 35 10L35 24L58 36L58 40L35 34L35 50L42 55L42 58L32 56L22 58L22 55L29 50L29 34L6 40L6 36L29 24L29 10C29 7 30 4 32 4Z M17.5 29h4v6.5h-4Z M42.5 29h4v6.5h-4Z',
  regional:
    'M32 6C33.8 6 34.6 9 34.6 12L34.6 26L54 36.5L54 40L34.6 34.5L34.6 49L41 54L41 57L32 55.5L23 57L23 54L29.4 49L29.4 34.5L10 40L10 36.5L29.4 26L29.4 12C29.4 9 30.2 6 32 6Z M24.6 39h4v8.5h-4Z M35.4 39h4v8.5h-4Z',
  turboprop:
    'M32 5C34 5 34.8 8 34.8 11L34.8 22L60 23.5L60 28.5L34.8 29.5L34.8 48L42 51L42 55L32 54L22 55L22 51L29.2 48L29.2 29.5L4 28.5L4 23.5L29.2 22L29.2 11C29.2 8 30 5 32 5Z M17 15.5h4v11h-4Z M43 15.5h4v11h-4Z M13.5 14.4h11v1.6h-11Z M39.5 14.4h11v1.6h-11Z',
  bizjet:
    'M32 6C33.6 6 34.4 9 34.4 13L34.4 27L52 38L52 41L34.4 36L34.4 50L40 55L40 58L32 56.5L24 58L24 55L29.6 50L29.6 36L12 41L12 38L29.6 27L29.6 13C29.6 9 30.4 6 32 6Z M25.8 39.5h3.4v7.5h-3.4Z M34.8 39.5h3.4v7.5h-3.4Z',
  light:
    'M32 10C33.5 10 34.2 12 34.2 15L34.2 22L58 22L58 27L34.2 27L34.2 46L41 47.5L41 51L32 51L23 51L23 47.5L29.8 46L29.8 27L6 27L6 22L29.8 22L29.8 15C29.8 12 30.5 10 32 10Z M26 8.4h12v1.8h-12Z',
  helicopter:
    'M32 12C37 12 39 16 39 22C39 29 36 33 33.4 34L33.4 52L38.5 52L38.5 55L33.4 55L33.4 58L30.6 58L30.6 34C28 33 25 29 25 22C25 16 27 12 32 12Z',
  glider:
    'M32 12C33.2 12 33.8 14 33.8 17L33.8 24L62 26L62 28.5L33.8 29.5L33.2 52L39 53L39 55.5L25 55.5L25 53L30.8 52L30.2 29.5L2 28.5L2 26L30.2 24L30.2 17C30.2 14 30.8 12 32 12Z',
  fighter:
    'M32 3L34.5 14L35 24L54 44L54 48L36 46L37 53L42 58L42 60L32 58.5L22 60L22 58L27 53L28 46L10 48L10 44L29 24L29.5 14Z',
  balloon: 'M32 10A20 20 0 1 1 31.99 10Z',
  drone:
    'M26 26h12v12h-12Z M14 16L16 14L50 48L48 50Z M48 14L50 16L16 50L14 48Z M7 15a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z M41 15a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z M7 49a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z M41 49a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z',
  ground: 'M25 14h14a4 4 0 0 1 4 4v28a4 4 0 0 1 -4 4h-14a4 4 0 0 1 -4 -4v-28a4 4 0 0 1 4 -4Z',
  unknown: 'M32 6L50 54L32 44L14 54Z',
  rotor: 'M30.8 1h2.4v62h-2.4Z M1 30.8h62v2.4h-62Z',
  airport:
    'M32 6a26 26 0 1 0 0.01 0Z M32 13a19 19 0 1 1 -0.01 0Z M29.5 14h5v36h-5Z M15.2 31.2l2.5 -4.3l31 17.9l-2.5 4.3Z',
};

export const CELL = 128;
const INNER = 96;
const PAD = (CELL - INNER) / 2;

export type IconName = keyof typeof SILHOUETTES | `${keyof typeof SILHOUETTES}-halo`;

export interface IconMapping {
  x: number;
  y: number;
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  mask: boolean;
}

export interface IconAtlas {
  url: string;
  mapping: Record<string, IconMapping>;
}

let cached: IconAtlas | undefined;

/** Rasterises every silhouette (and a blurred glow variant) into one mask atlas for deck.gl. */
export function buildIconAtlas(): IconAtlas {
  if (cached) return cached;
  const names = Object.keys(SILHOUETTES) as Array<keyof typeof SILHOUETTES>;
  const cols = 8;
  const cells = names.length * 2;
  const rows = Math.ceil(cells / cols);
  const canvas = document.createElement('canvas');
  canvas.width = cols * CELL;
  canvas.height = rows * CELL;
  const ctx = canvas.getContext('2d')!;
  const mapping: Record<string, IconMapping> = {};
  let i = 0;
  const place = (name: string, draw: (x: number, y: number) => void) => {
    const x = (i % cols) * CELL;
    const y = Math.floor(i / cols) * CELL;
    i++;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, CELL, CELL);
    ctx.clip();
    draw(x, y);
    ctx.restore();
    mapping[name] = { x, y, width: CELL, height: CELL, anchorX: CELL / 2, anchorY: CELL / 2, mask: true };
  };
  const scale = INNER / 64;
  for (const name of names) {
    const path = new Path2D(SILHOUETTES[name]);
    place(name, (x, y) => {
      ctx.translate(x + PAD, y + PAD);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#fff';
      if (name === 'rotor') {
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        ctx.arc(32, 32, 31, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.95;
      }
      ctx.fill(path, name === 'airport' ? 'evenodd' : 'nonzero');
    });
    place(`${name}-halo`, (x, y) => {
      // Draw off-cell and project only the blurred shadow back into the cell for a soft glow.
      const off = CELL * 4;
      ctx.shadowColor = '#fff';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = off;
      ctx.translate(x + PAD - off, y + PAD);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#fff';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#fff';
      ctx.lineJoin = 'round';
      for (let k = 0; k < 2; k++) {
        ctx.fill(path);
        ctx.stroke(path);
      }
    });
  }
  cached = { url: canvas.toDataURL('image/png'), mapping };
  return cached;
}

/** Atlas icon for an aircraft class. Helicopters draw the body; the rotor is a separate layer. */
export const iconFor = (cls: AircraftClass): keyof typeof SILHOUETTES => cls;
