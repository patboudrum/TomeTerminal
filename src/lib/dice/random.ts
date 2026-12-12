/** Draws a whole number from 1 to `sides`. */
export type RollDie = (sides: number) => number;

export type FillRandom = (buffer: Uint32Array<ArrayBuffer>) => void;

const RANGE = 2 ** 32;

/** Uniform dice from a cryptographically secure source. */
export function createDie(
  fill: FillRandom = (buffer) => void crypto.getRandomValues(buffer)
): RollDie {
  const buffer = new Uint32Array(1);
  return (sides) => {
    // Values past the last whole multiple of `sides` would favour the low faces: draw again.
    const limit = RANGE - (RANGE % sides);
    let drawn: number;
    do {
      fill(buffer);
      drawn = buffer[0]!;
    } while (drawn >= limit);
    return (drawn % sides) + 1;
  };
}
