import { nmToM, type LatLon, type ObserverLocation } from '@flight-tracker/shared';
import * as maplibregl from 'maplibre-gl';
import type { LngLatLike, Map as MlMap, PaddingOptions } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { onThemeApplied, useTheme } from '../lib/theme';
import { live } from '../live/store';
import { DISASTERS } from '../disasters/curated';
import { DisasterScene, disasterBounds } from '../disasters/scene';
import { getDisasters, useDisasters } from '../disasters/store';
import { END, START, WRECK, type TimelineEvent } from '../memorial/mh370';
import { MemorialScene } from '../memorial/scene';
import { getMemorial, useMemorial } from '../memorial/store';
import { getSettings, useSettings } from '../state/settings';
import { getUi, useUi } from '../state/ui';
import { enterCockpit, exitCockpit, setCockpitMap } from './cockpit';
import { FlightScene } from './scene';
import { buildStyle } from './style';

const EARTH_CIRC = 40_075_016.686;
const PANEL_W = 380;
const DETAIL_W = 420;
const MEMORIAL_W = 440;
const TOPBAR_H = 76;

// MapLibre 6 locates its worker relative to its own module URL, which bundlers rewrite; point it at the emitted asset.
maplibregl.setWorkerUrl(workerUrl);

let map: MlMap | undefined;
let scene: FlightScene | undefined;
let memorial: MemorialScene | undefined;
let disaster: DisasterScene | undefined;
let globe = false;
let spinRaf = 0;
let spinning = false;
let styleSettled: Promise<void> = Promise.resolve();

export const getMap = (): MlMap | undefined => map;
export const getScene = (): FlightScene | undefined => scene;

const wide = (): boolean => innerWidth >= 900;

/** Map padding so the observer is centred in the area not covered by floating panels. */
export function mapPadding(): PaddingOptions {
  const ui = getUi();
  return {
    top: TOPBAR_H,
    bottom: 36,
    left: ui.leftOpen && wide() ? PANEL_W + 16 : 0,
    right: ui.selected && wide() ? DETAIL_W + 16 : 0,
  };
}

/** Zoom that frames a circle of the given radius inside the visible (padded) map area. */
export function zoomForRadius(lat: number, radiusNm: number, pad: PaddingOptions = mapPadding()): number {
  const el = map?.getContainer();
  const w = (el?.clientWidth ?? innerWidth) - (pad.left ?? 0) - (pad.right ?? 0);
  const h = (el?.clientHeight ?? innerHeight) - (pad.top ?? 0) - (pad.bottom ?? 0);
  const mpp = (2.3 * nmToM(radiusNm)) / Math.max(200, Math.min(w, h));
  return Math.max(2, Math.min(15, Math.log2((EARTH_CIRC * Math.cos((lat * Math.PI) / 180)) / (512 * mpp))));
}

function styleFor() {
  const s = getSettings();
  const view = getUi().view;
  return buildStyle(useTheme.getState().theme, {
    relief: s.reliefShading,
    buildings3d: s.buildings3d,
    view,
    globe,
    terrain: view === '3d' && s.terrain3d,
  });
}

/** True once the style document itself has loaded; MapLibre can't diff against a style that is still loading. */
function styleDocLoaded(m: MlMap): boolean {
  return (m as unknown as { style?: { _loaded?: boolean } }).style?._loaded !== false;
}

let styleQueued = false;

function applyStyle(): void {
  if (!map) return;
  const m = map;
  if (!styleDocLoaded(m)) {
    // Coalesce: the latest theme/view/settings are read when the queued update runs.
    if (!styleQueued) {
      styleQueued = true;
      m.once('style.load', () => {
        styleQueued = false;
        applyStyle();
      });
    }
    return;
  }
  styleSettled = new Promise<void>((resolve) => {
    const done = () => resolve();
    m.once('idle', done);
    setTimeout(done, 1200);
  });
  m.setStyle(styleFor(), { diff: true });
}

// --- Welcome globe spin ------------------------------------------------------------------------

/** Sized so the globe frames the welcome hero block. */
const globeZoom = (): number => (innerWidth < 700 ? 1 : 1.85);

function startSpin(): void {
  if (spinning || getSettings().reducedMotion) return;
  spinning = true;
  let last = performance.now();
  const step = (t: number) => {
    if (!spinning || !map) return;
    const dt = Math.min(64, t - last);
    last = t;
    if (!map.isMoving()) {
      const c = map.getCenter();
      map.jumpTo({ center: [c.lng + dt * 0.0035, c.lat] });
    }
    spinRaf = requestAnimationFrame(step);
  };
  spinRaf = requestAnimationFrame(step);
}

