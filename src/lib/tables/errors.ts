export type TableErrorCode =
  | 'unsupportedFormat'
  | 'invalidField'
  | 'noEntries'
  | 'tooManyEntries'
  | 'invalidDice'
  | 'unsupportedDice'
  | 'tooManyValues'
  | 'invalidRange'
  | 'overlap'
  | 'endlessReroll'
  | 'gap';

export interface TableErrorDetail {
  /** Dotted path of the rejected field. */
  readonly field?: string;
  /** Index of the rejected entry. */
  readonly entry?: number;
  /** First result of the die covered twice (`overlap`) or not at all (`gap`). */
  readonly value?: number;
  /** For `invalidDice`: the `DiceError` of the notation. */
  readonly cause?: unknown;
}

/** A rejected table. The interface translates `code`. */
export class TableError extends Error {
  readonly field: string | undefined;
  readonly entry: number | undefined;
  readonly value: number | undefined;

  constructor(
    readonly code: TableErrorCode,
    { field, entry, value, cause }: TableErrorDetail = {}
  ) {
    const where = [
      field,
      entry === undefined ? undefined : `entry ${entry}`,
      value === undefined ? undefined : `value ${value}`
    ].filter((part) => part !== undefined);
    super(`Invalid table: ${[code, ...where].join(', ')}`, { cause });
    this.name = 'TableError';
    this.field = field;
    this.entry = entry;
    this.value = value;
  }
}
