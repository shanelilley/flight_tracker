import { SimpleMeshLayer } from '@deck.gl/mesh-layers';
import type { Airframe, Engine } from './airframes';
import type { Livery } from './liveries';
import type { MeshData } from './meshes';
import {
  emblem,
  paintSkin,
  poly,
  tailplaneOutline,
  wingEngineY,
  wingGeom,
  type Fin,
  type Pt,
} from './planeArt';

/**
 * Type-accurate 3D airliners: geometry is lofted from the same airframe specs as the 2D art and
 * wrapped in a per-livery texture atlas:
 *
 *   rows   0–512  planform (wing + tailplane, painted by the 2D artist)
 *   rows 512–640  fuselage unwrapped (u along the length, v around the circumference)
 *   rows 640–768  fin, side view at true scale
 *   rows 768–800  flat swatches (engines, intakes, winglets, …)
 *
 * Geometry is authored in the art's metres (x to the right wingtip, y aft from the nose, z up).
 */

const W = 512;
const H = 800;
const PLAN = 512;
const BODY0 = 512;
const BODY_H = 128;
const FIN_BASE = 762;
const FIN_X0 = 8;
const SWATCH_ROW = 768;
const SWATCH = 32;

type V3 = [number, number, number];
type UV = [number, number];

enum Swatch {
  Engine,
  Band,
  Intake,
  Exhaust,
  Prop,
  Winglet,
  Body,
  Lip,
  Wing,
  Tail,
  Tailplane,
}

const swatchUv = (s: Swatch): UV => [(s * SWATCH + SWATCH / 2) / W, (SWATCH_ROW + SWATCH / 2) / H];

const rad = (d: number): number => (d * Math.PI) / 180;
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

// --- Shared shape helpers ----------------------------------------------------------------------

interface Shape {
  L: number;
  r: number;
  /** Fuselage radius and centre height at station y. */
  radius: (y: number) => number;
  centre: (y: number) => number;
  /** 747 upper-deck bulge on top of the section. */
  hump: (y: number) => number;
  plan: { ppm: number; x: (x: number) => number; y: (y: number) => number };
  fin: Fin & { zb: number; s: number };
  wingZ: (x: number) => number;
}

const shapes = new WeakMap<Airframe, Shape>();

function shapeOf(a: Airframe): Shape {
  const hit = shapes.get(a);
  if (hit) return hit;
  const L = a.length;
  const r = a.width / 2;
  const n = a.nose;
  const tc = a.tailCone;
  const tr = a.width * 0.11;
  const radius = (y: number): number => {
    if (y < n) {
      const s = 1 - Math.max(0, y) / n;
      return r * Math.sqrt(Math.max(0, 1 - s * s * s));
    }
    if (y > L - tc) {
      const s = Math.min(1, (y - (L - tc)) / tc);
      return r - (r - tr) * s ** 1.6;
    }
    return r;
  };
  // The nose droops slightly and the tail cone sweeps up under a level top line.
  const centre = (y: number): number => {
    if (y < n) return -0.12 * r * (1 - y / n) ** 2;
    if (y > L - tc) return (r - radius(y)) * 0.92;
    return 0;
  };
  const hump = (y: number): number => {
    if (!a.hump) return 0;
    const rise = Math.min(1, Math.max(0, (y - n * 0.15) / (n * 0.85)));
    const fall = Math.min(1, Math.max(0, (a.hump * 1.12 - y) / (a.hump * 0.22)));
    return 0.42 * r * Math.sin((rise * Math.PI) / 2) * fall;
  };
  const ppm = (PLAN * 0.96) / Math.max(a.span, L);
  const f = a.fin;
  const t = Math.tan(rad(f.sweep));
  const s = Math.min((W - 2 * FIN_X0) / Math.max(f.root, f.height * t + f.tip), 116 / f.height);
  const y0 = Math.min(L - f.fromEnd, L - f.root * 0.97);
  const fin = {
    y0,
    h: f.height,
    cr: f.root,
    ct: f.tip,
    t,
    pts: [
      [0, 0],
      [f.height * t, f.height],
      [f.height * t + f.tip, f.height],
      [f.root, 0],
    ] as Pt[],
    zb: centre(y0 + f.root * 0.5) + radius(y0 + f.root * 0.5) * 0.9,
    s,
  };
  const high = !!a.wing.high;
  const z0 = high ? r * 0.93 : -r * 0.55;
  const dihedral = Math.tan(rad(high ? 1 : 5));
  const wingZ = (x: number): number => z0 + Math.max(0, Math.abs(x) - r) * dihedral;
  const out: Shape = {
    L,
    r,
    radius,
    centre,
    hump,
    plan: { ppm, x: (x) => (W / 2 + x * ppm) / W, y: (y) => (PLAN / 2 + (y - L / 2) * ppm) / H },
    fin,
    wingZ,
  };
  shapes.set(a, out);
  return out;
}

