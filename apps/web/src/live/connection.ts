import { LiveSocket } from '../lib/ws';
import { getSettings, useSettings } from '../state/settings';
import { useUi } from '../state/ui';
import { clearTracks, handleServerMessage, live, refreshPredictions, useLive } from './store';

let socket: LiveSocket | undefined;

/** Connects the live socket and keeps the server subscription in sync with the chosen location. */
export function startLive(): () => void {
  socket = new LiveSocket(
    handleServerMessage,
    (state) => useLive.setState({ socket: state }),
    (ms) => useLive.setState({ latencyMs: Math.round(ms) }),
  );
  socket.start();

  const apply = () => {
    const loc = useUi.getState().location;
    if (!loc) {
      socket?.unsubscribe();
      clearTracks();
      return;
    }
    const a = live.area;
    if (!a || a.lat !== loc.lat || a.lon !== loc.lon) useLive.setState({ hasSnapshot: false });
    socket?.subscribe({ lat: loc.lat, lon: loc.lon, radiusNm: loc.radiusNm });
  };

  const unsubUi = useUi.subscribe((s, prev) => {
    if (s.location !== prev.location || s.locationNonce !== prev.locationNonce) apply();
  });
  let horizon = getSettings().predictionMinutes;
  const unsubSettings = useSettings.subscribe((s) => {
    if (s.settings.predictionMinutes !== horizon) {
      horizon = s.settings.predictionMinutes;
      refreshPredictions();
    }
  });
  apply();

  return () => {
    unsubUi();
    unsubSettings();
    socket?.stop();
    socket = undefined;
  };
}
