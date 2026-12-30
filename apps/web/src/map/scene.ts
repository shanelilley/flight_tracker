import { WebMercatorViewport, type Layer, type PickingInfo } from '@deck.gl/core';
import { PathStyleExtension, type PathStyleExtensionProps } from '@deck.gl/extensions';
import {
  IconLayer,
  LineLayer,
  PathLayer,
  ScatterplotLayer,
  SolidPolygonLayer,
  TextLayer,
} from '@deck.gl/layers';
import { MapLibreOverlay } from '@deck.gl/maplibre';
import { SimpleMeshLayer } from '@deck.gl/mesh-layers';
import {
  circleRing,
  destinationPoint,
  distanceM,
  greatCirclePoints,
  nmToM,
  type AircraftTrace,
  type Airport,
  type FlightRoute,
  type LatLon,
} from '@flight-tracker/shared';
import type { Map as MlMap } from 'maplibre-gl';
import { api } from '../lib/api';
import { altText, displayName, speedText } from '../lib/format';
import { useTheme, type ResolvedTheme } from '../lib/theme';
import { slicePrediction } from '../live/motion';
import { currentPose, live, serverNow, sweep, trackAlpha, useLive, type Track } from '../live/store';
import { prefetchRoutes, routeCache } from '../state/enrich';
import { getSettings } from '../state/settings';
import { getUi } from '../state/ui';
import { buildIconAtlas } from './icons';
import { lookFor, type Look } from './look';
import { LiveryMeshLayer, liveryModel, liverySkin } from './liveryModel';
import { getMeshes, MESH_FOR_CLASS, REAL_LENGTH_M, type MeshKind } from './meshes';
import { altitudeColor, SCENE_PALETTES, type RGB, type RGBA } from './palette';
import { artIcon, haloIcon } from './planeArt';
import { rangeRings } from './rings';

const FT_TO_M = 0.3048;
const EARTH_CIRC = 40_075_016.686;
const ICON_PX = 38;
/** Livery models carry more detail than silhouettes, so they're drawn a little larger. */
const ART_SCALE = 1.3;
const LABEL_HZ = 4;
const TRAIL_HZ = 4;

interface Item {
  t: Track;
  hex: string;
  pos: [number, number, number];
  ground: [number, number, number];
  angle: number;
  track: number;
  color: RGB;
  alpha: number;
  size: number;
  selected: boolean;
  hot: boolean;
  bank: number;
  pitch: number;
  /** Airline-livery scale model, when the livery style is on and the class has one. */
  look?: Look;
}

interface LabelItem {
  item: Item;
  text: string;
}

type Pos = [number, number] | [number, number, number];

interface PathItem {
  path: Pos[];
  colors: RGBA[];
  width: number;
}

interface RouteItem {
  path: Pos[];
  color: RGBA;
  dashed: boolean;
  width: number;
}

interface Endpoint {
  pos: [number, number];
  label: string;
  color: RGBA;
}

const withAlpha = (c: RGB, a: number): RGBA => [
  c[0],
  c[1],
  c[2],
  Math.round(Math.max(0, Math.min(1, a)) * 255),
];

/** Renders aircraft, trails, predictions, routes and range rings on top of the MapLibre basemap. */
export class FlightScene {
  private overlay?: MapLibreOverlay;
  private raf = 0;
  private lastFrame = 0;
  private lastTrail = 0;
  private lastLabel = 0;
  private trails: PathItem[] = [];
  private labelSet = new Set<string>();
  private labels: LabelItem[] = [];
  private airports: Airport[] = [];
  private airportAbort?: AbortController;
  private airportTimer?: ReturnType<typeof setTimeout>;
  private trace?: AircraftTrace;
  private traceKey = '';
  private tracePaths: PathItem[] = [];
  private staticKey = '';
  private staticLayers: Layer[] = [];
  private routeLayers: { paths: RouteItem[]; ends: Endpoint[] } = { paths: [], ends: [] };
  private lastRouteBuild = 0;
  private hoveredHex?: string;
  private readonly atlas = buildIconAtlas();

  constructor(private readonly map: MlMap) {}

  get attached(): boolean {
    return !!this.overlay;
  }

  attach(): void {
    if (this.overlay) return;
    this.overlay = new MapLibreOverlay({
      interleaved: false,
      layers: [],
      pickingRadius: 8,
      useDevicePixels: true,
      onHover: (info) => this.onHover(info),
      onClick: (info) => this.onClick(info),
    });
    this.map.addControl(this.overlay);
    this.map.on('moveend', this.onMoveEnd);
    this.map.on('dragstart', this.onDragStart);
    this.onMoveEnd();
    this.raf = requestAnimationFrame(this.frame);
  }

  detach(): void {
    cancelAnimationFrame(this.raf);
    this.map.off('moveend', this.onMoveEnd);
    this.map.off('dragstart', this.onDragStart);
    if (this.overlay) {
      this.map.removeControl(this.overlay);
      this.overlay.finalize();
      this.overlay = undefined;
    }
  }

  setTrace(trace: AircraftTrace | undefined): void {
    this.trace = trace;
  }

  /** Recompute airports for the current viewport (debounced). */
  private readonly onMoveEnd = (): void => {
    clearTimeout(this.airportTimer);
    this.airportTimer = setTimeout(() => void this.loadAirports(), 250);
  };

  private readonly onDragStart = (): void => {
    getUi().setFollow(false);
  };

