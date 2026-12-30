import { AnimatePresence } from 'motion/react';
import { CockpitView } from './components/CockpitView';
import { DetailPanel } from './components/DetailPanel';
import { HoverCard } from './components/HoverCard';
import { LeftPanel } from './components/LeftPanel';
import { MapControls } from './components/MapControls';
import { SettingsDrawer } from './components/SettingsDrawer';
import { StatusBar } from './components/StatusBar';
import { TimezoneOverlay } from './components/TimeOverlay';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { Welcome } from './components/Welcome';
import { Disasters } from './disasters/Disasters';
import { useDisasters } from './disasters/store';
import { useOverheadAlerts } from './hooks/useOverheadAlerts';
import { MapView } from './map/MapView';
import { Memorial } from './memorial/Memorial';
import { useMemorial } from './memorial/store';
import { useUi } from './state/ui';

export function App() {
  const location = useUi((s) => s.location);
  const memorial = useMemorial((s) => s.open);
  const disasters = useDisasters((s) => s.indexOpen || !!s.openId);
  useOverheadAlerts();
  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-bg text-fg">
      <MapView />
      <div className="map-vignette pointer-events-none absolute inset-0 z-10" />
      <TimezoneOverlay />
      <TopBar />
      <AnimatePresence>
        {!location && !memorial && !disasters && <Welcome key="welcome" />}
      </AnimatePresence>
      {location && !memorial && !disasters && <LeftPanel />}
      <DetailPanel />
      <CockpitView />
      {!memorial && !disasters && <MapControls />}
      <Memorial />
      <Disasters />
      <StatusBar />
      <HoverCard />
      <Toasts />
      <SettingsDrawer />
    </main>
  );
}
