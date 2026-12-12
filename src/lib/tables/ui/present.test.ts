import { describe, expect, it } from 'vitest';
import { setLocale, t } from '$lib/i18n';
import { checkDraft, newDraft, type TableDraft } from '../library/draft';
import { problemField, problemMessage, rangeLabel } from './present';

const draft = (values: Partial<TableDraft>, ...rows: [string, string, string][]): TableDraft => ({
  ...newDraft(),
  name: 'x',
  ...values,
  entries: rows.map(([from, to, text]) => ({ key: from + to, weight: from, from, to, text }))
});

const ranged = (dice: string, ...rows: [string, string, string][]) =>
  draft({ mode: 'range', dice }, ...rows);

describe('table presentation', () => {
  it('writes a single result alone and a range with a dash', () => {
    expect(rangeLabel({ from: 4, to: 4 })).toBe('4');
    expect(rangeLabel({ from: 1, to: 3 })).toBe('1–3');
  });

  it.each([
    [draft({ name: '' }, ['1', '', 'a']), 'name', 'Donner un nom'],
    [draft({}, ['1', '', 'a'], ['0', '', 'b']), 'weight-1', 'Entrée 2 : le poids'],
    [draft({}, ['1', '', ' ']), 'text-0', 'Entrée 1 : écrire un résultat'],
    [draft({}), undefined, 'au moins une entrée'],
    [ranged('d6', ['1', '7', 'a']), 'from-0', 'Entrée 1 : cette plage'],
    [ranged('d6', ['1', 'x', 'a']), 'to-0', 'Entrée 1 : « À »'],
    [ranged('d6', ['1', '6', 'a'], ['2', '', 'b']), 'from-1', 'le résultat 2 est déjà couvert'],
    [ranged('d6', ['1', '5', 'a']), undefined, 'le résultat 6'],
    [ranged('d6!', ['1', '6', 'a']), 'dice', 'ne convient pas'],
    [ranged('2d', ['1', '6', 'a']), 'dice', 'manque un nombre'],
    [draft({ folder: 'x'.repeat(61) }, ['1', '', 'a']), 'folder', 'dossier trop long'],
    [draft({ tags: 'x'.repeat(31) }, ['1', '', 'a']), 'tags', 'étiquette']
  ])('says what to put right, and where (%#)', (value, field, text) => {
    setLocale('fr-CA');
    const problem = checkDraft(value)!;
    expect(problemField(problem)).toBe(field);
    const { key, values } = problemMessage(problem);
    expect(t(key, values)).toContain(text);
  });
});
