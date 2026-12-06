export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterS?: number,
    readonly body?: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** HTTP statuses that resolve with `null` data instead of throwing (e.g. 404 "unknown"). */
  allowStatus?: number[];
}

export interface HttpResult<T> {
  status: number;
  data: T | null;
  headers: Headers;
  latencyMs: number;
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const s = Number(value);
  if (Number.isFinite(s)) return Math.max(0, s);
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, (at - Date.now()) / 1000) : undefined;
}

/** Thin JSON client with timeouts, a consistent error type and Retry-After handling. */
export class HttpClient {
  constructor(
    private readonly fetchFn: FetchLike,
    private readonly userAgent: string,
  ) {}

  async json<T>(url: string | URL, opts: RequestOptions = {}): Promise<HttpResult<T>> {
    const timeout = AbortSignal.timeout(opts.timeoutMs ?? 10_000);
    const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
    const headers: Record<string, string> = {
      'User-Agent': this.userAgent,
      Accept: 'application/json',
      ...opts.headers,
    };
    let body: string | undefined;
    if (opts.body !== undefined) {
      body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
      headers['Content-Type'] ??= 'application/json';
    }
    const started = performance.now();
    let res: Response;
    try {
      res = await this.fetchFn(url, { method: opts.method ?? 'GET', headers, body, signal });
    } catch (err) {
      const reason = timeout.aborted ? 'timed out' : err instanceof Error ? err.message : String(err);
      throw new HttpError(`Request to ${new URL(url).host} failed: ${reason}`, 0);
    }
    const latencyMs = Math.round(performance.now() - started);
    const text = await res.text();
    if (!res.ok && !opts.allowStatus?.includes(res.status)) {
      throw new HttpError(
        `${new URL(url).host} responded ${res.status}`,
        res.status,
        parseRetryAfter(res.headers.get('retry-after')),
        text.slice(0, 500),
      );
    }
    let data: T | null = null;
    if (text.trim()) {
      try {
        data = JSON.parse(text) as T;
      } catch {
        if (res.ok) throw new HttpError(`${new URL(url).host} returned invalid JSON`, res.status);
      }
    }
    return { status: res.status, data, headers: res.headers, latencyMs };
  }
}
