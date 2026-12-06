import {
  classScale,
  classifyAircraft,
  isEmergency,
  type Aircraft,
  type AircraftClass,
  type AreaSubscription,
  type PollingStatus,
  type ProviderStatus,
  type ServerMessage,
  type TrailPoint,
} from '@flight-tracker/shared';
import { create } from 'zustand';
import type { SocketState } from '../lib/ws';
import { getSettings } from '../state/settings';
import {
  applyOffset,
  kinematicsOf,
  makeOffset,
  poseAt,
  predictionPoints,
  type Kinematics,
  type Offset,
  type Pose,
  type PredPoint,
} from './motion';

export const FADE_IN_MS = 700;
export const FADE_OUT_MS = 900;

export interface Track {
  hex: string;
  ac: Aircraft;
  cls: AircraftClass;
  scale: number;
  emergency: boolean;
  k: Kinematics;
  offset?: Offset;
  pred: PredPoint[];
  trail: TrailPoint[];
  firstSeen: number;
  lastUpdate: number;
  removedAt?: number;
  /** Pose computed for the current animation frame. */
  pose: Pose;
}

/** Mutable, frame-rate state. React subscribes to the `useLive` store below instead. */
export const live = {
  tracks: new Map<string, Track>(),
  /** serverTime − Date.now(), so `serverNow()` lines up with provider timestamps. */
  clockOffset: 0,
  area: undefined as AreaSubscription | undefined,
};

export const serverNow = (): number => Date.now() + live.clockOffset;

interface LiveStore {
  socket: SocketState;
  polling?: PollingStatus;
  providers: ProviderStatus[];
  serverVersion?: string;
  latencyMs?: number;
  /** Bumped on every snapshot/update so React views can re-read `live.tracks`. */
  version: number;
  lastMessageAt?: number;
  /** True once the first snapshot for the current area has arrived. */
  hasSnapshot: boolean;
}

export const useLive = create<LiveStore>(() => ({
  socket: 'idle',
  providers: [],
  version: 0,
  hasSnapshot: false,
}));

export function currentPose(t: Track, now: number): Pose {
  return applyOffset(poseAt(t.k, now), t.offset, now);
}

export function trackAlpha(t: Track, now: number): number {
  const fadeIn = Math.min(1, (now - t.firstSeen) / FADE_IN_MS);
  const fadeOut = t.removedAt ? Math.max(0, 1 - (now - t.removedAt) / FADE_OUT_MS) : 1;
  return Math.max(0, fadeIn) * fadeOut;
}

function horizonS(): number {
  return getSettings().predictionMinutes * 60;
}

function trimTrail(trail: TrailPoint[], now: number): TrailPoint[] {
  const cutoff = now - getSettings().trailMinutes * 60_000;
  let i = 0;
  while (i < trail.length && trail[i]![3] < cutoff) i++;
  return i > 0 ? trail.slice(i) : trail;
}

function upsert(ac: Aircraft, now: number): void {
  const existing = live.tracks.get(ac.hex);
  const k = kinematicsOf(ac);
  if (!existing) {
    live.tracks.set(ac.hex, {
      hex: ac.hex,
      ac,
      cls: classifyAircraft(ac),
      scale: classScale(classifyAircraft(ac), ac.typeCode),
      emergency: isEmergency(ac),
      k,
      pred: predictionPoints(k, horizonS()),
      trail: [],
      firstSeen: now,
      lastUpdate: now,
      pose: poseAt(k, now),
    });
    return;
  }
  const shown = currentPose(existing, now);
  const revived = existing.removedAt !== undefined;
  existing.offset = revived ? undefined : makeOffset(shown, poseAt(k, now), now);
  if (revived) {
    existing.removedAt = undefined;
    existing.firstSeen = now;
  }
  const prev = existing.ac;
  existing.ac = ac;
  existing.k = k;
  existing.pred = predictionPoints(k, horizonS());
  existing.lastUpdate = now;
  existing.emergency = isEmergency(ac);
  if (
    prev.typeCode !== ac.typeCode ||
    prev.category !== ac.category ||
    prev.onGround !== ac.onGround ||
    prev.typeDesc !== ac.typeDesc
  ) {
    existing.cls = classifyAircraft(ac);
    existing.scale = classScale(existing.cls, ac.typeCode);
  }
}

