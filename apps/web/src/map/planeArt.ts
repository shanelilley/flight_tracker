import { wingLeadingEdge, type Airframe, type Engine } from './airframes';
import type { Emblem, Livery } from './liveries';

/**
 * Paints aircraft as shaded top-down scale models in airline livery. The tail fin is drawn in an
 * oblique projection (leaning to the aircraft's right) so the tail art — the part of a livery you
 * actually recognise — stays visible from directly above.
 */

/** Pixel size of the map icons (drawn down to ~40–90 px, so this stays crisp on HiDPI). */
export const ART_PX = 160;
/** Fraction of the cell the larger of length/span fills. */
const FIT = 0.8;
/** Lateral lean of the fin per metre of height. */
const FIN_LEAN = 0.8;
/** T-tails lean less so the tailplane on top of the fin stays close to the centreline. */
const finLean = (a: Airframe): number => (a.tailplane.tTail ? 0.6 : FIN_LEAN);
/** Slight fin exaggeration so tails read at icon size. */
const FIN_SCALE = 1.15;
const OUTLINE = 'rgba(10,16,26,0.6)';

type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];

const rad = (d: number): number => (d * Math.PI) / 180;
const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [-x, y] as Pt).reverse();

export function poly(ctx: Ctx, pts: Pt[]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** Closed path through the midpoints of `pts`, using the points as curve controls (rounded corners). */
function smooth(ctx: Ctx, pts: Pt[]): void {
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = pts.length;
  ctx.beginPath();
  const start = mid(pts[n - 1]!, pts[0]!);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const m = mid(p, pts[(i + 1) % n]!);
    ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  ctx.closePath();
}

// --- Geometry (metres; x to the right wingtip, y from the nose aft) ----------------------------

export interface Wing {
  le: (x: number) => number;
  te: (x: number) => number;
  half: number;
  outline: Pt[];
}

export function wingGeom(a: Airframe): Wing {
  const { wing } = a;
  const half = a.span / 2;
  const r0 = a.width / 2;
  const t = Math.tan(rad(wing.sweep));
  const le0 = wing.at * a.length;
  const te0 = le0 + wing.root;
  const le = (x: number): number => le0 + Math.max(0, x - r0) * t;
  const teTip = le(half) + wing.tip;
  const kx = wing.kink ? r0 + wing.kink * (half - r0) : r0;
  const teK = te0 + (kx - r0) * t * 0.25;
  const te = (x: number): number =>
    x <= kx ? te0 + Math.max(0, x - r0) * t * 0.25 : teK + ((x - kx) / (half - kx)) * (teTip - teK);
  const pts: Pt[] = [
    [0, le0],
    [r0, le0],
  ];
  if (wing.device === 'raked') {
    const xr = half - a.span * 0.04;
    pts.push([xr, le(xr)], [half, le(half) + wing.tip * 0.7], [half, teTip]);
  } else {
    pts.push([half, le(half)], [half, teTip]);
  }
  if (wing.kink) pts.push([kx, teK]);
  pts.push([r0, te0], [0, te0]);
  return { le, te, half, outline: pts };
}

export function tailplaneOutline(a: Airframe): Pt[] {
  const tp = a.tailplane;
  const le0 = a.length - tp.fromEnd;
  const half = tp.span / 2;
  const leTip = le0 + half * Math.tan(rad(tp.sweep));
  return [
    [0, le0],
    [half, leTip],
    [half, leTip + tp.tip],
    [0, le0 + tp.root],
  ];
}

export interface Fin {
  y0: number;
  h: number;
  cr: number;
  ct: number;
  t: number;
  pts: Pt[];
}

function finGeom(a: Airframe): Fin {
  const f = a.fin;
  const h = f.height * FIN_SCALE;
  const cr = f.root * FIN_SCALE;
  const ct = f.tip * FIN_SCALE;
  const t = Math.tan(rad(f.sweep));
  const y0 = Math.min(a.length - f.fromEnd, a.length - cr * 0.97);
  return {
    y0,
    h,
    cr,
    ct,
    t,
    pts: [
      [0, 0],
      [h * t, h],
      [h * t + ct, h],
      [cr, 0],
    ],
  };
}

function fuselagePath(ctx: Ctx, a: Airframe): void {
  const L = a.length;
  const r = a.width / 2;
  const n = a.nose;
  const tc = a.tailCone;
  const tr = a.width * 0.11;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(r * 0.78, 0, r, n * 0.38, r, n);
  ctx.lineTo(r, L - tc);
  ctx.bezierCurveTo(r, L - tc * 0.45, tr * 1.4, L - tc * 0.12, tr, L);
  ctx.lineTo(-tr, L);
  ctx.bezierCurveTo(-tr * 1.4, L - tc * 0.12, -r, L - tc * 0.45, -r, L - tc);
  ctx.lineTo(-r, n);
  ctx.bezierCurveTo(-r, n * 0.38, -r * 0.78, 0, 0, 0);
  ctx.closePath();
}

export const wingEngineY = (a: Airframe, e: Engine): number =>
  e.fromEnd !== undefined ? a.length - e.fromEnd : wingLeadingEdge(a, e.x) - (e.fwd ?? 0);

function nacellePath(ctx: Ctx, x: number, y0: number, len: number, d: number): void {
  ctx.beginPath();
  ctx.moveTo(x - d / 2, y0 + d * 0.12);
  ctx.quadraticCurveTo(x - d / 2, y0, x - d * 0.36, y0);
  ctx.lineTo(x + d * 0.36, y0);
  ctx.quadraticCurveTo(x + d / 2, y0, x + d / 2, y0 + d * 0.12);
  ctx.lineTo(x + d * 0.4, y0 + len);
  ctx.lineTo(x - d * 0.4, y0 + len);
  ctx.closePath();
}

// --- Painter ------------------------------------------------------------------------------------

/**
 * Paints the airframe in livery, or — with `lv` null — a flat white silhouette for glow masks.
 * `skin` paints only the flat surfaces (wing and tailplane) as a texture for the 3D model.
 */
function paint(ctx: Ctx, a: Airframe, lv: Livery | null, ppm: number, skin = false): void {
  const mask = !lv;
  const hair = 1.05 / ppm;
  const L = a.length;
  const r = a.width / 2;
  const wing = wingGeom(a);
  const fin = finGeom(a);
  const lean = finLean(a);

  const fill = (style: string | CanvasGradient): void => {
    ctx.fillStyle = mask ? '#fff' : style;
    ctx.fill();
  };
  const outline = (width = hair): void => {
    if (mask) return;
    ctx.lineWidth = width;
    ctx.strokeStyle = OUTLINE;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };
  /** Overlays a light/shadow gradient clipped to the current path. */
  const shadeCurrent = (g: CanvasGradient, box: [number, number, number, number]): void => {
    if (mask) return;
    ctx.save();
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(...box);
    ctx.restore();
  };
  const across = (x0: number, x1: number, stops: Array<[number, string]>): CanvasGradient => {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    for (const [o, c] of stops) g.addColorStop(o, c);
    return g;
  };
  const along = (y0: number, y1: number, stops: Array<[number, string]>): CanvasGradient => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    for (const [o, c] of stops) g.addColorStop(o, c);
    return g;
  };
  const CYL: Array<[number, string]> = [
    [0, 'rgba(0,0,0,0.42)'],
    [0.22, 'rgba(0,0,0,0.12)'],
    [0.58, 'rgba(255,255,255,0.22)'],
    [0.8, 'rgba(0,0,0,0.02)'],
    [1, 'rgba(0,0,0,0.4)'],
  ];

  const nacelle = (e: Engine, side: 1 | -1): void => {
    if (e.len <= 0) return;
    const x = e.x * side;
    const y0 = wingEngineY(a, e);
    if (e.fromEnd !== undefined) {
      // Pylon to the rear fuselage.
      poly(ctx, [
        [r * 0.7 * side, y0 + e.len * 0.3],
        [x, y0 + e.len * 0.3],
        [x, y0 + e.len * 0.62],
        [r * 0.7 * side, y0 + e.len * 0.72],
      ]);
      fill(lv?.body ?? '#fff');
      outline(hair * 0.7);
    }
    nacellePath(ctx, x, y0, e.len, e.dia);
    fill(lv?.engine ?? '#fff');
    if (mask || !lv) return;
    shadeCurrent(across(x - e.dia / 2, x + e.dia / 2, CYL), [x - e.dia, y0 - 1, e.dia * 2, e.len + 2]);
    if (lv.engineBand) {
      ctx.save();
      nacellePath(ctx, x, y0, e.len, e.dia);
      ctx.clip();
      ctx.fillStyle = lv.engineBand;
      ctx.fillRect(x - e.dia, y0 + e.len * 0.06, e.dia * 2, e.len * 0.34);
      ctx.restore();
    }
    // Polished intake lip and dark exhaust cone.
    ctx.fillStyle = 'rgba(235,240,245,0.9)';
    ctx.fillRect(x - e.dia * 0.36, y0, e.dia * 0.72, Math.max(hair, e.dia * 0.06));
    ctx.beginPath();
    ctx.ellipse(x, y0 + e.len, e.dia * 0.26, e.dia * 0.16, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(40,44,52,0.85)';
    ctx.fill();
    nacellePath(ctx, x, y0, e.len, e.dia);
    outline(hair * 0.8);
  };

  const prop = (x: number, y: number, dia: number): void => {
    if (mask) {
      ctx.beginPath();
      ctx.ellipse(x, y, dia / 2, Math.max(dia * 0.08, 0.2), 0, 0, Math.PI * 2);
      fill('#fff');
      return;
    }
    // Spinning blades seen edge-on: a soft translucent bar with two blurred blades.
    ctx.beginPath();
    ctx.ellipse(x, y, dia / 2, Math.max(dia * 0.07, 0.18), 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(28,34,44,0.28)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(28,34,44,0.55)';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(hair * 1.2, dia * 0.045);
    ctx.beginPath();
    ctx.moveTo(x - dia * 0.48, y - dia * 0.02);
    ctx.lineTo(x + dia * 0.48, y + dia * 0.02);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y + dia * 0.03, dia * 0.08, dia * 0.12, 0, 0, Math.PI * 2);
    ctx.fillStyle = lv?.engine ?? '#ddd';
    ctx.fill();
    outline(hair * 0.7);
  };

  const tipDevice = (side: 1 | -1): void => {
    const d = a.wing.device;
    if (d === 'none' || d === 'raked') return;
    const { half } = wing;
    const le = wing.le(half);
    const tip = a.wing.tip;
    let pts: Pt[];
    if (d === 'fence') {
      const s = a.span * 0.008;
      pts = [
        [half, le - tip * 0.35],
        [half + s, le + tip * 0.45],
        [half, le + tip * 1.3],
      ];
    } else {
      const h = Math.max(0.8, a.span * (d === 'blended' ? 0.06 : 0.05));
      const back = h * Math.tan(rad(a.wing.sweep + 12));
      pts = [
        [half, le + tip * 0.04],
        [half + FIN_LEAN * h, le + back],
        [half + FIN_LEAN * h, le + back + tip * 0.42],
        [half, le + tip],
      ];
    }
    poly(
      ctx,
      pts.map(([x, y]) => [x * side, y]),
    );
    fill(lv?.winglet ?? '#fff');
    outline(hair * 0.8);
  };

  const drawWing = (): void => {
    const pts = [...wing.outline, ...mirror(wing.outline)];
    poly(ctx, pts);
    fill(lv?.wing ?? '#fff');
    const le0 = wing.le(0);
    const teTip = wing.te(wing.half);
    shadeCurrent(
      along(le0, teTip, [
        [0, 'rgba(255,255,255,0.32)'],
        [0.25, 'rgba(255,255,255,0.04)'],
        [1, 'rgba(0,0,0,0.22)'],
      ]),
      [-wing.half - 1, le0 - 1, a.span + 2, teTip - le0 + 2],
    );
    if (!mask) {
      // Wing-to-body fairing.
      ctx.beginPath();
      ctx.ellipse(0, (le0 + wing.te(0)) / 2, r * 1.25, (wing.te(0) - le0) * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fill();
      // Flap and aileron hinge lines.
      ctx.strokeStyle = 'rgba(0,0,0,0.26)';
      ctx.lineWidth = hair * 0.75;
      for (const side of [1, -1] as const) {
        const at = (x: number, f: number): Pt => [x * side, wing.te(x) - f * (wing.te(x) - wing.le(x))];
        const xs = [r, r + (wing.half - r) * 0.35, wing.half * 0.72];
        ctx.beginPath();
        xs.forEach((x, i) => {
          const [px, py] = at(x, 0.22);
          if (i) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        });
        ctx.stroke();
        ctx.beginPath();
        const a0 = at(wing.half * 0.74, 0.26);
        const a1 = at(wing.half * 0.95, 0.26);
        ctx.moveTo(a0[0], a0[1]);
        ctx.lineTo(a1[0], a1[1]);
        ctx.stroke();
      }
    }
    poly(ctx, pts);
    outline();
    tipDevice(1);
    tipDevice(-1);
  };

  const drawTailplane = (dx: number, dy: number, colour: string): void => {
    ctx.save();
    ctx.translate(dx, dy);
    const half = tailplaneOutline(a);
    const pts = [...half, ...mirror(half)];
    poly(ctx, pts);
    fill(colour);
    const y0 = half[0]![1];
    const y1 = half[2]![1];
    shadeCurrent(
      along(y0, y1, [
        [0, 'rgba(255,255,255,0.28)'],
        [1, 'rgba(0,0,0,0.2)'],
      ]),
      [-a.tailplane.span, y0 - 1, a.tailplane.span * 2, y1 - y0 + 2],
    );
    poly(ctx, pts);
    outline();
    ctx.restore();
  };

  const drawFuselage = (): void => {
    fuselagePath(ctx, a);
    fill(lv?.body ?? '#fff');
    if (lv) {
      ctx.save();
      fuselagePath(ctx, a);
      ctx.clip();
      if (lv.nose) {
        ctx.fillStyle = lv.nose;
        ctx.fillRect(-r - 1, -1, a.width + 2, a.nose * 1.2 + 1);
      }
      if (a.hump) {
        const top = a.nose * 0.45;
        ctx.beginPath();
        ctx.ellipse(0, (top + a.hump) / 2, r * 0.6, (a.hump - top) / 2, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.2)';
        ctx.lineWidth = hair * 0.7;
        ctx.stroke();
      }
      // Cabin window rows, only when there are enough pixels to resolve them.
      if (ppm > 5) {
        ctx.fillStyle = 'rgba(20,28,40,0.45)';
        const step = Math.max(0.55, 2.2 / ppm);
        for (let y = a.nose * 1.15; y < L - a.tailCone * 0.95; y += step) {
          ctx.fillRect(-r * 0.93, y, r * 0.09, step * 0.42);
          ctx.fillRect(r * 0.84, y, r * 0.09, step * 0.42);
        }
      }
      ctx.fillStyle = across(-r, r, CYL);
      ctx.fillRect(-r - 1, -1, a.width + 2, L + 2);
      // Longitudinal shading: the nose and tail cone curve away from the light.
      ctx.fillStyle = along(0, L, [
        [0, 'rgba(0,0,0,0.12)'],
        [a.nose / L, 'rgba(0,0,0,0)'],
        [1 - a.tailCone / L, 'rgba(0,0,0,0)'],
        [1, 'rgba(0,0,0,0.22)'],
      ]);
      ctx.fillRect(-r - 1, -1, a.width + 2, L + 2);
      // Flight-deck windscreen.
      const n = a.nose;
      const top = a.hump ? n * 0.34 : n * 0.48;
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, top + n * 0.26);
      ctx.quadraticCurveTo(0, top - n * 0.2, r * 0.7, top + n * 0.26);
      ctx.lineTo(r * 0.56, top + n * 0.36);
      ctx.quadraticCurveTo(0, top + n * 0.02, -r * 0.56, top + n * 0.36);
      ctx.closePath();
      ctx.fillStyle = '#16202c';
      ctx.fill();
      ctx.restore();
    }
    fuselagePath(ctx, a);
    outline();
  };

  const finTransform = (k: number): void => {
    ctx.transform(0, 1, k, 0, 0, fin.y0);
  };

  const drawFin = (): void => {
    if (lv) {
      // Soft shadow the fin casts on the fuselage and tailplane.
      ctx.save();
      finTransform(lean * 0.45);
      poly(ctx, fin.pts);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    finTransform(lean);
    poly(ctx, fin.pts);
    fill(lv?.tail ?? '#fff');
    if (lv) {
      ctx.save();
      poly(ctx, fin.pts);
      ctx.clip();
      for (const e of lv.art) emblem(ctx, e, fin);
      const g = ctx.createLinearGradient(0, 0, 0, fin.h);
      g.addColorStop(0, 'rgba(0,0,0,0.22)');
      g.addColorStop(0.35, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(255,255,255,0.16)');
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, fin.cr + fin.h * fin.t + 2, fin.h + 2);
      ctx.restore();
      poly(ctx, fin.pts);
      ctx.lineWidth = hair / lean;
      ctx.strokeStyle = OUTLINE;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
    if (a.tailplane.tTail) {
      const tpLe = L - a.tailplane.fromEnd;
      drawTailplane(lean * fin.h, fin.y0 + fin.h * fin.t - tpLe, lv?.tailplane ?? '#fff');
    }
  };

  const wingEngines = a.engines.filter((e) => e.fromEnd === undefined && e.x > 0);
  const under = wingEngines.filter((e) => !e.prop);
  const over = wingEngines.filter((e) => e.prop);
  const rear = a.engines.filter((e) => e.fromEnd !== undefined);
  const noseProp = a.engines.find((e) => e.x === 0 && e.prop);
  const both = (fn: (e: Engine, side: 1 | -1) => void) => (e: Engine) => {
    fn(e, 1);
    fn(e, -1);
  };
  const high = !!a.wing.high;

  if (skin) {
    drawWing();
    drawTailplane(0, 0, lv?.tailplane ?? '#fff');
    return;
  }
  if (!high) {
    under.forEach(both(nacelle));
    drawWing();
  }
  if (!a.tailplane.tTail) drawTailplane(0, 0, lv?.tailplane ?? '#fff');
  drawFuselage();
  if (high) {
    under.forEach(both(nacelle));
    drawWing();
  }
  over.forEach(
    both((e, side) => {
      nacelle(e, side);
      prop(e.x * side, wingEngineY(a, e) - 0.1, e.prop!);
    }),
  );
  rear.forEach(both(nacelle));
  drawFin();
  if (noseProp) prop(0, -0.1, noseProp.prop!);
}

// --- Tail art (fin space: u aft along the root chord, v up the fin) ------------------------------

export function emblem(ctx: Ctx, [motif, c1, c2]: Emblem, f: Fin): void {
  const chord = (v: number): number => f.cr + ((f.ct - f.cr) * v) / f.h;
  const vc = f.h * 0.5;
  const uc = vc * f.t + chord(vc) * 0.5;
  const R = 0.38 * Math.min(f.h, chord(vc));
  const big = f.cr + f.h * f.t + f.ct;
  /** Band parallel to the leading edge starting at `s` (fraction of the root chord). */
  const slant = (s: number, w: number): void =>
    poly(ctx, [
      [f.cr * s, 0],
      [f.cr * (s + w), 0],
      [f.cr * (s + w) + f.h * f.t * 1.05, f.h],
      [f.cr * s + f.h * f.t * 1.05, f.h],
    ]);
  ctx.save();
  ctx.fillStyle = c1;
  ctx.strokeStyle = c1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const local = (): void => {
    ctx.translate(uc, vc);
    ctx.scale(R, R);
  };
  switch (motif) {
    case 'band':
      ctx.fillRect(-1, f.h * 0.4, big + 2, f.h * 0.22);
      if (c2) {
        ctx.fillStyle = c2;
        ctx.fillRect(-1, f.h * 0.28, big + 2, f.h * 0.08);
      }
      break;
    case 'split':
      poly(ctx, [
        [f.cr * 0.12, 0],
        [big, 0],
        [big, f.h],
        [f.h * f.t + f.ct * 0.72, f.h],
      ]);
      ctx.fill();
      break;
    case 'stripes': {
      const cols = [c1, c2 ?? c1, c1];
      cols.forEach((c, i) => {
        ctx.fillStyle = c;
        slant(0.3 + i * 0.2, 0.1);
        ctx.fill();
      });
      break;
    }
    case 'tri':
      ctx.fillStyle = c1;
      slant(0.5, 0.13);
      ctx.fill();
      ctx.fillStyle = c2 ?? c1;
      slant(0.68, 0.13);
      ctx.fill();
      break;
    case 'flag':
      ctx.fillStyle = c2 ?? '#00843d';
      ctx.fillRect(-1, f.h * 0.66, big + 2, f.h * 0.36);
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(-1, -1, big + 2, f.h * 0.33 + 1);
      ctx.fillStyle = c1;
      slant(-0.2, 0.46);
      ctx.fill();
      break;
    case 'disc':
      local();
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'ring':
      local();
      ctx.beginPath();
      ctx.arc(0, 0, 0.98, 0, Math.PI * 2);
      ctx.lineWidth = 0.17;
      ctx.stroke();
      break;
    case 'star': {
      local();
      const pts: Pt[] = [];
      for (let i = 0; i < 10; i++) {
        const ang = Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? 0.5 : 1.2;
        pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
      }
      poly(ctx, pts);
      ctx.fill();
      break;
    }
    case 'roo':
      local();
      ctx.scale(1.15, 1.15);
      smooth(ctx, [
        [-1.0, 0.62],
        [-0.66, 1.02],
        [-0.56, 0.74],
        [-0.22, 0.56],
        [0.26, 0.34],
        [0.46, 0.02],
        [1.08, -0.6],
        [0.88, -0.6],
        [0.34, -0.2],
        [0.12, -0.56],
        [-0.42, -0.9],
        [-0.04, -0.4],
        [-0.34, -0.06],
        [-0.82, 0.12],
        [-0.56, 0.36],
        [-0.84, 0.5],
      ]);
      ctx.fill();
      break;
    case 'bird':
      local();
      ctx.beginPath();
      ctx.moveTo(-1.05, -0.42);
      ctx.quadraticCurveTo(0.25, -0.15, 1.0, 1.0);
      ctx.quadraticCurveTo(-0.05, 0.22, -1.05, -0.42);
      ctx.fill();
      ctx.fillStyle = c2 ?? c1;
      ctx.beginPath();
      ctx.moveTo(-0.7, -0.66);
      ctx.quadraticCurveTo(0.35, -0.5, 0.95, 0.15);
      ctx.quadraticCurveTo(0.1, -0.3, -0.7, -0.66);
      ctx.fill();
      break;
    case 'script': {
      local();
      const swirl = (): void => {
        ctx.beginPath();
        ctx.moveTo(-1.05, -0.35);
        ctx.bezierCurveTo(-0.65, 1.0, -0.25, -0.95, 0.08, 0.32);
        ctx.bezierCurveTo(0.3, 1.05, 0.62, -0.62, 1.05, 0.55);
        ctx.stroke();
      };
      ctx.lineWidth = 0.26;
      if (c2) {
        ctx.save();
        ctx.translate(0.09, -0.1);
        ctx.strokeStyle = c2;
        swirl();
        ctx.restore();
      }
      swirl();
      break;
    }
    case 'cross':
      local();
      ctx.fillRect(-0.72, -0.23, 1.44, 0.46);
      ctx.fillRect(-0.23, -0.72, 0.46, 1.44);
      break;
    case 'flower':
      local();
      for (let i = 0; i < 5; i++) {
        const ang = (i * 2 * Math.PI) / 5 + Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(ang) * 0.5, Math.sin(ang) * 0.5, 0.52, 0.27, ang, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = c2 ?? 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'koru': {
      local();
      ctx.lineWidth = 0.24;
      ctx.beginPath();
      const turns = 1.6;
      for (let i = 0; i <= 60; i++) {
        const th = (i / 60) * turns * 2 * Math.PI;
        const rr = 1.05 * (1 - (i / 60) * 0.82);
        const px = Math.cos(th - Math.PI / 2) * rr;
        const py = Math.sin(th - Math.PI / 2) * rr;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(
        Math.cos(turns * 2 * Math.PI - Math.PI / 2) * 0.19,
        Math.sin(turns * 2 * Math.PI - Math.PI / 2) * 0.19,
        0.2,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      break;
    }
    case 'leaf': {
      local();
      const right: Pt[] = [
        [0, 1.05],
        [0.17, 0.7],
        [0.42, 0.8],
        [0.33, 0.32],
        [0.64, 0.52],
        [0.72, 0.33],
        [0.98, 0.42],
        [0.82, 0.05],
        [1.0, -0.04],
        [0.56, -0.36],
        [0.62, -0.52],
        [0.1, -0.46],
        [0.07, -0.98],
      ];
      poly(ctx, [...right, ...mirror(right)]);
      ctx.fill();
      break;
    }
    case 'globe':
      local();
      ctx.lineWidth = 0.13;
      ctx.beginPath();
      ctx.arc(0, 0, 0.95, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.42, 0.95, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (const q of [-0.45, 0, 0.45]) {
        const w = Math.sqrt(0.95 ** 2 - q ** 2);
        ctx.beginPath();
        ctx.moveTo(-w, q);
        ctx.lineTo(w, q);
        ctx.stroke();
      }
      break;
  }
  ctx.restore();
}

// --- Rasterising & caching ----------------------------------------------------------------------

function canvas(px: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = px;
  c.height = px;
  return [c, c.getContext('2d')!];
}

function layout(a: Airframe, px: number): { ppm: number; draw: (ctx: Ctx) => void } {
  const reachX = Math.max((a.span / 2) * 1.09, finLean(a) * a.fin.height * FIN_SCALE + a.width / 2);
  const extent = Math.max(reachX * 2, a.length + 0.6);
  const ppm = (px * FIT) / extent;
  return {
    ppm,
    draw: (ctx) => {
      ctx.translate(px / 2, px / 2);
      ctx.scale(ppm, ppm);
      ctx.translate(0, -a.length / 2);
    },
  };
}

function render(a: Airframe, lv: Livery, px: number): HTMLCanvasElement {
  const { ppm, draw } = layout(a, px);
  const [art, actx] = canvas(px);
  actx.save();
  draw(actx);
  paint(actx, a, lv, ppm);
  actx.restore();
  // A soft contact shadow lifts the model off any basemap.
  const [out, ctx] = canvas(px);
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = px * 0.028;
  ctx.drawImage(art, 0, 0);
  ctx.shadowColor = 'transparent';
  return out;
}

function renderHalo(a: Airframe, px: number): HTMLCanvasElement {
  const { ppm, draw } = layout(a, px);
  const [sil, sctx] = canvas(px);
  sctx.save();
  draw(sctx);
  paint(sctx, a, null, ppm);
  sctx.restore();
  const [out, ctx] = canvas(px);
  const off = px * 4;
  ctx.shadowColor = '#fff';
  ctx.shadowOffsetX = off;
  for (const blur of [px * 0.075, px * 0.04, px * 0.02]) {
    ctx.shadowBlur = blur;
    ctx.drawImage(sil, -off, 0);
  }
  return out;
}

/** deck.gl auto-packed icon definition. */
export interface ArtIcon {
  id: string;
  url: string;
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  mask: boolean;
}

const icons = new Map<string, ArtIcon>();
const urls = new Map<string, string>();

const toIcon = (id: string, c: HTMLCanvasElement, mask: boolean): ArtIcon => ({
  id,
  url: c.toDataURL('image/png'),
  width: c.width,
  height: c.height,
  anchorX: c.width / 2,
  anchorY: c.height / 2,
  mask,
});

/** Map icon: the airframe painted in `lv`, nose up. */
export function artIcon(a: Airframe, lv: Livery): ArtIcon {
  const id = `art:${a.id}:${lv.id}`;
  let icon = icons.get(id);
  if (!icon) {
    icon = toIcon(id, render(a, lv, ART_PX), false);
    icons.set(id, icon);
  }
  return icon;
}

/** Glow mask matching the airframe's outline (tinted by altitude in the scene). */
export function haloIcon(a: Airframe): ArtIcon {
  const id = `halo:${a.id}`;
  let icon = icons.get(id);
  if (!icon) {
    icon = toIcon(id, renderHalo(a, ART_PX), true);
    icons.set(id, icon);
  }
  return icon;
}

/** PNG data URL of the painted airframe at `px` (for the React UI). */
export function artUrl(a: Airframe, lv: Livery, px: number): string {
  const key = `${a.id}:${lv.id}:${px}`;
  let url = urls.get(key);
  if (!url) {
    url = px === ART_PX ? artIcon(a, lv).url : render(a, lv, px).toDataURL('image/png');
    urls.set(key, url);
  }
  return url;
}

/** Wing and tailplane paint for the 3D model's skin, `ppm` pixels per metre around `ctx`'s origin. */
export function paintSkin(ctx: Ctx, a: Airframe, lv: Livery, ppm: number): void {
  paint(ctx, a, lv, ppm, true);
}
