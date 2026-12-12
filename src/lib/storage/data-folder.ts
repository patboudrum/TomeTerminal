/** Where campaigns live, independent of the desktop shell. */
export interface DataFolder {
  /** `null` when the configured folder is missing or the settings are unreadable. */
  readonly current: string | null;
  readonly standard: string;
}

export interface DataFolderService {
  info(): Promise<DataFolder>;
  /** Asks the player for a folder; `null` when cancelled. Rejects if it cannot be written. */
  choose(dialogTitle: string): Promise<string | null>;
}
