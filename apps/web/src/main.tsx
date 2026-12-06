import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import 'flag-icons/css/flag-icons.min.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles/index.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startThemeSync } from './lib/theme';
import { startLive } from './live/connection';
import { live } from './live/store';
import { getMap } from './map/controller';
import { queryClient } from './state/enrich';
import { getSettings, useSettings } from './state/settings';
import { getUi } from './state/ui';

async function boot(): Promise<void> {
  // Settings live on the server; give them a moment so the first frame uses the saved preferences.
  await Promise.race([useSettings.getState().load(), new Promise((r) => setTimeout(r, 1500))]);
  getUi().setView(getSettings().defaultView);
  startThemeSync();
  startLive();
  if (import.meta.env.DEV) exposeDebugHandle();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  );
}

void boot();

/** Dev/e2e hook: lets tests reach the map and live store without poking at React internals. */
function exposeDebugHandle(): void {
  Object.defineProperty(window, '__ft', {
    configurable: true,
    value: {
      get map() {
        return getMap();
      },
      live,
      ui: getUi,
    },
  });
}
