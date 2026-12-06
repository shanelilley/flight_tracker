import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { FetchLike } from '../src/lib/http';

export const fixture = <T = unknown>(name: string): T =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8')) as T;

export interface Call {
  url: string;
  init?: RequestInit;
}

type Handler = (url: URL, init?: RequestInit) => Response | Promise<Response>;

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

/** A fetch stub that routes by URL substring and records every call. */
export function fakeFetch(routes: Array<[string | RegExp, Handler]>): FetchLike & { calls: Call[] } {
  const calls: Call[] = [];
  const fn = (async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), init });
    for (const [match, handler] of routes) {
      if (typeof match === 'string' ? url.toString().includes(match) : match.test(url.toString()))
        return handler(url, init);
    }
    return json({ error: 'no route' }, 599);
  }) as FetchLike & { calls: Call[] };
  fn.calls = calls;
  return fn;
}

export const silentLog = { info() {}, warn() {}, debug() {} };
