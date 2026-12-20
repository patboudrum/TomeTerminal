import type { AiTransport, HttpGet, HttpReply, HttpStream } from '../types';

/** `pieces` as the chunks of a stream, one after the other. */
export async function* chunksOf(pieces: readonly string[]): AsyncGenerator<string> {
  for (const piece of pieces) {
    await Promise.resolve();
    yield piece;
  }
}

/** Any string cut at every `size` characters, to try what a line cut in two does. */
export const cut = (text: string, size: number): string[] =>
  Array.from({ length: Math.ceil(text.length / size) }, (_, i) =>
    text.slice(i * size, (i + 1) * size)
  );

export interface Asked {
  readonly url: string;
  readonly timeoutMs?: number;
  readonly body?: unknown;
  readonly idleMs?: number;
  /** The provider whose key would sign the request. */
  readonly provider?: string;
}

export interface FakeStreamAnswer {
  readonly status: number;
  readonly pieces: readonly string[];
  /** Rejects with this once the pieces are read, as a connection that drops does. */
  readonly then?: unknown;
}

/**
 * A transport that answers by path: a `HttpReply` for a GET, a `FakeStreamAnswer` for a POST,
 * a string (or an Error) to reject with, nothing for a 404. It remembers what it was asked.
 */
export function fakeTransport(routes: Record<string, unknown> = {}) {
  const asked: Asked[] = [];
  const find = (url: string) => routes[new URL(url).pathname];
  const get: HttpGet = async (url, timeoutMs, provider) => {
    asked.push({ url, timeoutMs, ...(provider ? { provider } : {}) });
    const answer = find(url);
    if (answer instanceof Error || typeof answer === 'string') throw answer;
    return (answer as HttpReply | undefined) ?? { status: 404, body: '{"error":"not found"}' };
  };
  const stream: HttpStream = async (url, body, idleMs, signal, provider) => {
    asked.push({ url, body: JSON.parse(body), idleMs, ...(provider ? { provider } : {}) });
    const answer = find(url);
    if (answer instanceof Error || typeof answer === 'string') throw answer;
    const { status, pieces, then } = (answer as FakeStreamAnswer | undefined) ?? {
      status: 404,
      pieces: ['{"error":"not found"}']
    };
    // Aborting ends the pieces, quietly, as the real transport does.
    async function* chunks() {
      for await (const piece of chunksOf(pieces)) {
        if (signal?.aborted) return;
        yield piece;
      }
      if (then !== undefined) throw then;
    }
    return { status, chunks: chunks() };
  };
  const transport: AiTransport = { get, stream };
  return { transport, asked };
}

export const reply = (status: number, body: string): HttpReply => ({ status, body });
