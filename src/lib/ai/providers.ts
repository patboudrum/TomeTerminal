import { createOllama } from './ollama';
import { createOpenAiCompatible } from './openai';
import { PROVIDER_KINDS, type AiProvider, type AiTransport, type ProviderKind } from './types';
import { DEFAULT_OLLAMA_URL, normalizeBaseUrl } from './url';

/** LM Studio's usual address; any server with the API of OpenAI is written the same way. */
export const DEFAULT_OPENAI_URL = 'http://localhost:1234/v1';

/** OpenRouter has one address: it is not asked for. */
export const OPENROUTER_URL = 'https://openrouter.ai/api/v1';

export const DEFAULT_PROVIDER: ProviderKind = 'ollama';

/** What the player chose, as the settings keep it. */
export interface AiChoices {
  readonly enabled?: boolean | undefined;
  readonly provider?: string | undefined;
  readonly ollamaUrl?: string | undefined;
  readonly openAiUrl?: string | undefined;
}

/** A provider the application knows, whatever was written in a settings file. */
export function providerOf(value: string | undefined): ProviderKind {
  return PROVIDER_KINDS.find((kind) => kind === value) ?? DEFAULT_PROVIDER;
}

/** Whether the player gives the address of this provider. */
export const hasOwnAddress = (kind: ProviderKind): boolean => kind !== 'openrouter';

export function defaultUrl(kind: ProviderKind): string {
  if (kind === 'ollama') return DEFAULT_OLLAMA_URL;
  return kind === 'openrouter' ? OPENROUTER_URL : DEFAULT_OPENAI_URL;
}

/** The address the choices give for `kind`, written the way it is kept, or `null` when it is not one. */
export function addressOf(kind: ProviderKind, choices: AiChoices): string | null {
  if (kind === 'openrouter') return OPENROUTER_URL;
  const own = kind === 'ollama' ? choices.ollamaUrl : choices.openAiUrl;
  return normalizeBaseUrl(own ?? defaultUrl(kind));
}

export function createProvider(
  transport: AiTransport,
  kind: ProviderKind,
  baseUrl: string
): AiProvider {
  return kind === 'ollama'
    ? createOllama(transport, baseUrl)
    : createOpenAiCompatible(transport, baseUrl, kind);
}
