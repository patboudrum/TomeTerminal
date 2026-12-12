import type { DrawResult } from '../types';

/** A draw as the application shows it. */
export interface LastDraw {
  readonly id: string;
  /** ISO 8601. */
  readonly drawnAt: string;
  readonly result: DrawResult;
}

export const newDraw = (result: DrawResult): LastDraw => ({
  id: crypto.randomUUID(),
  drawnAt: new Date().toISOString(),
  result
});
