/**
 * A random table and the outcome of drawing from it. Everything here is plain data: a table will
 * be stored and shared as JSON, a result kept in a history and sent between windows.
 */
import type { RollResult } from '$lib/dice';

export const TABLE_FORMAT = 1;

/** Bounds that keep any table, typed or imported, small enough to check and to show. */
export const TABLE_LIMITS = {
  name: 100,
  text: 2000,
  entries: 1000,
  weight: 1000,
  /** Different results the die of a range table may give. */
  values: 1000
} as const;

export interface WeightedEntry {
  /** Chances relative to the other entries: 3 comes up three times as often as 1. */
  readonly weight: number;
  readonly text: string;
}

/** Covers every result of the die from `from` to `to`, both included. */
export interface RangeEntry {
  readonly from: number;
  readonly to: number;
  readonly text: string;
}

interface TableBase {
  readonly format: typeof TABLE_FORMAT;
  /** Stable: results, and later other tables, refer to it. */
  readonly id: string;
  readonly name: string;
}

export interface WeightedTable extends TableBase {
  readonly mode: 'weighted';
  readonly entries: readonly WeightedEntry[];
}

export interface RangeTable extends TableBase {
  readonly mode: 'range';
  /** Canonical dice notation: `1d6`, `2d6`, `d66`, `1d100`… */
  readonly dice: string;
  /** Together they cover each possible result exactly once. */
  readonly entries: readonly RangeEntry[];
}

export type Table = WeightedTable | RangeTable;

/** How an entry was picked. */
export type Draw =
  /** A number from 1 to the sum of the weights. */
  | { readonly kind: 'weighted'; readonly value: number; readonly outOf: number }
  | { readonly kind: 'dice'; readonly roll: RollResult };

/** Holds its own copy of the texts, so that it survives a change or removal of the table. */
export interface DrawResult {
  readonly tableId: string;
  readonly tableName: string;
  /** Index of the entry at the time of the draw. */
  readonly entry: number;
  readonly text: string;
  readonly draw: Draw;
}
