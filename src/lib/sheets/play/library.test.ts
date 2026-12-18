import { describe, expect, it, vi } from 'vitest';
import { CAMPAIGN_MIGRATIONS } from '$lib/storage/campaign-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { cleanSheetName, createSheetLibrary } from './library';
import { SHEET_LIMITS } from './types';

async function setup() {
  const campaigns = new Map<string, ReturnType<typeof nodeDatabase>>();
  const database = async (id: string) => {
    let db = campaigns.get(id);
    if (!db) {
      db = nodeDatabase();
      await migrate(db, CAMPAIGN_MIGRATIONS);
      campaigns.set(id, db);
    }
    return db;
  };
  const lock = vi.fn(async () => undefined);
  let count = 0;
  let minute = 0;
  const library = createSheetLibrary({
    database,
    lock,
    now: () => new Date(Date.UTC(2026, 11, 19, 8, minute++)),
    newId: () => `s${++count}`
  });
  return { library, lock, database };
}

const on = { templateId: 't1', version: 2 };

describe('sheet library', () => {
  it('makes an empty sheet on a version, trimmed, and reads it back', async () => {
    const { library } = await setup();
    const made = await library.create('c1', '  Élodie ', on);
    expect(made).toEqual({
      id: 's1',
      name: 'Élodie',
      templateId: 't1',
      templateVersion: 2,
      values: {},
      createdAt: '2026-12-19T08:00:00.000Z',
      updatedAt: '2026-12-19T08:00:00.000Z'
    });
    expect(await library.find('c1', 's1')).toEqual(made);
    expect(await library.list('c1')).toEqual([made]);
    // Sheets belong to their campaign.
    expect(await library.list('c2')).toEqual([]);
  });

  it('locks the version before the sheet exists', async () => {
    const { library, lock, database } = await setup();
    const calls: string[] = [];
    lock.mockImplementation(async () => {
      calls.push(
        `lock, ${(await (await database('c1')).query('SELECT * FROM sheets')).length} sheets`
      );
    });
    await library.create('c1', 'Élodie', on);
    expect(calls).toEqual(['lock, 0 sheets']);
    expect(lock).toHaveBeenCalledExactlyOnceWith('t1', 2);
  });

  it('makes no sheet when the version cannot be locked', async () => {
    const { library, lock } = await setup();
    lock.mockRejectedValueOnce(new Error('library busy'));
    await expect(library.create('c1', 'Élodie', on)).rejects.toThrow('library busy');
    expect(await library.list('c1')).toEqual([]);
  });

  it('refuses a blank name before touching anything', async () => {
    const { library, lock } = await setup();
    await expect(library.create('c1', '   ', on)).rejects.toThrow(/name/);
    expect(lock).not.toHaveBeenCalled();
  });

  it('keeps the values, and says when the sheet is gone', async () => {
    const { library } = await setup();
    const made = await library.create('c1', 'Élodie', on);
    await library.saveValues('c1', made.id, { 'v-name': 'Élodie', 'v-hp': 12 });
    expect(await library.find('c1', made.id)).toMatchObject({
      values: { 'v-name': 'Élodie', 'v-hp': 12 },
      updatedAt: '2026-12-19T08:01:00.000Z'
    });
    await expect(library.saveValues('c1', 'none', {})).rejects.toThrow(/gone/);
  });

  it('renames, trimmed, and refuses a blank name', async () => {
    const { library } = await setup();
    const made = await library.create('c1', 'Élodie', on);
    await library.rename('c1', made.id, '  Brann  ');
    expect((await library.find('c1', made.id))?.name).toBe('Brann');
    await expect(library.rename('c1', made.id, ' ')).rejects.toThrow(/name/);
    expect((await library.find('c1', made.id))?.name).toBe('Brann');
  });

  it('moves a sheet to another version with new values, locking the version first', async () => {
    const { library, lock } = await setup();
    const made = await library.create('c1', 'Élodie', on);
    lock.mockClear();
    await library.move('c1', made.id, 2, { version: 3, values: { 'v-hp': 12 } });
    expect(lock).toHaveBeenCalledExactlyOnceWith('t1', 3);
    expect(await library.find('c1', made.id)).toMatchObject({
      templateVersion: 3,
      values: { 'v-hp': 12 },
      updatedAt: '2026-12-19T08:01:00.000Z'
    });
  });

  it('writes nothing when the move is refused', async () => {
    const { library, lock } = await setup();
    const made = await library.create('c1', 'Élodie', on);
    await library.saveValues('c1', made.id, { 'v-hp': 5 });
    await expect(library.move('c1', 'none', 2, { version: 3, values: {} })).rejects.toThrow(/gone/);
    await expect(library.move('c1', made.id, 1, { version: 3, values: {} })).rejects.toThrow(
      /no longer on/
    );
    lock.mockRejectedValueOnce(new Error('library busy'));
    await expect(library.move('c1', made.id, 2, { version: 3, values: {} })).rejects.toThrow(
      'library busy'
    );
    expect(await library.find('c1', made.id)).toMatchObject({
      templateVersion: 2,
      values: { 'v-hp': 5 }
    });
  });

  it('uses the clock and random identifiers when none are given', async () => {
    const db = nodeDatabase();
    await migrate(db, CAMPAIGN_MIGRATIONS);
    const library = createSheetLibrary({ database: async () => db, lock: async () => undefined });
    const made = await library.create('c1', 'Élodie', on);
    expect(made.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Date.parse(made.createdAt)).not.toBeNaN();
  });

  it('cuts a name at the limit', () => {
    expect(cleanSheetName(` ${'x'.repeat(SHEET_LIMITS.name + 10)} `)).toHaveLength(
      SHEET_LIMITS.name
    );
  });
});
