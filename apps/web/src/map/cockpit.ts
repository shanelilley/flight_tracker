/**
 * Cockpit-view camera controller.
 *
 * While the cockpit is open the map camera is driven every frame from the
 * selected aircraft's live pose: the camera sits at the aircraft, pitched
 * far forward, with the bearing equal to the aircraft's track plus any
 * mouse-driven look-around offset. Dragging the map looks around; releasing
 * eases the view back to behind the aircraft.
 */

import { angleDiff, normalizeDeg } from '@flight-tracker/shared';
import { getSettings } from '../state/settings';
import { getUi } from '../state/ui';
import { currentPose, live, serverNow } from '../live/store';
import type { Map as MlMap } from 'maplibre-gl';

const COCKPIT_ZOOM = 16.5;
const COCKPIT_PITCH = 78;
const LOOK_DECAY_PER_S = 0.55; // fraction of the look offset remaining per second after release
const MAX_LOOK_PITCH = 35;
const MAX_LOOK_BEARING = 170;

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
  look = { bearing: 0, pitch: 0, dragging: false, lastX: 0, lastY: 0 };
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

  // Ease the look offset back behind the aircraft when not dragging.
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
  const pitch = clamp(COCKPIT_PITCH + look.pitch, 0, 85);

  // Nudge the camera toward the target each frame; jumpTo keeps it glued to the aircraft.
  const center = m.getCenter();
  const zoom = m.getZoom();
  const curBearing = m.getBearing();
  const curPitch = m.getPitch();
  const ease = getSettings().reducedMotion ? 1 : 1 - Math.pow(0.0001, dt); // ~fast critically-damped approach
  m.jumpTo({
    center: [
      center.lng + (pose.lon - center.lng) * ease,
      center.lat + (pose.lat - center.lat) * ease,
    ],
    zoom: zoom + (COCKPIT_ZOOM - zoom) * ease,
    bearing: curBearing + angleDiff(curBearing, bearing) * ease,
    pitch: curPitch + (pitch - curPitch) * ease,
  });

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