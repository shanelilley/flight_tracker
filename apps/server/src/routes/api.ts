import { APP_NAME, MAX_RADIUS_NM } from '@flight-tracker/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { TraceUnavailableError } from '../enrich/trace';
import { HttpError } from '../lib/http';
import type { Services } from '../services';

const lat = z.coerce.number().min(-90).max(90);
const lon = z.coerce.number().min(-180).max(180);
const radius = z.coerce.number().min(1).max(MAX_RADIUS_NM);
const hexParam = z.object({ hex: z.string().regex(/^~?[0-9a-fA-F]{6}$/) });
const idParam = z.object({ id: z.coerce.number().int().positive() });

const LocationBody = z.object({
  label: z.string().trim().min(1).max(200),
  query: z.string().trim().max(300).default(''),
  lat,
  lon,
  radiusNm: radius,
});

const LocationPatch = z
  .object({ label: z.string().trim().min(1).max(200), pinned: z.boolean(), radiusNm: radius })
  .partial();

function badRequest(reply: FastifyReply, error: z.ZodError): FastifyReply {
  return reply
    .code(400)
    .send({ error: 'Invalid request', issues: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
}

function upstreamError(reply: FastifyReply, err: unknown, what: string): FastifyReply {
  if (err instanceof TraceUnavailableError) return reply.code(503).send({ error: err.message });
  const status = err instanceof HttpError && err.status === 429 ? 429 : 502;
  return reply.code(status).send({
    error: `${what} is unavailable right now`,
    detail: err instanceof Error ? err.message : undefined,
  });
}

const ATTRIBUTIONS = [
  { label: 'OpenFreeMap', url: 'https://openfreemap.org' },
  { label: '© OpenMapTiles', url: 'https://www.openmaptiles.org/' },
  { label: '© OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright' },
];

export function registerApi(app: FastifyInstance, s: Services): void {
  app.get('/api/health', async () => ({
    status: 'ok',
    name: APP_NAME,
    version: s.config.version,
    uptimeS: Math.round(process.uptime()),
  }));

  app.get('/api/config', async () => ({
    name: APP_NAME,
    version: s.config.version,
    mock: s.config.mock,
    providers: s.manager.status(),
    attributions: [
      ...ATTRIBUTIONS,
      ...s.providers
        .filter((p) => (s.config.mock ? p.info.id === 'mock' : p.info.id !== 'mock'))
        .map((p) => ({ label: p.info.attribution, url: p.info.url })),
      ...(s.config.mock
        ? []
        : [{ label: 'Routes & registry: adsbdb, hexdb', url: 'https://www.adsbdb.com' }]),
      { label: 'Airports: OurAirports', url: 'https://ourairports.com' },
    ],
  }));

  app.get('/api/providers', async () => s.manager.status());

  app.get('/api/settings', async () => s.settings.get());
  app.put('/api/settings', async (req) => s.settings.update(req.body));
  app.delete('/api/settings', async () => s.settings.reset());

  app.get('/api/locations', async () => s.locations.list());
  app.post('/api/locations', async (req, reply) => {
    const body = LocationBody.safeParse(req.body);
    if (!body.success) return badRequest(reply, body.error);
    return reply.code(201).send(s.locations.use(body.data));
  });
  app.patch('/api/locations/:id', async (req, reply) => {
    const params = idParam.safeParse(req.params);
    const body = LocationPatch.safeParse(req.body);
    if (!params.success) return badRequest(reply, params.error);
    if (!body.success) return badRequest(reply, body.error);
    const updated = s.locations.update(params.data.id, body.data);
    return updated ?? reply.code(404).send({ error: 'Location not found' });
  });
  app.delete('/api/locations/:id', async (req, reply) => {
    const params = idParam.safeParse(req.params);
    if (!params.success) return badRequest(reply, params.error);
    return s.locations.remove(params.data.id)
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'Location not found' });
  });
  app.delete('/api/locations', async () => ({ removed: s.locations.clearRecent() }));

  app.get('/api/geocode', async (req, reply) => {
    const q = z
      .object({
        q: z.string().trim().min(1).max(300),
        lat: lat.optional(),
        lon: lon.optional(),
        limit: z.coerce.number().int().min(1).max(15).default(8),
      })
      .safeParse(req.query);
    if (!q.success) return badRequest(reply, q.error);
    const near =
      q.data.lat !== undefined && q.data.lon !== undefined ? { lat: q.data.lat, lon: q.data.lon } : undefined;
    try {
      return await s.geocoder.search(q.data.q, near, q.data.limit);
    } catch (err) {
      req.log.warn({ err }, 'geocode failed');
      return upstreamError(reply, err, 'Address search');
    }
  });

  app.get('/api/reverse', async (req, reply) => {
    const q = z.object({ lat, lon }).safeParse(req.query);
    if (!q.success) return badRequest(reply, q.error);
    try {
      return (
        (await s.geocoder.reverse(q.data.lat, q.data.lon)) ??
        reply.code(404).send({ error: 'Nothing found here' })
      );
    } catch (err) {
      return upstreamError(reply, err, 'Reverse geocoding');
    }
  });

  app.get('/api/airports', async (req, reply) => {
    const q = z
      .object({
        south: lat,
        west: lon,
        north: lat,
        east: lon,
        small: z.enum(['0', '1']).default('1'),
        limit: z.coerce.number().int().min(1).max(5000).default(1500),
      })
      .safeParse(req.query);
    if (!q.success) return badRequest(reply, q.error);
    reply.header('Cache-Control', 'public, max-age=86400');
    return s.airports.query(q.data, q.data.limit, q.data.small === '1');
  });

  app.get('/api/aircraft/:hex/details', async (req, reply) => {
    const params = hexParam.safeParse(req.params);
    const q = z
      .object({ callsign: z.string().trim().max(10).optional(), lat: lat.optional(), lon: lon.optional() })
      .safeParse(req.query);
    if (!params.success) return badRequest(reply, params.error);
    if (!q.success) return badRequest(reply, q.error);
    try {
      return await s.details.get(params.data.hex.toLowerCase(), q.data);
    } catch (err) {
      req.log.warn({ err }, 'details lookup failed');
      return upstreamError(reply, err, 'Aircraft details');
    }
  });

  app.get('/api/aircraft/:hex/trace', async (req, reply) => {
    const params = hexParam.safeParse(req.params);
    if (!params.success) return badRequest(reply, params.error);
    try {
      return await s.trace.get(params.data.hex.toLowerCase());
    } catch (err) {
      if (!(err instanceof TraceUnavailableError)) req.log.warn({ err }, 'trace lookup failed');
      return upstreamError(reply, err, 'Flight history');
    }
  });
}
