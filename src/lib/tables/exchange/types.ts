/**
 * What a file holds, before it is checked against the library. Readers only translate a format;
 * ids, names and conflicts are settled by the import plan.
 */
import type { TableError } from '../errors';

export type Format = 'json' | 'csv' | 'md';

/** Marks a JSON file as a pack of tables. */
export const PACK_KIND = 'tome-terminal/tables';
export const PACK_FORMAT = 1;

export const PACK_LIMITS = { tables: 500 } as const;

export interface Candidate {
  /**
   * The fields of a table, not validated yet. A link may name its table (`name`) in place of
   * its id, and the table may have no id.
   */
  readonly data: Readonly<Record<string, unknown>>;
  readonly folder: string;
  readonly tags: readonly string[];
}

export type ExchangeErrorCode =
  | 'unreadable'
  | 'unsupportedFormat'
  | 'noTables'
  | 'tooManyTables'
  | 'noHeader'
  | 'badValue'
  | 'badFiling';

export class ExchangeError extends Error {
  constructor(
    readonly code: ExchangeErrorCode,
    /** Line of the file, counted from 1. */
    readonly line?: number
  ) {
    super(`Cannot read the file: ${code}${line === undefined ? '' : ` at line ${line}`}`);
    this.name = 'ExchangeError';
  }
}

/** A table of the file that cannot be imported. */
export interface Failure {
  readonly name: string;
  readonly error: TableError | ExchangeError;
}

export interface ReadResult {
  /** Language of the pack, when it says one. */
  readonly locale?: string;
  readonly candidates: readonly Candidate[];
  readonly failures: readonly Failure[];
}
