import { APP_NAME } from '@flight-tracker/shared';
import { buildApp } from './app';
import { loadConfig } from './config';

const config = loadConfig();
const { app, services } = await buildApp(config);

const pruneTimer = setInterval(() => {
  try {
    services.cache.prune();
  } catch (err) {
    app.log.warn({ err }, 'cache prune failed');
  }
}, 60 * 60_000);
pruneTimer.unref();

let closing = false;
async function shutdown(signal: string): Promise<void> {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, 'shutting down');
  clearInterval(pruneTimer);
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  try {
    await app.close();
    process.exit(0);
  } catch (err) {
    app.log.error({ err }, 'error during shutdown');
    process.exit(1);
  }
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

try {
  await app.listen({ port: config.port, host: config.host });
  const sources = services.manager.status().map((p) => `${p.name}${p.configured ? ' (configured)' : ''}`);
  app.log.info(
    {
      version: config.version,
      dataDir: config.dataDir,
      web: config.webDir ?? 'not bundled (dev mode)',
      airports: services.airports.size,
      sources,
    },
    `${APP_NAME} ready on http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`,
  );
} catch (err) {
  app.log.error({ err }, 'failed to start');
  process.exit(1);
}
