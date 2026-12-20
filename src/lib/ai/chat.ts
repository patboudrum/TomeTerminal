import { AiError, type AiProvider, type ChatRequest, type Usage } from './types';

/** How an answer ended; `text` is what had come by then, whatever the end. */
export type ChatOutcome =
  | { readonly status: 'done'; readonly text: string; readonly usage?: Usage }
  | { readonly status: 'cancelled'; readonly text: string }
  | { readonly status: 'error'; readonly text: string; readonly error: AiError };

/**
 * Asks and gathers the answer; `onText` hears the whole text so far after each piece. Never
 * throws: a screen reads the outcome. Aborting `signal` ends it as `cancelled`, with what had
 * come.
 */
export async function collectChat(
  provider: AiProvider,
  request: ChatRequest,
  signal: AbortSignal,
  onText: (text: string) => void = () => {}
): Promise<ChatOutcome> {
  let text = '';
  try {
    for await (const event of provider.chat(request, signal)) {
      if (event.type === 'text') {
        text += event.text;
        onText(text);
      } else if (!signal.aborted) {
        return event.usage
          ? { status: 'done', text, usage: event.usage }
          : { status: 'done', text };
      }
    }
  } catch (error) {
    if (signal.aborted) return { status: 'cancelled', text };
    return {
      status: 'error',
      text,
      error: error instanceof AiError ? error : new AiError('failed')
    };
  }
  return signal.aborted
    ? { status: 'cancelled', text }
    : { status: 'error', text, error: new AiError('interrupted') };
}
