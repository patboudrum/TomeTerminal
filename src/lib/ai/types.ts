/** The providers the application knows. Phase 8.2 adds the OpenAI-compatible ones. */
export type ProviderKind = 'ollama';

export const ERROR_CODES = [
  /** The address is not one the native side accepts. */
  'invalidUrl',
  /** Nothing accepted the connection. */
  'offline',
  'timeout',
  /** The answer is larger than any answer of a provider. */
  'tooLarge',
  /** An answer that is not what the provider says it sends. */
  'badResponse',
  /** Something answers, but it is not this provider. */
  'notOllama',
  /** A status other than success; the status is kept in `AiError.status`. */
  'http',
  /** Running in a plain browser: there is no native side to call. */
  'unavailable',
  'failed'
] as const;

export type AiErrorCode = (typeof ERROR_CODES)[number];

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    readonly status?: number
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

/** The only door to the network. The page gives an address, the native side makes the request. */
export type HttpGet = (url: string, timeoutMs: number) => Promise<HttpReply>;

export interface ModelInfo {
  /** What the provider is asked for: `name:tag` for Ollama. */
  readonly id: string;
  readonly sizeBytes?: number;
  readonly family?: string;
  /** As the provider writes it: "7.2B". */
  readonly parameterSize?: string;
  readonly quantization?: string;
  readonly contextLength?: number;
  /** False for a model that cannot write text (an embedding model). */
  readonly canChat: boolean;
}

export interface Detected {
  readonly version: string;
}

/** What every provider offers; the chat of 8.2 is added here, so the screens do not change. */
export interface AiProvider {
  readonly kind: ProviderKind;
  readonly baseUrl: string;
  /** Rejects with an `AiError`. */
  detect(): Promise<Detected>;
  /** Rejects with an `AiError`. Sorted by name. */
  listModels(): Promise<readonly ModelInfo[]>;
}

/** What the screens show of a provider, from the last check. */
export type Report =
  | { readonly status: 'off' }
  | { readonly status: 'checking' }
  | {
      readonly status: 'online';
      readonly version: string;
      readonly models: readonly ModelInfo[];
    }
  | { readonly status: 'error'; readonly error: AiError };
