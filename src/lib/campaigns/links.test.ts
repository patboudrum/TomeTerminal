import { describe, expect, it } from 'vitest';
import { findLinked, formerNamesAfter, linkable, suggestLinks } from './links';
import type { CampaignElement, ElementKind } from './types';

const element = (
  id: string,
  kind: ElementKind,
  name: string,
  more: Partial<CampaignElement> = {}
): CampaignElement => ({
  id,
  kind,
  name,
  formerNames: [],
  description: '',
  active: true,
  player: false,
  value: 0,
  size: 0,
  createdAt: '',
  ...more
});

const elements = [
  element('place', 'location', 'Élise'),
  element('gone', 'character', 'Élise', { active: false }),
  element('maren', 'character', 'Maren', { formerNames: ['L’inconnu', 'Le quai'] }),
  element('quay', 'location', 'Le  quai'),
  element('odd', 'note', 'A | B')
];
const found = (name: string) => findLinked(elements, name)?.id;

describe('a link to an element', () => {
  it('ignores case, accents and spacing', () => {
    expect(found(' MAREN ')).toBe('maren');
    expect(found('le quai')).toBe('quay');
  });

  it('prefers what is in play, then characters before places', () => {
    expect(found('elise')).toBe('place');
    expect(findLinked([element('a', 'item', 'x'), element('b', 'character', 'x')], 'x')?.id).toBe(
      'b'
    );
  });

  it('follows a former name, unless another element bears it now', () => {
    expect(found('l’inconnu')).toBe('maren');
    expect(found('Le quai')).toBe('quay');
  });

  it('finds nothing for an unknown or empty name', () => {
    expect(found('nobody')).toBeUndefined();
    expect(found('  ')).toBeUndefined();
  });

  it('offers what can be written and leads there, beginnings first', () => {
    const offered = (typed: string) => suggestLinks(elements, typed, 'fr').map(({ id }) => id);
    expect(offered('')).toEqual(['place', 'quay', 'maren']);
    expect(offered('ai')).toEqual(['quay']);
    expect(offered('a')).toEqual(['quay', 'maren']);
    expect(linkable('A | B')).toBe(false);
    expect(linkable('a]')).toBe(false);
  });
});

describe('former names', () => {
  it('keeps what an element was called, once, without its present name', () => {
    const was = { name: 'Marne', formerNames: ['Inconnu', 'maren'] };
    expect(formerNamesAfter(was, 'Maren')).toEqual(['Inconnu', 'Marne']);
    expect(formerNamesAfter(was, 'MARNE')).toEqual(['Inconnu', 'maren']);
    expect(formerNamesAfter(undefined, 'Maren')).toEqual([]);
  });

  it('keeps the latest only', () => {
    const many = Array.from({ length: 30 }, (_, index) => `n${index}`);
    const kept = formerNamesAfter({ name: 'last', formerNames: many }, 'new');
    expect(kept).toHaveLength(20);
    expect(kept.at(-1)).toBe('last');
  });
});
