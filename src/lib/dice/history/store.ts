/**
 * The rolls kept in the library database. Nothing is pruned: the screen reads the latest ones, and
 * clearing goes through the trash.
 */
import type { Database, Row } from '$lib/storage/database';
import type { Deletion, TrashKind } from '$lib/trash/trash';
import type { RollResult } from '../types';

/** The campaign and scene a roll was made in, with their names at that time. */
export interface RollContext {
  readonly campaignId: string;
  readonly campaign: string;
  readonly sceneId?: string;
  readonly scene?: string;
}

export interface Roll {
  readonly id: string;
  /** ISO 8601. */
  readonly rolledAt: string;
  /** As typed, so that it can be rolled again. */
  readonly input: string;
  readonly result: RollResult;
  /** Absent outside a campaign. */
  readonly context?: RollContext;
}

export interface Page {
  /** Latest first. */
  readonly rolls: readonly Roll[];
  /** Rolls kept, shown or not. */
  readonly total: number;
}

export const HISTORY_KIND = 'rolls';

/** A roll made now. */
export const newRoll = (input: string, result: RollResult): Roll => ({
  id: crypto.randomUUID(),
  rolledAt: new Date().toISOString(),
  input,
  result
});

// The rows travel as one JSON parameter, so that any number of them takes one statement.
const REMOVE = "DELETE FROM rolls WHERE id IN (SELECT value ->> 'id' FROM json_each(?))";
const RESTORE = `INSERT INTO rolls (id, rolled_at, input, result, context)
  SELECT value ->> 'id', value ->> 'rolled_at', value ->> 'input', value ->> 'result',
    value ->> 'context'
  FROM json_each(?)`;

function rowsOf(payload: unknown): string {
  const rows = (payload as { rows?: unknown } | null)?.rows;
  const complete = (row: unknown) =>
    ['id', 'rolled_at', 'input', 'result'].every(
      (column) => typeof (row as Record<string, unknown> | null)?.[column] === 'string'
    );
  if (!Array.isArray(rows) || !rows.every(complete)) {
    throw new Error('Invalid roll history payload');
  }
  return JSON.stringify(rows);
}

export const historyTrashKind: TrashKind = {
  remove: (payload) => [{ sql: REMOVE, params: [rowsOf(payload)] }],
  restore: (payload) => [{ sql: RESTORE, params: [rowsOf(payload)] }]
};

/** A context that cannot be read is dropped: the roll itself still counts. */
function toContext(json: unknown): RollContext | undefined {
  if (typeof json !== 'string') return undefined;
  try {
    const context = JSON.parse(json) as Partial<Record<keyof RollContext, unknown>> | null;
    const text = (key: keyof RollContext) => typeof context?.[key] === 'string';
    return text('campaignId') && text('campaign') ? (context as RollContext) : undefined;
  } catch {
    return undefined;
  }
}

/** A row that cannot be read (damaged, or written by another version) is left out, not lost. */
function toRoll(row: Row): Roll | undefined {
  try {
    const result = JSON.parse(String(row.result)) as RollResult;
    const readable =
      typeof result.total === 'number' &&
      typeof result.notation === 'string' &&
      result.terms.every((term) => Array.isArray(term.dice) && typeof term.term === 'object');
    if (!readable) return undefined;
    const context = toContext(row.context);
    return {
      id: String(row.id),
      rolledAt: String(row.rolled_at),
      input: String(row.input),
      result,
      ...(context && { context })
    };
  } catch {
    return undefined;
  }
}

export function createRollStore(open: () => Promise<Database>) {
  return {
    async add({ id, rolledAt, input, result, context }: Roll): Promise<void> {
      await (
        await open()
      ).batch([
        {
          sql: `INSERT OR IGNORE INTO rolls (id, rolled_at, input, result, context)
            VALUES (?, ?, ?, ?, ?)`,
          params: [
            id,
            rolledAt,
            input,
            JSON.stringify(result),
            context ? JSON.stringify(context) : null
          ]
        }
      ]);
    },

    async page(limit: number): Promise<Page> {
      const db = await open();
      const rows = await db.query(
        'SELECT * FROM rolls ORDER BY rolled_at DESC, rowid DESC LIMIT ?',
        [limit]
      );
      const [count] = await db.query('SELECT count(*) AS total FROM rolls');
      return {
        rolls: rows.map(toRoll).filter((roll) => roll !== undefined),
        total: Number(count?.total ?? 0)
      };
    },

    /** Every roll, as the trash entry that clearing the history makes; none if already empty. */
    async clearing(label: (count: number) => string): Promise<Deletion | undefined> {
      const rows = await (await open()).query('SELECT * FROM rolls');
      if (rows.length === 0) return undefined;
      return { kind: HISTORY_KIND, label: label(rows.length), payload: { rows } };
    }
  };
}
