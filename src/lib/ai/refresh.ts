import { checkProvider } from './check';
import { addressOf, createProvider, providerOf, type AiChoices } from './providers';
import { AiError, type AiProvider, type AiTransport, type Report } from './types';

export interface RefreshDeps {
  readonly choices: () => AiChoices;
  /** False in a plain browser: there is no native side to ask. */
  readonly available: () => boolean;
  readonly transport: AiTransport;
  /** Where the report goes for the screens to read it. */
  readonly publish: (report: Report) => void;
}

/** The provider the choices describe, or the error that keeps it from being one. */
export function providerFor(
  choices: AiChoices,
  transport: AiTransport,
  available: boolean
): { provider: AiProvider } | { error: AiError } {
  const kind = providerOf(choices.provider);
  const baseUrl = addressOf(kind, choices);
  if (baseUrl === null) return { error: new AiError('invalidUrl') };
  if (!available) return { error: new AiError('unavailable') };
  return { provider: createProvider(transport, kind, baseUrl) };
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
    const choices = deps.choices();
    if (!choices.enabled) return deps.publish({ status: 'off' });
    const made = providerFor(choices, deps.transport, deps.available());
    if ('error' in made) return deps.publish({ status: 'error', error: made.error });
    deps.publish({ status: 'checking' });
    const report = await checkProvider(made.provider);
    if (mine === latest) deps.publish(report);
  };
}
