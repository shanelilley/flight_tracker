import { create } from 'zustand';

export const SPEEDS = [300, 900, 2400] as const;

interface DisastersStore {
  /** Browse index open? */
  indexOpen: boolean;
  /** Currently-open briefing, or undefined. */
  openId?: string;
  /** Increments on every opening so the camera can replay its arrival. */
  nonce: number;
  /** Replay clock (epoch ms within the flight). */
  t: number;
  playing: boolean;
  speed: number;
  /** Optional spoken narration via the browser's speech synthesis. */
  audio: boolean;
  /** Timeline event the user last focused. */
  focus?: string;
  openIndex(): void;
  closeIndex(): void;
  open(id: string): void;
  close(): void;
  play(): void;
  pause(): void;
  seek(t: number): void;
  setSpeed(speed: number): void;
  setAudio(audio: boolean): void;
  setFocus(id: string | undefined): void;
  /** Advances the replay clock by real elapsed milliseconds. */
  tick(dtMs: number): void;
}

export const useDisasters = create<DisastersStore>((set, get) => ({
  indexOpen: false,
  nonce: 0,
  t: 0,
  playing: false,
  speed: SPEEDS[1],
  audio: false,
  openIndex() {
    set({ indexOpen: true });
  },
  closeIndex() {
    set({ indexOpen: false });
  },
  open(id) {
    set({ indexOpen: false, openId: id, nonce: get().nonce + 1, t: 0, playing: false, focus: undefined });
  },
  close() {
    if (get().openId) set({ openId: undefined, playing: false, focus: undefined });
  },
  play() {
    const s = get();
    const d = findPath(s.openId);
    const end = d ? d[d.length - 1]!.t : 0;
    set({ playing: true, t: s.t >= end ? d?.[0]?.t ?? 0 : s.t });
  },
  pause() {
    set({ playing: false });
  },
  seek(t) {
    const d = findPath(get().openId);
    if (!d) return;
    set({ t: Math.max(d[0]!.t, Math.min(d[d.length - 1]!.t, t)) });
  },
  setSpeed(speed) {
    set({ speed });
  },
  setAudio(audio) {
    set({ audio });
  },
  setFocus(id) {
    set({ focus: id });
  },
  tick(dtMs) {
    const s = get();
    if (!s.playing) return;
    const d = findPath(s.openId);
    if (!d) return;
    const t = s.t + dtMs * s.speed;
    const end = d[d.length - 1]!.t;
    if (t >= end) set({ t: end, playing: false });
    else set({ t });
  },
}));

export const getDisasters = () => useDisasters.getState();

// Imported lazily below to avoid a cycle: curated.ts only imports types.
import { DISASTERS } from './curated';
import type { PathPoint } from './types';

function findPath(id: string | undefined): PathPoint[] | undefined {
  if (!id) return undefined;
  return DISASTERS.find((d) => d.id === id)?.path;
}