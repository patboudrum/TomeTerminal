import { describe, expect, it } from 'vitest';
import {
  askOracle,
  consult,
  drawFocus,
  pickFocus,
  TENSION_MAX,
  tensionLevel,
  type SceneItem,
  type SceneKind
} from './index';

const item = (name: string, kind: SceneKind = 'thread', active = true): SceneItem => ({
  id: name,
  kind,
  name,
  active,
  createdAt: '2026-12-12T00:00:00.000Z'
});

const items = [item('a'), item('done', 'thread', false), item('b'), item('Marta', 'character')];

/** Gives the values in turn, and keeps the sides asked for. */
function scripted(...values: number[]) {
  const sides: number[] = [];
  const die = (faces: number) => {
    sides.push(faces);
    return values.shift()!;
  };
  return { die, sides };
}

describe('tension', () => {
  it('reads only its own levels', () => {
    expect([1, TENSION_MAX].map(tensionLevel)).toEqual([1, TENSION_MAX]);
    for (const value of [0, -1, 6, 2.5, '3', undefined]) expect(tensionLevel(value)).toBe(0);
  });

  it.each([1, 2, 3, 4, 5])('at %i, brings an event on a d20 of the level or less', (level) => {
    const events = Array.from({ length: 20 }, (_, index) => {
      const { die } = scripted(50, index + 1);
      return askOracle('even', die, level).event;
    });
    expect(events.filter(Boolean)).toHaveLength(level);
    expect(events.slice(0, level).every(Boolean)).toBe(true);
  });

  it('replaces the doubles, and leaves the answer alone', () => {
    const { die, sides } = scripted(11, 20);
    expect(askOracle('even', die, 3)).toMatchObject({
      answer: 'yes',
      event: false,
      tension: { level: 3, roll: 20 }
    });
    expect(sides).toEqual([100, 20]);
    expect(askOracle('even', () => 11)).not.toHaveProperty('tension');
  });
});

describe('pickFocus', () => {
  it('draws among the active items of one kind, or of both', () => {
    expect(pickFocus(items, () => 2, 'thread')).toEqual({
      kind: 'thread',
      name: 'b',
      roll: 2,
      outOf: 2
    });
    expect(pickFocus(items, () => 3)).toMatchObject({ name: 'Marta', outOf: 3 });
  });

  it('gives nothing when there is nothing to draw, and rolls no die', () => {
    const { die, sides } = scripted();
    expect(pickFocus([item('done', 'thread', false)], die)).toBeUndefined();
    expect(pickFocus([], die, 'character')).toBeUndefined();
    expect(sides).toEqual([]);
  });
});

describe('a question in a scene', () => {
  const scene = { tension: 2, items };

  it('brings words and a focus with its event', () => {
    const { die, sides } = scripted(50, 2, 7, 8, 3);
    const entry = consult('', 'even', 'en', die, scene);
    expect(sides).toEqual([100, 20, 100, 100, 3]);
    expect(entry.meaning?.draws).toHaveLength(2);
    expect(entry.focus).toMatchObject({ kind: 'character', name: 'Marta' });
  });

  it('brings neither without an event, and only words when the lists are empty', () => {
    expect(consult('', 'even', 'en', scripted(50, 3).die, scene)).not.toHaveProperty('focus');
    const bare = consult('', 'even', 'en', () => 2, { tension: 2, items: [] });
    expect(bare.meaning).toBeDefined();
    expect(bare).not.toHaveProperty('focus');
  });
});

describe('drawFocus', () => {
  it('records the draw asked for', () => {
    const entry = drawFocus(' Qui ? ', 'character', items)!;
    expect(entry.question).toBe('Qui ?');
    expect(entry.focus?.name).toBe('Marta');
    expect(entry).not.toHaveProperty('answer');
  });

  it('records nothing for an empty list', () => {
    expect(drawFocus('', 'character', [])).toBeUndefined();
  });
});