  private async loadAirports(): Promise<void> {
    if (!getSettings().showAirports || this.map.getZoom() < 4.5) {
      this.airports = [];
      return;
    }
    const b = this.map.getBounds();
    const padLat = (b.getNorth() - b.getSouth()) * 0.15;
    const padLon = (b.getEast() - b.getWest()) * 0.15;
    this.airportAbort?.abort();
    const ac = new AbortController();
    this.airportAbort = ac;
    try {
      this.airports = await api.airports(
        {
          south: Math.max(-90, b.getSouth() - padLat),
          north: Math.min(90, b.getNorth() + padLat),
          west: b.getWest() - padLon,
          east: b.getEast() + padLon,
        },
        this.map.getZoom() >= 8.5,
        ac.signal,
      );
      this.staticKey = '';
    } catch {
      // Aborted or offline; keep the previous set.
    }
  }

  private onHover(info: PickingInfo): void {
    const obj = info.object as { hex?: string } | undefined;
    const hex = obj?.hex;
    this.hoveredHex = hex;
    this.map.getCanvas().style.cursor = hex ? 'pointer' : '';
    getUi().setHovered(hex ? { hex, x: info.x, y: info.y } : undefined);
  }

  private onClick(info: PickingInfo): void {
    const obj = info.object as { hex?: string } | undefined;
    const ui = getUi();
    if (obj?.hex) ui.select(obj.hex === ui.selected ? undefined : obj.hex);
    else if (ui.selected) ui.select(undefined);
  }

  private readonly frame = (ts: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const reduced = getSettings().reducedMotion;
    if (reduced && ts - this.lastFrame < 1000) return;
    this.lastFrame = ts;
    try {
      this.render(ts);
    } catch (err) {
      console.error('Scene render failed', err);
    }
  };

