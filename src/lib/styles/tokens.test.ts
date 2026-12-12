import { describe, expect, it } from 'vitest';

// Guards the "no literal colour outside the tokens" rule.
const components = import.meta.glob<string>('/src/**/*.svelte', {
  query: '?raw',
  import: 'default',
  eager: true
});

const styleSheets = import.meta.glob<string>('/src/**/*.css', {
  query: '?raw',
  import: 'default',
  eager: true
});

const LITERAL_COLOR = /#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b|\b(?:rgba?|hsla?|oklch)\(/i;

describe('design tokens', () => {
  it('finds the components to check', () => {
    expect(Object.keys(components).length).toBeGreaterThan(3);
  });

  it.each(Object.entries(components))('%s has no literal colour in its styles', (_, source) => {
    const styles = [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
    expect(styles.join('\n')).not.toMatch(LITERAL_COLOR);
  });

  it.each(Object.entries(styleSheets))('%s has no literal colour', (_, source) => {
    expect(source).not.toMatch(LITERAL_COLOR);
  });
});
