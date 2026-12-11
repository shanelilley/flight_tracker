import { AnimatePresence } from 'motion/react';
import { DetailPanel } from './components/DetailPanel';
import { HoverCard } from './components/HoverCard';
import { LeftPanel } from './components/LeftPanel';
import { MapControls } from './components/MapControls';
import { SettingsDrawer } from './components/SettingsDrawer';
import { StatusBar } from './components/StatusBar';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { Welcome } from './components/Welcome';
import { useOverheadAlerts } from './hooks/useOverheadAlerts';
import { MapView } from './map/MapView';
import { Memorial } from './memorial/Memorial';
import { useMemorial } from './memorial/store';
import { useUi } from './state/ui';

export function App() {
  const location = useUi((s) => s.location);
  const memorial = useMemorial((s) => s.open);
  useOverheadAlerts();
  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-bg text-fg">
      <MapView />
      <div className="map-vignette pointer-events-none absolute inset-0 z-10" />
      <TopBar />
      <AnimatePresence>{!location && !memorial && <Welcome key="welcome" />}</AnimatePresence>
      {location && !memorial && <LeftPanel />}
      <DetailPanel />
      {!memorial && <MapControls />}
      <Memorial />
      <StatusBar />
      <HoverCard />
      <Toasts />
      <SettingsDrawer />
    </main>
  );
}
