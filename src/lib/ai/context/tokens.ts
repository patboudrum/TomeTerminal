/**
 * A count of tokens that is only an estimate: no tokenizer ships with the application, and each
 * model has its own. About three and a half characters to a token, rounded up, errs on the high
 * side for French and English text, which is the safe one when a window is at stake.
 */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 3.5);

/** How a window is used, from the tokens the question takes and what the model accepts. */
export type Gauge =
  | { readonly status: 'unknown' }
  | { readonly status: 'ok' | 'near' | 'over'; readonly tokens: number; readonly window: number };

/** Part of the window kept for the answer. */
const ANSWER_SHARE = 0.25;
/** From here on, the player is told that the window is nearly full. */
const NEAR_SHARE = 0.6;

export function gauge(tokens: number, window: number | undefined): Gauge {
  if (window === undefined || window <= 0) return { status: 'unknown' };
  const room = window * (1 - ANSWER_SHARE);
  const status = tokens > room ? 'over' : tokens > window * NEAR_SHARE ? 'near' : 'ok';
  return { status, tokens, window };
}
