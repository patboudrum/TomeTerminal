/** Puts a block of Markdown in a text, on its own. Pure. */

export interface Insertion {
  readonly change: { readonly from: number; readonly to: number; readonly insert: string };
  /** Where writing goes on, in positions of the text after the change. */
  readonly cursor: number;
}

/** Line breaks missing for a blank line between two blocks. */
const missing = (found: number) => '\n'.repeat(Math.max(0, 2 - found));

export function insertBlock(text: string, from: number, to: number, block: string): Insertion {
  const before = text.slice(0, from);
  const after = text.slice(to);
  const prefix = before ? missing(/\n*$/.exec(before)![0].length) : '';
  // A blank line after it, so that what is written next does not join the quotation.
  const suffix = missing(/^\n*/.exec(after)![0].length);
  const insert = `${prefix}${block}${suffix}`;
  // Past the blank line that was already there.
  const cursor = from + insert.length + (2 - suffix.length);
  return { change: { from, to, insert }, cursor: Math.min(cursor, text.length + insert.length) };
}

export const appendBlock = (text: string, block: string): string =>
  text + insertBlock(text, text.length, text.length, block).change.insert;
