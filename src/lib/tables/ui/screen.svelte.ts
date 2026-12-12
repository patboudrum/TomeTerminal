/**
 * What the tables screen is showing, kept while the player visits another module: a table being
 * typed is not lost by going to roll some dice.
 */
import type { ImportOptions } from '../exchange/plan';
import type { ReadResult } from '../exchange/types';
import type { TableDraft } from '../library/draft';
import type { Message } from './present';

/** A file being imported, with the choices made so far, or tables about to be exported. */
export type Transfer =
  | {
      kind: 'import';
      fileName: string;
      read: ReadResult;
      folder: string;
      tags: string;
      conflict: ImportOptions['conflict'];
    }
  | { kind: 'export'; ids: readonly string[] };

export const screen = $state<{
  selected: string | null;
  query: string;
  favoritesOnly: boolean;
  draft: TableDraft | null;
  transfer: Transfer | null;
  /** What the last import did, or why a file could not be opened. */
  status: Message | null;
}>({
  selected: null,
  query: '',
  favoritesOnly: false,
  draft: null,
  transfer: null,
  status: null
});

/** The draft as it was opened, to know whether leaving it loses something. */
let opened = '';

export function openEditor(draft: TableDraft): void {
  screen.status = null;
  screen.transfer = null;
  opened = JSON.stringify(draft);
  screen.draft = draft;
}

export const isDraftChanged = (): boolean => JSON.stringify(screen.draft) !== opened;

export function openTransfer(transfer: Transfer): void {
  screen.status = null;
  screen.transfer = transfer;
}
