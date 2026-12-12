import { describe, expect, it } from 'vitest';
import { LOCALES } from '$lib/i18n/catalogs';
import { contrastRatio } from './contrast';
import { DEFAULT_SKIN_ID, findSkin, SKINS } from './registry';
import type { ColorToken } from './skin';

// Text/background pairs the interface actually uses; WCAG AA asks for 4.5:1.
const TEXT_PAIRS: [ColorToken, ColorToken][] = [
  ['fg', 'bg'],
  ['fg', 'panel'],
  ['fg', 'raised'],
  ['muted', 'bg'],
  ['muted', 'panel'],
  ['muted', 'raised'],
  ['accent', 'bg'],
  ['accent', 'panel'],
  ['accent', 'raised'],
  ['onAccent', 'accent']
];

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});

describe('shipped skins', () => {
  it('include the default one, a dark one and a light one', () => {
    expect(findSkin(DEFAULT_SKIN_ID)).toBeDefined();
    expect(new Set(SKINS.map((skin) => skin.scheme))).toEqual(new Set(['dark', 'light']));
  });

  it('have unique ids and a name in every locale', () => {
    expect(new Set(SKINS.map((skin) => skin.id)).size).toBe(SKINS.length);
    for (const skin of SKINS) {
      for (const locale of LOCALES) expect(skin.name[locale], skin.id).toBeTruthy();
    }
  });

  it.each(SKINS.map((skin) => [skin.id, skin] as const))('%s meets WCAG AA', (_, skin) => {
    for (const [text, background] of TEXT_PAIRS) {
      const ratio = contrastRatio(skin.colors[text], skin.colors[background]);
      expect(ratio, `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
