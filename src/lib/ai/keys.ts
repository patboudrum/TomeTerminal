import { asError } from './errors';
import type { AiError, ProviderKind } from './types';

/** The providers that have a key. Ollama asks for nothing. */
export type KeyedProvider = Exclude<ProviderKind, 'ollama'>;

export const hasKey = (kind: ProviderKind): kind is KeyedProvider => kind !== 'ollama';

/**
 * What the player can know about a key: that there is one, for this address or another. The key
 * itself never comes to the page: the native side keeps it in the system's credential store and
 * signs the requests (ADR-056).
 */
export type KeyState = 'none' | 'saved' | 'otherAddress' | 'unavailable';

const STATES: readonly KeyState[] = ['none', 'saved', 'otherAddress', 'unavailable'];

/** The native side, as far as keys go. */
export interface KeyApi {
  status(provider: KeyedProvider, url: string): Promise<string>;
  save(provider: KeyedProvider, url: string, key: string): Promise<void>;
  clear(provider: KeyedProvider): Promise<void>;
}

/** Whether a key is kept for `provider` at `url`; anything unexpected is "unavailable". */
export async function keyState(
  api: KeyApi,
  provider: KeyedProvider,
  url: string
): Promise<KeyState> {
  try {
    const state = await api.status(provider, url);
    return STATES.find((known) => known === state) ?? 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export type KeyOutcome = { readonly ok: true } | { readonly ok: false; readonly error: AiError };

/** Keeps a key, or says why not, as an error code the screens know. */
export async function saveKey(
  api: KeyApi,
  provider: KeyedProvider,
  url: string,
  key: string
): Promise<KeyOutcome> {
  try {
    await api.save(provider, url, key.trim());
    return { ok: true };
  } catch (error) {
    return { ok: false, error: asError(error) };
  }
}

/** Forgets the key of `provider`. */
export async function clearKey(api: KeyApi, provider: KeyedProvider): Promise<KeyOutcome> {
  try {
    await api.clear(provider);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: asError(error) };
  }
}
