/**
 * Text written by a model reaches the journal as a block that says so (ADR-059). Pure.
 *
 * The mark is a quotation whose first line starts with `✦`: a sign that needs no language to be
 * recognised, so that the preview and the export can show it whatever the language it was written
 * in, and the words after it are frozen as they were said when it was added (as in ADR-041).
 */
import type { Say } from './results';
import { plain } from './results';

export const AI_MARK = '✦';

const quote = (text: string): string =>
  text
    .split('\n')
    .map((line) => `> ${line}`.trimEnd())
    .join('\n');

/**
 * `text` as the model wrote it (it is Markdown: the player asked for an answer, and gets it as it
 * came), under a line that says which model wrote it.
 */
export function aiBlock(text: string, model: string | undefined, say: Say): string {
  const by = model ? ` · ${plain(model)}` : '';
  const body = text.replace(/\r\n?/g, '\n').trim();
  return quote(`**${AI_MARK} ${say.t('ai.mark')}**${by}\n\n${body}`);
}
