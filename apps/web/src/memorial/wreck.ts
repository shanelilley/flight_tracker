import { SILHOUETTES } from '../map/icons';

/**
 * The tracker's own wide-body silhouette, broken apart: the jagged cuts split it into nose, centre section with
 * the left wing, right wing and tail, each displaced, charred and burning on a dark oil slick. All geometry is
 * in the silhouette's 64-unit space; the canvas is drawn in a 256-unit space scaled to the requested size.
 */

type Pt = [number, number];

interface Piece {
  poly: Pt[];
  pivot: Pt;
  shift: Pt;
  rot: number;
  cuts: Pt[][];
}

const BASE = 256;
const PLANE_ROT = -32;
const PLANE_SCALE = 2.75;

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function jagged(a: Pt, b: Pt, n: number, amp: number, rand: () => number): Pt[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts: Pt[] = [a];
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const o = (i % 2 ? 1 : -1) * amp * (0.45 + rand() * 0.75);
    pts.push([a[0] + dx * f + nx * o, a[1] + dy * f + ny * o]);
  }
  pts.push(b);
  return pts;
}

const rev = (p: Pt[]): Pt[] => [...p].reverse();

function buildPieces(): Piece[] {
  const r = rng(370);
  const aL = jagged([-6, 17], [37.2, 17.5], 14, 1.3, r);
  const aR = jagged([37.2, 17.5], [70, 17], 6, 1, r);
  const c = jagged([37.2, 17.5], [37.4, 45], 12, 0.9, r);
  const bL = jagged([-6, 45], [37.4, 45], 14, 1.4, r);
  const bR = jagged([37.4, 45], [70, 45], 6, 1, r);
  return [
    {
      poly: [[-6, -6], [70, -6], ...rev(aR), ...rev(aL)],
      pivot: [32, 17],
      shift: [-3, -5],
      rot: -15,
      cuts: [aL],
    },
    { poly: [...aL, ...c, ...rev(bL)], pivot: [32, 30], shift: [0, 0], rot: 0, cuts: [aL, c, bL] },
    { poly: [...aR, ...rev(bR), ...rev(c)], pivot: [37, 30], shift: [6, 2.5], rot: 17, cuts: [c] },
    { poly: [...bL, ...bR, [70, 70], [-6, 70]], pivot: [32, 45], shift: [1.5, 6.5], rot: 26, cuts: [bL] },
  ];
}

const PIECES = buildPieces();

/** Burning spots: piece index and position in silhouette units. */
const FIRES: Array<{ piece: number; at: Pt; size: number }> = [
  { piece: 0, at: [32, 15.8], size: 1 },
  { piece: 1, at: [31, 19], size: 1.15 },
  { piece: 1, at: [16.8, 29], size: 0.9 },
  { piece: 1, at: [33, 43.5], size: 0.85 },
  { piece: 2, at: [38.6, 28], size: 0.95 },
  { piece: 2, at: [47.2, 29.5], size: 1.1 },
  { piece: 3, at: [32, 47], size: 0.8 },
];

function planeMatrix(): DOMMatrix {
  return new DOMMatrix()
    .translate(BASE / 2, BASE / 2)
    .rotate(PLANE_ROT)
    .scale(PLANE_SCALE)
    .translate(-32, -32);
}

function pieceMatrix(p: Piece): DOMMatrix {
  return planeMatrix()
    .translate(p.pivot[0] + p.shift[0], p.pivot[1] + p.shift[1])
    .rotate(p.rot)
    .translate(-p.pivot[0], -p.pivot[1]);
}

/** Fire positions relative to the image centre, as a fraction of the image size. */
export const WRECK_FIRES: Array<{ x: number; y: number; size: number }> = (() => {
  if (typeof DOMMatrix === 'undefined') return [];
  return FIRES.map((f) => {
    const pt = pieceMatrix(PIECES[f.piece]!).transformPoint(new DOMPoint(f.at[0], f.at[1]));
    return { x: pt.x / BASE - 0.5, y: pt.y / BASE - 0.5, size: f.size };
  });
})();

function polyPath(poly: Pt[]): Path2D {
  const p = new Path2D();
  poly.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}

function linePath(pts: Pt[]): Path2D {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  return p;
}

