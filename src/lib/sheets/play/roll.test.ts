import { describe, expect, it } from 'vitest';
import { getLastRoll } from '$lib/dice/ui/roller.svelte';
import { say } from '$lib/journal/send';
import { rollOnSheet, sheetRollBlock } from './roll';

describe('rolling on a sheet', () => {
  it('is the latest roll of the application', () => {
    const made = rollOnSheet('2d6 + 3');
    expect(typeof made).toBe('object');
    expect(made).toBe(getLastRoll());
    expect(made).toMatchObject({ input: '2d6 + 3' });
  });

  it('gives back what is wrong with dice that cannot be rolled', () => {
    expect(rollOnSheet('d6+')).toMatchObject({ code: 'incomplete', position: 3 });
  });
});

describe('a roll for the journal', () => {
  it('is headed by the name of the zone', () => {
    const made = rollOnSheet('1d20 + 3');
    if ('code' in made) throw new Error('not rolled');
    const block = sheetRollBlock('Attaque *épée*', made, say);
    const [head, gap, ...rest] = block.split('\n');
    expect(head).toBe('> **Attaque \\*épée\\***');
    expect(gap).toBe('>');
    expect(rest.join('\n')).toContain('1d20+3');
    expect(rest.every((line) => line.startsWith('>'))).toBe(true);
  });

  it('is the roll alone when the zone has no name', () => {
    const made = rollOnSheet('1d6');
    if ('code' in made) throw new Error('not rolled');
    expect(sheetRollBlock('  ', made, say)).toMatch(/^> \*\*[^*]+\*\* 1d6 = /);
  });
});