  private render(ts: number): void {
    if (!this.overlay) return;
    const now = serverNow();
    if (sweep(now)) useLive.setState((s) => ({ version: s.version + 1 }));

    const settings = getSettings();
    const ui = getUi();
    const theme = useTheme.getState().theme;
    const pal = SCENE_PALETTES[theme];
    const is3d = ui.view === '3d';
    const zoom = this.map.getZoom();
    const loc = ui.location;
    const reduced = settings.reducedMotion;

    // --- Aircraft items --------------------------------------------------------------------
    const items: Item[] = [];
    const zoomSize = Math.max(0.62, Math.min(1.15, 0.62 + (zoom - 6) * 0.09));
    const artZoom = Math.max(0.62, Math.min(1.45, 0.62 + (zoom - 6) * 0.11));
    const liveries = settings.aircraftStyle === 'livery';
    for (const t of live.tracks.values()) {
      if (!settings.showGround && t.ac.onGround) continue;
      const pose = currentPose(t, now);
      t.pose = pose;
      const alpha = trackAlpha(t, now);
      if (alpha <= 0.01) continue;
      // In the cockpit view the selected aircraft is the camera itself: don't draw it.
      const selected = ui.selected === t.hex && !ui.cockpit;
      const hot = selected || ui.highlight === t.hex || this.hoveredHex === t.hex;
      const altM = (pose.altFt ?? 0) * FT_TO_M * settings.altitudeScale3d;
      const z = is3d && !t.ac.onGround ? altM : 0;
      const color = t.emergency ? pal.danger : altitudeColor(theme, pose.altFt, t.ac.onGround);
      const rate = t.ac.trackRateDps ?? 0;
      const speedMs = (t.ac.gsKt ?? 0) * 0.5144;
      const bank =
        t.ac.rollDeg ??
        Math.max(-35, Math.min(35, (Math.atan((speedMs * rate * Math.PI) / 180 / 9.81) * 180) / Math.PI));
      const vr = (t.ac.geomRateFpm ?? t.ac.baroRateFpm ?? 0) / 196.85;
      const pitch =
        speedMs > 20 ? -Math.max(-15, Math.min(15, (Math.atan2(vr, speedMs) * 180) / Math.PI)) : 0;
      const look = liveries ? lookFor(t) : undefined;
      items.push({
        t,
        hex: t.hex,
        pos: [pose.lon, pose.lat, z],
        ground: [pose.lon, pose.lat, 0],
        angle: -pose.trackDeg,
        track: pose.trackDeg,
        color,
        alpha,
        size:
          (look && !is3d ? ICON_PX * ART_SCALE * artZoom : ICON_PX * zoomSize) *
          t.scale *
          (selected ? 1.22 : 1),
        selected,
        hot,
        bank: t.ac.onGround ? 0 : bank,
        pitch: t.ac.onGround ? 0 : pitch,
        look,
      });
    }
    // Draw the selected aircraft last so it sits on top.
    items.sort((a, b) => Number(a.hot) - Number(b.hot) || a.pos[2] - b.pos[2]);

    // --- Follow the selected aircraft --------------------------------------------------------
    if (ui.follow && ui.selected && !ui.cockpit) {
      const sel = live.tracks.get(ui.selected);
      if (sel && !this.map.isMoving()) this.map.jumpTo({ center: [sel.pose.lon, sel.pose.lat] });
    }

    // --- Trails (rebuilt at a lower rate) ---------------------------------------------------
    if (ts - this.lastTrail > 1000 / TRAIL_HZ || reduced) {
      this.lastTrail = ts;
      this.trails = this.buildTrails(items, theme, is3d, now);
    }

    // --- Labels (decluttered at a lower rate) -----------------------------------------------
    if (ts - this.lastLabel > 1000 / LABEL_HZ || reduced) {
      this.lastLabel = ts;
      this.labelSet = this.declutter(items, loc, is3d);
    }
    const labels: LabelItem[] = [];
    if (settings.labelMode !== 'none') {
      for (const it of items) {
        if (ui.cockpit && it.hex === ui.selected) continue; // the camera is inside it
        if (!this.labelSet.has(it.hex) && !it.selected) continue;
        const name = displayName(it.t.ac);
        let text = name;
        if (settings.labelMode === 'detailed' || it.selected) {
          const alt = altText(it.t.pose.altFt, settings.units, it.t.ac.onGround);
          const fl = alt.fl ?? `${alt.text}${alt.unit ? ` ${alt.unit}` : ''}`;
          text = `${name}\n${fl} · ${speedText(it.t.ac.gsKt, settings.units)}`;
        }
        labels.push({ item: it, text });
      }
    }
    this.labels = labels;

    // --- Predictions -----------------------------------------------------------------------
    const predictions: PathItem[] = [];
    if (settings.showPredictions && settings.predictionMinutes > 0) {
      const h = settings.predictionMinutes * 60;
      for (const it of items) {
        if (it.t.ac.onGround) continue;
        if (items.length > 150 && !it.hot) continue;
        const pts = slicePrediction(it.t.pred, it.t.pose, now, h);
        if (pts.length < 2) continue;
        const path = pts.map((p): Pos => [
          p[0],
          p[1],
          is3d ? (p[2] ?? 0) * FT_TO_M * settings.altitudeScale3d : 0,
        ]);
        const n = path.length;
        predictions.push({
          path,
          colors: path.map((_, i) =>
            withAlpha(it.color, (it.hot ? 0.95 : 0.6) * it.alpha * (1 - (i / n) * 0.75)),
          ),
          width: it.hot ? 2.6 : 1.6,
        });
      }
    }

    // --- Routes ----------------------------------------------------------------------------
    if (ts - this.lastRouteBuild > 500) {
      this.lastRouteBuild = ts;
      this.buildRoutes(items, theme, settings.showRoutes, ui.selected);
    }

    // --- Selected trace -------------------------------------------------------------------
    const traceKey = `${this.trace?.hex ?? ''}:${this.trace?.fetchedAt ?? 0}:${theme}:${is3d}:${settings.altitudeScale3d}`;
    if (traceKey !== this.traceKey) {
      this.traceKey = traceKey;
      this.tracePaths = this.buildTrace(theme, is3d, settings.altitudeScale3d);
    }
    const showTrace = !!this.trace && this.trace.hex === ui.selected;

    // --- Static decorations ---------------------------------------------------------------
    const staticKey = `${loc?.lat}:${loc?.lon}:${loc?.radiusNm}:${settings.units}:${theme}:${settings.showRangeRings}:${settings.showAirports}:${this.airports.length}:${Math.round(zoom * 2)}`;
    if (staticKey !== this.staticKey) {
      this.staticKey = staticKey;
      this.staticLayers = this.buildStatic(theme, zoom);
    }

    // --- Layers ----------------------------------------------------------------------------
    const layers: Layer[] = [...this.staticLayers];
    if (loc && settings.showRangeRings && !reduced) layers.push(this.sweepLayer(loc, theme, now));
    if (showTrace)
      layers.push(
        new PathLayer<PathItem>({
          id: 'trace',
          data: this.tracePaths,
          getPath: (d) => d.path,
          getColor: (d) => d.colors,
          getWidth: (d) => d.width,
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
          wrapLongitude: true,
        }),
      );
    layers.push(
      new PathLayer<PathItem>({
        id: 'trails',
        data: this.trails,
        getPath: (d) => d.path,
        getColor: (d) => d.colors,
        getWidth: (d) => d.width,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
      }),
    );
    layers.push(...this.routeLayersFor(pal));
    layers.push(
      new PathLayer<PathItem, PathStyleExtensionProps<PathItem>>({
        id: 'predictions',
        data: predictions,
        getPath: (d) => d.path,
        getColor: (d) => d.colors,
        getWidth: (d) => d.width,
        widthUnits: 'pixels',
        capRounded: true,
        getDashArray: [3, 2.5],
        dashJustified: true,
        extensions: [new PathStyleExtension({ dash: true })],
      }),
    );
    if (loc) layers.push(...this.observerLayers(loc, theme, now, reduced));
    if (is3d) layers.push(...this.layers3d(items, pal, zoom, now, reduced));
    else layers.push(...this.layers2d(items, theme, now, reduced));
    layers.push(...this.pulseLayers(items, pal, now, reduced));
    layers.push(this.labelLayer(theme));

    this.overlay.setProps({ layers });
    if (settings.showRoutes === 'all')
      prefetchRoutes(items.filter((i) => !i.t.ac.onGround).map((i) => i.hex));
  }

  // -----------------------------------------------------------------------------------------

