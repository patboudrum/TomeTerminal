/**
 * The latest roll of the application. It is shared state: the main window holds it, so that it
 * survives a module moving between windows.
 */
import { isDetached, tellMain } from '$lib/windows/client';
import { DiceError } from '../errors';
import { recordRoll } from '../history/service.svelte';
import { newRoll, type Roll } from '../history/store';
import { rollDice } from '../roll';
import type { RollResult } from '../types';

let last = $state.raw<Roll | null>(null);

export function getLastRoll(): Roll | null {
  return last;
}

/** Takes the roll made elsewhere; the same one arriving again changes nothing. */
export function showRoll(roll: Roll | null): void {
  if (roll?.id !== last?.id) last = roll;
}

/** Rolls, or gives back why the notation was rejected. */
export function roll(input: string): DiceError | null {
  let result: RollResult;
  try {
    result = rollDice(input);
  } catch (error) {
    if (error instanceof DiceError) return error;
    throw error;
  }
  const made = newRoll(input.trim(), result);
  last = made;
  // Only the main window writes the history.
  if (isDetached()) void tellMain('dice.roll', made);
  else void recordRoll(made);
  return null;
}