function drawSlick(ctx: CanvasRenderingContext2D, rand: () => number): void {
  for (let i = 0; i < 9; i++) {
    const x = BASE / 2 + (rand() - 0.5) * 70;
    const y = BASE / 2 + (rand() - 0.5) * 60;
    const rx = 40 + rand() * 46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, 'rgba(8, 10, 16, 0.42)');
    g.addColorStop(0.6, 'rgba(14, 18, 28, 0.22)');
    g.addColorStop(1, 'rgba(14, 18, 28, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * (0.55 + rand() * 0.35), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rainbow sheen of fuel on water.
  const sheen = ctx.createLinearGradient(60, 70, 200, 190);
  sheen.addColorStop(0, 'rgba(120, 80, 255, 0)');
  sheen.addColorStop(0.35, 'rgba(80, 200, 255, 0.10)');
  sheen.addColorStop(0.55, 'rgba(255, 210, 90, 0.10)');
  sheen.addColorStop(0.75, 'rgba(255, 90, 160, 0.08)');
  sheen.addColorStop(1, 'rgba(255, 90, 160, 0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.ellipse(BASE / 2 + 6, BASE / 2 + 4, 92, 58, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 240, 255, 0.16)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(BASE / 2, BASE / 2 + 4, 84 + i * 16, 52 + i * 11, -0.55, 0, Math.PI * 2);
    ctx.setLineDash([10 + i * 6, 8 + i * 5]);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawFireGlow(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createRadialGradient(BASE / 2, BASE / 2, 6, BASE / 2, BASE / 2, 110);
  g.addColorStop(0, 'rgba(255, 150, 60, 0.55)');
  g.addColorStop(0.45, 'rgba(255, 90, 30, 0.2)');
  g.addColorStop(1, 'rgba(255, 60, 20, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, BASE, BASE);
}

function drawFragments(ctx: CanvasRenderingContext2D, rand: () => number): void {
  for (let i = 0; i < 34; i++) {
    const a = rand() * Math.PI * 2;
    const d = 46 + rand() * 72;
    const x = BASE / 2 + Math.cos(a) * d;
    const y = BASE / 2 + Math.sin(a) * d * 0.8;
    const s = 1.2 + rand() * 3.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI);
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.4);
    ctx.lineTo(s * (0.4 + rand()), -s * 0.7);
    ctx.lineTo(s, s * (0.2 + rand() * 0.6));
    ctx.lineTo(-s * 0.6, s * 0.7);
    ctx.closePath();
    const shade = 120 + Math.round(rand() * 110);
    ctx.fillStyle = rand() < 0.25 ? 'rgb(40, 34, 30)' : `rgb(${shade}, ${shade + 6}, ${shade + 14})`;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 2;
    ctx.fill();
    ctx.restore();
  }
}

function drawPiece(ctx: CanvasRenderingContext2D, piece: Piece, size: number, rand: () => number): void {
  const k = size / BASE;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const o = off.getContext('2d')!;
  o.setTransform(new DOMMatrix().scale(k).multiply(pieceMatrix(piece)));
  o.clip(polyPath(piece.poly));
  const body = new Path2D(SILHOUETTES.widebody);

  // Wings and stabilisers: weathered grey.
  const wing = o.createLinearGradient(0, 20, 64, 40);
  wing.addColorStop(0, '#9aa4b2');
  wing.addColorStop(0.5, '#c3cbd6');
  wing.addColorStop(1, '#8b95a3');
  o.fillStyle = wing;
  o.fill(body);
  // Fuselage: white crown.
  o.save();
  o.beginPath();
  o.rect(27.5, 0, 9, 64);
  o.clip();
  const fus = o.createLinearGradient(27.5, 0, 36.5, 0);
  fus.addColorStop(0, '#c9d1dc');
  fus.addColorStop(0.45, '#f6f8fb');
  fus.addColorStop(1, '#b8c1cd');
  o.fillStyle = fus;
  o.fill(body);
  o.restore();
  // Engines.
  o.fillStyle = '#596270';
  o.fillRect(14.8, 25.4, 3.9, 7.2);
  o.fillRect(45.3, 25.4, 3.9, 7.2);
  // Fin seen from above, in Malaysia Airlines red and blue.
  o.lineCap = 'round';
  o.strokeStyle = '#1f3c8f';
  o.lineWidth = 1.9;
  o.beginPath();
  o.moveTo(32, 47);
  o.lineTo(32, 58);
  o.stroke();
  o.strokeStyle = '#d7262f';
  o.lineWidth = 0.9;
  o.stroke();

  // Soot and scorching, painted only onto the metal.
  o.globalCompositeOperation = 'source-atop';
  for (const cut of piece.cuts) {
    for (let i = 0; i < cut.length; i += 2) {
      const [x, y] = cut[i]!;
      const rr = 3 + rand() * 5;
      const g = o.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, 'rgba(12, 8, 6, 0.95)');
      g.addColorStop(0.55, 'rgba(30, 20, 14, 0.6)');
      g.addColorStop(1, 'rgba(30, 20, 14, 0)');
      o.fillStyle = g;
      o.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  }
  for (let i = 0; i < 12; i++) {
    const x = 6 + rand() * 52;
    const y = 8 + rand() * 50;
    const rr = 1.5 + rand() * 3.5;
    const g = o.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, 'rgba(20, 14, 10, 0.55)');
    g.addColorStop(1, 'rgba(20, 14, 10, 0)');
    o.fillStyle = g;
    o.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  // Glowing torn edges.
  o.lineJoin = 'round';
  for (const cut of piece.cuts) {
    const p = linePath(cut);
    o.strokeStyle = 'rgba(255, 120, 40, 0.55)';
    o.lineWidth = 2.2;
    o.stroke(p);
    o.strokeStyle = 'rgba(255, 220, 150, 0.95)';
    o.lineWidth = 0.6;
    o.stroke(p);
  }
  o.globalCompositeOperation = 'source-over';
  o.lineWidth = 0.35;
  o.strokeStyle = 'rgba(15, 20, 30, 0.7)';
  o.stroke(body);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 6 * k;
  ctx.shadowOffsetX = 2 * k;
  ctx.shadowOffsetY = 3 * k;
  ctx.drawImage(off, 0, 0);
  ctx.restore();
}

function drawFlame(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rand: () => number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 20 * s);
  glow.addColorStop(0, 'rgba(255, 170, 70, 0.55)');
  glow.addColorStop(1, 'rgba(255, 80, 20, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 20 * s, y - 20 * s, 40 * s, 40 * s);
  for (let i = 0; i < 4; i++) {
    const w = (4 + rand() * 3.5) * s;
    const h = (13 + rand() * 13) * s;
    const fx = x + (rand() - 0.5) * 7 * s;
    const lean = (rand() - 0.5) * 6 * s;
    const g = ctx.createLinearGradient(fx, y + 2 * s, fx, y - h);
    g.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
    g.addColorStop(0.25, 'rgba(255, 200, 70, 0.9)');
    g.addColorStop(0.6, 'rgba(255, 110, 30, 0.7)');
    g.addColorStop(1, 'rgba(200, 30, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(fx - w, y + 2 * s);
    ctx.bezierCurveTo(fx - w, y - h * 0.4, fx + lean - w * 0.3, y - h * 0.7, fx + lean, y - h);
    ctx.bezierCurveTo(fx + lean + w * 0.3, y - h * 0.7, fx + w, y - h * 0.4, fx + w, y + 2 * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Renders the wreck onto a transparent square canvas of the given pixel size. */
export function drawWreck(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const k = size / BASE;
  const rand = rng(8_03_2014);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  drawSlick(ctx, rand);
  drawFireGlow(ctx);
  drawFragments(ctx, rand);
  for (const piece of PIECES) drawPiece(ctx, piece, size, rand);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  for (const f of WRECK_FIRES) drawFlame(ctx, (f.x + 0.5) * BASE, (f.y + 0.5) * BASE, f.size, rand);
  return canvas;
}

const urls = new Map<number, string>();

export function wreckImageUrl(size = 512): string {
  let url = urls.get(size);
  if (!url) {
    url = drawWreck(size).toDataURL('image/png');
    urls.set(size, url);
  }
  return url;
}

export interface MemorialAtlas {
  url: string;
  mapping: Record<string, { x: number; y: number; width: number; height: number; mask: boolean }>;
}

let atlas: MemorialAtlas | undefined;

/** Wreck (full colour), a soft puff for fire and smoke particles, and the plane (both tintable). */
export function memorialAtlas(): MemorialAtlas {
  if (atlas) return atlas;
  const W = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W + 128;
  canvas.height = W;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(drawWreck(W), 0, 0);

  const puff = ctx.createRadialGradient(W + 32, 32, 0, W + 32, 32, 30);
  puff.addColorStop(0, 'rgba(255,255,255,1)');
  puff.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  puff.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = puff;
  ctx.fillRect(W, 0, 64, 64);

  ctx.save();
  ctx.translate(W, 64);
  ctx.translate(8, 8);
  ctx.scale(112 / 64, 112 / 64);
  ctx.fillStyle = '#fff';
  ctx.fill(new Path2D(SILHOUETTES.widebody));
  ctx.restore();

  atlas = {
    url: canvas.toDataURL('image/png'),
    mapping: {
      wreck: { x: 0, y: 0, width: W, height: W, mask: false },
      puff: { x: W, y: 0, width: 64, height: 64, mask: true },
      plane: { x: W, y: 64, width: 128, height: 128, mask: true },
    },
  };
  return atlas;
}
