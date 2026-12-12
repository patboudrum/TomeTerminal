import { describe, expect, it } from 'vitest';
import { pickLocale } from './detect';

const available = ['en', 'fr-CA'];

describe('pickLocale', () => {
  it.each([
    [['fr-CA'], 'fr-CA'],
    [['fr-FR'], 'fr-CA'],
    [['FR'], 'fr-CA'],
    [['en-US', 'fr-CA'], 'en'],
    [['de-DE', 'fr-BE', 'en'], 'fr-CA'],
    [['de-DE'], 'en'],
    [[], 'en']
  ])('maps %j to %s', (preferred, expected) => {
    expect(pickLocale(preferred, available, 'en')).toBe(expected);
  });
});
