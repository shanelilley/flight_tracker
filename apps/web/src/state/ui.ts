import type { ObserverLocation, ViewMode } from '@flight-tracker/shared';
import { create } from 'zustand';
import { getSettings } from './settings';

const LOCATION_KEY = 'ft.location';

function storedLocation(): ObserverLocation | undefined {
  try {
    const raw = localStorage.getItem(LOCATION_KEY);
    if (!raw) return undefined;
    const v = JSON.parse(raw) as ObserverLocation;
    if (Number.isFinite(v.lat) && Number.isFinite(v.lon) && Number.isFinite(v.radiusNm)) return v;
  } catch {
    // Ignore malformed or unavailable storage.
  }
  return undefined;
}

export interface Hovered {
  hex: string;
  x: number;
  y: number;
}

export type LeftPanel = 'list' | 'sky';

interface UiStore {
  location?: ObserverLocation;
  /** Increments whenever a location is applied so the map can fly even to the same place. */
  locationNonce: number;
  hovered?: Hovered;
  /** Aircraft highlighted from the list (hover). */
  highlight?: string;
  selected?: string;
  follow: boolean;
  leftPanel: LeftPanel;
  leftOpen: boolean;
  settingsOpen: boolean;
  /** Time-zone overlay laying local times across the map. */
  timezoneOverlay: boolean;
  /** First-person cockpit view of the selected aircraft. */
  cockpit: boolean;
  view: ViewMode;
  mapReady: boolean;
  setLocation(loc: ObserverLocation): void;
  clearLocation(): void;
  select(hex: string | undefined, opts?: { follow?: boolean }): void;
  setCockpit(open?: boolean): void;
  setHovered(h: Hovered | undefined): void;
  setHighlight(hex: string | undefined): void;
  setFollow(on: boolean): void;
  setLeftPanel(p: LeftPanel): void;
  toggleLeft(open?: boolean): void;
  setSettingsOpen(open: boolean): void;
  setTimezoneOverlay(open?: boolean): void;
  setView(v: ViewMode): void;
  setMapReady(): void;
}

export const useUi = create<UiStore>((set, get) => ({
  location: storedLocation(),
  locationNonce: 0,
  follow: false,
  leftPanel: 'list',
  leftOpen: true,
  settingsOpen: false,
  timezoneOverlay: false,
  cockpit: false,
  view: getSettings().defaultView,
  mapReady: false,
  setLocation(loc) {
    try {
      localStorage.setItem(LOCATION_KEY, JSON.stringify(loc));
    } catch {
      // Non-fatal.
    }
    set({
      location: loc,
      locationNonce: get().locationNonce + 1,
      selected: undefined,
      follow: false,
      hovered: undefined,
      cockpit: false,
    });
  },
  clearLocation() {
    try {
      localStorage.removeItem(LOCATION_KEY);
    } catch {
      // Non-fatal.
    }
    set({ location: undefined, selected: undefined, follow: false, cockpit: false });
  },
  select(hex, opts) {
    set({
      selected: hex,
      follow: hex ? (opts?.follow ?? false) : false,
      cockpit: hex ? get().cockpit : false,
    });
  },
  setCockpit(open) {
    const next = open ?? !get().cockpit;
    if (get().cockpit !== next) set({ cockpit: next });
  },
  setHovered(h) {
    const cur = get().hovered;
    if (!h && !cur) return;
    if (h && cur && h.hex === cur.hex && h.x === cur.x && h.y === cur.y) return;
    set({ hovered: h });
  },
  setHighlight(hex) {
    if (get().highlight !== hex) set({ highlight: hex });
  },
  setFollow(on) {
    if (get().follow !== on) set({ follow: on });
  },
  setLeftPanel(p) {
    set({ leftPanel: p, leftOpen: true });
  },
  toggleLeft(open) {
    set({ leftOpen: open ?? !get().leftOpen });
  },
  setSettingsOpen(open) {
    set({ settingsOpen: open });
  },
  setTimezoneOverlay(open) {
    set({ timezoneOverlay: open ?? !get().timezoneOverlay });
  },
  setView(v) {
    set({ view: v });
  },
  setMapReady() {
    set({ mapReady: true });
  },
}));

export const getUi = () => useUi.getState();
