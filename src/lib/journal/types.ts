/** An entry of the journal of a campaign, kept in its database (ADR-038). */

export const JOURNAL_LIMITS = { title: 150 } as const;

export interface JournalEntry {
  readonly id: string;
  /** May be empty: the entry is then named after its date. */
  readonly title: string;
  /** Markdown. */
  readonly body: string;
  /** ISO 8601. */
  readonly createdAt: string;
  /** ISO 8601. */
  readonly updatedAt: string;
}

/** What a list shows: the bodies are read one at a time. */
export type EntrySummary = Omit<JournalEntry, 'body'>;

/** What the player types. */
export type EntryText = Pick<JournalEntry, 'title' | 'body'>;
