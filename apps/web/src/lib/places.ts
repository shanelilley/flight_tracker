import { api } from './api';
import { getSettings } from '../state/settings';
import { toast } from '../state/toasts';
import { getUi } from '../state/ui';

/** Geocodes a query and applies the best match as the observer location. */
export async function applyPlace(query: string): Promise<void> {
  try {
    const [first] = await api.geocode(query);
    if (!first) {
      toast({ tone: 'warn', title: 'No match found', body: query });
      return;
    }
    const saved = await api.useLocation({
      label: first.label,
      query,
      lat: first.lat,
      lon: first.lon,
      radiusNm: getSettings().defaultRadiusNm,
    });
    getUi().setLocation({ lat: saved.lat, lon: saved.lon, label: saved.label, radiusNm: saved.radiusNm });
  } catch (err) {
    toast({
      tone: 'danger',
      title: 'Could not use that location',
      body: err instanceof Error ? err.message : undefined,
    });
  }
}
