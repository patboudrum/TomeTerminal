/** The providers the application knows. */
export type ProviderKind = 'ollama' | 'openai' | 'openrouter';

export const PROVIDER_KINDS: readonly ProviderKind[] = ['ollama', 'openai', 'openrouter'];

export const ERROR_CODES = [
  /** The address is not one the native side accepts. */
  'invalidUrl',
  /** Nothing accepted the connection. */
  'offline',
  'timeout',
  /** The secure channel failed: a refused certificate, or no TLS where `https` was written. */
  'tls',
  /** The answer is larger than any answer of a provider. */
  'tooLarge',
  /** An answer that is not what the provider says it sends. */
  'badResponse',
  /** The answer stopped before its end: the connection dropped, or the server gave up. */
  'interrupted',
  /** Something answers, but it is not this provider. */
  'wrongService',
  /** The service wants a key it was not given, or refuses the one it was given (401, 403). */
  'unauthorized',
  /** No credit left, or too many requests (402, 429). */
  'quota',
  /** The model asked for is not there. */
  'modelMissing',
  /** Any other status; the status is kept in `AiError.status`. */
  'http',
  /** A key is kept, but for another address: it is not sent here. */
  'keyOrigin',
  /** A key must not travel in clear over the network (`http` beyond the private network). */
  'insecureKey',
  /** What was typed cannot be a key. */
  'invalidKey',
  /** Running in a plain browser: there is no native side to call. */
  'unavailable',
  'failed'
] as const;

export type AiErrorCode = (typeof ERROR_CODES)[number];

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    readonly status?: number,
    /** What the server said about it, cleaned and cut short: shown, never believed. */
    readonly detail?: string
  ) {
    super(status === undefined ? code : `${code} (${status})`);
    this.name = 'AiError';
  }
}

/** What the native `ai_get` returns: any status is an answer, only the body is bounded. */
export interface HttpReply {
  readonly status: number;
  readonly body: string;
}

/**
 * `provider` names whose key (kept by the native side, never seen by the page) signs the request.
 */
export type HttpGet = (
  url: string,
  timeoutMs: number,
  provider?: ProviderKind
) => Promise<HttpReply>;

/**
 * The answer of a POST that comes in pieces. `chunks` ends when the server is done, and also,
 * without an error, when `signal` aborts. Rejects with the native error code (a string).
 */
export interface HttpStreamReply {
  readonly status: number;
  readonly chunks: AsyncIterable<string>;
}

export type HttpStream = (
  url: string,
  body: string,
  idleMs: number,
  signal?: AbortSignal,
  provider?: ProviderKind
) => Promise<HttpStreamReply>;

/** The only door to the network. The page gives an address, the native side makes the request. */
export interface AiTransport {
  readonly get: HttpGet;
  readonly stream: HttpStream;
}

export interface ModelPricing {
  /** US dollars per token. */
  readonly promptPerToken: number;
  readonly completionPerToken: number;
}

export interface ModelInfo {
  /** What the provider is asked for: `name:tag` for Ollama, `vendor/name` for OpenRouter. */
  readonly id: string;
  readonly name?: string;
  readonly sizeBytes?: number;
  readonly family?: string;
  /** As the provider writes it: "7.2B". */
  readonly parameterSize?: string;
  readonly quantization?: string;
  readonly contextLength?: number;
  readonly pricing?: ModelPricing;
  /** False for a model that cannot write text (an embedding model, an image model). */
  readonly canChat: boolean;
}

export interface Inspected {
  /** The version of the server, when it tells (Ollama does). */
  readonly version?: string;
  readonly models: readonly ModelInfo[];
}

export interface ChatMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

export interface ChatRequest {
  /** `ModelInfo.id`. */
  readonly model: string;
  readonly messages: readonly ChatMessage[];
  readonly temperature?: number;
  readonly maxTokens?: number;
}

export interface Usage {
  readonly promptTokens?: number;
  readonly completionTokens?: number;
}

export type ChatEvent =
  | { readonly type: 'text'; readonly text: string }
  /** Last event of an answer that came to its end. */
  | { readonly type: 'done'; readonly usage?: Usage };

/** What every provider offers. */
export interface AiProvider {
  readonly kind: ProviderKind;
  readonly baseUrl: string;
  /** Who answers and what it has. Rejects with an `AiError`. */
  inspect(): Promise<Inspected>;
  /**
   * The answer, as it is written. Rejects with an `AiError`. When `signal` aborts the events
   * simply stop: no `done`, no error.
   */
  chat(request: ChatRequest, signal?: AbortSignal): AsyncGenerator<ChatEvent>;
}

/** What the screens show of a provider, from the last check. */
export type Report =
  | { readonly status: 'off' }
  | { readonly status: 'checking' }
  | { readonly status: 'online'; readonly inspected: Inspected }
  | { readonly status: 'error'; readonly error: AiError };
