/** The complete format: a pack of tables with their filing and their language. */
import type { StoredTable } from '../library/draft';
import { ExchangeError, PACK_FORMAT, PACK_KIND, type Candidate, type ReadResult } from './types';

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function candidate(data: unknown): Candidate {
  if (!isObject(data)) throw new ExchangeError('unreadable');
  const { folder, tags, mode, dice } = data;
  return {
    // Written by hand, a table with a die needs no mode.
    data: { ...data, mode: mode ?? (dice === undefined ? 'weighted' : 'range') },
    folder: typeof folder === 'string' ? folder : '',
    tags: Array.isArray(tags) ? tags.filter((tag) => typeof tag === 'string') : []
  };
}

/** A pack, or a single table on its own. */
export function readJson(text: string): ReadResult {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new ExchangeError('unreadable');
  }
  if (!isObject(data)) throw new ExchangeError('unreadable');
  const pack = data.kind === PACK_KIND;
  if (!pack && !Array.isArray(data.entries)) throw new ExchangeError('unreadable');
  if (data.format !== undefined && data.format !== PACK_FORMAT) {
    throw new ExchangeError('unsupportedFormat');
  }
  if (!pack) return { candidates: [candidate(data)], failures: [] };
  if (!Array.isArray(data.tables)) throw new ExchangeError('unreadable');
  return {
    ...(typeof data.locale === 'string' ? { locale: data.locale.slice(0, 35) } : {}),
    candidates: data.tables.map(candidate),
    failures: []
  };
}

export function writeJson(tables: readonly StoredTable[], locale: string): string {
  const pack = {
    format: PACK_FORMAT,
    kind: PACK_KIND,
    locale,
    // Favorites are the player's own, not part of what is shared.
    tables: tables.map(({ table, folder, tags }) => ({ ...table, folder, tags }))
  };
  return JSON.stringify(pack, null, 2) + '\n';
}
