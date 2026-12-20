import { AiError, type AiProvider, type ModelInfo, type Report } from './types';

/**
 * Asks a provider who it is, then what it has. Never throws: what went wrong is the report, for
 * the screens to say it in the words of the player.
 */
export async function checkProvider(provider: AiProvider): Promise<Report> {
  try {
    const { version } = await provider.detect();
    const models = await provider.listModels();
    return { status: 'online', version, models };
  } catch (error) {
    return { status: 'error', error: error instanceof AiError ? error : new AiError('failed') };
  }
}

/** The model the player chose, among those the provider offers now. */
export type Choice =
  | { readonly kind: 'none' }
  | { readonly kind: 'chosen'; readonly model: ModelInfo }
  /** Chosen once, gone since (deleted, or another server): the choice is kept, and said. */
  | { readonly kind: 'missing'; readonly id: string }
  /** Chosen, but it cannot write text. */
  | { readonly kind: 'cannotChat'; readonly model: ModelInfo };

export function chosenModel(models: readonly ModelInfo[], id: string | undefined): Choice {
  if (id === undefined || id === '') return { kind: 'none' };
  const model = models.find((candidate) => candidate.id === id);
  if (!model) return { kind: 'missing', id };
  return model.canChat ? { kind: 'chosen', model } : { kind: 'cannotChat', model };
}
