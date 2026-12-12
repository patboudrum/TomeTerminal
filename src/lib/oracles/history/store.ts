/**
 * The consultations kept in the library database. Nothing is pruned: the screen reads the latest
 * ones, and clearing goes through the trash.
 */
import type { Database, Row } from '$lib/storage/database';
import type { Deletion, TrashKind } from '$lib/trash/trash';
import {
  ANSWERS,
  LIKELIHOODS,
  MEANING_ORACLES,
  SCENE_KINDS,
  type Generated,
  type OracleEntry,
  type OracleFocus,
  type OracleResult
} from '../types';

export interface Page {
  /** Latest first. */
  readonly entries: readonly OracleEntry[];
  /** Entries kept, shown or not. */
  readonly total: number;
}

export const ORACLE_HISTORY_KIND = 'oracle-history';

// The rows travel as one JSON parameter, so that any number of them takes one statement.
const REMOVE = "DELETE FROM oracle_entries WHERE id IN (SELECT value ->> 'id' FROM json_each(?))";
const RESTORE = `INSERT INTO oracle_entries (id, asked_at, entry)
  SELECT value ->> 'id', value ->> 'asked_at', value ->> 'entry' FROM json_each(?)`;

function rowsOf(payload: unknown): string {
  const rows = (payload as { rows?: unknown } | null)?.rows;
  const complete = (row: unknown) =>
    ['id', 'asked_at', 'entry'].every(
      (column) => typeof (row as Record<string, unknown> | null)?.[column] === 'string'
    );
  if (!Array.isArray(rows) || !rows.every(complete)) {
    throw new Error('Invalid oracle history payload');
  }
  return JSON.stringify(rows);
}

export const oracleHistoryTrashKind: TrashKind = {
  remove: (payload) => [{ sql: REMOVE, params: [rowsOf(payload)] }],
  restore: (payload) => [{ sql: RESTORE, params: [rowsOf(payload)] }]
};

const isNumber = (value: unknown) => typeof value === 'number';

const isAnswer = ({ likelihood, answer, roll, chance, tension }: OracleResult) =>
  LIKELIHOODS.includes(likelihood) &&
  ANSWERS.includes(answer) &&
  isNumber(roll) &&
  isNumber(chance) &&
  (!tension || (isNumber(tension.level) && isNumber(tension.roll)));

const isFocus = ({ kind, name, roll, outOf }: OracleFocus) =>
  SCENE_KINDS.includes(kind) && typeof name === 'string' && isNumber(roll) && isNumber(outOf);

const isText = (value: unknown) => typeof value === 'string';

const isGenerated = ({ packName, name, language, parts }: Generated) =>
  [packName, name, language].every(isText) &&
  parts.length > 0 &&
  parts.every(
    (part) => isText(part.name) && isText(part.text) && isNumber(part.roll) && isNumber(part.outOf)
  );

/** Whether an entry has what the screen shows, with ids it can translate. */
function isReadable({ question, answer, meaning, focus, generated }: OracleEntry): boolean {
  if (typeof question !== 'string' || !(answer || meaning || focus || generated)) return false;
  if (generated && !isGenerated(generated)) return false;
  if (answer && !isAnswer(answer)) return false;
  if (focus && !isFocus(focus)) return false;
  return (
    !meaning ||
    (MEANING_ORACLES.includes(meaning.oracle) &&
      meaning.draws.every(({ roll, word }) => isNumber(roll) && typeof word === 'string'))
  );
}

/** A row that cannot be read (damaged, or written by another version) is left out, not lost. */
function toEntry(row: Row): OracleEntry | undefined {
  try {
    const entry = JSON.parse(String(row.entry)) as OracleEntry;
    if (!isReadable(entry)) return undefined;
    return { ...entry, id: String(row.id), askedAt: String(row.asked_at) };
  } catch {
    return undefined;
  }
}

export function createOracleStore(open: () => Promise<Database>) {
  return {
    async add(entry: OracleEntry): Promise<void> {
      await (
        await open()
      ).batch([
        {
          sql: 'INSERT OR IGNORE INTO oracle_entries (id, asked_at, entry) VALUES (?, ?, ?)',
          params: [entry.id, entry.askedAt, JSON.stringify(entry)]
        }
      ]);
    },

    async page(limit: number): Promise<Page> {
      const db = await open();
      const rows = await db.query(
        'SELECT * FROM oracle_entries ORDER BY asked_at DESC, rowid DESC LIMIT ?',
        [limit]
      );
      const [count] = await db.query('SELECT count(*) AS total FROM oracle_entries');
      return {
        entries: rows.map(toEntry).filter((entry) => entry !== undefined),
        total: Number(count?.total ?? 0)
      };
    },

    /** Every entry, as the trash entry that clearing the history makes; none if already empty. */
    async clearing(label: (count: number) => string): Promise<Deletion | undefined> {
      const rows = await (await open()).query('SELECT * FROM oracle_entries');
      if (rows.length === 0) return undefined;
      return { kind: ORACLE_HISTORY_KIND, label: label(rows.length), payload: { rows } };
    }
  };
}
