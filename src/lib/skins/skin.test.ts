import { describe, expect, it } from 'vitest';
import fantasy from './packs/fantasy.json';
import { parseSkin, skinName, skinToCssVars } from './skin';

const valid = () => structuredClone(fantasy) as Record<string, unknown>;
const withField = (field: string, value: unknown) => ({ ...valid(), [field]: value });

describe('parseSkin', () => {
  it('accepts a shipped pack', () => {
    expect(parseSkin(valid()).id).toBe('fantasy');
  });

  it.each([
    ['not an object', null, 'pack'],
    ['unknown format', withField('format', 2), 'format'],
    ['bad id', withField('id', 'My Skin'), 'id'],
    ['unknown scheme', withField('scheme', 'sepia'), 'scheme'],
    ['no name', withField('name', {}), 'name'],
    ['missing colour', withField('colors', { bg: '#000000' }), 'colors.panel'],
    ['named colour', withField('colors', { ...fantasy.colors, bg: 'black' }), 'colors.bg'],
    [
      'remote font',
      withField('fonts', { head: 'url(https://x.test/f)', ui: 'serif' }),
      'fonts.head'
    ],
    ['radius injection', withField('radius', '1px; color: red'), 'radius'],
    ['quote in ornament', withField('ornament', '"}'), 'ornament']
  ])('rejects %s', (_, data, field) => {
    expect(() => parseSkin(data)).toThrow(field);
  });
});

describe('skinToCssVars', () => {
  it('maps tokens to CSS custom properties', () => {
    const vars = skinToCssVars(parseSkin(valid()));
    expect(vars['--on-accent']).toBe(fantasy.colors.onAccent);
    expect(vars['--font-head']).toBe(fantasy.fonts.head);
    expect(vars['--ornament']).toBe('"❦"');
  });

  it('generates no ornament when it is empty', () => {
    expect(skinToCssVars(parseSkin(withField('ornament', '')))['--ornament']).toBe('none');
  });
});

describe('skinName', () => {
  it('uses the locale, then fr-CA, then the id', () => {
    const skin = parseSkin(valid());
    expect(skinName(skin, 'en')).toBe('Medieval fantasy');
    expect(skinName(skin, 'es')).toBe('Fantasy médiéval');
    expect(skinName(parseSkin(withField('name', { en: 'X' })), 'es')).toBe('fantasy');
  });
});
