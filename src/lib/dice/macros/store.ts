/** Named notations kept in the library database. A favorite is one pinned next to the dice. */
import type { Database, Row, Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import { DiceError } from '../errors';
import { parseDice } from '../parse';

export interface Macro {
  readonly id: string;
  readonly name: string;
  readonly notation: string;
  readonly favorite: boolean;
  /** ISO 8601. */
  readonly createdAt: string;
}

/** What the player types; without an `id`, a new macro. */
export interface MacroDraft {
  readonly id?: string | undefined;
  readonly name: string;
  readonly notation: string;
}

export const MACRO_KIND = 'macro';
export const NAME_MAX = 60;

export interface DraftProblems {
  readonly name?: 'required' | 'tooLong';
  readonly notation?: DiceError;
}

/** Why a draft cannot be saved; empty when it can. */
export function checkDraft({ name, notation }: MacroDraft): DraftProblems {
  const problems: { -readonly [K in keyof DraftProblems]: DraftProblems[K] } = {};
  if (!name.trim()) problems.name = 'required';
  else if (name.trim().length > NAME_MAX) problems.name = 'tooLong';
  try {
    parseDice(notation);
  } catch (error) {
    if (!(error instanceof DiceError)) throw error;
    problems.notation = error;
  }
  return problems;
}

/** The macro a draft becomes, over the existing one if any; throws on an invalid draft. */
export function fromDraft(draft: MacroDraft, existing?: Macro): Macro {
  if (Object.keys(checkDraft(draft)).length > 0) throw new Error('Invalid macro');
  return {
    id: existing?.id ?? crypto.randomUUID(),
    name: draft.name.trim(),
    notation: draft.notation.trim(),
    favorite: existing?.favorite ?? false,
    createdAt: existing?.createdAt ?? new Date().toISOString()
  };
}

/** Favorites first, then by name as the language sorts it. */
export function sortMacros(macros: readonly Macro[], locale: string): Macro[] {
  const { compare } = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  return [...macros].sort(
    (a, b) => Number(b.favorite) - Number(a.favorite) || compare(a.name, b.name)
  );
}

const insert = ({ id, name, notation, favorite, createdAt }: Macro): Statement => ({
  sql: 'INSERT INTO macros (id, name, notation, favorite, created_at) VALUES (?, ?, ?, ?, ?)',
  params: [id, name, notation, Number(favorite), createdAt]
});

const remove = (id: string): Statement => ({
  sql: 'DELETE FROM macros WHERE id = ?',
  params: [id]
});

function fromPayload(payload: unknown): Macro {
  const macro = payload as Partial<Record<keyof Macro, unknown>> | null;
  const strings = ['id', 'name', 'notation', 'createdAt'] as const;
  if (
    !strings.every((key) => typeof macro?.[key] === 'string') ||
    typeof macro?.favorite !== 'boolean'
  ) {
    throw new Error('Invalid macro payload');
  }
  return macro as Macro;
}

export const macroTrashKind: TrashKind = {
  remove: (payload) => [remove(fromPayload(payload).id)],
  restore: (payload) => [insert(fromPayload(payload))]
};

const toMacro = (row: Row): Macro => ({
  id: String(row.id),
  name: String(row.name),
  notation: String(row.notation),
  favorite: row.favorite === 1,
  createdAt: String(row.created_at)
});

export function createMacroStore(open: () => Promise<Database>) {
  const run = async (statement: Statement) => (await open()).batch([statement]);
  return {
    async list(): Promise<Macro[]> {
      return (await (await open()).query('SELECT * FROM macros')).map(toMacro);
    },

    async find(id: string): Promise<Macro | undefined> {
      const [row] = await (await open()).query('SELECT * FROM macros WHERE id = ?', [id]);
      return row && toMacro(row);
    },

    insert: (macro: Macro) => run(insert(macro)),

    /** Changes nothing when the macro is gone. */
    update: ({ id, name, notation, favorite }: Macro) =>
      run({
        sql: 'UPDATE macros SET name = ?, notation = ?, favorite = ? WHERE id = ?',
        params: [name, notation, Number(favorite), id]
      }),

    remove: (id: string) => run(remove(id))
  };
}
