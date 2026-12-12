/**
 * What the tables screen is showing, kept while the player visits another module: a table being
 * typed is not lost by going to roll some dice.
 */
import type { TableDraft } from '../library/draft';

export const screen = $state<{
  selected: string | null;
  query: string;
  favoritesOnly: boolean;
  draft: TableDraft | null;
}>({ selected: null, query: '', favoritesOnly: false, draft: null });

/** The draft as it was opened, to know whether leaving it loses something. */
let opened = '';

export function openEditor(draft: TableDraft): void {
  opened = JSON.stringify(draft);
  screen.draft = draft;
}

export const isDraftChanged = (): boolean => JSON.stringify(screen.draft) !== opened;
