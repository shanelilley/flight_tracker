import { useEffect, useState } from 'react';
import { useLive } from '../live/store';

/** Re-renders the component `hz` times per second while `enabled`. */
export function useTicker(hz: number, enabled = true): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled || hz <= 0) return;
    const id = setInterval(() => setN((x) => x + 1), 1000 / hz);
    return () => clearInterval(id);
  }, [hz, enabled]);
  return n;
}

/** Re-renders whenever new live data arrives. */
export const useLiveVersion = (): number => useLive((s) => s.version);

/** Tracks a media query. */
export function useMedia(query: string): boolean {
  const [match, setMatch] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}