  private buildTrails(items: Item[], theme: ResolvedTheme, is3d: boolean, now: number): PathItem[] {
    const s = getSettings();
    if (s.trailMinutes <= 0) return [];
    const out: PathItem[] = [];
    const cutoff = now - s.trailMinutes * 60_000;
    for (const it of items) {
      const trail = it.t.trail;
      if (trail.length === 0) continue;
      const path: Pos[] = [];
      const colors: RGBA[] = [];
      const pts = trail.filter((p) => p[3] >= cutoff);
      const n = pts.length + 1;
      pts.forEach((p, i) => {
        path.push([p[0], p[1], is3d ? (p[2] ?? 0) * FT_TO_M * s.altitudeScale3d : 0]);
        const f = (i + 1) / n;
        colors.push(
          withAlpha(
            altitudeColor(theme, p[2], it.t.ac.onGround),
            (0.06 + 0.8 * f * f) * it.alpha * (it.hot ? 1 : 0.85),
          ),
        );
      });
      path.push(it.pos);
      colors.push(withAlpha(it.color, 0.9 * it.alpha));
      if (path.length < 2) continue;
      out.push({ path, colors, width: it.hot ? 3.4 : 2.2 });
    }
    return out;
  }

  private buildTrace(theme: ResolvedTheme, is3d: boolean, altScale: number): PathItem[] {
    const tr = this.trace;
    if (!tr || tr.points.length < 2) return [];
    let start = 0;
    tr.points.forEach((p, i) => {
      if (p.newLeg) start = i;
    });
    const pts = tr.points.slice(start);
    const path = pts.map((p): Pos => [p.lon, p.lat, is3d ? (p.altFt ?? 0) * FT_TO_M * altScale : 0]);
    const colors = pts.map((p) => withAlpha(altitudeColor(theme, p.altFt, p.altFt === 0), 0.7));
    return [
      { path, colors: colors.map((c) => [c[0], c[1], c[2], 60] as RGBA), width: 9 },
      { path, colors, width: 3 },
    ];
  }

  private buildRoutes(
    items: Item[],
    theme: ResolvedTheme,
    mode: 'none' | 'selected' | 'all',
    selected?: string,
  ): void {
    const pal = SCENE_PALETTES[theme];
    const paths: RouteItem[] = [];
    const ends = new Map<string, Endpoint>();
    if (mode === 'none') {
      this.routeLayers = { paths, ends: [] };
      return;
    }
    const targets =
      mode === 'all' ? items.filter((i) => !i.t.ac.onGround) : items.filter((i) => i.hex === selected);
    for (const it of targets) {
      const r = routeCache.get(it.hex);
      if (!r) continue;
      this.addRoute(r, it, pal, paths, ends, it.hex === selected || mode === 'selected');
    }
    this.routeLayers = { paths, ends: [...ends.values()] };
  }

  private addRoute(
    r: FlightRoute,
    it: Item,
    pal: (typeof SCENE_PALETTES)['dark'],
    paths: RouteItem[],
    ends: Map<string, Endpoint>,
    strong: boolean,
  ): void {
    const here: LatLon = { lat: it.t.pose.lat, lon: it.t.pose.lon };
    const suspect = r.confidence === 'suspect';
    const a = strong ? 1 : 0.35;
    if (r.origin) {
      const pts = greatCirclePoints(r.origin, here, 64).map((p): Pos => [p.lon, p.lat]);
      paths.push({
        path: pts,
        color: [pal.route[0], pal.route[1], pal.route[2], Math.round(pal.route[3] * a * (suspect ? 0.5 : 1))],
        dashed: false,
        width: strong ? 2.4 : 1.2,
      });
      const code = r.origin.iata ?? r.origin.icao ?? '';
      ends.set(`o:${code}`, {
        pos: [r.origin.lon, r.origin.lat],
        label: code,
        color: [pal.route[0], pal.route[1], pal.route[2], 255],
      });
    }
    if (r.destination) {
      const pts = greatCirclePoints(here, r.destination, 64).map((p): Pos => [p.lon, p.lat]);
      paths.push({
        path: pts,
        color: [
          pal.routeAhead[0],
          pal.routeAhead[1],
          pal.routeAhead[2],
          Math.round(pal.routeAhead[3] * a * (suspect ? 0.5 : 1)),
        ],
        dashed: true,
        width: strong ? 2.4 : 1.2,
      });
      const code = r.destination.iata ?? r.destination.icao ?? '';
      ends.set(`d:${code}`, {
        pos: [r.destination.lon, r.destination.lat],
        label: code,
        color: [pal.routeAhead[0], pal.routeAhead[1], pal.routeAhead[2], 255],
      });
    }
  }

  private routeLayersFor(pal: (typeof SCENE_PALETTES)['dark']): Layer[] {
    const { paths, ends } = this.routeLayers;
    if (paths.length === 0) return [];
    return [
      new PathLayer<RouteItem>({
        id: 'routes-solid',
        data: paths.filter((p) => !p.dashed),
        getPath: (d) => d.path,
        getColor: (d) => d.color,
        getWidth: (d) => d.width,
        widthUnits: 'pixels',
        wrapLongitude: true,
        capRounded: true,
      }),
      new PathLayer<RouteItem, PathStyleExtensionProps<RouteItem>>({
        id: 'routes-ahead',
        data: paths.filter((p) => p.dashed),
        getPath: (d) => d.path,
        getColor: (d) => d.color,
        getWidth: (d) => d.width,
        widthUnits: 'pixels',
        wrapLongitude: true,
        getDashArray: [5, 4],
        dashJustified: true,
        extensions: [new PathStyleExtension({ dash: true })],
      }),
      new ScatterplotLayer<Endpoint>({
        id: 'route-ends',
        data: ends,
        getPosition: (d) => d.pos,
        getRadius: 5,
        radiusUnits: 'pixels',
        getFillColor: (d) => d.color,
        stroked: true,
        getLineColor: pal.labelBg,
        lineWidthUnits: 'pixels',
        getLineWidth: 2,
      }),
      new TextLayer<Endpoint>({
        id: 'route-ends-label',
        data: ends,
        getPosition: (d) => d.pos,
        getText: (d) => d.label,
        getSize: 12,
        getColor: pal.labelText,
        getPixelOffset: [0, -16],
        fontFamily: 'Inter Variable, Inter, system-ui, sans-serif',
        fontWeight: 700,
        background: true,
        getBackgroundColor: pal.labelBg,
        getBorderColor: (d) => d.color,
        getBorderWidth: 1,
        backgroundPadding: [6, 3],
        backgroundBorderRadius: 6,
        characterSet: 'auto',
      }),
    ];
  }

