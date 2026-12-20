/** The messages that leave: what the player sees in the preview is what this makes (ADR-057). */
import type { ChatMessage } from '../types';
import type { Piece } from './pieces';
import { estimateTokens } from './tokens';

/** One exchange kept by the screen. */
export interface Said {
  readonly role: 'user' | 'assistant';
  readonly text: string;
}

/**
 * The system message: the pieces ticked, each under its title. The instructions of the campaign
 * come as they are written, first, since they are addressed to the model.
 */
export function systemText(pieces: readonly Piece[], rules: string): string {
  const parts = pieces.map((piece) =>
    piece.kind === 'instructions' ? piece.text : `## ${piece.title}\n${piece.text}`
  );
  return [rules, ...parts].filter((part) => part.trim() !== '').join('\n\n');
}

/** What is asked, in order: the system message (if any), the talk so far, the new question. */
export function buildMessages(
  system: string,
  history: readonly Said[],
  question: string
): ChatMessage[] {
  return [
    ...(system.trim() === '' ? [] : [{ role: 'system' as const, content: system }]),
    ...history.map(({ role, text }) => ({ role, content: text })),
    { role: 'user' as const, content: question }
  ];
}

export const messagesTokens = (messages: readonly ChatMessage[]): number =>
  messages.reduce((sum, { content }) => sum + estimateTokens(content), 0);
