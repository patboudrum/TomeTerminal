/** One database (a campaign or the library), independent of the desktop shell (Tauri today, maybe Electron). */
export type SqlValue = string | number | boolean | null;
export type Row = Record<string, SqlValue>;

export interface Statement {
  readonly sql: string;
  readonly params?: readonly SqlValue[];
}

export interface Database {
  /** Runs one read-only statement. */
  query(sql: string, params?: readonly SqlValue[]): Promise<Row[]>;
  /** Runs statements in one transaction: all of them apply, or none. */
  batch(statements: readonly Statement[]): Promise<void>;
  /** Copies the database aside before migrating away from `version`. */
  backup(version: number): Promise<void>;
}
