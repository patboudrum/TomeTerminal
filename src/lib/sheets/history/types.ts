/**
 * The history of the values of a sheet (ADR-052): copies of what it held, kept on purpose by the
 * player or by the application before it changes the values on its own.
 */
import type { SheetValues } from '../play/types';

/**
 * Who took it: the player (`manual`), or the application before it moved the sheet to another
 * version of its template (`upgrade`) or put an earlier copy back (`restore`).
 */
export type SnapshotOrigin = 'manual' | 'upgrade' | 'restore';

export const SNAPSHOT_ORIGINS: readonly SnapshotOrigin[] = ['manual', 'upgrade', 'restore'];

export const SNAPSHOT_LIMITS = {
  /** Characters of the name a player gives to a copy. */
  label: 100,
  /** Copies the player took, for one sheet: more are refused, never dropped. */
  manual: 100,
  /** Copies the application took, for one sheet: the oldest go as new ones come. */
  automatic: 20
} as const;

export interface SheetSnapshot {
  readonly id: string;
  readonly sheetId: string;
  /** The version of the template the values were made on. */
  readonly templateVersion: number;
  readonly values: SheetValues;
  /** What the player called it; empty for a copy the application took. */
  readonly label: string;
  readonly origin: SnapshotOrigin;
  /** ISO 8601. */
  readonly takenAt: string;
}
