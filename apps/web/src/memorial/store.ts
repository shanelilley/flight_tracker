import { create } from 'zustand';
import { END, START } from './mh370';

export const SPEEDS = [300, 900, 2400] as const;

interface MemorialStore {
  open: boolean;
  /** Increments on every opening so the camera can replay its arrival. */
  nonce: number;
  /** Replay clock (epoch ms within the flight). */
  t: number;
  playing: boolean;
  speed: number;
  /** Timeline event the user last focused. */
  focus?: string;
  start(): void;
  close(): void;
  play(): void;
  pause(): void;
  seek(t: number): void;
  setSpeed(speed: number): void;
  setFocus(id: string | undefined): void;
  /** Advances the replay clock by real elapsed milliseconds. */
  tick(dtMs: number): void;
}

export const useMemorial = create<MemorialStore>((set, get) => ({
  open: false,
  nonce: 0,
  t: END,
  playing: false,
  speed: SPEEDS[1],
  start() {
    set({ open: true, nonce: get().nonce + 1, t: END, playing: false, focus: undefined });
  },
  close() {
    if (get().open) set({ open: false, playing: false, focus: undefined });
  },
  play() {
    set({ playing: true, t: get().t >= END ? START : get().t });
  },
  pause() {
    set({ playing: false });
  },
  seek(t) {
    set({ t: Math.max(START, Math.min(END, t)) });
  },
  setSpeed(speed) {
    set({ speed });
  },
  setFocus(id) {
    set({ focus: id });
  },
  tick(dtMs) {
    const s = get();
    if (!s.playing) return;
    const t = s.t + dtMs * s.speed;
    if (t >= END) set({ t: END, playing: false });
    else set({ t });
  },
}));

export const getMemorial = () => useMemorial.getState();