function stopSpin(): void {
  spinning = false;
  cancelAnimationFrame(spinRaf);
}

// --- Public API --------------------------------------------------------------------------------

export function createMap(container: HTMLElement): () => void {
  const ui = getUi();
  const loc = ui.location;
  globe = !loc;
  const is3d = ui.view === '3d';
  const m = new maplibregl.Map({
    container,
    style: styleFor(),
    center: loc ? [loc.lon, loc.lat] : [134, -10],
    zoom: loc ? zoomForRadius(loc.lat, loc.radiusNm) : globeZoom(),
    pitch: loc && is3d ? 55 : 0,
    maxPitch: is3d ? 85 : 0,
    attributionControl: false,
    canvasContextAttributes: { antialias: true },
    fadeDuration: 180,
    pitchWithRotate: is3d,
    touchPitch: is3d,
  });
  map = m;
  setCockpitMap(m);
  if (loc) m.setPadding(mapPadding());
  scene = new FlightScene(m);

  m.on('load', () => {
    getUi().setMapReady();
    if (getMemorial().open) enterMemorial();
    else if (getDisasters().openId) enterDisasters();
    else if (getUi().location) scene?.attach();
    else startSpin();
  });
  for (const ev of ['mousedown', 'touchstart', 'wheel'] as const) m.on(ev, stopSpin);

  const unsubs: Array<() => void> = [];
  unsubs.push(useTheme.subscribe((s, p) => s.theme !== p.theme && applyStyle()));
  unsubs.push(onThemeApplied(() => styleSettled));
  unsubs.push(
    useSettings.subscribe((s, p) => {
      const a = s.settings;
      const b = p.settings;
      if (
        a.reliefShading !== b.reliefShading ||
        a.buildings3d !== b.buildings3d ||
        a.terrain3d !== b.terrain3d
      )
        applyStyle();
    }),
  );
  unsubs.push(
    useUi.subscribe((s, p) => {
      if (s.view !== p.view && !memorial) applyView(s.view);
      if (s.locationNonce !== p.locationNonce && s.location) {
        if (memorial) {
          // A new location while the memorial is open: leave it and fly straight to the location.
          teardownMemorial();
          getMemorial().close();
        }
        if (disaster) {
          teardownDisasters();
          getDisasters().close();
        }
        flyToLocation(s.location);
      }
      if (!s.location && p.location && !memorial && !disaster) returnToGlobe();
      if (memorial || disaster) return;
      if (s.cockpit !== p.cockpit) {
        if (s.cockpit && s.selected) enterCockpit(m);
        else if (!s.cockpit && p.cockpit) exitCockpit(m);
        return;
      }
      if (s.cockpit) return; // the cockpit camera owns the map while it is open
      if (s.leftOpen !== p.leftOpen || Boolean(s.selected) !== Boolean(p.selected))
        m.easeTo({ padding: mapPadding(), duration: 450 });
      if (s.selected && s.selected !== p.selected && s.follow) flyToAircraft(s.selected);
    }),
  );
  unsubs.push(
    useMemorial.subscribe((s, p) => {
      if (s.open && s.nonce !== p.nonce) {
        if (getUi().mapReady) enterMemorial();
      } else if (!s.open && p.open && memorial) exitMemorial();
      else if (memorial && s.playing && !p.playing && s.t <= START + 60_000) flyToMemorial('route');
      else if (memorial && !s.playing && p.playing && s.t >= END) flyToMemorial('wreck', 3200);
    }),
  );
  unsubs.push(
    useDisasters.subscribe((s, p) => {
      if (s.openId && s.nonce !== p.nonce) {
        if (getUi().mapReady) enterDisasters();
      } else if (!s.openId && p.openId && disaster) exitDisasters();
    }),
  );
  const onResize = () => m.resize();
  addEventListener('resize', onResize);

  return () => {
    stopSpin();
    unsubs.forEach((u) => u());
    removeEventListener('resize', onResize);
    if (getUi().cockpit) exitCockpit(m);
    setCockpitMap(undefined);
    teardownMemorial();
    teardownDisasters();
    scene?.detach();
    scene = undefined;
    m.remove();
    map = undefined;
  };
}

