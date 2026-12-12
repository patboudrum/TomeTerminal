import { describe, expect, it } from 'vitest';
import { getLastRoll, roll, showRoll } from './roller.svelte';

describe('latest roll', () => {
  it('keeps what was typed with the result', () => {
    expect(roll(' d20adv ')).toBeNull();
    expect(getLastRoll()).toMatchObject({ input: 'd20adv', result: { notation: '2d20kh1' } });
  });

  it('tells each roll apart', () => {
    roll('d6');
    const first = getLastRoll()?.id;
    roll('d6');
    expect(getLastRoll()?.id).not.toBe(first);
  });

  it('gives back why a notation is rejected, and keeps the previous roll', () => {
    roll('d6');
    const before = getLastRoll();
    expect(roll('d6+')).toMatchObject({ code: 'incomplete', position: 3 });
    expect(getLastRoll()).toBe(before);
  });

  it('ignores a roll it already has, as published again by the main window', () => {
    roll('d6');
    const current = getLastRoll()!;
    showRoll(structuredClone(current));
    expect(getLastRoll()).toBe(current);

    const other = { ...current, id: 'other' };
    showRoll(other);
    expect(getLastRoll()).toBe(other);
  });
});
