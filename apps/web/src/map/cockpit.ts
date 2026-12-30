/**
 * Cockpit-view camera controller.
 *
 * Places the map camera *at* the selected aircraft — in the pilot's seat —
 * and drives it every frame from the aircraft's live pose: the camera sits
 * at the aircraft's position and altitude, pitched forward toward the
 * horizon, with the bearing equal to the aircraft's track plus any
 * mouse-driven look-around offset. Dragging the map looks around; releasing
 * eases the view back to straight ahead.
 *
 * MapLibre 6 exposes `calculateCameraOptionsFromCameraLngLatAltRotation`,
 * which solves the orbit-camera center/zoom that reproduces a given camera
 * position, altitude, bearing, pitch and roll. That is what puts the eye
 * point inside the aircraft instead of above it.
 */

import { normalizeDeg } from '@flight-tracker/shared';
import { getUi } from '../state/ui';
import { currentPose, live, serverNow } from '../live/store';
import type { Map as MlMap } from 'maplibre-gl';

const COCKPIT_ZOOM = 17;
/** Pitch of the pilot's eye line: just above the horizon, like sitting in the seat. */
const COCKPIT_PITCH = 8;
/** Camera altitude above the aircraft's own altitude, in metres (eye height in the seat). */
const EYE_HEIGHT_M = 4;
const LOOK_DECAY_PER_S = 0.4; // fraction of the look offset remaining per second after release
const MAX_LOOK_PITCH = 40;
const MAX_LOOK_BEARING = 175;
const MAX_ROLL_DEG = 35;

interface LookState {
  /** User look-around offsets from the aircraft axis. */
  bearing: number;
  pitch: number;
  dragging: boolean;
  lastX: number;
  lastY: number;
}

let look: LookState = { bearing: 0, pitch: 0, dragging: false, lastX: 0, lastY: 0 };
let raf = 0;
let lastTs = 0;
let detachInput: (() => void) | undefined;
/** Camera state to restore when the cockpit closes. */
let saved: { center: [number, number]; zoom: number; pitch: number; bearing: number } | undefined;
/** Previous max pitch, restored on exit. */
let savedMaxPitch: number | undefined;

export function cockpitActive(): boolean {
  return raf !== 0;
}

export function enterCockpit(m: MlMap): void {
  if (raf) return;
  saved = {
    center: [m.getCenter().lng, m.getCenter().lat],
    zoom: m.getZoom(),
    pitch: m.getPitch(),
    bearing: m.getBearing(),
  };
  savedMaxPitch = m.getMaxPitch();
  look = { bearing: 0, pitch: 0, dragging: false, lastX: 0, lastY: 0 };
  // The eye line needs pitch beyond the 3D view's limit.
  m.setMaxPitch(85);
  m.dragPan.disable();
  m.dragRotate.disable();
  m.keyboard.disable();
  m.touchZoomRotate.disable();
  m.scrollZoom.disable();
  m.doubleClickZoom.disable();
  m.boxZoom.disable();
  detachInput = attachLookInput(m);
  lastTs = 0;
  raf = requestAnimationFrame(step);
}

export function exitCockpit(m: MlMap): void {
  if (!raf) return;
  cancelAnimationFrame(raf);
  raf = 0;
  detachInput?.();
  detachInput = undefined;
  m.dragPan.enable();
  m.dragRotate.enable();
  m.keyboard.enable();
  m.touchZoomRotate.enable();
  m.scrollZoom.enable();
  m.doubleClickZoom.enable();
  m.boxZoom.enable();
  if (savedMaxPitch !== undefined) {
    m.setMaxPitch(savedMaxPitch);
    savedMaxPitch = undefined;
  }
  if (saved) {
    const s = saved;
    saved = undefined;
    m.easeTo({ center: s.center, zoom: s.zoom, pitch: s.pitch, bearing: s.bearing, duration: 1400 });
  }
}

function attachLookInput(m: MlMap): () => void {
  const canvas = m.getCanvas();
  const onDown = (e: PointerEvent) => {
    look.dragging = true;
    look.lastX = e.clientX;
    look.lastY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!look.dragging) return;
    const dx = e.clientX - look.lastX;
    const dy = e.clientY - look.lastY;
    look.lastX = e.clientX;
    look.lastY = e.clientY;
    look.bearing = clamp(look.bearing - dx * 0.35, -MAX_LOOK_BEARING, MAX_LOOK_BEARING);
    look.pitch = clamp(look.pitch + dy * 0.25, -MAX_LOOK_PITCH, MAX_LOOK_PITCH);
  };
  const onUp = () => {
    look.dragging = false;
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
  };
}

function step(ts: number): void {
  const m = getMapRef();
  if (!m || !raf) return;
  const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0.016;
  lastTs = ts;

  const ui = getUi();
  const track = ui.selected ? live.tracks.get(ui.selected) : undefined;
  if (!track) {
    // Selection vanished: close the cockpit.
    ui.setCockpit(false);
    return;
  }

  // Ease the look offset back to straight ahead when not dragging.
  if (!look.dragging) {
    const k = Math.pow(LOOK_DECAY_PER_S, dt);
    look.bearing *= k;
    look.pitch *= k;
    if (Math.abs(look.bearing) < 0.05) look.bearing = 0;
    if (Math.abs(look.pitch) < 0.05) look.pitch = 0;
  }

  const pose = currentPose(track, serverNow());
  const heading = normalizeDeg(pose.trackDeg ?? track.k.trackDeg ?? 0);
  const bearing = normalizeDeg(heading + look.bearing);
  const pitch = clamp(COCKPIT_PITCH + look.pitch, -MAX_LOOK_PITCH, 85);
  // Bank with the aircraft, capped so the horizon stays recognisable.
  const roll = clamp(track.ac.rollDeg ?? 0, -MAX_ROLL_DEG, MAX_ROLL_DEG);

  // Camera altitude: the aircraft's altitude plus the pilot's eye height.
  const altFt = pose.altFt ?? 0;
  const cameraAltM = altFt * 0.3048 + EYE_HEIGHT_M;

  const opts = m.calculateCameraOptionsFromCameraLngLatAltRotation(
    [pose.lon, pose.lat],
    cameraAltM,
    bearing,
    pitch,
    roll,
  );
  // Snap straight to the solved camera each frame: the eye point must stay
  // glued to the aircraft, so there is nothing to ease.
  m.jumpTo({ ...opts, zoom: Math.max(opts.zoom ?? COCKPIT_ZOOM, COCKPIT_ZOOM) });

  raf = requestAnimationFrame(step);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// Avoid a circular import with the controller: it registers the live map here.
let mapRef: MlMap | undefined;
export function setCockpitMap(m: MlMap | undefined): void {
  mapRef = m;
}
function getMapRef(): MlMap | undefined {
  return mapRef;
}