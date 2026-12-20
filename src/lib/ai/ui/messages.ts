import { formatNumber, t, type MessageKey } from '$lib/i18n';
import type { AiError, ModelInfo, ProviderKind } from '../types';

export const providerName = (kind: ProviderKind): string => t(`ai.provider.${kind}`);

/** What went wrong, in the player's words, and the server's own words after it. */
export function errorText(error: AiError, kind: ProviderKind): string {
  const key: MessageKey =
    error.code === 'offline' && kind === 'ollama'
      ? 'ai.error.offline.ollama'
      : `ai.error.${error.code}`;
  const text = t(key, { provider: providerName(kind), status: error.status ?? 0 });
  return error.detail ? `${text} ${t('ai.error.detail', { detail: error.detail })}` : text;
}

export function dollars(value: number): string {
  return formatNumber(value, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value >= 1 ? 2 : 4
  });
}

/** What a model costs, per million tokens, in and out; nothing when it has no price. */
export function pricingText(model: ModelInfo): string | undefined {
  const { pricing } = model;
  if (!pricing) return undefined;
  if (pricing.promptPerToken === 0 && pricing.completionPerToken === 0) return t('ai.model.free');
  return t('ai.model.pricing', {
    input: dollars(pricing.promptPerToken * 1e6),
    output: dollars(pricing.completionPerToken * 1e6)
  });
}
