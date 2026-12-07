import type { DatabaseSync } from 'node:sqlite';
import type { Config } from './config';
import { AirportIndex } from './enrich/airports';
import { DetailsService } from './enrich/details';
import { TraceService } from './enrich/trace';
import { Geocoder } from './geocode/geocoder';
import { HttpClient, type FetchLike } from './lib/http';
import { PollingHub, type Logger } from './poller/area-poller';
import { ProviderManager } from './providers/manager';
import { MockProvider } from './providers/mock';
import { OpenSkyProvider } from './providers/opensky';
import { AdsbFiProvider, AdsbLolProvider } from './providers/readsb-providers';
import type { LiveProvider } from './providers/types';
import { Cache } from './store/cache';
import { openDatabase } from './store/db';
import { LocationStore } from './store/locations';
import { QuotaLedger } from './store/quota';
import { SettingsStore } from './store/settings';

export interface Services {
  config: Config;
  db: DatabaseSync;
  cache: Cache;
  settings: SettingsStore;
  locations: LocationStore;
  manager: ProviderManager;
  providers: LiveProvider[];
  hub: PollingHub;
  geocoder: Geocoder;
  details: DetailsService;
  trace: TraceService;
  airports: AirportIndex;
  close(): void;
}

export interface ServiceOptions {
  fetch?: FetchLike;
  now?: () => number;
  log: Logger;
  /** Use an in-memory database (tests). */
  inMemory?: boolean;
  idleGraceMs?: number;
}

export function createServices(config: Config, opts: ServiceOptions): Services {
  const now = opts.now ?? Date.now;
  const http = new HttpClient(opts.fetch ?? fetch, config.userAgent);
  const db = openDatabase(opts.inMemory ? ':memory:' : config.dataDir);
  const cache = new Cache(db, now);
  const settings = new SettingsStore(db);
  const locations = new LocationStore(db, 30, now);
  const quota = new QuotaLedger(db, now);

  const mock = config.mock ? new MockProvider(now, config.mockAircraft) : undefined;
  const adsblol = new AdsbLolProvider(http, config.adsblolApiKey, config.adsblolDailyQuota, now);
  const providers: LiveProvider[] = [
    new AdsbFiProvider(http, now),
    adsblol,
    new OpenSkyProvider(http, config.opensky, now),
    ...(mock ? [mock] : []),
  ];
  const manager = new ProviderManager(providers, quota, () => settings.get(), config.providers, now);
  const hub = new PollingHub({
    manager,
    settings: () => settings.get(),
    log: opts.log,
    now,
    idleGraceMs: opts.idleGraceMs,
  });
  settings.onChange(() => hub.reschedule());

  return {
    config,
    db,
    cache,
    settings,
    locations,
    manager,
    providers,
    hub,
    geocoder: new Geocoder({ http, cache, mock: config.mock, nominatimFallback: config.nominatimFallback }),
    details: new DetailsService({
      http,
      cache,
      mock,
      now,
      routeTtlMs: () => settings.get().enrichmentTtlH * 60 * 60 * 1000,
    }),
    trace: new TraceService({ http, cache, manager, mock, now, adsblolHeaders: () => adsblol.headers() }),
    airports: AirportIndex.fromAssets(config.assetsDir),
    close() {
      hub.close();
      db.close();
    },
  };
}