  private buildStatic(theme: ResolvedTheme, zoom: number): Layer[] {
    const s = getSettings();
    const loc = getUi().location;
    const pal = SCENE_PALETTES[theme];
    const layers: Layer[] = [];
    if (loc && s.showRangeRings) {
      const center = { lat: loc.lat, lon: loc.lon };
      const rings = rangeRings(loc.radiusNm, s.units);
      const outer = circleRing(center, nmToM(loc.radiusNm), 180);
      layers.push(
        new SolidPolygonLayer({
          id: 'coverage',
          data: [{ polygon: outer }],
          getPolygon: (d: { polygon: Pos[] }) => d.polygon,
          getFillColor: pal.coverage,
        }),
        new PathLayer({
          id: 'rings',
          data: rings.map((r) => ({ path: circleRing(center, nmToM(r.nm), 160), outer: r.outer })),
          getPath: (d: { path: Pos[] }) => d.path,
          getColor: (d: { outer: boolean }) => (d.outer ? pal.ringStrong : pal.ring),
          getWidth: (d: { outer: boolean }) => (d.outer ? 1.6 : 1),
          widthUnits: 'pixels',
          getDashArray: (d: { outer: boolean }) => (d.outer ? [0, 0] : [4, 4]),
          dashJustified: true,
          extensions: [new PathStyleExtension({ dash: true })],
        }),
      );
      const radiusM = nmToM(loc.radiusNm);
      const ticks: Array<{ from: Pos; to: Pos; major: boolean }> = [];
      for (let deg = 0; deg < 360; deg += 10) {
        const major = deg % 30 === 0;
        const a = destinationPoint(center, deg, radiusM);
        const b = destinationPoint(center, deg, radiusM * (major ? 1.035 : 1.018));
        ticks.push({ from: [a.lon, a.lat], to: [b.lon, b.lat], major });
      }
      layers.push(
        new LineLayer({
          id: 'compass-ticks',
          data: ticks,
          getSourcePosition: (d: (typeof ticks)[number]) => d.from,
          getTargetPosition: (d: (typeof ticks)[number]) => d.to,
          getColor: (d: (typeof ticks)[number]) => (d.major ? pal.ringStrong : pal.ring),
          getWidth: (d: (typeof ticks)[number]) => (d.major ? 1.6 : 1),
          widthUnits: 'pixels',
        }),
      );
      const ringLabels = rings.map((r) => {
        const p = destinationPoint(center, 135, nmToM(r.nm));
        return { pos: [p.lon, p.lat], text: r.label, outer: r.outer };
      });
      const cardinals = (['N', 'E', 'S', 'W'] as const).map((c, i) => {
        const p = destinationPoint(center, i * 90, radiusM * 1.075);
        return { pos: [p.lon, p.lat], text: c, outer: true };
      });
      layers.push(
        new TextLayer({
          id: 'ring-labels',
          data: [...ringLabels, ...cardinals],
          getPosition: (d: { pos: number[] }) => d.pos as [number, number],
          getText: (d: { text: string }) => d.text,
          getSize: (d: { text: string }) => (d.text.length === 1 ? 13 : 11),
          getColor: pal.ringLabel,
          fontFamily: 'Inter Variable, Inter, system-ui, sans-serif',
          fontWeight: 700,
          characterSet: 'auto',
          outlineWidth: 4,
          outlineColor: theme === 'dark' ? [4, 9, 20, 230] : [255, 255, 255, 230],
          fontSettings: { sdf: true, fontSize: 64, buffer: 8 },
        }),
      );
    }
    if (s.showAirports && this.airports.length) {
      const visible = this.airports.filter((a) => {
        if (a.type === 'large_airport') return zoom >= 4.5;
        if (a.type === 'medium_airport') return zoom >= 7;
        if (a.type === 'heliport') return zoom >= 11;
        return zoom >= 9.5;
      });
      const showNames = zoom >= 10;
      layers.push(
        new IconLayer<Airport>({
          id: 'airports',
          data: visible,
          iconAtlas: this.atlas.url,
          iconMapping: this.atlas.mapping,
          getIcon: () => 'airport',
          getPosition: (d) => [d.lon, d.lat],
          getSize: (d) => (d.type === 'large_airport' ? 22 : d.type === 'medium_airport' ? 17 : 13),
          sizeUnits: 'pixels',
          getColor: pal.airport,
          billboard: true,
        }),
        new TextLayer<Airport>({
          id: 'airport-labels',
          data: visible.filter((a) => a.type === 'large_airport' || zoom >= 8),
          getPosition: (d) => [d.lon, d.lat],
          getText: (d) =>
            showNames && d.type !== 'small_airport' ? `${d.iata ?? d.ident}\n${d.name}` : (d.iata ?? d.ident),
          getSize: 11,
          getColor: pal.airportLabel,
          getPixelOffset: [0, 18],
          getTextAnchor: 'middle',
          getAlignmentBaseline: 'top',
          fontFamily: 'Inter Variable, Inter, system-ui, sans-serif',
          fontWeight: 700,
          characterSet: 'auto',
          maxWidth: 14,
          outlineWidth: 4,
          outlineColor: theme === 'dark' ? [4, 9, 20, 220] : [255, 255, 255, 230],
          fontSettings: { sdf: true, fontSize: 64, buffer: 8 },
        }),
      );
    }
    return layers;
  }

