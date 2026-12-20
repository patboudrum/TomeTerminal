import { AiError, ERROR_CODES, type AiErrorCode } from './types';
import type { AiProvider, Detected, HttpGet, HttpReply, ModelInfo } from './types';
import { endpoint } from './url';

/** Detecting is a question to a server of this machine: it answers at once or not at all. */
const DETECT_TIMEOUT_MS = 3_000;
/** Listing reads a few files of a disk that may be waking up. */
const LIST_TIMEOUT_MS = 10_000;

const MAX_MODELS = 2_000;
const MAX_TEXT = 200;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' && value.length <= MAX_TEXT ? value : undefined;

const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;

/** A field that is there, or nothing: `exactOptionalPropertyTypes` forbids `undefined` in a model. */
const only = <K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } =>
  (value === undefined ? {} : { [key]: value }) as { [P in K]?: V };

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

/** `http://host/api/version` answers `{"version": "0.40.19"}`; anything else is not Ollama. */
export function parseVersion(body: string): Detected {
  const data = parseJson(body);
  const version = isObject(data) ? text(data['version']) : undefined;
  if (version === undefined) throw new AiError('notOllama');
  return { version };
}

/**
 * The models of `/api/tags`. Nothing of the answer is believed: an entry without a name is
 * dropped, a field of the wrong type is left out, the list is bounded, and a name appears once.
 */
export function parseModels(body: string): readonly ModelInfo[] {
  const data = parseJson(body);
  const entries = isObject(data) ? data['models'] : undefined;
  if (!Array.isArray(entries)) throw new AiError('badResponse');
  const found = new Map<string, ModelInfo>();
  for (const entry of entries.slice(0, MAX_MODELS)) {
    if (!isObject(entry)) continue;
    const id = text(entry['name']) ?? text(entry['model']);
    if (id === undefined || found.has(id)) continue;
    const details = isObject(entry['details']) ? entry['details'] : {};
    const capabilities = Array.isArray(entry['capabilities']) ? entry['capabilities'] : undefined;
    found.set(id, {
      id,
      ...only('sizeBytes', count(entry['size'])),
      ...only('family', text(details['family'])),
      ...only('parameterSize', text(details['parameter_size'])),
      ...only('quantization', text(details['quantization_level'])),
      ...only('contextLength', count(details['context_length'])),
      // Older Ollama does not say what a model can do: assume it writes.
      canChat: capabilities === undefined || capabilities.includes('completion')
    });
  }
  return [...found.values()].sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

/** What a rejection of the native side is: the code it sent, or anything else as `failed`. */
function asError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  const code = typeof error === 'string' ? error : '';
  return new AiError(
    (ERROR_CODES as readonly string[]).includes(code) ? (code as AiErrorCode) : 'failed'
  );
}

async function ask(get: HttpGet, url: string, timeoutMs: number): Promise<HttpReply> {
  let reply: HttpReply;
  try {
    reply = await get(url, timeoutMs);
  } catch (error) {
    throw asError(error);
  }
  if (reply.status === 404) throw new AiError('notOllama');
  if (reply.status < 200 || reply.status > 299) throw new AiError('http', reply.status);
  return reply;
}

/** Ollama (https://ollama.com), reached through `get`, which is the only way out. */
export function createOllama(get: HttpGet, baseUrl: string): AiProvider {
  return {
    kind: 'ollama',
    baseUrl,
    async detect() {
      return parseVersion(
        (await ask(get, endpoint(baseUrl, '/api/version'), DETECT_TIMEOUT_MS)).body
      );
    },
    async listModels() {
      return parseModels((await ask(get, endpoint(baseUrl, '/api/tags'), LIST_TIMEOUT_MS)).body);
    }
  };
}
