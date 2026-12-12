/** Draws one of the threads or characters of the scene. */
import type { RollDie } from '$lib/dice';
import type { OracleFocus, SceneItem, SceneKind } from './types';

/** Among the active items, of one kind or of both; none when there is nothing to draw. */
export function pickFocus(
  items: readonly SceneItem[],
  rollDie: RollDie,
  kind?: SceneKind
): OracleFocus | undefined {
  const pool = items.filter((item) => item.active && (!kind || item.kind === kind));
  if (pool.length === 0) return undefined;
  const roll = rollDie(pool.length);
  const picked = pool[roll - 1]!;
  return { kind: picked.kind, name: picked.name, roll, outOf: pool.length };
}