function markRemoved(hex: string, now: number): void {
  const t = live.tracks.get(hex);
  if (t && t.removedAt === undefined) t.removedAt = now;
}

/** Recomputes predictions after the prediction horizon setting changes. */
export function refreshPredictions(): void {
  const h = horizonS();
  for (const t of live.tracks.values()) t.pred = predictionPoints(t.k, h);
}

export function clearTracks(): void {
  live.tracks.clear();
  live.area = undefined;
  useLive.setState((s) => ({ version: s.version + 1, hasSnapshot: false, polling: undefined }));
}

/** Removes fully faded tracks and fades out any the server forgot to remove. Called once per frame. */
export function sweep(now: number): boolean {
  let changed = false;
  const staleMs = getSettings().staleTimeoutS * 1000 + 15_000;
  for (const [hex, t] of live.tracks) {
    if (t.removedAt === undefined && now - t.k.t > staleMs && now - t.lastUpdate > staleMs) t.removedAt = now;
    if (t.removedAt !== undefined && now - t.removedAt > FADE_OUT_MS) {
      live.tracks.delete(hex);
      changed = true;
    }
  }
  return changed;
}

export function handleServerMessage(msg: ServerMessage): void {
  switch (msg.type) {
    case 'hello':
      live.clockOffset = msg.serverTime - Date.now();
      useLive.setState({ serverVersion: msg.version });
      break;
    case 'snapshot': {
      live.clockOffset = msg.serverTime - Date.now();
      const now = serverNow();
      const sameArea =
        live.area &&
        Math.abs(live.area.lat - msg.area.lat) < 1e-6 &&
        Math.abs(live.area.lon - msg.area.lon) < 1e-6 &&
        live.area.radiusNm === msg.area.radiusNm;
      live.area = msg.area;
      const incoming = new Set(msg.aircraft.map((a) => a.hex));
      for (const hex of live.tracks.keys()) if (!incoming.has(hex)) markRemoved(hex, now);
      for (const ac of msg.aircraft) {
        upsert(ac, now);
        const t = live.tracks.get(ac.hex)!;
        t.trail = trimTrail(msg.trails[ac.hex] ?? (sameArea ? t.trail : []), now);
      }
      useLive.setState((s) => ({
        version: s.version + 1,
        polling: msg.polling,
        lastMessageAt: Date.now(),
        hasSnapshot: true,
      }));
      break;
    }
    case 'update': {
      live.clockOffset = live.clockOffset * 0.8 + (msg.serverTime - Date.now()) * 0.2;
      const now = serverNow();
      for (const ac of msg.aircraft) upsert(ac, now);
      for (const hex of msg.removed) markRemoved(hex, now);
      for (const [hex, tp] of Object.entries(msg.trailPoints)) {
        const t = live.tracks.get(hex);
        if (!t) continue;
        const last = t.trail[t.trail.length - 1];
        if (!last || tp[3] > last[3]) t.trail.push(tp);
        t.trail = trimTrail(t.trail, now);
      }
      if (msg.trailResets)
        for (const [hex, pts] of Object.entries(msg.trailResets)) {
          const t = live.tracks.get(hex);
          if (t) t.trail = trimTrail(pts, now);
        }
      useLive.setState((s) => ({ version: s.version + 1, polling: msg.polling, lastMessageAt: Date.now() }));
      break;
    }
    case 'status':
      useLive.setState({ providers: msg.providers, polling: msg.polling });
      break;
    default:
      break;
  }
}

/** Live, visible aircraft (not fading out), honouring the "show ground traffic" setting. */
export function visibleTracks(): Track[] {
  const showGround = getSettings().showGround;
  const out: Track[] = [];
  for (const t of live.tracks.values()) {
    if (t.removedAt !== undefined) continue;
    if (!showGround && t.ac.onGround) continue;
    out.push(t);
  }
  return out;
}
