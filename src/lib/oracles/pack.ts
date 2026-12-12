/**
 * A pack of generators as data, and its validation. Packs are imported from files, so nothing is
 * trusted and the result is a fresh object holding only the known fields.
 */
export const PACK_FORMAT = 1;

/** Bounds that keep any pack, typed or imported, small enough to check and to show. */
export const PACK_LIMITS = {
  name: 100,
  text: 500,
  generators: 50,
  columns: 8,
  entries: 1000
} as const;

export interface Column {
  readonly name: string;
  /** Each as likely as the others. */
  readonly entries: readonly string[];
}

/** One roll per column: the results together make the thing generated. */
export interface Generator {
  readonly id: string;
  readonly name: string;
  readonly columns: readonly Column[];
}

export interface OraclePack {
  readonly format: typeof PACK_FORMAT;
  /** Stable: importing a pack of the same id again replaces it. */
  readonly id: string;
  readonly name: string;
  /** BCP 47 tag of the texts. */
  readonly language: string;
  readonly author?: string;
  readonly license?: string;
  readonly generators: readonly Generator[];
}

export type PackErrorCode =
  | 'invalidJson'
  | 'unsupportedFormat'
  | 'invalidField'
  | 'duplicateId'
  /** The id of a pack built into the application. */
  | 'reservedId';

/** A rejected pack. The interface translates `code`. */
export class PackError extends Error {
  constructor(
    readonly code: PackErrorCode,
    /** Path of the rejected field, e.g. `generators[0].columns[1].name`. */
    readonly field?: string,
    cause?: unknown
  ) {
    super(`Invalid oracle pack: ${field ? `${code}, ${field}` : code}`, { cause });
    this.name = 'PackError';
  }
}

const ID = /^[a-z0-9][a-z0-9._-]{0,99}$/i;
const LANGUAGE = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i;

type Fields = Record<string, unknown>;

function object(value: unknown, field: string): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new PackError('invalidField', field);
  }
  return value as Fields;
}

/** Trimmed, not blank and no longer than `max`. */
function text(value: unknown, field: string, max: number = PACK_LIMITS.name): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || trimmed.length > max) throw new PackError('invalidField', field);
  return trimmed;
}

/** From one to `max` items, each read by `read`. */
function list<T>(
  value: unknown,
  field: string,
  max: number,
  read: (item: unknown, field: string) => T
): T[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > max) {
    throw new PackError('invalidField', field);
  }
  return value.map((item, index) => read(item, `${field}[${index}]`));
}

function identifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID.test(value)) throw new PackError('invalidField', field);
  return value;
}

function column(data: unknown, field: string): Column {
  const fields = object(data, field);
  return {
    name: text(fields.name, `${field}.name`),
    entries: list(fields.entries, `${field}.entries`, PACK_LIMITS.entries, (entry, at) =>
      text(entry, at, PACK_LIMITS.text)
    )
  };
}

function generator(data: unknown, field: string): Generator {
  const fields = object(data, field);
  return {
    id: identifier(fields.id, `${field}.id`),
    name: text(fields.name, `${field}.name`),
    columns: list(fields.columns, `${field}.columns`, PACK_LIMITS.columns, column)
  };
}

export function parsePack(data: unknown): OraclePack {
  const fields = object(data, 'pack');
  if (fields.format !== PACK_FORMAT) throw new PackError('unsupportedFormat', 'format');
  const { language, author, license } = fields;
  if (typeof language !== 'string' || !LANGUAGE.test(language)) {
    throw new PackError('invalidField', 'language');
  }
  const generators = list(fields.generators, 'generators', PACK_LIMITS.generators, generator);
  if (new Set(generators.map(({ id }) => id)).size !== generators.length) {
    throw new PackError('duplicateId', 'generators');
  }
  return {
    format: PACK_FORMAT,
    id: identifier(fields.id, 'id'),
    name: text(fields.name, 'name'),
    language,
    ...(author !== undefined && { author: text(author, 'author') }),
    ...(license !== undefined && { license: text(license, 'license') }),
    generators
  };
}

/** Reads the contents of a pack file. */
export function readPack(contents: string): OraclePack {
  let data: unknown;
  try {
    data = JSON.parse(contents.replace(/^\uFEFF/, ''));
  } catch (cause) {
    throw new PackError('invalidJson', undefined, cause);
  }
  return parsePack(data);
}

export const writePack = (pack: OraclePack): string => JSON.stringify(pack, null, 2) + '\n';
