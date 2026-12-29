import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** Injected by the production build (esbuild `define`). */
declare const __APP_VERSION__: string | undefined;

const here = dirname(fileURLToPath(import.meta.url));

const bool = z
  .string()
  .optional()
  .transform((v) => v !== undefined && /^(1|true|yes|on)$/i.test(v.trim()));

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  HOST: z.string().default('0.0.0.0'),
  DATA_DIR: z.string().default('./data'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  PROVIDERS: optionalString,
  MOCK_AIRCRAFT: z.coerce.number().int().min(0).max(5000).optional(),
  OPENSKY_CLIENT_ID: optionalString,
  OPENSKY_CLIENT_SECRET: optionalString,
  ADSBLOL_API_KEY: optionalString,
  ADSBLOL_DAILY_QUOTA: z.coerce.number().int().positive().optional(),
  NOMINATIM_FALLBACK: bool,
  CONTACT_EMAIL: optionalString,
  WEB_DIR: optionalString,
  ASSETS_DIR: optionalString,
  APP_VERSION: optionalString,
});

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  logLevel: string;
  /** Provider ids forced by the environment, e.g. `mock`. Overrides the UI order. */
  providers?: string[];
  mock: boolean;
  /** Size of the simulated fleet when the mock provider is active. */
  mockAircraft?: number;
  opensky?: { clientId: string; clientSecret: string };
  adsblolApiKey?: string;
  adsblolDailyQuota?: number;
  nominatimFallback: boolean;
  contactEmail?: string;
  webDir?: string;
  assetsDir: string;
  version: string;
  userAgent: string;
}

const firstExisting = (candidates: Array<string | undefined>, marker: string): string | undefined =>
  candidates.find((c): c is string => !!c && existsSync(resolve(c, marker)));

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${issues}`);
  }
  const e = parsed.data;
  const providers = e.PROVIDERS?.split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const version = e.APP_VERSION ?? (typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev');
  const contact = e.CONTACT_EMAIL ? `; ${e.CONTACT_EMAIL}` : '';

  return {
    port: e.PORT,
    host: e.HOST,
    dataDir: resolve(e.DATA_DIR),
    logLevel: e.LOG_LEVEL,
    providers,
    mock: providers?.includes('mock') ?? false,
    mockAircraft: e.MOCK_AIRCRAFT,
    opensky:
      e.OPENSKY_CLIENT_ID && e.OPENSKY_CLIENT_SECRET
        ? { clientId: e.OPENSKY_CLIENT_ID, clientSecret: e.OPENSKY_CLIENT_SECRET }
        : undefined,
    adsblolApiKey: e.ADSBLOL_API_KEY,
    adsblolDailyQuota: e.ADSBLOL_DAILY_QUOTA,
    nominatimFallback: e.NOMINATIM_FALLBACK,
    contactEmail: e.CONTACT_EMAIL,
    webDir: firstExisting(
      [e.WEB_DIR, resolve(here, 'public'), resolve(here, '../../web/dist')],
      'index.html',
    ),
    assetsDir:
      firstExisting([e.ASSETS_DIR, resolve(here, '../data'), resolve(here, 'data')], 'airports.json') ??
      resolve(here, '../data'),
    version,
    userAgent: `FlightTracker/${version} (+https://github.com/slilley_inta/flight_tracker${contact})`,
  };
}
