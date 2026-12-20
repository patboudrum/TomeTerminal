import type { ModelPricing, Usage } from './types';

/** US dollars, when the model has a price and the server counted the tokens; otherwise `undefined`. */
export function estimateCost(
  usage: Usage | undefined,
  pricing: ModelPricing | undefined
): number | undefined {
  if (!usage || !pricing) return undefined;
  const { promptTokens, completionTokens } = usage;
  if (promptTokens === undefined && completionTokens === undefined) return undefined;
  return (
    (promptTokens ?? 0) * pricing.promptPerToken +
    (completionTokens ?? 0) * pricing.completionPerToken
  );
}

/** A count the server sent, or nothing: never a negative, fractional or absurd number. */
export function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/** `Usage` from the two counts, leaving out what is not there; `undefined` when neither is. */
export function usageOf(prompt: unknown, completion: unknown): Usage | undefined {
  const promptTokens = tokenCount(prompt);
  const completionTokens = tokenCount(completion);
  if (promptTokens === undefined && completionTokens === undefined) return undefined;
  return {
    ...(promptTokens === undefined ? {} : { promptTokens }),
    ...(completionTokens === undefined ? {} : { completionTokens })
  };
}
