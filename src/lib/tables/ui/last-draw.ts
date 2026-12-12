import type { DrawResult } from '../types';

/** Draws asked for at once from one table, as the application shows them. */
export interface LastDraw {
  readonly id: string;
  /** ISO 8601. */
  readonly drawnAt: string;
  readonly results: readonly DrawResult[];
}

export const newDraw = (results: readonly DrawResult[]): LastDraw => ({
  id: crypto.randomUUID(),
  drawnAt: new Date().toISOString(),
  results
});
