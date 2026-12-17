import type { JournalEntry } from './types';

/** What an entry is called: its title, or else something said of its date. */
export const entryName = (
  { title, createdAt }: Pick<JournalEntry, 'title' | 'createdAt'>,
  untitled: (createdAt: string) => string
): string => title.trim() || untitled(createdAt);

export const dateOf = (iso: string): Date => new Date(iso);
