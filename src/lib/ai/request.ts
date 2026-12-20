import { asError, fromStatus } from './errors';
import { AiError, type AiTransport, type HttpReply, type ProviderKind } from './types';

/** Reading a few files of a disk that may be waking up, or a list of hundreds of models. */
export const LIST_TIMEOUT_MS = 10_000;

/**
 * A model that thinks for a while before its first word (it loads, or it reasons) is not a
 * server that has stopped: the native side waits this long for the next piece, and no longer.
 */
export const CHAT_IDLE_MS = 120_000;

/** A GET that answered with success, or the `AiError` of what went wrong. A 404 is a service that has no such page. */
export async function ask(
  transport: AiTransport,
  url: string,
  timeoutMs: number,
  provider?: ProviderKind
): Promise<HttpReply> {
  let reply: HttpReply;
  try {
    reply = await transport.get(url, timeoutMs, provider);
  } catch (error) {
    throw asError(error);
  }
  if (reply.status === 404) throw new AiError('wrongService');
  if (reply.status < 200 || reply.status > 299) throw fromStatus(reply.status, reply.body);
  return reply;
}

/** Errors that happen while the pieces are being read are the native codes too. */
async function* mapErrors(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  try {
    yield* chunks;
  } catch (error) {
    throw asError(error);
  }
}

/**
 * POSTs a chat and gives back the pieces of the answer, or throws the `AiError` of a refusal
 * (the server's own words kept as the detail). The pieces end quietly when `signal` aborts.
 */
export async function openChat(
  transport: AiTransport,
  url: string,
  body: unknown,
  signal: AbortSignal | undefined,
  provider?: ProviderKind
): Promise<AsyncGenerator<string>> {
  let reply;
  try {
    reply = await transport.stream(url, JSON.stringify(body), CHAT_IDLE_MS, signal, provider);
  } catch (error) {
    throw asError(error);
  }
  if (reply.status >= 200 && reply.status <= 299) return mapErrors(reply.chunks);
  let said = '';
  try {
    for await (const chunk of reply.chunks) said += chunk;
  } catch {
    // What the server said is a bonus: the status is the answer.
  }
  throw fromStatus(reply.status, said);
}
