import type { Layer, PickingInfo } from '@deck.gl/core';
import { PathStyleExtension, type PathStyleExtensionProps } from '@deck.gl/extensions';
import { IconLayer, LineLayer, PathLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers';
import { MapLibreOverlay } from '@deck.gl/maplibre';
import { destinationPoint, greatCirclePoints, type LatLon } from '@flight-tracker/shared';
import type { Map as MlMap } from 'maplibre-gl';
import { altitudeColor, type RGB, type RGBA } from '../map/palette';
import { getSettings } from '../state/settings';
import {
  arcSegment,
  DEBRIS,
  END,
  FLIGHT_PATH,
  HANDSHAKES,
  KEY_POINTS,
  sampleAt,
  SATELLITE,
  SEARCH_AREAS,
  smallCircle,
  TIMELINE,
  WAYPOINTS,
  WRECK,
  type Debris,
  type PathStatus,
  type TimelineEvent,
} from './mh370';
import { getMemorial } from './store';
import { memorialAtlas, WRECK_FIRES } from './wreck';

/** Vertical exaggeration so the altitude profile reads on a globe-sized view. */
export const ALT_EXAGGERATION = 25;
const z = (altFt: number) => altFt * 0.3048 * ALT_EXAGGERATION;

const ACCENT: RGB = [56, 225, 255];
const DANGER: RGB = [255, 77, 109];
const AMBER: RGB = [255, 181, 71];
const VIOLET: RGB = [167, 139, 250];
const WHITE: RGB = [231, 240, 255];
const OUTLINE: RGBA = [3, 8, 18, 235];
const FONT = 'Inter Variable, Inter, system-ui, sans-serif';

const rgba = (c: RGB, a: number): RGBA => [c[0], c[1], c[2], Math.round(Math.max(0, Math.min(1, a)) * 255)];
const mix = (a: RGB, b: RGB, f: number): RGB => [
  a[0] + (b[0] - a[0]) * f,
  a[1] + (b[1] - a[1]) * f,
  a[2] + (b[2] - a[2]) * f,
];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

type P3 = [number, number, number];

interface Run {
  status: PathStatus;
  color: RGB;
  pts: Array<{ t: number; p: P3 }>;
}

/** Splits the path into runs of one status and (quantised) altitude colour so each can be one styled line. */
function buildRuns(): Run[] {
  const runs: Run[] = [];
  let cur: Run | undefined;
  for (let i = 0; i < FLIGHT_PATH.length; i++) {
    const pt = FLIGHT_PATH[i]!;
    const next = FLIGHT_PATH[i + 1];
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

interface Particle {
  spot: number;
  seed: number;
  period: number;
  smoke: boolean;
}

interface Puff {
  pos: P3;
  offset: [number, number];
  size: number;
  color: RGBA;
}

const PARTICLES: Particle[] = (() => {
  const out: Particle[] = [];
  let s = 37;
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 44; i++)
    out.push({ spot: i % 7, seed: rand(), period: 700 + rand() * 650, smoke: false });
  for (let i = 0; i < 30; i++)
    out.push({ spot: i % 7, seed: rand(), period: 4200 + rand() * 3000, smoke: true });
  return out;
})();

const FIRE_HOT: RGB = [255, 244, 200];
const FIRE_MID: RGB = [255, 150, 40];
const FIRE_END: RGB = [190, 40, 20];

const ARC_PATHS = HANDSHAKES.map((a) => ({
  arc: a,
  path: smallCircle(a.center, a.radiusDeg, a.n === 7 ? 12 : 22, a.n === 7 ? 172 : 160, 0.4),
}));

const ARC_LABELS = HANDSHAKES.map((a) => {
  const k = KEY_POINTS.find((p) => p.t === a.t)!;
  const time = new Date(a.t).toISOString().slice(11, 16);
  // Arcs 6 and 7 cross the track beside the wreck, so label them further north-east along the arc.
  const along = a.n >= 6 ? arcSegment(a, -30.6, -30.2)[0] : undefined;
  return {
    pos: along ?? ([k.lon - 0.5, k.lat] as [number, number]),
    text: `${a.n === 7 ? '7th arc' : `Arc ${a.n}`} · ${time}`,
    n: a.n,
    anchor: a.n === 7 ? ('start' as const) : ('end' as const),
  };
});

const SEARCH_STRIPS = SEARCH_AREAS.map((s) => ({
  area: s,
  path: arcSegment(HANDSHAKES[6]!, s.fromLat, s.toLat, (s.outsideNm - s.insideNm) / 2),
  widthM: (s.insideNm + s.outsideNm) * 1852,
}));

const DRIFT = DEBRIS.map((d) => ({
  d,
  path: greatCirclePoints(WRECK, d, 48).map((p) => [p.lon, p.lat] as [number, number]),
}));

const GROUND_TRACK = FLIGHT_PATH.map((p) => [p.lon, p.lat, 0] as P3);

const EVENTS = TIMELINE.filter((e): e is TimelineEvent & { pos: LatLon } => !!e.pos && e.id !== 'end');

/** Renders the MH370 memorial on the globe and drives the replay clock. */
export class MemorialScene {
  private overlay?: MapLibreOverlay;
  private raf = 0;
  private last = 0;
  private started = 0;
  private runsCache = buildRuns();
  private lineKey = '';
  private lines: { ahead: Line[]; flown: Line[]; curtain: Array<{ a: P3; b: P3; color: RGBA }> } = {
    ahead: [],
    flown: [],
    curtain: [],
  };
  private hoverEvent?: string;
  private readonly atlas = memorialAtlas();

  constructor(
    private readonly map: MlMap,
    private readonly onEvent: (ev: TimelineEvent) => void,
  ) {}

  get attached(): boolean {
    return !!this.overlay;
  }

  attach(): void {
    if (this.overlay) return;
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
  }

  private onHover(info: PickingInfo): void {
    const ev = info.layer?.id === 'mem-events' ? (info.object as TimelineEvent | undefined) : undefined;
    this.hoverEvent = ev?.id;
    this.map.getCanvas().style.cursor = ev ? 'pointer' : '';
  }

  private onClick(info: PickingInfo): void {
    if (info.layer?.id === 'mem-events' && info.object) this.onEvent(info.object as TimelineEvent);
  }

  private readonly frame = (ts: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.last ? Math.min(100, ts - this.last) : 0;
    this.last = ts;
    getMemorial().tick(dt);
    try {
      this.overlay?.setProps({ layers: this.layers(ts) });
    } catch (err) {
      console.error('Memorial render failed', err);
    }
  };

  /** Path lines split into flown and not-yet-flown parts at time t. */
  private linesAt(t: number) {
    const key = String(Math.round(t / 1000));
    if (key === this.lineKey) return this.lines;
    this.lineKey = key;
    const flown: Line[] = [];
    const ahead: Line[] = [];
    const curtain: Array<{ a: P3; b: P3; color: RGBA }> = [];
    const now = sampleAt(t);
    const cut: P3 = [now.lon, now.lat, z(now.altFt)];
    for (const r of this.runsCache) {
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
    FLIGHT_PATH.forEach((p, i) => {
      if (i % 3 || p.t > t || p.altFt <= 0) return;
      const c = p.status === 'speculative' ? DANGER : altitudeColor('dark', p.altFt);
      curtain.push({ a: [p.lon, p.lat, 0], b: [p.lon, p.lat, z(p.altFt)], color: rgba(c, 0.16) });
    });
    this.lines = { flown, ahead, curtain };
    return this.lines;
  }

  private layers(ts: number): Layer[] {
    const m = getMemorial();
    const reduced = getSettings().reducedMotion;
    const now = reduced ? 0 : ts;
    const fade = reduced ? 1 : clamp01((ts - this.started - 400) / 2200);
    const zoom = this.map.getZoom();
    const t = m.t;
    const lines = this.linesAt(t);
    const crashed = t >= END - 1000;
    const S = Math.max(64, Math.min(230, 150 * 2 ** ((zoom - 5) * 0.55)));
    const k = S / 150;
    const sample = sampleAt(t);
    const planePos: P3 = [sample.lon, sample.lat, z(sample.altFt)];
    const ahead = destinationPoint(sample, sample.trackDeg, 20_000);
    const a = this.map.project([sample.lon, sample.lat]);
    const b = this.map.project([ahead.lon, ahead.lat]);
    const screenHeading = (Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI;
    const showLabels = zoom >= 2.4;

    const layers: Layer[] = [
      new PathLayer<(typeof SEARCH_STRIPS)[number]>({
        id: 'mem-search',
        data: SEARCH_STRIPS,
        getPath: (d) => d.path,
        getColor: (d) => rgba(d.area.color, 0.13 * fade),
        getWidth: (d) => d.widthM,
        widthUnits: 'meters',
        updateTriggers: { getColor: fade },
      }),
      new PathLayer<(typeof ARC_PATHS)[number], PathStyleExtensionProps<(typeof ARC_PATHS)[number]>>({
        id: 'mem-arcs',
        data: ARC_PATHS,
        getPath: (d) => d.path,
        getColor: (d) => (d.arc.n === 7 ? rgba(DANGER, 0.85 * fade) : rgba(ACCENT, 0.32 * fade)),
        getWidth: (d) => (d.arc.n === 7 ? 2.2 : 1.1),
        widthUnits: 'pixels',
        getDashArray: (d) => (d.arc.n === 7 ? [0, 0] : [5, 4]),
        dashJustified: true,
        extensions: [new PathStyleExtension({ dash: true })],
        updateTriggers: { getColor: fade },
      }),
      new PathLayer<(typeof DRIFT)[number], PathStyleExtensionProps<(typeof DRIFT)[number]>>({
        id: 'mem-drift',
        data: DRIFT,
        getPath: (d) => d.path,
        getColor: (d) => rgba(AMBER, (d.d.status === 'confirmed' ? 0.42 : 0.24) * fade),
        getWidth: 1.2,
        widthUnits: 'pixels',
        getDashArray: [2, 4],
        dashJustified: true,
        extensions: [new PathStyleExtension({ dash: true })],
        updateTriggers: { getColor: fade },
      }),
      new PathLayer<P3[]>({
        id: 'mem-ground-track',
        data: [GROUND_TRACK],
        getPath: (d) => d,
        getColor: rgba(WHITE, 0.16 * fade),
        getWidth: 1,
        widthUnits: 'pixels',
        updateTriggers: { getColor: fade },
      }),
      new LineLayer<(typeof lines.curtain)[number]>({
        id: 'mem-curtain',
        data: lines.curtain,
        getSourcePosition: (d) => d.a,
        getTargetPosition: (d) => d.b,
        getColor: (d) => [d.color[0], d.color[1], d.color[2], d.color[3] * fade],
        getWidth: 1,
        widthUnits: 'pixels',
        updateTriggers: { getColor: fade },
      }),
      new PathLayer<Line, PathStyleExtensionProps<Line>>({
        id: 'mem-path-ahead',
        data: lines.ahead,
        getPath: (d) => d.path,
        getColor: (d) => [d.color[0], d.color[1], d.color[2], d.color[3] * fade],
        getWidth: (d) => d.width,
        widthUnits: 'pixels',
        getDashArray: (d) => d.dash,
        dashJustified: true,
        capRounded: true,
        jointRounded: true,
        extensions: [new PathStyleExtension({ dash: true })],
        updateTriggers: { getColor: fade },
      }),
      new PathLayer<Line>({
        id: 'mem-path-glow',
        data: lines.flown,
        getPath: (d) => d.path,
        getColor: (d) => [d.color[0], d.color[1], d.color[2], 50 * fade],
        getWidth: (d) => d.width * 3.4,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
        updateTriggers: { getColor: fade },
      }),
      new PathLayer<Line, PathStyleExtensionProps<Line>>({
        id: 'mem-path',
        data: lines.flown,
        getPath: (d) => d.path,
        getColor: (d) => [d.color[0], d.color[1], d.color[2], d.color[3] * fade],
        getWidth: (d) => d.width,
        widthUnits: 'pixels',
        getDashArray: (d) => d.dash,
        dashJustified: true,
        capRounded: true,
        jointRounded: true,
        extensions: [new PathStyleExtension({ dash: true })],
        updateTriggers: { getColor: fade },
      }),
      new ScatterplotLayer<Debris>({
        id: 'mem-debris',
        data: DEBRIS,
        getPosition: (d) => [d.lon, d.lat],
        getRadius: (d) => (d.status === 'confirmed' ? 5 : 4),
        radiusUnits: 'pixels',
        getFillColor: (d) => rgba(AMBER, (d.status === 'confirmed' ? 0.95 : 0.6) * fade),
        getLineColor: rgba([20, 12, 4], 0.9 * fade),
        stroked: true,
        lineWidthMinPixels: 1.5,
        billboard: true,
        updateTriggers: { getFillColor: fade, getLineColor: fade },
      }),
      new ScatterplotLayer<LatLon>({
        id: 'mem-waypoints',
        data: WAYPOINTS,
        getPosition: (d) => [d.lon, d.lat],
        getRadius: 3,
        radiusUnits: 'pixels',
        getFillColor: rgba(WHITE, 0.85 * fade),
        billboard: true,
        updateTriggers: { getFillColor: fade },
      }),
      new ScatterplotLayer<TimelineEvent & { pos: LatLon }>({
        id: 'mem-events',
        data: EVENTS,
        pickable: true,
        getPosition: (d) => [d.pos.lon, d.pos.lat],
        getRadius: (d) => (d.id === m.focus || d.id === this.hoverEvent ? 8 : 5.5),
        radiusUnits: 'pixels',
        getFillColor: (d) =>
          rgba(
            d.tone === 'danger' ? DANGER : d.tone === 'warn' ? AMBER : ACCENT,
            d.t <= t ? 0.95 * fade : 0.35 * fade,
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
      new ScatterplotLayer<LatLon>({
        id: 'mem-satellite',
        data: [SATELLITE],
        getPosition: (d) => [d.lon, d.lat],
        getRadius: 7,
        radiusUnits: 'pixels',
        getFillColor: rgba(VIOLET, 0.95 * fade),
        getLineColor: rgba([255, 255, 255], 0.9 * fade),
        stroked: true,
        lineWidthMinPixels: 2,
        billboard: true,
        updateTriggers: { getFillColor: fade, getLineColor: fade },
      }),
    ];

    // Satellite "handshake": a beam from the satellite to the aircraft around each logged exchange.
    const hs = HANDSHAKES.find((h) => Math.abs(h.t - t) < 5 * 60_000);
    if (hs && !crashed) {
      const a = (1 - Math.abs(hs.t - t) / (5 * 60_000)) * fade;
      layers.push(
        new LineLayer<number>({
          id: 'mem-beam',
          data: [0],
          getSourcePosition: () => [SATELLITE.lon, SATELLITE.lat, 0],
          getTargetPosition: () => planePos,
          getColor: rgba(VIOLET, 0.85 * a),
          getWidth: 2,
          widthUnits: 'pixels',
          updateTriggers: { getTargetPosition: t, getColor: a },
        }),
      );
    }

    if (!crashed) {
      const pulse = reduced ? 0.5 : (now % 1600) / 1600;
      layers.push(
        new ScatterplotLayer<P3>({
          id: 'mem-plane-pulse',
          data: [planePos],
          getPosition: (d) => d,
          getRadius: 10 + pulse * 22,
          radiusUnits: 'pixels',
          getFillColor: rgba(ACCENT, 0.32 * (1 - pulse) * fade),
          billboard: true,
          updateTriggers: { getRadius: pulse, getFillColor: [pulse, fade] },
        }),
        new IconLayer<P3>({
          id: 'mem-plane',
          data: [planePos],
          iconAtlas: this.atlas.url,
          iconMapping: this.atlas.mapping,
          getIcon: () => 'plane',
          getPosition: (d) => d,
          getAngle: -screenHeading,
          getSize: 34,
          sizeUnits: 'pixels',
          // Pixel-sized flat icons don't render on the globe, so billboard and turn it to the on-screen heading.
          billboard: true,
          getColor: rgba(sample.status === 'speculative' ? DANGER : WHITE, fade),
          updateTriggers: { getAngle: screenHeading, getColor: [sample.status, fade] },
        }),
      );
    }

    // The wreck: ripples, glow, the broken aircraft and, once the replay reaches the end, fire and smoke.
    const wreckPos: P3 = [WRECK.lon, WRECK.lat, 0];
    const wreckAlpha = (crashed ? 1 : 0.4) * fade;
    const ripples = [0, 1, 2].map((i) => {
      const p = reduced ? i / 3 + 0.15 : (now / 3600 + i / 3) % 1;
      return { r: S * 0.32 + p * S * 0.75, a: (1 - p) * 0.55 };
    });
    layers.push(
      new ScatterplotLayer<(typeof ripples)[number]>({
        id: 'mem-ripples',
        data: ripples,
        getPosition: () => wreckPos,
        getRadius: (d) => d.r,
        radiusUnits: 'pixels',
        filled: false,
        stroked: true,
        getLineColor: (d) => rgba([200, 230, 255], d.a * wreckAlpha),
        lineWidthUnits: 'pixels',
        getLineWidth: 1.4,
        billboard: true,
        updateTriggers: { getRadius: now, getLineColor: [now, wreckAlpha] },
      }),
      new ScatterplotLayer<number>({
        id: 'mem-wreck-glow',
        data: [0],
        getPosition: () => wreckPos,
        getRadius: S * 0.5,
        radiusUnits: 'pixels',
        getFillColor: rgba([255, 110, 40], (crashed ? 0.13 + 0.05 * Math.sin(now / 260) : 0.05) * fade),
        billboard: true,
        updateTriggers: { getRadius: S, getFillColor: [now, crashed, fade] },
      }),
      new IconLayer<number>({
        id: 'mem-wreck',
        data: [0],
        iconAtlas: this.atlas.url,
        iconMapping: this.atlas.mapping,
        getIcon: () => 'wreck',
        getPosition: () => wreckPos,
        getSize: S,
        sizeUnits: 'pixels',
        billboard: true,
        getColor: [255, 255, 255, Math.round(255 * wreckAlpha)],
        updateTriggers: { getSize: S, getColor: wreckAlpha },
      }),
    );
    if (crashed) {
      const puffs = this.particles(now, S, k, wreckPos, fade);
      layers.push(
        new IconLayer<Puff>({
          id: 'mem-smoke',
          data: puffs.smoke,
          iconAtlas: this.atlas.url,
          iconMapping: this.atlas.mapping,
          getIcon: () => 'puff',
          getPosition: (d) => d.pos,
          getPixelOffset: (d) => d.offset,
          getSize: (d) => d.size,
          sizeUnits: 'pixels',
          billboard: true,
          getColor: (d) => d.color,
        }),
        new IconLayer<Puff>({
          id: 'mem-fire',
          data: puffs.fire,
          iconAtlas: this.atlas.url,
          iconMapping: this.atlas.mapping,
          getIcon: () => 'puff',
          getPosition: (d) => d.pos,
          getPixelOffset: (d) => d.offset,
          getSize: (d) => d.size,
          sizeUnits: 'pixels',
          billboard: true,
          getColor: (d) => d.color,
        }),
      );
    }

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
      text('mem-wreck-label', [0], {
        getPosition: () => wreckPos,
        getText: () => (crashed ? 'MH370 · presumed resting place' : 'Presumed resting place'),
        getSize: 13,
        getColor: rgba([255, 214, 200], fade),
        getPixelOffset: [0, S * 0.5 + 10],
        getAlignmentBaseline: 'top',
        updateTriggers: { getText: crashed, getColor: fade, getPixelOffset: S },
      }),
      text('mem-wreck-sub', [0], {
        getPosition: () => wreckPos,
        getText: () => '35.6°S 92.8°E · CSIRO drift model · never found',
        getSize: 10.5,
        getColor: rgba([200, 210, 230], 0.85 * fade),
        getPixelOffset: [0, S * 0.5 + 28],
        getAlignmentBaseline: 'top',
        fontWeight: 600,
        updateTriggers: { getColor: fade, getPixelOffset: S },
      }),
      text('mem-sat-label', [SATELLITE], {
        getPosition: (d: LatLon) => [d.lon, d.lat],
        getText: () => 'Inmarsat-3 F1 · 64.5°E',
        getSize: 11,
        getColor: rgba(VIOLET, fade),
        getPixelOffset: [0, -16],
        getAlignmentBaseline: 'bottom',
      }),
    );
    if (showLabels) {
      layers.push(
        text('mem-arc-labels', ARC_LABELS, {
          getPosition: (d: (typeof ARC_LABELS)[number]) => d.pos,
          getText: (d: (typeof ARC_LABELS)[number]) => d.text,
          getSize: (d: (typeof ARC_LABELS)[number]) => (d.n === 7 ? 12 : 10),
          getColor: (d: (typeof ARC_LABELS)[number]) =>
            d.n === 7 ? rgba(DANGER, fade) : rgba(ACCENT, 0.75 * fade),
          getTextAnchor: (d: (typeof ARC_LABELS)[number]) => d.anchor,
          getPixelOffset: (d: (typeof ARC_LABELS)[number]) => (d.anchor === 'start' ? [8, 0] : [-6, 0]),
        }),
        text('mem-waypoint-labels', WAYPOINTS, {
          getPosition: (d: LatLon) => [d.lon, d.lat],
          getText: (d: { name: string }) => d.name,
          getSize: 10.5,
          getColor: rgba(WHITE, 0.85 * fade),
          getTextAnchor: 'start',
          getPixelOffset: [8, 0],
          fontWeight: 600,
        }),
        text('mem-debris-labels', DEBRIS, {
          getPosition: (d: Debris) => [d.lon, d.lat],
          getText: (d: Debris) => d.item,
          getSize: 10,
          getColor: rgba(AMBER, 0.9 * fade),
          getTextAnchor: 'start',
          getPixelOffset: [9, 0],
          fontWeight: 600,
        }),
        text('mem-search-labels', SEARCH_STRIPS, {
          getPosition: (d: (typeof SEARCH_STRIPS)[number]) => d.path[0] ?? [0, 0],
          getText: (d: (typeof SEARCH_STRIPS)[number]) => `${d.area.name} · ${d.area.period}`,
          getSize: 10,
          getColor: (d: (typeof SEARCH_STRIPS)[number]) => rgba(d.area.color, 0.9 * fade),
          getTextAnchor: 'start',
          // Several searches start at almost the same latitude; stagger their labels.
          getPixelOffset: (_: unknown, { index }: { index: number }) => [14, (index - 1) * 11],
          fontWeight: 600,
        }),
      );
    }
    const focus = EVENTS.find((e) => e.id === (this.hoverEvent ?? m.focus));
    if (focus) {
      layers.push(
        text('mem-event-label', [focus], {
          getPosition: (d: (typeof EVENTS)[number]) => [d.pos.lon, d.pos.lat],
          getText: (d: TimelineEvent) => `${d.time} UTC  ${d.title.replace(/[“”]/g, '"')}`,
          getSize: 12,
          getColor: rgba(WHITE, fade),
          getTextAnchor: 'start',
          getPixelOffset: [12, -12],
          getAlignmentBaseline: 'bottom',
          updateTriggers: { getText: focus.id, getColor: fade },
        }),
      );
    }
    return layers;
  }

  /** Flames and smoke rising from the burning spots of the wreck artwork; deterministic in time. */
  private particles(
    now: number,
    S: number,
    k: number,
    pos: P3,
    fade: number,
  ): { fire: Puff[]; smoke: Puff[] } {
    const fire: Puff[] = [];
    const smoke: Puff[] = [];
    for (const p of PARTICLES) {
      const spot = WRECK_FIRES[p.spot];
      if (!spot) continue;
      const ph = (now / p.period + p.seed) % 1;
      const x = spot.x * S;
      const y = spot.y * S;
      if (p.smoke) {
        const a = Math.sin(Math.PI * ph) * 0.42 * fade;
        smoke.push({
          pos,
          offset: [x + (ph * ph * 46 + Math.sin(p.seed * 20 + ph * 4) * 5) * k, y - ph * 96 * k],
          size: (16 + ph * 46) * k * spot.size,
          color: rgba(mix([92, 86, 84], [150, 155, 165], ph), a),
        });
      } else {
        const c =
          ph < 0.35 ? mix(FIRE_HOT, FIRE_MID, ph / 0.35) : mix(FIRE_MID, FIRE_END, (ph - 0.35) / 0.65);
        fire.push({
          pos,
          offset: [x + Math.sin(p.seed * 30 + ph * 7) * 3.2 * k, y - ph * 30 * k * spot.size],
          size: (15 - ph * 9) * k * spot.size,
          color: rgba(c, (1 - ph) ** 1.3 * 0.95 * fade),
        });
      }
    }
    return { fire, smoke };
  }
}
