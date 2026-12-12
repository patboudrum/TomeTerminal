import { IntlMessageFormat } from 'intl-messageformat';
import { describe, expect, it } from 'vitest';
import { CATALOGS, LOCALES, REFERENCE_MESSAGES } from './catalogs';

/** Names of the variables a message expects, including those nested in plural/select branches. */
function variables(message: string, locale: string): string[] {
  const names = new Set<string>();
  const walk = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return;
    // AST element types: 0 is literal text, 7 is the "#" of a plural.
    const element = node as { type?: unknown; value?: unknown };
    if (typeof element.type === 'number' && element.type !== 0 && element.type !== 7) {
      names.add(String(element.value));
    }
    Object.values(node).forEach(walk);
  };
  walk(new IntlMessageFormat(message, locale, undefined, { ignoreTag: true }).getAst());
  return [...names].sort();
}

describe('message catalogs', () => {
  it('ships fr-CA and English', () => {
    expect(LOCALES).toEqual(['en', 'fr-CA']);
  });

  it.each(LOCALES)('%s has exactly the reference keys', (locale) => {
    expect(Object.keys(CATALOGS[locale] ?? {}).sort()).toEqual(
      Object.keys(REFERENCE_MESSAGES).sort()
    );
  });

  it.each(LOCALES)('%s messages are valid ICU with the reference variables', (locale) => {
    for (const [key, reference] of Object.entries(REFERENCE_MESSAGES)) {
      const message = CATALOGS[locale]?.[key] ?? '';
      expect(message, key).not.toBe('');
      expect(variables(message, locale), key).toEqual(variables(reference, 'fr-CA'));
    }
  });
});
