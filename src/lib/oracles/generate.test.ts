import { describe, expect, it } from 'vitest';
import { generate, parsePack } from './index';

const pack = parsePack({
  format: 1,
  id: 'mine',
  name: 'Mine',
  language: 'en',
  generators: [
    {
      id: 'weather',
      name: 'Weather',
      columns: [
        { name: 'Sky', entries: ['grey', 'clear', 'red'] },
        { name: 'Wind', entries: ['none'] }
      ]
    }
  ]
});

describe('generate', () => {
  it('rolls one die per column, sized to its entries, and keeps the texts', () => {
    const sides: number[] = [];
    const entry = generate(' Tonight? ', pack, pack.generators[0]!, (faces) => {
      sides.push(faces);
      return faces;
    });
    expect(sides).toEqual([3, 1]);
    expect(entry.question).toBe('Tonight?');
    expect(entry.generated).toEqual({
      packName: 'Mine',
      name: 'Weather',
      language: 'en',
      parts: [
        { name: 'Sky', text: 'red', roll: 3, outOf: 3 },
        { name: 'Wind', text: 'none', roll: 1, outOf: 1 }
      ]
    });
  });

  it('rolls its own dice by default', () => {
    const [sky] = generate('', pack, pack.generators[0]!).generated!.parts;
    expect(['grey', 'clear', 'red']).toContain(sky!.text);
  });
});