export function flyToLocation(loc: ObserverLocation): void {
  if (!map) return;
  const m = map;
  stopSpin();
  const padding = mapPadding();
  const zoom = zoomForRadius(loc.lat, loc.radiusNm, padding);
  const reduced = getSettings().reducedMotion;
  const is3d = getUi().view === '3d';
  if (globe) {
    m.flyTo({
      center: [loc.lon, loc.lat],
      zoom,
      padding,
      pitch: is3d ? 55 : 0,
      duration: reduced ? 0 : 4200,
      curve: 1.7,
      essential: true,
    });
    m.once('moveend', () => {
      globe = false;
      m.setProjection({ type: 'mercator' });
      applyStyle();
      scene?.attach();
    });
    return;
  }
  m.flyTo({
    center: [loc.lon, loc.lat],
    zoom,
    padding,
    pitch: is3d ? Math.max(45, m.getPitch()) : 0,
    duration: reduced ? 0 : 2400,
    curve: 1.5,
    essential: true,
  });
  scene?.attach();
}

function returnToGlobe(): void {
  if (!map) return;
  const m = map;
  scene?.detach();
  globe = true;
  m.setProjection({ type: 'globe' });
  applyStyle();
  m.flyTo({
    zoom: globeZoom(),
    pitch: 0,
    bearing: 0,
    padding: { top: 0, bottom: 0, left: 0, right: 0 },
    duration: 2200,
  });
  m.once('moveend', startSpin);
}

function applyView(view: '2d' | '3d'): void {
  if (!map) return;
  const m = map;
  applyStyle();
  if (view === '3d') {
    m.setMaxPitch(85);
    m.dragRotate.enable();
    m.touchPitch.enable();
    m.easeTo({ pitch: 58, bearing: m.getBearing() === 0 ? -18 : m.getBearing(), duration: 1400 });
  } else {
    m.touchPitch.disable();
    m.easeTo({ pitch: 0, duration: 900 });
    m.once('moveend', () => {
      if (getUi().view === '2d') m.setMaxPitch(0);
    });
  }
}

export function zoomBy(delta: number): void {
  map?.easeTo({ zoom: map.getZoom() + delta, duration: 350 });
}

export function resetNorth(): void {
  map?.easeTo({ bearing: 0, pitch: getUi().view === '3d' ? map.getPitch() : 0, duration: 600 });
}

export function recenter(): void {
  const loc = getUi().location;
  if (loc) flyToLocation(loc);
}

export function flyToAircraft(hex: string): void {
  const t = live.tracks.get(hex);
  if (!map || !t) return;
  const zoom = Math.max(map.getZoom(), 9);
  map.easeTo({ center: [t.pose.lon, t.pose.lat], zoom, duration: 900, padding: mapPadding() });
}

export function bearingDeg(): number {
  return map?.getBearing() ?? 0;
}

// --- MH370 memorial ----------------------------------------------------------------------------

/** Keeps the memorial panel and replay bar clear of the focus point. */
function memorialPadding(): PaddingOptions {
  if (!wide()) return { top: TOPBAR_H, bottom: Math.round(innerHeight * 0.5), left: 0, right: 0 };
  return { top: TOPBAR_H, bottom: 132, left: 24, right: MEMORIAL_W + 24 };
}

function enterMemorial(): void {
  if (!map) return;
  const m = map;
  stopSpin();
  scene?.detach();
  if (getUi().selected) getUi().select(undefined);
  teardownMemorial();
  if (!globe || m.getProjection()?.type !== 'globe') {
    globe = true;
    m.setProjection({ type: 'globe' });
    applyStyle();
  }
  m.setMaxPitch(70);
  m.touchPitch.enable();
  // The deck overlay picks its globe view when it is added, so it must be attached after the projection switch.
  memorial = new MemorialScene(m, flyToMemorialEvent);
  memorial.attach();
  flyToMemorial('wreck', 6500);
}

function teardownMemorial(): void {
  if (!memorial) return;
  memorial.detach();
  memorial = undefined;
}

function exitMemorial(): void {
  if (!map) return;
  const m = map;
  teardownMemorial();
  const view = getUi().view;
  const loc = getUi().location;
  m.once('moveend', () => {
    if (memorial) return;
    if (view === '3d') {
      m.setMaxPitch(85);
    } else {
      m.setMaxPitch(0);
      m.touchPitch.disable();
    }
  });
  if (loc) flyToLocation(loc);
  else returnToGlobe();
}

