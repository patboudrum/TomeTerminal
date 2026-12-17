/** What a new entry can start from. The words are those of the language. */
import { JOURNAL_LIMITS } from './types';

export const TEMPLATES = ['session', 'scene', 'summary'] as const;
export type Template = (typeof TEMPLATES)[number];

export interface EntryStart {
  readonly title: string;
  readonly body: string;
}

/** `sections` holds one heading per line; each is followed by room to write. */
export function entryStart(title: string, sections: string): EntryStart {
  const headings = sections.split('\n').filter((heading) => heading.trim() !== '');
  return {
    title: title.slice(0, JOURNAL_LIMITS.title),
    body: headings.map((heading) => `## ${heading.trim()}\n\n`).join('\n')
  };
}

/** Where writing starts: the line under the first heading. */
export const startOfWriting = (body: string): number => body.indexOf('\n') + 1;
