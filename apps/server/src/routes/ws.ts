import { MAX_RADIUS_NM, type ServerMessage } from '@flight-tracker/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { PollingHub, Subscriber } from '../poller/area-poller';

const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('subscribe'),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    radiusNm: z.number().min(1).max(MAX_RADIUS_NM),
  }),
  z.object({ type: z.literal('unsubscribe') }),
  z.object({ type: z.literal('ping'), t: z.number() }),
]);

const OPEN = 1;

export function registerWebSocket(app: FastifyInstance, hub: PollingHub, version: string): void {
  app.get('/ws', { websocket: true }, (socket, req) => {
    const sub: Subscriber = {
      send(msg: ServerMessage) {
        if (socket.readyState === OPEN) socket.send(JSON.stringify(msg));
      },
    };
    let alive = true;
    const heartbeat = setInterval(() => {
      if (!alive) {
        socket.terminate();
        return;
      }
      alive = false;
      socket.ping();
    }, 30_000);
    heartbeat.unref?.();

    socket.on('pong', () => {
      alive = true;
    });
    socket.on('message', (raw) => {
      alive = true;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw.toString());
      } catch {
        sub.send({ type: 'error', message: 'Messages must be JSON' });
        return;
      }
      const msg = ClientMessageSchema.safeParse(parsed);
      if (!msg.success) {
        sub.send({ type: 'error', message: 'Unrecognised message' });
        return;
      }
      const m = msg.data;
      if (m.type === 'subscribe') hub.subscribe(sub, { lat: m.lat, lon: m.lon, radiusNm: m.radiusNm });
      else if (m.type === 'unsubscribe') hub.unsubscribe(sub);
      else sub.send({ type: 'pong', t: m.t, serverTime: Date.now() });
    });
    socket.on('close', () => {
      clearInterval(heartbeat);
      hub.unsubscribe(sub);
    });
    socket.on('error', (err) => req.log.debug({ err }, 'websocket error'));

    sub.send({ type: 'hello', serverTime: Date.now(), version });
  });
}
