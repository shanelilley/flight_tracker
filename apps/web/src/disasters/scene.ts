import type { Layer, PickingInfo } from '@deck.gl/core';
import { PathStyleExtension, type PathStyleExtensionProps } from '@deck.gl/extensions';
import { IconLayer, LineLayer, PathLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers';
import { MapLibreOverlay } from '@deck.gl/maplibre';
import type { Map as MlMap } from 'maplibre-gl';
import { SILHOUETTES } from '../map/icons';
import { altitudeColor, type RGB, type RGBA } from '../map/palette';
import { getSettings } from '../state/settings';
import { aheadOf, sampleAt } from './sample';
import { getDisasters } from './store';
import { DISASTERS } from './curated';
import type { Disaster, PathStatus, TimelineEvent } from './types';

/** Vertical exaggeration so the altitude profile reads on a globe-sized view. */
export const ALT_EXAGGERATION = 25;
const z = (altFt: number) => altFt * 0.3048 * ALT_EXAGGERATION;

const ACCENT: RGB = [56, 225, 255];
const DANGER: RGB = [255, 77, 109];
const AMBER: RGB = [255, 181, 71];
const WHITE: RGB = [231, 240, 255];
const OUTLINE: RGBA = [3, 8, 18, 235];
const FONT = 'Inter Variable, Inter, system-ui, sans-serif';

const rgba = (c: RGB, a: number): RGBA => [c[0], c[1], c[2], Math.round(Math.max(0, Math.min(1, a)) * 255)];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

type P3 = [number, number, number];

interface Run {
  status: PathStatus;
  color: RGB;
  pts: Array<{ t: number; p: P3 }>;
}

/** Splits a path into runs of one status and (quantised) altitude colour so each can be one styled line. */
function buildRuns(d: Disaster): Run[] {
  const runs: Run[] = [];
  let cur: Run | undefined;
  for (let i = 0; i < d.path.length; i++) {
    const pt = d.path[i]!;
    const next = d.path[i + 1];
    const status = next?.status ?? pt.status;
    const color: RGB =
      status === 'speculative' ? DANGER : altitudeColor('dark', Math.round(pt.altFt / 2500) * 2500);
    const p: P3 = [pt.lon, pt.lat, z(pt.altFt)];
    if (!cur || cur.status !== status || cur.color.join() !== color.join()) {
      const prev = cur?.pts[cur.pts.length - 1];
      cur = { status, color, pts: prev ? [prev] : [] };
      runs.push(cur);
    }
    cur.pts.push({ t: pt.t, p });
  }
  return runs.filter((r) => r.pts.length > 1);
}

const DASH: Record<PathStatus, [number, number]> = {
  recorded: [0, 0],
  radar: [7, 3],
  reconstructed: [3, 3],
  speculative: [1.2, 2.2],
};

interface Line {
  path: P3[];
  color: RGBA;
  width: number;
  dash: [number, number];
}

const runsCache = new Map<string, Run[]>();
const runsFor = (d: Disaster): Run[] => {
  let r = runsCache.get(d.id);
  if (!r) {
    r = buildRuns(d);
    runsCache.set(d.id, r);
  }
  return r;
};

/** Renders one disaster briefing on the globe and drives the replay clock. */
export class DisasterScene {
  private overlay?: MapLibreOverlay;
  private raf = 0;
  private last = 0;
  private started = 0;
  private disaster?: Disaster;
  private lineKey = '';
  private lines: { ahead: Line[]; flown: Line[]; curtain: Array<{ a: P3; b: P3; color: RGBA }> } = {
    ahead: [],
    flown: [],
    curtain: [],
  };
  private hoverEvent?: string;

  constructor(
    private readonly map: MlMap,
    private readonly onEvent: (ev: TimelineEvent) => void,
  ) {}

  get attached(): boolean {
    return !!this.overlay;
  }

  attach(disaster: Disaster): void {
    if (this.overlay) return;
    this.disaster = disaster;
    this.overlay = new MapLibreOverlay({
      interleaved: false,
      layers: [],
      pickingRadius: 6,
      useDevicePixels: true,
      onHover: (info) => this.onHover(info),
      onClick: (info) => this.onClick(info),
    });
    this.map.addControl(this.overlay);
    this.started = performance.now();
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  detach(): void {
    cancelAnimationFrame(this.raf);
    this.map.getCanvas().style.cursor = '';
    if (this.overlay) {
      this.map.removeControl(this.overlay);
      this.overlay.finalize();
      this.overlay = undefined;
    }
    this.disaster = undefined;
  }

  private onHover(info: PickingInfo): void {
    const ev = info.layer?.id === 'dis-events' ? (info.object as TimelineEvent | undefined) : undefined;
    this.hoverEvent = ev?.id;
    this.map.getCanvas().style.cursor = ev ? 'pointer' : '';
  }

  private onClick(info: PickingInfo): void {
    if (info.layer?.id === 'dis-events' && info.object) this.onEvent(info.object as TimelineEvent);
  }

  private readonly frame = (ts: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.last ? Math.min(100, ts - this.last) : 0;
    this.last = ts;
    getDisasters().tick(dt);
    try {
      this.overlay?.setProps({ layers: this.layers(ts) });
    } catch (err) {
      console.error('Disaster render failed', err);
    }
  };

  /** Path lines split into flown and not-yet-flown parts at time t. */
  private linesAt(d: Disaster, t: number) {
    const key = `${d.id}:${Math.round(t / 1000)}`;
    if (key === this.lineKey) return this.lines;
    this.lineKey = key;
    const flown: Line[] = [];
    const ahead: Line[] = [];
    const curtain: Array<{ a: P3; b: P3; color: RGBA }> = [];
    const now = sampleAt(d, t);
    const cut: P3 = [now.lon, now.lat, z(now.altFt)];
    for (const r of runsFor(d)) {
      const first = r.pts[0]!.t;
      const last = r.pts[r.pts.length - 1]!.t;
      const style = { width: r.status === 'speculative' ? 2.4 : 2.8, dash: DASH[r.status] };
      if (last <= t) flown.push({ path: r.pts.map((x) => x.p), color: rgba(r.color, 0.95), ...style });
      else if (first >= t) ahead.push({ path: r.pts.map((x) => x.p), color: rgba(r.color, 0.22), ...style });
      else {
        const before = r.pts.filter((x) => x.t <= t).map((x) => x.p);
        const after = r.pts.filter((x) => x.t > t).map((x) => x.p);
        flown.push({ path: [...before, cut], color: rgba(r.color, 0.95), ...style });
        ahead.push({ path: [cut, ...after], color: rgba(r.color, 0.22), ...style });
      }
    }
    d.path.forEach((p, i) => {
      if (i % 2 || p.t > t || p.altFt <= 0) return;
      const c = p.status === 'speculative' ? DANGER : altitudeColor('dark', p.altFt);
      curtain.push({ a: [p.lon, p.lat, 0], b: [p.lon, p.lat, z(p.altFt)], color: rgba(c, 0.16) });
    });
    this.lines = { flown, ahead, curtain };
    return this.lines;
  }

  private layers(ts: number): Layer[] {
    const m = getDisasters();
    const d = this.disaster ?? DISASTERS.find((x) => x.id === m.openId);
    if (!d) return [];
    const reduced = getSettings().reducedMotion;
    const now = reduced ? 0 : ts;
    const fade = reduced ? 1 : clamp01((ts - this.started - 400) / 2200);
    const zoom = this.map.getZoom();
    const t = m.t;
    const lines = this.linesAt(d, t);
    const end = d.path[d.path.length - 1]!.t;
    const crashed = t >= end - 1000;
    const S = Math.max(56, Math.min(200, 130 * 2 ** ((zoom - 5) * 0.55)));
    const sample = sampleAt(d, t);
    const planePos: P3 = [sample.lon, sample.lat, z(sample.altFt)];
    const ahead = aheadOf(sample);
    const a = this.map.project([sample.lon, sample.lat]);
    const b = this.map.project([ahead.lon, ahead.lat]);
    const screenHeading = (Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI;
    const events = d.timeline.filter((e): e is TimelineEvent & { pos: { lat: number; lon: number } } => !!e.pos);

    const layers: Layer[] = [
      new LineLayer<(typeof lines.curtain)[number]>({
        id: 'dis-curtain',
        data: lines.curtain,
        getSourcePosition: (x) => x.a,
        getTargetPosition: (x) => x.b,
        getColor: (x) => [x.color[0], x.color[1], x.color[2], x.color[3] * fade],
        getWidth: 1,
        widthUnits: 'pixels',
        updateTriggers: { getColor: fade },
      }),
      new PathLayer<Line, PathStyleExtensionProps<Line>>({
        id: 'dis-path-ahead',
        data: lines.ahead,
        getPath: (x) => x.path,
        getColor: (x) => [x.color[0], x.color[1], x.color[2], x.color[3] * fade],
        getWidth: (x) => x.width,
        widthUnits: 'pixels',
        getDashArray: (x) => x.dash,
        dashJustified: true,
        capRounded: true,
        jointRounded: true,
        extensions: [new PathStyleExtension({ dash: true })],
        updateTriggers: { getColor: fade },
      }),
      new PathLayer<Line>({
        id: 'dis-path-glow',
        data: lines.flown,
        getPath: (x) => x.path,
        getColor: (x) => [x.color[0], x.color[1], x.color[2], 50 * fade],
        getWidth: (x) => x.width * 3.4,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
        updateTriggers: { getColor: fade },
      }),
      new PathLayer<Line, PathStyleExtensionProps<Line>>({
        id: 'dis-path',
        data: lines.flown,
        getPath: (x) => x.path,
        getColor: (x) => [x.color[0], x.color[1], x.color[2], x.color[3] * fade],
        getWidth: (x) => x.width,
        widthUnits: 'pixels',
        getDashArray: (x) => x.dash,
        dashJustified: true,
        capRounded: true,
        jointRounded: true,
        extensions: [new PathStyleExtension({ dash: true })],
        updateTriggers: { getColor: fade },
      }),
      new ScatterplotLayer<TimelineEvent & { pos: { lat: number; lon: number } }>({
        id: 'dis-events',
        data: events,
        pickable: true,
        getPosition: (x) => [x.pos.lon, x.pos.lat],
        getRadius: (x) => (x.id === m.focus || x.id === this.hoverEvent ? 8 : 5.5),
        radiusUnits: 'pixels',
        getFillColor: (x) =>
          rgba(
            x.tone === 'danger' ? DANGER : x.tone === 'warn' ? AMBER : ACCENT,
            x.t <= t ? 0.95 * fade : 0.35 * fade,
          ),
        getLineColor: rgba([255, 255, 255], 0.9 * fade),
        stroked: true,
        lineWidthMinPixels: 1.5,
        billboard: true,
        updateTriggers: {
          getRadius: [m.focus, this.hoverEvent],
          getFillColor: [t, fade],
          getLineColor: fade,
        },
      }),
    ];

    if (!crashed) {
      const pulse = reduced ? 0.5 : (now % 1600) / 1600;
      layers.push(
        new ScatterplotLayer<P3>({
          id: 'dis-plane-pulse',
          data: [planePos],
          getPosition: (x) => x,
          getRadius: 10 + pulse * 22,
          radiusUnits: 'pixels',
          getFillColor: rgba(ACCENT, 0.32 * (1 - pulse) * fade),
          billboard: true,
          updateTriggers: { getRadius: pulse, getFillColor: [pulse, fade] },
        }),
        new IconLayer<P3>({
          id: 'dis-plane',
          data: [planePos],
          iconAtlas: planeAtlas().url,
          iconMapping: planeAtlas().mapping,
          getIcon: () => 'plane',
          getPosition: (x) => x,
          getAngle: -screenHeading,
          getSize: 34,
          sizeUnits: 'pixels',
          billboard: true,
          getColor: rgba(sample.status === 'speculative' ? DANGER : WHITE, fade),
          updateTriggers: { getAngle: screenHeading, getColor: [sample.status, fade] },
        }),
      );
    }

    // The impact site: a pulsing ring and glow once the replay reaches the end.
    const impact = d.path[d.path.length - 1]!;
    const impactPos: P3 = [impact.lon, impact.lat, 0];
    const impactAlpha = (crashed ? 1 : 0.4) * fade;
    const ripples = [0, 1, 2].map((i) => {
      const p = reduced ? i / 3 + 0.15 : (now / 3600 + i / 3) % 1;
      return { r: S * 0.3 + p * S * 0.7, a: (1 - p) * 0.55 };
    });
    layers.push(
      new ScatterplotLayer<(typeof ripples)[number]>({
        id: 'dis-ripples',
        data: ripples,
        getPosition: () => impactPos,
        getRadius: (x) => x.r,
        radiusUnits: 'pixels',
        filled: false,
        stroked: true,
        getLineColor: (x) => rgba([255, 160, 140], x.a * impactAlpha),
        lineWidthUnits: 'pixels',
        getLineWidth: 1.4,
        billboard: true,
        updateTriggers: { getRadius: now, getLineColor: [now, impactAlpha] },
      }),
      new ScatterplotLayer<number>({
        id: 'dis-impact-glow',
        data: [0],
        getPosition: () => impactPos,
        getRadius: S * 0.45,
        radiusUnits: 'pixels',
        getFillColor: rgba([255, 110, 40], (crashed ? 0.13 + 0.05 * Math.sin(now / 260) : 0.05) * fade),
        billboard: true,
        updateTriggers: { getRadius: S, getFillColor: [now, crashed, fade] },
      }),
    );

    // Labels.
    const text = (id: string, data: unknown[], props: Record<string, unknown>) =>
      new TextLayer({
        id,
        data,
        fontFamily: FONT,
        fontWeight: 700,
        characterSet: 'auto',
        outlineWidth: 4,
        outlineColor: [OUTLINE[0], OUTLINE[1], OUTLINE[2], OUTLINE[3] * fade],
        fontSettings: { sdf: true, fontSize: 64, buffer: 8 },
        billboard: true,
        updateTriggers: { getColor: fade, outlineColor: fade },
        ...props,
      });
    layers.push(
      text('dis-impact-label', [0], {
        getPosition: () => impactPos,
        getText: () => (crashed ? `${d.flight} · impact site` : 'Impact site'),
        getSize: 13,
        getColor: rgba([255, 214, 200], fade),
        getPixelOffset: [0, S * 0.5 + 10],
        getAlignmentBaseline: 'top',
        updateTriggers: { getText: crashed, getColor: fade, getPixelOffset: S },
      }),
      text('dis-origin-label', [d.origin], {
        getPosition: (x: Disaster['origin']) => [x.pos.lon, x.pos.lat],
        getText: (x: Disaster['origin']) => `${x.code} · ${d.flight}`,
        getSize: 11,
        getColor: rgba(ACCENT, 0.9 * fade),
        getPixelOffset: [0, -14],
        getAlignmentBaseline: 'bottom',
      }),
    );
    if (zoom >= 3.2) {
      layers.push(
        text('dis-event-labels', events, {
          getPosition: (x: TimelineEvent & { pos: { lat: number; lon: number } }) => [x.pos.lon, x.pos.lat],
          getText: (x: TimelineEvent) => `${x.time} ${x.title}`,
          getSize: 10.5,
          getColor: (x: TimelineEvent) =>
            rgba(x.tone === 'danger' ? DANGER : x.tone === 'warn' ? AMBER : WHITE, 0.9 * fade),
          getTextAnchor: 'start',
          getPixelOffset: [9, 0],
          fontWeight: 600,
        }),
      );
    }
    return layers;
  }
}

interface PlaneAtlas {
  url: string;
  mapping: Record<string, { x: number; y: number; width: number; height: number; mask: boolean }>;
}

let atlas: PlaneAtlas | undefined;

/** A tintable plane silhouette for the IconLayer. */
function planeAtlas(): PlaneAtlas {
  if (atlas) return atlas;
  const W = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = W;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.translate(8, 8);
  ctx.scale((W - 16) / 64, (W - 16) / 64);
  ctx.fillStyle = '#fff';
  ctx.fill(new Path2D(SILHOUETTES.widebody));
  ctx.restore();
  atlas = {
    url: canvas.toDataURL('image/png'),
    mapping: { plane: { x: 0, y: 0, width: W, height: W, mask: true } },
  };
  return atlas;
}

/** Camera framing for a disaster: the whole path, or the impact site. */
export function disasterBounds(d: Disaster): Array<[number, number]> {
  const lats = d.path.map((p) => p.lat);
  const lons = d.path.map((p) => p.lon);
  const pad = 0.6;
  return [
    [Math.min(...lons) - pad, Math.min(...lats) - pad],
    [Math.max(...lons) + pad, Math.max(...lats) + pad],
  ];
}

