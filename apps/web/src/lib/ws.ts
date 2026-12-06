import type { AreaSubscription, ClientMessage, ServerMessage } from '@flight-tracker/shared';

export type SocketState = 'idle' | 'connecting' | 'open' | 'reconnecting';

const HIDDEN_PAUSE_MS = 3 * 60_000;
const PING_MS = 20_000;

/**
 * Resilient live-data socket: reconnects with exponential back-off, re-subscribes on reconnect and
 * pauses the server-side polling when the tab has been hidden for a while.
 */
export class LiveSocket {
  private ws?: WebSocket;
  private attempt = 0;
  private area?: AreaSubscription;
  private stopped = true;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private pingTimer?: ReturnType<typeof setInterval>;
  private hiddenTimer?: ReturnType<typeof setTimeout>;
  private paused = false;

  constructor(
    private readonly onMessage: (msg: ServerMessage) => void,
    private readonly onState: (state: SocketState) => void,
    private readonly onLatency: (ms: number) => void = () => undefined,
  ) {}

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    document.addEventListener('visibilitychange', this.onVisibility);
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    document.removeEventListener('visibilitychange', this.onVisibility);
    clearTimeout(this.retryTimer);
    clearTimeout(this.hiddenTimer);
    clearInterval(this.pingTimer);
    this.ws?.close(1000, 'client stopped');
    this.ws = undefined;
    this.onState('idle');
  }

  subscribe(area: AreaSubscription): void {
    this.area = area;
    if (!this.paused) this.send({ type: 'subscribe', ...area });
  }

  unsubscribe(): void {
    this.area = undefined;
    this.send({ type: 'unsubscribe' });
  }

  private connect(): void {
    if (this.stopped) return;
    this.onState(this.attempt === 0 ? 'connecting' : 'reconnecting');
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      this.onState('open');
      if (this.area && !this.paused) this.send({ type: 'subscribe', ...this.area });
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.send({ type: 'ping', t: performance.now() }), PING_MS);
    };
    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMessage;
      } catch {
        return;
      }
      if (msg.type === 'pong') this.onLatency(performance.now() - msg.t);
      this.onMessage(msg);
    };
    ws.onclose = () => {
      clearInterval(this.pingTimer);
      if (this.ws !== ws || this.stopped) return;
      this.ws = undefined;
      this.scheduleReconnect();
    };
    ws.onerror = () => ws.close();
  }

  private scheduleReconnect(): void {
    this.attempt++;
    const delay = Math.min(15_000, 500 * 2 ** Math.min(this.attempt - 1, 5)) * (0.8 + Math.random() * 0.4);
    this.onState('reconnecting');
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  private send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private readonly onVisibility = (): void => {
    clearTimeout(this.hiddenTimer);
    if (document.hidden) {
      this.hiddenTimer = setTimeout(() => {
        this.paused = true;
        this.send({ type: 'unsubscribe' });
      }, HIDDEN_PAUSE_MS);
    } else if (this.paused) {
      this.paused = false;
      if (this.area) this.send({ type: 'subscribe', ...this.area });
    }
  };
}