function flyToMemorialEvent(ev: TimelineEvent): void {
  const mem = getMemorial();
  mem.pause();
  mem.seek(ev.t);
  mem.setFocus(ev.id);
  if (ev.pos) flyToMemorial(ev.pos);
}

/** Camera moves within the memorial: the presumed wreck site, the whole route, or a point of interest. */
export function flyToMemorial(target: 'wreck' | 'route' | LatLon, duration = 2600): void {
  if (!map || !memorial) return;
  const m = map;
  const padding = memorialPadding();
  const reduced = getSettings().reducedMotion;
  if (target === 'route') {
    const cam = m.cameraForBounds(
      [
        [62, -40],
        [106, 10],
      ],
      { padding },
    );
    m.flyTo({
      center: cam?.center ?? [86, -14],
      zoom: Math.min(cam?.zoom ?? 2.6, 3.1),
      pitch: 18,
      bearing: 0,
      padding,
      duration: reduced ? 0 : duration,
      essential: true,
    });
    return;
  }
  const at = target === 'wreck' ? WRECK : target;
  m.flyTo({
    center: [at.lon, at.lat],
    zoom: target === 'wreck' ? (wide() ? 4.4 : 3.6) : 4.8,
    pitch: target === 'wreck' ? 38 : 30,
    bearing: target === 'wreck' ? -12 : 0,
    padding,
    duration: reduced ? 0 : duration,
    curve: 1.6,
    essential: true,
  });
}

// --- Great airline disasters ------------------------------------------------

/** Keeps the briefing panel and replay bar clear of the focus point. */
function disastersPadding(): PaddingOptions {
  if (!wide()) return { top: TOPBAR_H, bottom: Math.round(innerHeight * 0.55), left: 0, right: 0 };
  return { top: TOPBAR_H, bottom: 150, left: 24, right: MEMORIAL_W + 24 };
}

function enterDisasters(): void {
  if (!map) return;
  const m = map;
  const d = DISASTERS.find((x) => x.id === getDisasters().openId);
  if (!d) return;
  stopSpin();
  scene?.detach();
  if (getUi().selected) getUi().select(undefined);
  teardownDisasters();
  if (!globe || m.getProjection()?.type !== 'globe') {
    globe = true;
    m.setProjection({ type: 'globe' });
    applyStyle();
  }
  m.setMaxPitch(70);
  m.touchPitch.enable();
  // The deck overlay picks its globe view when it is added, so it must be attached after the projection switch.
  disaster = new DisasterScene(m, flyToDisasterEvent);
  disaster.attach(d);
  flyToDisaster('route', 5200);
}

function teardownDisasters(): void {
  if (!disaster) return;
  disaster.detach();
  disaster = undefined;
}

function exitDisasters(): void {
  if (!map) return;
  const m = map;
  teardownDisasters();
  const view = getUi().view;
  const loc = getUi().location;
  m.once('moveend', () => {
    if (disaster) return;
    if (view === '3d') {
      m.setMaxPitch(85);
    } else {
      m.setMaxPitch(0);
      m.touchPitch.disable();
    }
  });
  if (loc) flyToLocation(loc);
  else returnToGlobe();
}

function flyToDisasterEvent(ev: TimelineEvent): void {
  const s = getDisasters();
  s.pause();
  s.seek(ev.t);
  s.setFocus(ev.id);
  if (ev.pos) flyToDisaster(ev.pos);
}

/** Camera moves within a disaster briefing: the whole route, or a point of interest. */
export function flyToDisaster(target: 'route' | LatLon, duration = 2600): void {
  if (!map || !disaster) return;
  const m = map;
  const d = DISASTERS.find((x) => x.id === getDisasters().openId);
  if (!d) return;
  const padding = disastersPadding();
  const reduced = getSettings().reducedMotion;
  if (target === 'route') {
    const cam = m.cameraForBounds(disasterBounds(d) as [LngLatLike, LngLatLike], { padding });
    m.flyTo({
      center: cam?.center ?? [0, 0],
      zoom: Math.min(cam?.zoom ?? 3, 6.5),
      pitch: 18,
      bearing: 0,
      padding,
      duration: reduced ? 0 : duration,
      essential: true,
    });
    return;
  }
  m.flyTo({
    center: [target.lon, target.lat],
    zoom: wide() ? 5.4 : 4.4,
    pitch: 30,
    bearing: 0,
    padding,
    duration: reduced ? 0 : duration,
    curve: 1.6,
    essential: true,
  });
}