  private sweepLayer(loc: LatLon & { radiusNm: number }, theme: ResolvedTheme, now: number): Layer {
    const pal = SCENE_PALETTES[theme];
    const radiusM = nmToM(loc.radiusNm);
    const head = ((now / 1000) * 60) % 360;
    const wedges: Array<{ polygon: Pos[]; a: number }> = [];
    const n = 28;
    const span = 56;
    for (let i = 0; i < n; i++) {
      const a0 = head - (span * (i + 1)) / n;
      const a1 = head - (span * i) / n;
      const poly: Pos[] = [[loc.lon, loc.lat]];
      for (let k = 0; k <= 3; k++) {
        const p = destinationPoint(loc, a0 + ((a1 - a0) * k) / 3, radiusM);
        poly.push([p.lon, p.lat]);
      }
      wedges.push({ polygon: poly, a: (1 - i / n) ** 2 });
    }
    const peak = theme === 'dark' ? 46 : 34;
    return new SolidPolygonLayer<{ polygon: Pos[]; a: number }>({
      id: 'sweep',
      data: wedges,
      getPolygon: (d) => d.polygon,
      getFillColor: (d) => [pal.sweep[0], pal.sweep[1], pal.sweep[2], Math.round(peak * d.a)],
    });
  }

  private observerLayers(loc: LatLon, theme: ResolvedTheme, now: number, reduced: boolean): Layer[] {
    const pal = SCENE_PALETTES[theme];
    const pulses = reduced ? [] : [0, 0.5].map((o) => (now / 2400 + o) % 1);
    return [
      new ScatterplotLayer<number>({
        id: 'observer-pulse',
        data: pulses,
        getPosition: () => [loc.lon, loc.lat],
        getRadius: (p) => 8 + p * 34,
        radiusUnits: 'pixels',
        stroked: true,
        filled: false,
        getLineColor: (p) => withAlpha(pal.observer, (1 - p) * 0.8),
        getLineWidth: 2,
        lineWidthUnits: 'pixels',
        updateTriggers: { getRadius: now, getLineColor: now },
      }),
      new ScatterplotLayer({
        id: 'observer',
        data: [loc],
        getPosition: () => [loc.lon, loc.lat],
        getRadius: 7,
        radiusUnits: 'pixels',
        getFillColor: withAlpha(pal.observer, 1),
        stroked: true,
        getLineColor: theme === 'dark' ? [255, 255, 255, 255] : [255, 255, 255, 255],
        getLineWidth: 2.5,
        lineWidthUnits: 'pixels',
      }),
    ];
  }

  private layers2d(items: Item[], theme: ResolvedTheme, now: number, reduced: boolean): Layer[] {
    const pal = SCENE_PALETTES[theme];
    const helis = items.filter((i) => i.t.cls === 'helicopter');
    const art = items.filter((i) => i.look);
    const plain = art.length ? items.filter((i) => !i.look) : items;
    const spin = reduced ? 0 : (now * 1.1) % 360;
    return [
      new IconLayer<Item>({
        id: 'aircraft-halo',
        data: plain,
        pickable: true,
        iconAtlas: this.atlas.url,
        iconMapping: this.atlas.mapping,
        getIcon: (d) => `${d.t.cls}-halo`,
        getPosition: (d) => d.pos,
        getAngle: (d) => d.angle,
        getSize: (d) => d.size * 1.18,
        sizeUnits: 'pixels',
        billboard: false,
        getColor: (d) => {
          if (d.selected || d.hot) return withAlpha(pal.accent, 0.95 * d.alpha);
          const base = pal.halo ?? d.color;
          return withAlpha(base, pal.haloAlpha * d.alpha);
        },
      }),
      // Livery models keep their paint, so altitude moves into the glow around them.
      new IconLayer<Item>({
        id: 'aircraft-art-halo',
        data: art,
        pickable: true,
        getIcon: (d) => haloIcon(d.look!.airframe),
        getPosition: (d) => d.pos,
        getAngle: (d) => d.angle,
        getSize: (d) => d.size,
        sizeUnits: 'pixels',
        billboard: false,
        getColor: (d) =>
          d.selected || d.hot ? withAlpha(pal.accent, d.alpha) : withAlpha(d.color, 0.9 * d.alpha),
      }),
      new IconLayer<Item>({
        id: 'aircraft',
        data: plain,
        iconAtlas: this.atlas.url,
        iconMapping: this.atlas.mapping,
        getIcon: (d) => d.t.cls,
        getPosition: (d) => d.pos,
        getAngle: (d) => d.angle,
        getSize: (d) => d.size,
        sizeUnits: 'pixels',
        billboard: false,
        getColor: (d) => withAlpha(d.color, d.alpha),
      }),
      new IconLayer<Item>({
        id: 'aircraft-art',
        data: art,
        getIcon: (d) => artIcon(d.look!.airframe, d.look!.livery),
        getPosition: (d) => d.pos,
        getAngle: (d) => d.angle,
        getSize: (d) => d.size,
        sizeUnits: 'pixels',
        billboard: false,
        getColor: (d) => [255, 255, 255, Math.round(255 * d.alpha)],
      }),
      new IconLayer<Item>({
        id: 'rotors',
        data: helis,
        iconAtlas: this.atlas.url,
        iconMapping: this.atlas.mapping,
        getIcon: () => 'rotor',
        getPosition: (d) => d.pos,
        getAngle: (d) => d.angle - spin,
        getSize: (d) => d.size * 1.05,
        sizeUnits: 'pixels',
        billboard: false,
        getColor: (d) => withAlpha(theme === 'dark' ? [230, 240, 255] : [20, 30, 50], 0.8 * d.alpha),
        updateTriggers: { getAngle: spin },
      }),
    ];
  }

