import { createDie, rollDice, type RollDie } from '$lib/dice';
import { rerolls } from './links';
import type { Draw, DrawResult, Followed, RangeTable, Table, WeightedTable } from './types';

/** Bounds of what one draw sets off through links. */
export const DRAW_LIMITS = {
  /** Tables one below the other. */
  depth: 10,
  /** Draws asked for by links, all of them together. */
  followed: 100
} as const;

/** The table of this id, if it still exists. */
export type FindTable = (id: string) => Table | undefined;

type Picked = [index: number, draw: Draw];

/** A reroll leaves out the entries that would reroll again. */
function pickWeighted({ id, entries }: WeightedTable, rollDie: RollDie, again: boolean): Picked {
  const pool = [...entries.entries()].filter(([, entry]) => !again || !rerolls(entry, id));
  const outOf = pool.reduce((total, [, entry]) => total + entry.weight, 0);
  const value = rollDie(outOf);
  let left = value;
  const found = pool.find(([, entry]) => (left -= entry.weight) <= 0);
  // A checked table always has one: the weights add up to `outOf`.
  return [found![0], { kind: 'weighted', value, outOf }];
}

/** For a reroll, the die is rolled until it gives an entry that does not reroll. */
function pickRange(table: RangeTable, rollDie: RollDie, again: boolean): Picked {
  for (;;) {
    const roll = rollDice(table.dice, rollDie);
    const index = table.entries.findIndex(({ from, to }) => roll.total >= from && roll.total <= to);
    const entry = table.entries[index];
    if (!again || !entry || !rerolls(entry, table.id)) return [index, { kind: 'dice', roll }];
  }
}

/** Picks one entry of a table that went through `parseTable`, then follows its links. */
export function drawFromTable(
  table: Table,
  rollDie: RollDie = createDie(),
  find: FindTable = () => undefined
): DrawResult {
  let left: number = DRAW_LIMITS.followed;

  function visit(current: Table, chain: ReadonlySet<string>, again: boolean): DrawResult {
    const [index, draw] =
      current.mode === 'weighted'
        ? pickWeighted(current, rollDie, again)
        : pickRange(current, rollDie, again);
    const entry = current.entries[index];
    if (!entry) throw new Error(`Table ${current.id} has no entry for this draw`);
    const followed = (entry.links ?? []).flatMap((link) =>
      Array.from({ length: link.times }, () => follow(link.table, current, chain))
    );
    const { id: tableId, name: tableName } = current;
    return { tableId, tableName, entry: index, text: entry.text, draw, followed };
  }

  function follow(id: string, from: Table, chain: ReadonlySet<string>): Followed {
    const again = id === from.id;
    const target = again ? from : find(id);
    if (!target) return { kind: 'missing' };
    // Saving refuses loops, but restoring a table from the trash could still close one.
    if (!again && chain.has(id)) return { kind: 'loop', tableName: target.name };
    if (left === 0 || chain.size >= DRAW_LIMITS.depth) {
      return { kind: 'limit', tableName: target.name };
    }
    left -= 1;
    return { kind: 'drawn', result: visit(target, new Set([...chain, id]), again) };
  }

  return visit(table, new Set([table.id]), false);
}
