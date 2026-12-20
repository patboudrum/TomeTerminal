import { fromMessage, messageOf } from './errors';
import { ndjson } from './lines';
import { ask, LIST_TIMEOUT_MS, openChat } from './request';
import {
  AiError,
  type AiProvider,
  type AiTransport,
  type ChatRequest,
  type ModelInfo
} from './types';
import { usageOf } from './usage';
import { endpoint } from './url';

/** Detecting is a question to a server of this machine: it answers at once or not at all. */
const DETECT_TIMEOUT_MS = 3_000;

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
export function parseVersion(body: string): string {
  const data = parseJson(body);
  const version = isObject(data) ? text(data['version']) : undefined;
  if (version === undefined) throw new AiError('wrongService');
  return version;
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

/** `/api/chat` as Ollama wants it: `num_predict` is its word for the length. */
export function chatBody(request: ChatRequest) {
  const options = {
    ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
    ...(request.maxTokens === undefined ? {} : { num_predict: request.maxTokens })
  };
  return {
    model: request.model,
    messages: request.messages,
    stream: true,
    ...(Object.keys(options).length === 0 ? {} : { options })
  };
}

/** Ollama (https://ollama.com), reached through `transport`, which is the only way out. */
export function createOllama(transport: AiTransport, baseUrl: string): AiProvider {
  return {
    kind: 'ollama',
    baseUrl,
    async inspect() {
      const version = parseVersion(
        (await ask(transport, endpoint(baseUrl, '/api/version'), DETECT_TIMEOUT_MS)).body
      );
      const models = parseModels(
        (await ask(transport, endpoint(baseUrl, '/api/tags'), LIST_TIMEOUT_MS)).body
      );
      return { version, models };
    },
    async *chat(request, signal) {
      const chunks = await openChat(
        transport,
        endpoint(baseUrl, '/api/chat'),
        chatBody(request),
        signal
      );
      // One JSON object per line: `message.content` is the next words, `done` the last line.
      for await (const line of ndjson(chunks)) {
        if (!isObject(line)) throw new AiError('badResponse');
        if ('error' in line) throw fromMessage(messageOf(line));
        const message = line['message'];
        const content = isObject(message) ? message['content'] : undefined;
        if (typeof content === 'string' && content !== '') yield { type: 'text', text: content };
        if (line['done'] === true) {
          const usage = usageOf(line['prompt_eval_count'], line['eval_count']);
          yield usage ? { type: 'done', usage } : { type: 'done' };
          return;
        }
      }
      if (!signal?.aborted) throw new AiError('interrupted');
    }
  };
}