  private layers3d(
    items: Item[],
    pal: (typeof SCENE_PALETTES)['dark'],
    zoom: number,
    now: number,
    reduced: boolean,
  ): Layer[] {
    const meshes = getMeshes();
    const layers: Layer[] = [];
    const airborne = items.filter((i) => i.pos[2] > 0);
    layers.push(
      new LineLayer<Item>({
        id: 'stalks',
        data: airborne,
        getSourcePosition: (d) => d.ground,
        getTargetPosition: (d) => d.pos,
        getColor: (d) => withAlpha(d.hot ? pal.accent : d.color, (d.hot ? 0.7 : 0.28) * d.alpha),
        getWidth: (d) => (d.hot ? 1.6 : 1),
        widthUnits: 'pixels',
      }),
      new IconLayer<Item>({
        id: 'shadows',
        data: airborne,
        iconAtlas: this.atlas.url,
        iconMapping: this.atlas.mapping,
        getIcon: (d) => `${d.t.cls}-halo`,
        getPosition: (d) => d.ground,
        getAngle: (d) => d.angle,
        getSize: (d) => d.size * 0.9,
        sizeUnits: 'pixels',
        billboard: false,
        getColor: (d) => [pal.shadow[0], pal.shadow[1], pal.shadow[2], Math.round(pal.shadow[3] * d.alpha)],
      }),
      new ScatterplotLayer<Item>({
        id: 'aircraft-hit',
        data: items,
        pickable: true,
        getPosition: (d) => d.pos,
        getRadius: (d) => d.size * 0.55,
        radiusUnits: 'pixels',
        getFillColor: (d) => withAlpha(d.hot ? pal.accent : d.color, (d.hot ? 0.28 : 0.12) * d.alpha),
        billboard: true,
      }),
    );
    const byKind = new Map<MeshKind, Item[]>();
    const byLook = new Map<string, Item[]>();
    for (const it of items) {
      if (it.look) {
        const key = `${it.look.airframe.id}|${it.look.livery.id}`;
        const arr = byLook.get(key);
        if (arr) arr.push(it);
        else byLook.set(key, [it]);
        continue;
      }
      const k = MESH_FOR_CLASS[it.t.cls];
      const arr = byKind.get(k);
      if (arr) arr.push(it);
      else byKind.set(k, [it]);
    }
    const scaleFor = (d: Item): number => {
      const mpp = (EARTH_CIRC * Math.cos((d.pos[1] * Math.PI) / 180)) / (512 * 2 ** zoom);
      const real = d.look
        ? d.look.airframe.length
        : REAL_LENGTH_M[d.t.cls] * (d.t.cls === 'widebody' && d.t.scale > 1.3 ? 1.15 : 1);
      return Math.max(real, d.size * 1.25 * mpp);
    };
    const getScale = (d: Item): [number, number, number] => {
      const s = scaleFor(d);
      return [s, s, s];
    };
    for (const [kind, data] of byKind) {
      layers.push(
        new SimpleMeshLayer<Item>({
          id: `mesh-${kind}`,
          data,
          mesh: meshes[kind] as never,
          getPosition: (d) => d.pos,
          getOrientation: (d) => [d.pitch, 90 - d.track, d.bank],
          getScale,
          getColor: (d) => withAlpha(d.hot ? pal.accent : d.color, d.alpha),
          material: { ambient: 0.45, diffuse: 0.7, shininess: 48, specularColor: [255, 255, 255] },
          pickable: true,
        }),
      );
    }
    // Type-accurate models wearing their airline's paint (one layer per airframe + livery skin).
    for (const [key, data] of byLook) {
      const { airframe, livery } = data[0]!.look!;
      layers.push(
        new LiveryMeshLayer({
          id: `livery3d-${key}`,
          data,
          mesh: liveryModel(airframe) as never,
          texture: liverySkin(airframe, livery) as never,
          getPosition: (d) => d.pos,
          getOrientation: (d) => [d.pitch, 90 - d.track, d.bank],
          getScale,
          getColor: (d) => [255, 255, 255, Math.round(255 * d.alpha)],
          material: { ambient: 0.55, diffuse: 0.6, shininess: 96, specularColor: [235, 240, 250] },
          pickable: true,
        }),
      );
    }
    const helis = items.filter((i) => i.t.cls === 'helicopter');
    if (helis.length) {
      const spin = reduced ? 0 : (now * 1.4) % 360;
      layers.push(
        new SimpleMeshLayer<Item>({
          id: 'mesh-rotor',
          data: helis,
          mesh: meshes.rotor as never,
          getPosition: (d) => d.pos,
          getOrientation: (d) => [d.pitch, 90 - d.track + spin, d.bank],
          getScale: (d) => {
            const s = scaleFor(d);
            return [s, s, s];
          },
          getColor: (d) => withAlpha([220, 230, 245], 0.75 * d.alpha),
          updateTriggers: { getOrientation: spin },
        }),
      );
    }
    return layers;
  }

