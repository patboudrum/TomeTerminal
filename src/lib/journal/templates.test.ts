import { describe, expect, it } from 'vitest';
import en from '$lib/i18n/locales/en.json';
import fr from '$lib/i18n/locales/fr-CA.json';
import { entryStart, startOfWriting, TEMPLATES } from './templates';
import { JOURNAL_LIMITS } from './types';

describe('a template', () => {
  it('gives a heading for each section, with room to write under it', () => {
    const { title, body } = entryStart('Scene', 'Where\n\n What \n');
    expect(title).toBe('Scene');
    expect(body).toBe('## Where\n\n\n## What\n\n');
    expect(body.slice(startOfWriting(body))).toBe('\n\n## What\n\n');
  });

  it('keeps its title within what an entry holds', () => {
    expect(entryStart('a'.repeat(200), 'b').title).toHaveLength(JOURNAL_LIMITS.title);
  });

  it('has a name and sections in every language', () => {
    for (const catalog of [en, fr] as Record<string, string>[]) {
      for (const template of TEMPLATES) {
        expect(catalog[`journal.template.${template}`]).toBeTruthy();
        const sections = catalog[`journal.template.${template}.sections`]!;
        expect(sections.split('\n').length).toBeGreaterThan(1);
      }
    }
  });
});
