import { describe, expect, it } from 'vitest';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { KINDS } from '$lib/trash/kinds';
import { createTrash } from '$lib/trash/trash';
import {
  checkDraft,
  createMacroStore,
  fromDraft,
  MACRO_KIND,
  macroTrashKind,
  NAME_MAX,
  sortMacros
} from './store';

async function setup() {
  const db = nodeDatabase();
  await migrate(db, LIBRARY_MIGRATIONS);
  const open = async () => db;
  return { db, store: createMacroStore(open), trash: createTrash(open, KINDS) };
}

const macro = (name: string, notation = 'd6') => fromDraft({ name, notation });

describe('macro drafts', () => {
  it('accepts a name and a valid notation', () => {
    expect(checkDraft({ name: 'Fouille', notation: '2d6+3' })).toEqual({});
  });

  it('says what is wrong with each field', () => {
    expect(checkDraft({ name: '  ', notation: '2d6+' })).toMatchObject({
      name: 'required',
      notation: { code: 'incomplete' }
    });
    expect(checkDraft({ name: 'x'.repeat(NAME_MAX + 1), notation: 'd6' })).toEqual({
      name: 'tooLong'
    });
  });

  it('trims what is typed, and keeps what the draft does not say', () => {
    const made = fromDraft({ name: ' Fouille ', notation: ' d20adv ' });
    expect(made).toMatchObject({ name: 'Fouille', notation: 'd20adv', favorite: false });

    const edited = fromDraft(
      { id: made.id, name: 'Guet', notation: 'd20' },
      { ...made, favorite: true }
    );
    expect(edited).toEqual({ ...made, name: 'Guet', notation: 'd20', favorite: true });
  });

  it('refuses to make a macro of an invalid draft', () => {
    expect(() => fromDraft({ name: '', notation: 'd6' })).toThrow('Invalid macro');
    expect(() => fromDraft({ name: 'x', notation: 'abc' })).toThrow('Invalid macro');
  });
});

describe('sortMacros', () => {
  it('puts favorites first, then sorts names as the language does', () => {
    const named = [macro('zèbre'), macro('Épée'), macro('arc 10'), macro('arc 9')];
    const list = [...named, { ...macro('Vol'), favorite: true }];
    expect(sortMacros(list, 'fr-CA').map((item) => item.name)).toEqual([
      'Vol',
      'arc 9',
      'arc 10',
      'Épée',
      'zèbre'
    ]);
  });
});

describe('macro store', () => {
  it('keeps, changes and removes macros', async () => {
    const { store } = await setup();
    const made = macro('Fouille');
    await store.insert(made);
    expect(await store.list()).toEqual([made]);

    const pinned = { ...made, name: 'Guet', favorite: true };
    await store.update(pinned);
    expect(await store.find(made.id)).toEqual(pinned);

    await store.remove(made.id);
    expect(await store.find(made.id)).toBeUndefined();
  });

  it('does not bring back a removed macro by updating it', async () => {
    const { store } = await setup();
    await store.update(macro('Fantôme'));
    expect(await store.list()).toEqual([]);
  });

  it('goes to the trash and comes back unchanged', async () => {
    const { store, trash } = await setup();
    const made = { ...macro('Fouille'), favorite: true };
    await store.insert(made);
    const id = await trash.move({ kind: MACRO_KIND, label: made.name, payload: made });
    expect(await store.list()).toEqual([]);

    await trash.restore(id);
    expect(await store.list()).toEqual([made]);
  });

  it.each([null, {}, { id: 'a', name: 'b', notation: 'c', createdAt: 'd' }])(
    'refuses the payload %j',
    (payload) => {
      expect(() => macroTrashKind.restore(payload)).toThrow('payload');
      expect(() => macroTrashKind.remove(payload)).toThrow('payload');
    }
  );
});
