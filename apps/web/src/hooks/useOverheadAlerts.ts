import { compassPoint } from '@flight-tracker/shared';
import { useEffect } from 'react';
import { chime } from '../lib/chime';
import { displayName, nf } from '../lib/format';
import { skyGeometry } from '../lib/sky';
import { visibleTracks } from '../live/store';
import { getSettings } from '../state/settings';
import { toast } from '../state/toasts';
import { getUi } from '../state/ui';

const REARM_MS = 10 * 60_000;

/** Raises a toast (and optional chime) when an aircraft climbs above the overhead elevation threshold. */
export function useOverheadAlerts(): void {
  useEffect(() => {
    const alerted = new Map<string, number>();
    const id = setInterval(() => {
      const s = getSettings();
      const loc = getUi().location;
      if (!s.overheadAlerts || !loc || document.hidden) return;
      const now = Date.now();
      let fresh = 0;
      for (const t of visibleTracks()) {
        if (t.ac.onGround) continue;
        const g = skyGeometry(loc, s.observerElevationM, t.pose, t.ac);
        if (g.elevationDeg < s.overheadElevationDeg) continue;
        const last = alerted.get(t.hex);
        alerted.set(t.hex, now);
        if (last !== undefined && now - last < REARM_MS) continue;
        if (fresh++ >= 2) continue;
        toast({
          tone: 'overhead',
          hex: t.hex,
          title: `${displayName(t.ac)} overhead`,
          body: `Look ${compassPoint(g.bearingDeg)} — ${nf(g.elevationDeg)}° up${t.ac.typeDesc ? ` · ${t.ac.typeDesc}` : t.ac.typeCode ? ` · ${t.ac.typeCode}` : ''}`,
          ttlMs: 9000,
        });
      }
      if (fresh > 0 && s.alertSound) chime();
      for (const [hex, at] of alerted) if (now - at > REARM_MS) alerted.delete(hex);
    }, 2000);
    return () => clearInterval(id);
  }, []);
}
