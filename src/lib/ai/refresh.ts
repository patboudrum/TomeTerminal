import { checkProvider } from './check';
import { createOllama } from './ollama';
import { AiError, type HttpGet, type Report } from './types';
import { DEFAULT_OLLAMA_URL, normalizeBaseUrl } from './url';

export interface RefreshDeps {
  /** What the player chose; `url` absent means the usual address. */
  readonly choices: () => {
    readonly enabled?: boolean | undefined;
    readonly url?: string | undefined;
  };
  /** False in a plain browser: there is no native side to ask. */
  readonly available: () => boolean;
  readonly get: HttpGet;
  /** Where the report goes for the screens to read it. */
  readonly publish: (report: Report) => void;
}

/**
 * Looks again at the provider and publishes what it finds. **Nothing is asked while the assistant
 * is off.** Two checks can overlap (a click while the start-up one is slow): only the last one
 * to begin may publish, so that an old answer never replaces a newer one.
 */
export function createRefresh(deps: RefreshDeps): () => Promise<void> {
  let latest = 0;
  return async () => {
    const mine = ++latest;
    const { enabled, url } = deps.choices();
    if (!enabled) return deps.publish({ status: 'off' });
    const baseUrl = normalizeBaseUrl(url ?? DEFAULT_OLLAMA_URL);
    if (baseUrl === null)
      return deps.publish({ status: 'error', error: new AiError('invalidUrl') });
    if (!deps.available())
      return deps.publish({ status: 'error', error: new AiError('unavailable') });
    deps.publish({ status: 'checking' });
    const report = await checkProvider(createOllama(deps.get, baseUrl));
    if (mine === latest) deps.publish(report);
  };
}
