import compress from '@fastify/compress';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import Fastify, { LogController, type FastifyInstance, type FastifyServerOptions } from 'fastify';
import type { Config } from './config';
import { registerApi } from './routes/api';
import { registerWebSocket } from './routes/ws';
import { createServices, type ServiceOptions, type Services } from './services';

export interface BuildOptions extends Omit<ServiceOptions, 'log'> {
  logger?: FastifyServerOptions['logger'];
}

export async function buildApp(
  config: Config,
  opts: BuildOptions = {},
): Promise<{ app: FastifyInstance; services: Services }> {
  const app = Fastify({
    logger: opts.logger ?? { level: config.logLevel },
    trustProxy: true,
    logController: new LogController({ disableRequestLogging: true }),
  });
  const services = createServices(config, { ...opts, log: app.log });
  app.addHook('onClose', async () => services.close());

  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'SAMEORIGIN');
  });
  app.addHook('onResponse', async (req, reply) => {
    if (req.url.startsWith('/api/') && reply.statusCode >= 400) {
      req.log.info(
        { url: req.url, status: reply.statusCode, ms: Math.round(reply.elapsedTime) },
        'request failed',
      );
    }
  });

  await app.register(compress, { threshold: 1024 });
  await app.register(websocket, {
    options: { maxPayload: 64 * 1024, perMessageDeflate: { threshold: 1024 } },
  });

  registerApi(app, services);
  await app.register(async (scoped) => registerWebSocket(scoped, services.hub, config.version));

  if (config.webDir) {
    await app.register(fastifyStatic, {
      root: config.webDir,
      prefix: '/',
      wildcard: true,
      setHeaders(res, path) {
        if (/[\\/]assets[\\/]/.test(path)) res.header('Cache-Control', 'public, max-age=31536000, immutable');
        else res.header('Cache-Control', 'no-cache');
      },
    });
  }

  app.setNotFoundHandler((req, reply) => {
    const accept = req.headers.accept ?? '';
    if (
      config.webDir &&
      req.method === 'GET' &&
      !req.url.startsWith('/api') &&
      accept.includes('text/html')
    ) {
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    }
    return reply.code(404).send({ error: 'Not found' });
  });

  return { app, services };
}