  private pulseLayers(
    items: Item[],
    pal: (typeof SCENE_PALETTES)['dark'],
    now: number,
    reduced: boolean,
  ): Layer[] {
    const special = items.filter((i) => i.selected || i.t.emergency);
    if (!special.length) return [];
    const phase = reduced ? 0.5 : (now % 1800) / 1800;
    return [
      new ScatterplotLayer<Item>({
        id: 'pulses',
        data: special,
        getPosition: (d) => d.pos,
        getRadius: (d) => d.size * (0.55 + phase * 0.7),
        radiusUnits: 'pixels',
        filled: false,
        stroked: true,
        getLineColor: (d) => withAlpha(d.t.emergency ? pal.danger : pal.accent, (1 - phase) * 0.9 * d.alpha),
        getLineWidth: 2,
        lineWidthUnits: 'pixels',
        billboard: true,
        updateTriggers: { getRadius: phase, getLineColor: phase },
      }),
      new ScatterplotLayer<Item>({
        id: 'selection-ring',
        data: special,
        getPosition: (d) => d.pos,
        getRadius: (d) => d.size * 0.62,
        radiusUnits: 'pixels',
        filled: false,
        stroked: true,
        getLineColor: (d) => withAlpha(d.t.emergency ? pal.danger : pal.accent, 0.85 * d.alpha),
        getLineWidth: 1.5,
        lineWidthUnits: 'pixels',
        billboard: true,
      }),
    ];
  }

  private labelLayer(theme: ResolvedTheme): Layer {
    const pal = SCENE_PALETTES[theme];
    return new TextLayer<LabelItem>({
      id: 'labels',
      data: this.labels,
      getPosition: (d) => d.item.pos,
      getText: (d) => d.text,
      getSize: (d) => (d.item.selected ? 13 : 12),
      getColor: (d) => withAlpha([pal.labelText[0], pal.labelText[1], pal.labelText[2]], d.item.alpha),
      getPixelOffset: (d) => [d.item.size * 0.5 + 8, 0],
      getTextAnchor: 'start',
      getAlignmentBaseline: 'center',
      fontFamily: 'Inter Variable, Inter, system-ui, sans-serif',
      fontWeight: 600,
      lineHeight: 1.25,
      characterSet: 'auto',
      background: true,
      getBackgroundColor: (d) => [
        pal.labelBg[0],
        pal.labelBg[1],
        pal.labelBg[2],
        Math.round(pal.labelBg[3] * d.item.alpha),
      ],
      getBorderColor: (d) => (d.item.hot ? withAlpha(pal.accent, 0.9 * d.item.alpha) : pal.labelBorder),
      getBorderWidth: 1,
      backgroundPadding: [7, 4, 7, 4],
      backgroundBorderRadius: 7,
      billboard: true,
      // Labels are drawn last and must stay readable rather than being hidden behind 3D aircraft.
      parameters: { depthCompare: 'always', depthWriteEnabled: false },
    });
  }

  /** Greedy screen-space label placement: important and nearby aircraft win. */
  private declutter(items: Item[], loc: LatLon | undefined, is3d: boolean): Set<string> {
    const s = getSettings();
    const out = new Set<string>();
    if (s.labelMode === 'none') return out;
    const lines = s.labelMode === 'detailed' ? 2 : 1;
    const w = this.map.getContainer().clientWidth;
    const h = this.map.getContainer().clientHeight;
    const project = this.projector(is3d, w, h);
    const ranked = items
      .filter((i) => i.alpha > 0.3)
      .map((i) => ({
        i,
        score:
          (i.selected ? -1e9 : 0) +
          (i.hot ? -1e8 : 0) +
          (i.t.emergency ? -1e7 : 0) +
          (loc ? distanceM(loc, i.t.pose) : 0),
      }))
      .sort((a, b) => a.score - b.score);
    const boxes: Array<[number, number, number, number]> = [];
    for (const { i } of ranked) {
      if (out.size >= 80) break;
      const [px, py] = project(i.pos);
      if (px < -40 || py < -40 || px > w + 40 || py > h + 40) continue;
      const name = displayName(i.t.ac);
      const bw = Math.max(name.length, lines === 2 ? 15 : 0) * 7.4 + 16;
      const bh = lines * 15 + 9;
      const x0 = px + i.size * 0.5 + 6;
      const box: [number, number, number, number] = [x0, py - bh / 2, x0 + bw, py + bh / 2];
      if (boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      boxes.push(box);
      out.add(i.hex);
    }
    return out;
  }

  /** Screen projection for label boxes. In 3D, aircraft float at altitude, which `map.project` ignores. */
  private projector(is3d: boolean, width: number, height: number): (p: Item['pos']) => [number, number] {
    if (!is3d)
      return (p) => {
        const s = this.map.project([p[0], p[1]]);
        return [s.x, s.y];
      };
    const c = this.map.getCenter();
    const vp = new WebMercatorViewport({
      width,
      height,
      longitude: c.lng,
      latitude: c.lat,
      zoom: this.map.getZoom(),
      pitch: this.map.getPitch(),
      bearing: this.map.getBearing(),
      padding: this.map.getPadding(),
    });
    return (p) => {
      const [x = 0, y = 0] = vp.project(p);
      return [x, y];
    };
  }
}
