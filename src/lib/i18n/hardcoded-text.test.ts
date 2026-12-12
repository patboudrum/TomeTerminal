import { parse } from 'svelte/compiler';
import { describe, expect, it } from 'vitest';

// Guards the "no hard-coded string in the UI" rule: visible text must come from t().
const components = import.meta.glob<string>('/src/**/*.svelte', {
  query: '?raw',
  import: 'default',
  eager: true
});

const TEXT_ATTRIBUTES = new Set(['aria-label', 'title', 'placeholder', 'alt', 'label']);
const LETTER = /\p{L}/u;

function literalTexts(node: unknown, found: string[] = []): string[] {
  if (typeof node !== 'object' || node === null) return found;
  const { type, data, name, value } = node as Record<string, unknown>;
  if (type === 'Attribute') {
    // Other attributes (class, d, href…) are not shown to the user.
    if (TEXT_ATTRIBUTES.has(String(name))) literalTexts(value, found);
    return found;
  }
  if (type === 'Text' && LETTER.test(String(data))) found.push(String(data).trim());
  Object.values(node).forEach((child) => literalTexts(child, found));
  return found;
}

const textsOf = (source: string) => literalTexts(parse(source, { modern: true }).fragment);

describe('hard-coded text', () => {
  it('is detected in content and labels', () => {
    expect(textsOf('<p class="x">Salut</p><a title="Aide" href="/x">{t()}</a>')).toEqual([
      'Salut',
      'Aide'
    ]);
  });

  it.each(Object.entries(components))('%s has none', (_, source) => {
    expect(textsOf(source)).toEqual([]);
  });
});
