import type { ResolvedTheme } from '../lib/theme';

export type RGB = [number, number, number];
export type RGBA = [number, number, number, number];

const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

type Stops = Array<[number, RGB]>;

const ALT_STOPS: Record<ResolvedTheme, Stops> = {
  dark: [
    [0, hex('#ffb547')],
    [2000, hex('#ff8a3d')],
    [6000, hex('#ffe066')],
    [10000, hex('#7cf29a')],
    [20000, hex('#38e1ff')],
    [30000, hex('#6b8cff')],
    [38000, hex('#b07cff')],
    [45000, hex('#ff6bd6')],
  ],
  light: [
    [0, hex('#e8590c')],
    [2000, hex('#f08c00')],
    [6000, hex('#c99a00')],
    [10000, hex('#2b9348')],
    [20000, hex('#0b84d6')],
    [30000, hex('#3b5bdb')],
    [38000, hex('#7048e8')],
    [45000, hex('#c2255c')],
  ],
};

const GROUND: Record<ResolvedTheme, RGB> = { dark: hex('#8fa0bd'), light: hex('#6b7a90') };
const UNKNOWN: Record<ResolvedTheme, RGB> = { dark: hex('#c9d6ea'), light: hex('#4f5f77') };

export function altitudeColor(theme: ResolvedTheme, altFt: number | null | undefined, onGround = false): RGB {
  if (onGround) return GROUND[theme];
  if (altFt === null || altFt === undefined) return UNKNOWN[theme];
  const stops = ALT_STOPS[theme];
  if (altFt <= stops[0]![0]) return stops[0]![1];
  for (let i = 1; i < stops.length; i++) {
    const [a1, c1] = stops[i]!;
    if (altFt <= a1) {
      const [a0, c0] = stops[i - 1]!;
      const f = (altFt - a0) / (a1 - a0);
      return [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f];
    }
  }
  return stops[stops.length - 1]![1];
}

/** CSS gradient used for the altitude legend. */
export function altitudeGradientCss(theme: ResolvedTheme): string {
  const stops = ALT_STOPS[theme];
  const max = stops[stops.length - 1]![0];
  return `linear-gradient(90deg, ${stops.map(([a, c]) => `rgb(${c.join(' ')}) ${((a / max) * 100).toFixed(1)}%`).join(', ')})`;
}

export const rgbCss = (c: RGB, a = 1): string => `rgb(${c.map((v) => Math.round(v)).join(' ')} / ${a})`;

export interface ScenePalette {
  accent: RGB;
  accent2: RGB;
  danger: RGB;
  ok: RGB;
  ring: RGBA;
  ringStrong: RGBA;
  ringLabel: RGBA;
  coverage: RGBA;
  sweep: RGB;
  observer: RGB;
  labelBg: RGBA;
  labelBorder: RGBA;
  labelText: RGBA;
  labelSub: RGBA;
  haloAlpha: number;
  halo: RGB | null;
  shadow: RGBA;
  stalk: RGBA;
  airport: RGBA;
  airportLabel: RGBA;
  route: RGBA;
  routeAhead: RGBA;
}

export const SCENE_PALETTES: Record<ResolvedTheme, ScenePalette> = {
  dark: {
    accent: hex('#38e1ff'),
    accent2: hex('#a78bfa'),
    danger: hex('#ff4d6d'),
    ok: hex('#34d399'),
    ring: [120, 200, 255, 70],
    ringStrong: [56, 225, 255, 150],
    ringLabel: [150, 210, 255, 200],
    coverage: [56, 225, 255, 10],
    sweep: hex('#38e1ff'),
    observer: hex('#38e1ff'),
    labelBg: [6, 14, 30, 200],
    labelBorder: [120, 200, 255, 60],
    labelText: [231, 240, 255, 255],
    labelSub: [143, 160, 189, 255],
    haloAlpha: 0.55,
    halo: null,
    shadow: [0, 0, 0, 90],
    stalk: [160, 210, 255, 70],
    airport: [190, 205, 230, 220],
    airportLabel: [175, 195, 225, 230],
    route: [167, 139, 250, 150],
    routeAhead: [56, 225, 255, 230],
  },
  light: {
    accent: hex('#0a6cff'),
    accent2: hex('#7c3aed'),
    danger: hex('#e11d48'),
    ok: hex('#0f9d58'),
    ring: [10, 60, 140, 60],
    ringStrong: [10, 108, 255, 150],
    ringLabel: [20, 60, 120, 210],
    coverage: [10, 108, 255, 8],
    sweep: hex('#0a6cff'),
    observer: hex('#0a6cff'),
    labelBg: [255, 255, 255, 225],
    labelBorder: [15, 35, 70, 40],
    labelText: [11, 22, 38, 255],
    labelSub: [79, 95, 119, 255],
    haloAlpha: 0.5,
    halo: hex('#0b1626'),
    shadow: [20, 30, 50, 60],
    stalk: [20, 50, 100, 60],
    airport: [70, 85, 110, 230],
    airportLabel: [55, 70, 95, 240],
    route: [124, 58, 237, 140],
    routeAhead: [10, 108, 255, 220],
  },
};
