import { fromMessage, messageOf } from './errors';
import { sse } from './lines';
import { ask, LIST_TIMEOUT_MS, openChat } from './request';
import {
  AiError,
  type AiProvider,
  type AiTransport,
  type ChatRequest,
  type ModelInfo,
  type ModelPricing,
  type ProviderKind
} from './types';
import { usageOf } from './usage';
import { endpoint } from './url';

const MAX_MODELS = 2_000;
const MAX_TEXT = 200;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' && value.length <= MAX_TEXT ? value : undefined;

const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;

const only = <K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } =>
  (value === undefined ? {} : { [key]: value }) as { [P in K]?: V };

/** OpenRouter writes its prices as strings of dollars per token; `-1` means "depends". */
function pricingOf(value: unknown): ModelPricing | undefined {
  if (!isObject(value)) return undefined;
  const prompt = Number(value['prompt']);
  const completion = Number(value['completion']);
  const known = (price: number) => Number.isFinite(price) && price >= 0;
  return known(prompt) && known(completion)
    ? { promptPerToken: prompt, completionPerToken: completion }
    : undefined;
}

/** A model that says it does not answer in text (a picture model) cannot chat. */
function writesText(entry: Record<string, unknown>): boolean {
  const architecture = entry['architecture'];
  const outputs = isObject(architecture) ? architecture['output_modalities'] : undefined;
  return !Array.isArray(outputs) || outputs.includes('text');
}

/**
 * The models of `GET /models` (`{"data": [...]}`), believing nothing: an entry without an id is
 * dropped, a field of the wrong type is left out, the list is bounded, an id appears once.
 */
export function parseOpenAiModels(body: string): readonly ModelInfo[] {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    throw new AiError('wrongService');
  }
  const entries = isObject(data) ? data['data'] : undefined;
  if (!Array.isArray(entries)) throw new AiError('wrongService');
  const found = new Map<string, ModelInfo>();
  for (const entry of entries.slice(0, MAX_MODELS)) {
    if (!isObject(entry)) continue;
    const id = text(entry['id']);
    if (id === undefined || found.has(id)) continue;
    const name = text(entry['name']);
    found.set(id, {
      id,
      ...only('name', name === id ? undefined : name),
      ...only('contextLength', count(entry['context_length'])),
      ...only('pricing', pricingOf(entry['pricing'])),
      canChat: writesText(entry)
    });
  }
  return [...found.values()].sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

/** `/chat/completions` as the compatible servers want it; the usage is asked for at the end. */
export function chatBody(request: ChatRequest) {
  return {
    model: request.model,
    messages: request.messages,
    stream: true,
    stream_options: { include_usage: true },
    ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
    ...(request.maxTokens === undefined ? {} : { max_tokens: request.maxTokens })
  };
}

/**
 * A server that speaks the API of OpenAI: OpenRouter, LM Studio, llama.cpp, vLLM… `baseUrl`
 * includes the version (`https://openrouter.ai/api/v1`).
 */
export function createOpenAiCompatible(
  transport: AiTransport,
  baseUrl: string,
  kind: Exclude<ProviderKind, 'ollama'> = 'openai'
): AiProvider {
  return {
    kind,
    baseUrl,
    async inspect() {
      const reply = await ask(transport, endpoint(baseUrl, '/models'), LIST_TIMEOUT_MS, kind);
      return { models: parseOpenAiModels(reply.body) };
    },
    async *chat(request, signal) {
      const chunks = await openChat(
        transport,
        endpoint(baseUrl, '/chat/completions'),
        chatBody(request),
        signal,
        kind
      );
      let usage;
      let finished = false;
      for await (const data of sse(chunks)) {
        if (data.trim() === '[DONE]') {
          yield usage ? { type: 'done', usage } : { type: 'done' };
          return;
        }
        let event: unknown;
        try {
          event = JSON.parse(data);
        } catch {
          throw new AiError('badResponse');
        }
        if (!isObject(event)) throw new AiError('badResponse');
        const error = event['error'];
        if (error !== undefined) {
          const kindOfError = isObject(error)
            ? `${String(error['code'])} ${String(error['type'])}`
            : '';
          throw fromMessage(messageOf(event), kindOfError);
        }
        // With `include_usage` the counts come in a last event that has no choice.
        usage =
          usageOf(
            isObject(event['usage']) ? event['usage']['prompt_tokens'] : undefined,
            isObject(event['usage']) ? event['usage']['completion_tokens'] : undefined
          ) ?? usage;
        const choice = Array.isArray(event['choices']) ? event['choices'][0] : undefined;
        if (!isObject(choice)) continue;
        const delta = choice['delta'];
        const content = isObject(delta) ? delta['content'] : undefined;
        if (typeof content === 'string' && content !== '') yield { type: 'text', text: content };
        if (typeof choice['finish_reason'] === 'string') finished = true;
      }
      if (signal?.aborted) return;
      // Some servers never send `[DONE]`: a finished choice is an answer that came to its end.
      if (!finished) throw new AiError('interrupted');
      yield usage ? { type: 'done', usage } : { type: 'done' };
    }
  };
}
