import { describe, expect, it } from 'vitest';
import { formatDate, formatNumber, getLocale, languageName, setLocale, t } from '.';

describe('current locale', () => {
  it('switches messages and formats', () => {
    const day = new Date(2026, 11, 12);
    setLocale('fr-CA');
    expect(t('module.dice')).toBe('Dés');
    expect(t('placeholder.body', { kind: 'stage', number: '2' })).toContain('étape 2');
    expect(formatDate(day)).toBe('12 décembre 2026');
    expect(formatNumber(1.5)).toBe('1,5');

    setLocale('en');
    expect(t('module.dice')).toBe('Dice');
    expect(t('placeholder.body', { kind: 'phase', number: '5.6' })).toContain('phase 5.6');
    expect(formatDate(day)).toBe('December 12, 2026');
    expect(formatNumber(1.5)).toBe('1.5');
  });

  it('ignores a locale we do not ship', () => {
    setLocale('en');
    setLocale('xx');
    expect(getLocale()).toBe('en');
  });

  it('names each language in its own words', () => {
    expect(languageName('en')).toBe('English');
    expect(languageName('fr-CA')).toBe('Français (Canada)');
  });
});
