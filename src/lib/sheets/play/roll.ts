/**
 * What a roll zone does beyond working out its dice (ADR-050): it rolls like the Dice screen,
 * so the roll is in the history and is the latest roll of the application, and it can be put in
 * the journal under the name of the zone.
 */
import type { DiceError } from '$lib/dice/errors';
import type { Roll } from '$lib/dice/history/store';
import { getLastRoll, roll } from '$lib/dice/ui/roller.svelte';
import { plain, rollBlock, type Say } from '$lib/journal/results';

/** Rolls a notation; what is wrong with it when it cannot be. */
export function rollOnSheet(notation: string): Roll | DiceError {
  const error = roll(notation);
  if (error) return error;
  // `roll` has just made it.
  return getLastRoll()!;
}

/** The roll for the journal, headed by the name of the zone that made it. */
export function sheetRollBlock(name: string, made: Roll, say: Say): string {
  const block = rollBlock(made, say);
  // A line of its own in the quote: the roll below does not run into the name.
  return name.trim() ? `> **${plain(name)}**\n>\n${block}` : block;
}
