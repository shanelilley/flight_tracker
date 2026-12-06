import { useEffect, useRef } from 'react';
import { useTrace } from '../state/enrich';
import { useUi } from '../state/ui';
import { createMap, getScene } from './controller';

export function MapView() {
  const ref = useRef<HTMLDivElement>(null);
  const selected = useUi((s) => s.selected);
  const trace = useTrace(selected);

  useEffect(() => {
    if (!ref.current) return;
    return createMap(ref.current);
  }, []);

  useEffect(() => {
    getScene()?.setTrace(trace.data?.hex === selected ? trace.data : undefined);
  }, [trace.data, selected]);

  // MapLibre's (unlayered) CSS forces position:relative on the map element, so size it via an absolute wrapper.
  return (
    <div className="map-backdrop absolute inset-0">
      <div ref={ref} className="size-full" aria-label="Live flight map" role="application" />
    </div>
  );
}
