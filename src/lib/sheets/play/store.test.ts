import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MIGRATIONS } from '$lib/storage/campaign-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { createTrash } from '$lib/trash/trash';
import {
  findSheet,
  insertSheet,
  listSheets,
  moveSheet,
  removeSheet,
  renameSheet,
  SHEET_KIND,
  sheetTrashKind,
  updateValues
} from './store';
import type { CharacterSheet } from './types';

const sheet = (
  id: string,
  createdAt: string,
  over: Partial<CharacterSheet> = {}
): CharacterSheet => ({
  id,
  name: `sheet ${id}`,
  templateId: 't1',
  templateVersion: 2,
  values: { 'v-name': 'Élodie', 'v-hp': 12, 'v-inspired': true },
  createdAt,
  updatedAt: createdAt,
  ...over
});

async function setup() {
  const db = nodeDatabase();
  await migrate(db, CAMPAIGN_MIGRATIONS);
  await db.batch([insertSheet(sheet('b', '2026-12-18')), insertSheet(sheet('a', '2026-12-17'))]);
  return db;
}

describe('sheet store', () => {
  it('lists the oldest first, with their values as they were kept', async () => {
    const list = await listSheets(await setup());
    expect(list.map(({ id }) => id)).toEqual(['a', 'b']);
    expect(list[0]).toEqual(sheet('a', '2026-12-17'));
  });

  it('reads one sheet, or none', async () => {
    const db = await setup();
    expect(await findSheet(db, 'b')).toEqual(sheet('b', '2026-12-18'));
    expect(await findSheet(db, 'none')).toBeUndefined();
  });

  it('keeps new values, and says when the sheet is gone', async () => {
    const db = await setup();
    await updateValues(db, 'a', { 'v-name': 'Brann' }, '2026-12-19');
    expect(await findSheet(db, 'a')).toMatchObject({
      values: { 'v-name': 'Brann' },
      updatedAt: '2026-12-19'
    });
    // The other is untouched.
    expect((await findSheet(db, 'b'))?.updatedAt).toBe('2026-12-18');
    await expect(updateValues(db, 'none', {}, '2026-12-19')).rejects.toThrow(/gone/);
  });

  it('renames, and says when the sheet is gone', async () => {
    const db = await setup();
    await renameSheet(db, 'a', 'Brann', '2026-12-19');
    expect(await findSheet(db, 'a')).toMatchObject({ name: 'Brann', updatedAt: '2026-12-19' });
    await expect(renameSheet(db, 'none', 'x', '2026-12-19')).rejects.toThrow(/gone/);
  });

  it('removes a sheet and no other', async () => {
    const db = await setup();
    await db.batch([removeSheet('a')]);
    expect((await listSheets(db)).map(({ id }) => id)).toEqual(['b']);
  });

  it('shows a sheet whose values cannot be read as an empty one', async () => {
    const db = await setup();
    await db.batch([
      { sql: "UPDATE sheets SET data = 'not json' WHERE id = 'a'" },
      { sql: "UPDATE sheets SET data = '[1, 2]' WHERE id = 'b'" }
    ]);
    expect((await listSheets(db)).map(({ values }) => values)).toEqual([{}, {}]);
  });
});

describe('sheet trash', () => {
  const kinds = { [SHEET_KIND]: sheetTrashKind };

  it('takes a sheet out of the campaign and brings it back with its values', async () => {
    const db = await setup();
    const trash = createTrash(async () => db, kinds);
    const kept = (await findSheet(db, 'a'))!;
    const id = await trash.move({ kind: SHEET_KIND, label: kept.name, payload: kept });
    expect(await findSheet(db, 'a')).toBeUndefined();
    await trash.restore(id);
    expect(await findSheet(db, 'a')).toEqual(kept);
  });

  it('moves a sheet to another version with its values, only from the version it is on', async () => {
    const db = await setup();
    await moveSheet(db, 'a', 2, { version: 3, values: { 'v-name': 'Brann' } }, '2026-12-19');
    expect(await findSheet(db, 'a')).toMatchObject({
      templateVersion: 3,
      values: { 'v-name': 'Brann' },
      updatedAt: '2026-12-19'
    });
    await expect(moveSheet(db, 'a', 2, { version: 4, values: {} }, 'x')).rejects.toThrow(
      /no longer on/
    );
    await expect(moveSheet(db, 'none', 2, { version: 3, values: {} }, 'x')).rejects.toThrow(/gone/);
    expect((await findSheet(db, 'a'))?.templateVersion).toBe(3);
    expect((await findSheet(db, 'b'))?.templateVersion).toBe(2);
  });

  it('refuses what is not a sheet', async () => {
    const db = await setup();
    const trash = createTrash(async () => db, kinds);
    for (const payload of [{ id: 'x' }, null, { ...sheet('x', 'now'), templateVersion: 1.5 }]) {
      await expect(trash.move({ kind: SHEET_KIND, label: 'x', payload })).rejects.toThrow();
    }
  });

  it('cleans the values of a payload as it does those of a row', async () => {
    const db = await setup();
    const trash = createTrash(async () => db, kinds);
    const payload = { ...sheet('c', '2026-12-20'), values: { ok: 'yes', no: false, list: [1] } };
    const id = await trash.move({ kind: SHEET_KIND, label: 'c', payload });
    await trash.restore(id);
    expect((await findSheet(db, 'c'))?.values).toEqual({ ok: 'yes' });
  });
});