// --- Skin ---------------------------------------------------------------------------------------

function lum(hex: string): number {
  if (!hex.startsWith('#')) return 0.5;
  const v = parseInt(hex.replace('#', '').slice(0, 6).padEnd(6, '0'), 16);
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
const contrast = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

/** Colour for the fuselage titles: the tail or emblem colour if it reads against the body. */
function titleColour(lv: Livery): string {
  const candidates = [lv.tail, ...lv.art.flatMap(([, c1, c2]) => [c1, c2])].filter(
    (c): c is string => typeof c === 'string' && c.startsWith('#'),
  );
  for (const c of candidates) if (contrast(c, lv.body) >= 2.6) return c;
  return lum(lv.body) > 0.4 ? '#1b2433' : '#f4f6fa';
}

const skins = new Map<string, HTMLCanvasElement>();

/** θ around the fuselage (0 = belly, π/2 = right side, π = crown) → atlas row. */
const bodyRow = (theta: number): number => BODY0 + BODY_H * (1 - theta / (Math.PI * 2));

export function liverySkin(a: Airframe, lv: Livery): HTMLCanvasElement {
  const key = `${a.id}|${lv.id}`;
  const hit = skins.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  const sh = shapeOf(a);
  const L = a.length;

  // Planform.
  ctx.fillStyle = lv.wing;
  ctx.fillRect(0, 0, W, PLAN);
  ctx.save();
  ctx.translate(W / 2, PLAN / 2 - (L / 2) * sh.plan.ppm);
  ctx.scale(sh.plan.ppm, sh.plan.ppm);
  paintSkin(ctx, a, lv, sh.plan.ppm);
  ctx.restore();

  // Fuselage.
  const sx = W / L;
  const sy = BODY_H / (Math.PI * a.width);
  ctx.fillStyle = lv.body;
  ctx.fillRect(0, BODY0, W, BODY_H);
  // Light belly and subtle panel shading near the bottom so the body reads as a cylinder.
  const belly = ctx.createLinearGradient(0, BODY0, 0, BODY0 + BODY_H);
  belly.addColorStop(0, 'rgba(0,0,0,0.06)');
  belly.addColorStop(0.12, 'rgba(0,0,0,0)');
  belly.addColorStop(0.88, 'rgba(0,0,0,0)');
  belly.addColorStop(1, 'rgba(0,0,0,0.06)');
  ctx.fillStyle = belly;
  ctx.fillRect(0, BODY0, W, BODY_H);
  if (lv.nose) {
    ctx.fillStyle = lv.nose;
    ctx.fillRect(0, BODY0, a.nose * 1.2 * sx, BODY_H);
  }
  const big = L > 20;
  // Windscreen: a dark band wrapping the upper nose.
  if (big || a.nose > 1) {
    const n = a.nose;
    ctx.fillStyle = '#121a26';
    for (const side of [1, -1] as const) {
      const lo = side > 0 ? Math.PI / 2 + 0.28 : (3 * Math.PI) / 2 - 0.28;
      const hi = side > 0 ? Math.PI - 0.32 : Math.PI + 0.32;
      ctx.beginPath();
      ctx.moveTo(n * 0.5 * sx, bodyRow(hi));
      ctx.lineTo(n * 0.68 * sx, bodyRow(hi));
      ctx.lineTo(n * 0.82 * sx, bodyRow(lo));
      ctx.lineTo(n * 0.62 * sx, bodyRow(lo));
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(
      n * 0.5 * sx,
      bodyRow(Math.PI + 0.33),
      n * 0.18 * sx,
      bodyRow(Math.PI - 0.33) - bodyRow(Math.PI + 0.33),
    );
  }
  // Cabin windows and the airline titles above them.
  if (big) {
    ctx.fillStyle = 'rgba(16,24,36,0.78)';
    const pitch = 0.53;
    const wy = 0.25 * sx;
    const wz = 0.34 * sy;
    for (const th of [Math.PI / 2 + 0.16, (3 * Math.PI) / 2 - 0.16]) {
      const row = bodyRow(th) - wz / 2;
      for (let y = a.nose * 1.2; y < L - a.tailCone * 0.92; y += pitch) {
        ctx.fillRect(y * sx, row, Math.max(1, wy), Math.max(1, wz));
      }
    }
    const colour = titleColour(lv);
    const heightM = Math.min(1.3, a.width * 0.26);
    const fontPx = heightM * sy;
    const aspect = sx / sy;
    const cx = L * 0.3 * sx;
    const maxW = (L * 0.34 * sx) / aspect;
    for (const [th, flip] of [
      [Math.PI / 2 + 0.85, false],
      [(3 * Math.PI) / 2 - 0.85, true],
    ] as const) {
      ctx.save();
      ctx.translate(cx, bodyRow(th));
      if (flip) ctx.rotate(Math.PI);
      ctx.scale(-aspect, 1);
      ctx.font = `italic 800 ${fontPx.toFixed(1)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = colour;
      ctx.fillText(lv.name.toUpperCase(), 0, 0, maxW);
      ctx.restore();
    }
  }

  // Fin, true side view.
  const fin = sh.fin;
  ctx.fillStyle = lv.tail;
  ctx.fillRect(0, BODY0 + BODY_H, W, SWATCH_ROW - BODY0 - BODY_H);
  ctx.save();
  ctx.translate(FIN_X0, FIN_BASE);
  ctx.scale(fin.s, -fin.s);
  ctx.save();
  poly(ctx, fin.pts);
  ctx.clip();
  ctx.fillStyle = lv.tail;
  ctx.fillRect(-1, -1, fin.cr + fin.h * fin.t + 2, fin.h + 2);
  for (const e of lv.art) emblem(ctx, e, fin);
  const g = ctx.createLinearGradient(0, 0, 0, fin.h);
  g.addColorStop(0, 'rgba(0,0,0,0.12)');
  g.addColorStop(0.3, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(255,255,255,0.1)');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, fin.cr + fin.h * fin.t + 2, fin.h + 2);
  ctx.restore();
  ctx.restore();

  // Swatches.
  const swatches: Array<[Swatch, string]> = [
    [Swatch.Engine, lv.engine],
    [Swatch.Band, lv.engineBand ?? lv.engine],
    [Swatch.Intake, '#1c222b'],
    [Swatch.Exhaust, '#3a3f47'],
    [Swatch.Prop, 'rgba(30,36,46,0.32)'],
    [Swatch.Winglet, lv.winglet],
    [Swatch.Body, lv.body],
    [Swatch.Lip, '#dfe4ea'],
    [Swatch.Wing, lv.wing],
    [Swatch.Tail, lv.tail],
    [Swatch.Tailplane, lv.tailplane],
  ];
  ctx.clearRect(0, SWATCH_ROW, W, H - SWATCH_ROW);
  for (const [s, c] of swatches) {
    ctx.fillStyle = c;
    ctx.fillRect(s * SWATCH, SWATCH_ROW, SWATCH, SWATCH);
  }

  skins.set(key, cv);
  return cv;
}

// --- Geometry -----------------------------------------------------------------------------------

class Mesh {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];

  vert(p: V3, n: V3, t: UV): void {
    this.pos.push(...p);
    this.nrm.push(...n);
    this.uv.push(...t);
  }

  /** Flat triangle whose normal faces away from `inside`. */
  tri(a: V3, b: V3, c: V3, ta: UV, tb: UV, tc: UV, inside: V3): void {
    let n = cross(sub(b, a), sub(c, a));
    if (Math.hypot(...n) < 1e-9) return;
    n = norm(n);
    const mid: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    const d = sub(mid, inside);
    if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) n = [-n[0], -n[1], -n[2]];
    this.vert(a, n, ta);
    this.vert(b, n, tb);
    this.vert(c, n, tc);
  }

  /**
   * Thin lifting surface: an outline (in its own 2D plane) extruded either side by `thick(i)`.
   * `place` maps outline points to 3D, `off` gives the surface normal, `uv` the texture coordinate.
   */
  plate(
    outline: Pt[],
    place: (p: Pt) => V3,
    off: V3,
    thick: (p: Pt) => number,
    uv: (p: Pt) => UV,
    edgeUv?: UV,
  ): void {
    const c = outline.reduce<Pt>(
      (s, p) => [s[0] + p[0] / outline.length, s[1] + p[1] / outline.length],
      [0, 0],
    );
    const at = (p: Pt, side: 1 | -1): V3 => {
      const q = place(p);
      const h = (thick(p) / 2) * side;
      return [q[0] + off[0] * h, q[1] + off[1] * h, q[2] + off[2] * h];
    };
    const inside = place(c);
    for (const side of [1, -1] as const) {
      const n: V3 = [off[0] * side, off[1] * side, off[2] * side];
      const cc = at(c, side);
      for (let i = 0; i < outline.length; i++) {
        const p = outline[i]!;
        const q = outline[(i + 1) % outline.length]!;
        const a = at(p, side);
        const b = at(q, side);
        if (Math.hypot(...cross(sub(a, cc), sub(b, cc))) < 1e-9) continue;
        this.vert(cc, n, uv(c));
        this.vert(a, n, uv(p));
        this.vert(b, n, uv(q));
      }
    }
    for (let i = 0; i < outline.length; i++) {
      const p = outline[i]!;
      const q = outline[(i + 1) % outline.length]!;
      const e1 = edgeUv ?? uv(p);
      const e2 = edgeUv ?? uv(q);
      this.tri(at(p, 1), at(q, 1), at(q, -1), e1, e2, e2, inside);
      this.tri(at(p, 1), at(q, -1), at(p, -1), e1, e2, e1, inside);
    }
  }

  /** Smooth lofted tube along y; each segment painted with one swatch. */
  tube(stations: Array<[number, number, Swatch]>, cx: number, cz: number, sides = 12): void {
    for (let s = 0; s < stations.length - 1; s++) {
      const [y0, r0, sw] = stations[s]!;
      const [y1, r1] = stations[s + 1]!;
      const t = swatchUv(sw);
      const slope = (r0 - r1) / Math.max(1e-6, y1 - y0);
      for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2;
        const a1 = ((i + 1) / sides) * Math.PI * 2;
        const p = (y: number, r: number, a: number): V3 => [cx + Math.sin(a) * r, y, cz - Math.cos(a) * r];
        const nn = (a: number): V3 => norm([Math.sin(a), slope, -Math.cos(a)]);
        this.vert(p(y0, r0, a0), nn(a0), t);
        this.vert(p(y1, r1, a0), nn(a0), t);
        this.vert(p(y1, r1, a1), nn(a1), t);
        this.vert(p(y0, r0, a0), nn(a0), t);
        this.vert(p(y1, r1, a1), nn(a1), t);
        this.vert(p(y0, r0, a1), nn(a1), t);
      }
    }
  }

  /** Flat disc facing along y (intake faces, propeller blur). */
  disc(cx: number, y: number, cz: number, r: number, sw: Swatch, facing: 1 | -1, sides = 16): void {
    const t = swatchUv(sw);
    const n: V3 = [0, facing, 0];
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      this.vert([cx, y, cz], n, t);
      this.vert([cx + Math.sin(a0) * r, y, cz - Math.cos(a0) * r], n, t);
      this.vert([cx + Math.sin(a1) * r, y, cz - Math.cos(a1) * r], n, t);
    }
  }
}

function fuselage(m: Mesh, a: Airframe, sh: Shape): void {
  const L = a.length;
  const sides = 20;
  const ys: number[] = [];
  for (let k = 0; k <= 12; k++) ys.push(a.nose * (k / 12) ** 1.8);
  const mid0 = a.nose;
  const mid1 = L - a.tailCone;
  const midSteps = a.hump ? 14 : 6;
  for (let k = 1; k <= midSteps; k++) ys.push(mid0 + ((mid1 - mid0) * k) / midSteps);
  for (let k = 1; k <= 10; k++) ys.push(mid1 + (a.tailCone * k) / 10);
  const P = (y: number, th: number): V3 => {
    const r = sh.radius(y);
    const up = -Math.cos(th);
    return [Math.sin(th) * r, y, sh.centre(y) + up * r + sh.hump(y) * Math.max(0, up) ** 1.5];
  };
  const N = (y: number, th: number): V3 => {
    const e = 0.02;
    const dy = sub(P(Math.min(L, y + e), th), P(Math.max(0, y - e), th));
    const dt = sub(P(y, th + e), P(y, th - e));
    const n = norm(cross(dy, dt));
    // Degenerate at the nose tip: point straight ahead.
    return Number.isFinite(n[0]) && Math.hypot(...n) > 0.5 ? n : [0, -1, 0];
  };
  const T = (y: number, th: number): UV => [y / L, bodyRow(th) / H];
  for (let s = 0; s < ys.length - 1; s++) {
    const y0 = ys[s]!;
    const y1 = ys[s + 1]!;
    for (let i = 0; i < sides; i++) {
      const t0 = (i / sides) * Math.PI * 2;
      const t1 = ((i + 1) / sides) * Math.PI * 2;
      const quad: Array<[number, number]> = [
        [y0, t0],
        [y1, t0],
        [y1, t1],
        [y0, t0],
        [y1, t1],
        [y0, t1],
      ];
      for (const [y, th] of quad) m.vert(P(y, th), N(y, th), T(y, th));
    }
  }
  // Tail cone end cap.
  const yEnd = ys[ys.length - 1]!;
  const tail = swatchUv(Swatch.Body);
  for (let i = 0; i < sides; i++) {
    const t0 = (i / sides) * Math.PI * 2;
    const t1 = ((i + 1) / sides) * Math.PI * 2;
    m.vert([0, yEnd, sh.centre(yEnd)], [0, 1, 0], tail);
    m.vert(P(yEnd, t0), [0, 1, 0], tail);
    m.vert(P(yEnd, t1), [0, 1, 0], tail);
  }
}

function wings(m: Mesh, a: Airframe, sh: Shape): void {
  const w = wingGeom(a);
  const half = w.outline;
  const rootT = a.wing.root * 0.11;
  const tipT = a.wing.tip * 0.1;
  const thick = ([x]: Pt): number => rootT + (tipT - rootT) * Math.min(1, Math.abs(x) / w.half);
  const uv = ([x, y]: Pt): UV => [sh.plan.x(x), sh.plan.y(y)];
  for (const side of [1, -1] as const) {
    const pts = half.map(([x, y]) => [x * side, y] as Pt);
    m.plate(pts, ([x, y]) => [x, y, sh.wingZ(x)], [0, 0, 1], thick, uv, swatchUv(Swatch.Wing));
  }

  // Tip devices.
  const d = a.wing.device;
  if (d === 'none' || d === 'raked') return;
  const le = w.le(w.half);
  const tip = a.wing.tip;
  const zt = sh.wingZ(w.half);
  const h = d === 'fence' ? tip * 0.5 : Math.max(0.6, a.span * (d === 'blended' ? 0.065 : 0.055));
  const back = h * Math.tan(rad(a.wing.sweep + 12));
  const cant = d === 'blended' || d === 'sharklet' ? 0.3 : 0.15;
  const sw = swatchUv(Swatch.Winglet);
  const fins: Array<{ up: number; pts: Pt[] }> =
    d === 'fence'
      ? [
          {
            up: 1,
            pts: [
              [-tip * 0.3, 0],
              [tip * 0.25, h],
              [tip * 0.7, h],
              [tip * 1.2, 0],
            ],
          },
          {
            up: -1,
            pts: [
              [-tip * 0.3, 0],
              [tip * 0.25, h],
              [tip * 0.7, h],
              [tip * 1.2, 0],
            ],
          },
        ]
      : [
          {
            up: 1,
            pts: [
              [0, 0],
              [back, h],
              [back + tip * 0.4, h],
              [tip, 0],
            ],
          },
          ...(d === 'split'
            ? [
                {
                  up: -1,
                  pts: [
                    [tip * 0.1, 0],
                    [back * 0.5 + tip * 0.2, h * 0.45],
                    [back * 0.5 + tip * 0.5, h * 0.45],
                    [tip * 0.8, 0],
                  ] as Pt[],
                },
              ]
            : []),
        ];
  for (const side of [1, -1] as const) {
    for (const f of fins) {
      // Outline: u aft along the tip chord, v up the winglet; canted outboard.
      const place = ([u, v]: Pt): V3 => [side * (w.half + v * cant), le + u, zt + f.up * v];
      m.plate(
        f.pts,
        place,
        norm([f.up, 0, -side * cant]),
        () => Math.max(0.08, tip * 0.06),
        () => sw,
        sw,
      );
    }
  }
}

function tail(m: Mesh, a: Airframe, sh: Shape): void {
  const fin = sh.fin;
  const L = a.length;
  // Fin, a vertical plate whose sides map onto the fin block of the atlas.
  const finUv = ([u, v]: Pt): UV => [(FIN_X0 + u * fin.s) / W, (FIN_BASE - v * fin.s) / H];
  // Root sunk into the fuselage, but only a few texels so it stays inside the fin block.
  const sink = -Math.min(sh.r * 0.25, 5 / fin.s);
  const pts: Pt[] = [[-fin.cr * 0.02, sink], ...fin.pts.slice(1, 3), [fin.cr, sink]];
  m.plate(
    pts,
    ([u, v]) => [0, fin.y0 + u, fin.zb + v],
    [1, 0, 0],
    ([, v]) => Math.max(0.06, (fin.cr - (fin.cr - fin.ct) * Math.max(0, v / fin.h)) * 0.1),
    finUv,
    swatchUv(Swatch.Tail),
  );

  // Tailplane.
  const half = tailplaneOutline(a);
  const tp = a.tailplane;
  const le0 = L - tp.fromEnd;
  const tTail = !!tp.tTail;
  const dy = tTail ? fin.y0 + fin.h * fin.t - le0 : 0;
  const zRoot = tTail ? fin.zb + fin.h : sh.centre(le0 + tp.root / 2) + sh.radius(le0 + tp.root / 2) * 0.15;
  const dihedral = Math.tan(rad(tTail ? 1 : 6));
  const rootT = tp.root * 0.09;
  const uv = ([x, y]: Pt): UV => [sh.plan.x(x), sh.plan.y(y)];
  for (const side of [1, -1] as const) {
    const pts = half.map(([x, y]) => [x * side, y] as Pt);
    m.plate(
      pts,
      ([x, y]) => [x, y + dy, zRoot + Math.abs(x) * dihedral],
      [0, 0, 1],
      () => rootT,
      uv,
      swatchUv(Swatch.Tailplane),
    );
  }
}

function engines(m: Mesh, a: Airframe, sh: Shape): void {
  const high = !!a.wing.high;
  const body = swatchUv(Swatch.Body);
  for (const e of a.engines) {
    if (e.x <= 0) continue;
    for (const side of [1, -1] as const) nacelle(m, a, sh, e, side, high, body);
  }
  const noseProp = a.engines.find((e) => e.x === 0 && e.prop);
  if (noseProp) {
    const z = sh.centre(0.4);
    const sr = Math.min(sh.r * 0.35, 0.25);
    m.tube(
      [
        [-0.45, 0.02, Swatch.Engine],
        [-0.25, sr * 0.7, Swatch.Engine],
        [0.15, sr, Swatch.Engine],
      ],
      0,
      z,
    );
    m.disc(0, -0.25, z, noseProp.prop! / 2, Swatch.Prop, -1, 24);
  }
}

function nacelle(m: Mesh, a: Airframe, sh: Shape, e: Engine, side: 1 | -1, high: boolean, bodyUv: UV): void {
  if (e.len <= 0) return;
  const x = e.x * side;
  const y0 = wingEngineY(a, e);
  const r = e.dia / 2;
  const rear = e.fromEnd !== undefined;
  const wz = sh.wingZ(x);
  const cz = rear ? sh.centre(y0 + e.len / 2) + sh.r * 0.35 : high ? wz - r * 0.35 : wz - r * 1.05;
  const prop = !!e.prop;
  const band = prop ? Swatch.Engine : Swatch.Band;
  m.tube(
    prop
      ? [
          [y0 - 0.1, r * 0.35, Swatch.Engine],
          [y0 + e.len * 0.12, r * 0.85, Swatch.Engine],
          [y0 + e.len * 0.6, r, Swatch.Engine],
          [y0 + e.len, r * 0.45, Swatch.Engine],
          [y0 + e.len * 1.08, 0.02, Swatch.Engine],
        ]
      : [
          [y0, r * 0.9, Swatch.Lip],
          [y0 + e.len * 0.05, r, band],
          [y0 + e.len * 0.4, r, Swatch.Engine],
          [y0 + e.len * 0.62, r * 0.96, Swatch.Engine],
          [y0 + e.len, r * 0.66, Swatch.Exhaust],
          [y0 + e.len + r * 0.55, r * 0.12, Swatch.Exhaust],
        ],
    x,
    cz,
    16,
  );
  if (!prop) m.disc(x, y0 + e.len * 0.03, cz, r * 0.88, Swatch.Intake, -1);
  else m.disc(x, y0 - 0.15, cz, e.prop! / 2, Swatch.Prop, -1, 28);

  // Pylon: to the wing for underwing engines, to the fuselage for rear engines.
  const thick = (): number => Math.max(0.12, r * 0.22);
  if (rear) {
    const ya = y0 + e.len * 0.25;
    const yb = y0 + e.len * 0.7;
    const inner = sh.radius((ya + yb) / 2) * 0.8;
    m.plate(
      [
        [inner, ya],
        [Math.abs(x), ya + e.len * 0.05],
        [Math.abs(x), yb],
        [inner, yb + e.len * 0.05],
      ].map(([px, py]) => [px! * side, py!] as Pt),
      ([px, py]) => [px, py, cz],
      [0, 0, 1],
      thick,
      () => bodyUv,
      bodyUv,
    );
  } else if (!high) {
    const le = wingGeom(a).le(Math.abs(x));
    m.plate(
      [
        [y0 + e.len * 0.25, cz + r * 0.6],
        [le - 0.2, wz],
        [Math.min(le + a.wing.root * 0.5, y0 + e.len * 1.1), wz],
        [y0 + e.len * 0.8, cz + r * 0.6],
      ],
      ([py, pz]) => [x, py, pz],
      [1, 0, 0],
      thick,
      () => bodyUv,
      bodyUv,
    );
  }
}

const models = new WeakMap<Airframe, MeshData>();

/** UV-mapped mesh, nose along +x and length normalised to 1 (scale by the airframe's length). */
export function liveryModel(a: Airframe): MeshData {
  const hit = models.get(a);
  if (hit) return hit;
  const sh = shapeOf(a);
  const m = new Mesh();
  fuselage(m, a, sh);
  wings(m, a, sh);
  tail(m, a, sh);
  engines(m, a, sh);
  const L = a.length;
  const n = m.pos.length / 3;
  const pos = new Float32Array(n * 3);
  const nrm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = m.pos[i * 3]!;
    const y = m.pos[i * 3 + 1]!;
    const z = m.pos[i * 3 + 2]!;
    pos[i * 3] = (L / 2 - y) / L;
    pos[i * 3 + 1] = -x / L;
    pos[i * 3 + 2] = z / L;
    nrm[i * 3] = -m.nrm[i * 3 + 1]!;
    nrm[i * 3 + 1] = -m.nrm[i * 3]!;
    nrm[i * 3 + 2] = m.nrm[i * 3 + 2]!;
  }
  const out: MeshData = {
    attributes: {
      positions: { value: pos, size: 3 },
      normals: { value: nrm, size: 3 },
      texCoords: { value: new Float32Array(m.uv), size: 2 },
    },
  };
  models.set(a, out);
  return out;
}

/** Textured mesh layer that still honours per-instance alpha (used to fade stale aircraft). */
export class LiveryMeshLayer<D> extends SimpleMeshLayer<D> {
  static override layerName = 'LiveryMeshLayer';

  override getShaders() {
    const shaders = super.getShaders();
    return {
      ...shaders,
      inject: { ...shaders.inject, 'fs:#main-end': 'fragColor.a *= vColor.a;' },
    };
  }
}
