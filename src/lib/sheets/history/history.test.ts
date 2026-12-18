import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MIGRATIONS } from '$lib/storage/campaign-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { createTrash } from '$lib/trash/trash';
import { createSheetLibrary } from '../play/library';
import { findSheet, insertSheet, SHEET_KIND, sheetTrashKind, removeSheet } from '../play/store';
import type { CharacterSheet } from '../play/types';
import { cleanLabel, createHistoryLibrary, keepCopy } from './library';
import {
  countManual,
  findSnapshot,
  insertSnapshot,
  listSnapshots,
  pruneAutomatic,
  snapshotsFromPayload
} from './store';
import { SNAPSHOT_LIMITS, type SheetSnapshot } from './types';

const sheet: CharacterSheet = {
  id: 's1',
  name: 'Élodie',
  templateId: 't1',
  templateVersion: 2,
  values: { 'v-name': 'Élodie', 'v-hp': 12 },
  createdAt: '2026-12-18T00:00:00.000Z',
  updatedAt: '2026-12-18T00:00:00.000Z'
};

async function setup() {
  const db = nodeDatabase();
  await migrate(db, CAMPAIGN_MIGRATIONS);
  await db.batch([insertSheet(sheet)]);
  let count = 0;
  let minute = 0;
  const history = createHistoryLibrary({
    database: async () => db,
    now: () => new Date(Date.UTC(2026, 11, 19, 9, minute++)),
    newId: () => `h${++count}`
  });
  return { db, history };
}

const snapshot = (id: string, over: Partial<SheetSnapshot> = {}): SheetSnapshot => ({
  id,
  sheetId: 's1',
  templateVersion: 2,
  values: { 'v-hp': 3 },
  label: id,
  origin: 'manual',
  takenAt: `2026-12-19T09:${id.padStart(2, '0')}:00.000Z`,
  ...over
});

describe('history library', () => {
  it('takes a named copy of the values as they are now, newest first', async () => {
    const { history, db } = await setup();
    const first = await history.take('c1', 's1', '  Avant le donjon ');
    expect(first).toEqual({
      id: 'h1',
      sheetId: 's1',
      templateVersion: 2,
      values: sheet.values,
      label: 'Avant le donjon',
      origin: 'manual',
      takenAt: '2026-12-19T09:00:00.000Z'
    });
    await db.batch([
      { sql: 'UPDATE sheets SET data = ? WHERE id = ?', params: ['{"v-hp":1}', 's1'] }
    ]);
    const second = await history.take('c1', 's1', '');
    expect(second.values).toEqual({ 'v-hp': 1 });
    expect((await history.list('c1', 's1')).map(({ id }) => id)).toEqual(['h2', 'h1']);
    expect(await history.find('c1', 'h1')).toEqual(first);
    expect(await history.find('c1', 'none')).toBeUndefined();
    expect(await history.list('c1', 'other')).toEqual([]);
  });

  it('refuses a copy of a sheet that is gone, and one beyond the limit', async () => {
    const { history, db } = await setup();
    await expect(history.take('c1', 'none', 'x')).rejects.toThrow(/gone/);
    await db.batch(
      Array.from({ length: SNAPSHOT_LIMITS.manual }, (_, index) =>
        insertSnapshot(snapshot(String(index + 1), { id: `m${index}` }))
      )
    );
    await expect(history.take('c1', 's1', 'one more')).rejects.toThrow(/full/);
    expect(await countManual(db, 's1')).toBe(SNAPSHOT_LIMITS.manual);
  });

  it('does not count the copies the application took against the player', async () => {
    const { history, db } = await setup();
    await db.batch(
      Array.from({ length: SNAPSHOT_LIMITS.manual }, (_, index) =>
        insertSnapshot(snapshot('1', { id: `a${index}`, origin: 'upgrade' }))
      )
    );
    await expect(history.take('c1', 's1', 'mine')).resolves.toMatchObject({ origin: 'manual' });
  });

  it('removes one copy and no other', async () => {
    const { history } = await setup();
    await history.take('c1', 's1', 'a');
    await history.take('c1', 's1', 'b');
    await history.remove('c1', 'h1');
    expect((await history.list('c1', 's1')).map(({ id }) => id)).toEqual(['h2']);
  });

  it('puts values back after keeping a copy of what the sheet held', async () => {
    const { history, db } = await setup();
    await history.restore('c1', 's1', 2, { 'v-hp': 99 });
    const [copy] = await history.list('c1', 's1');
    expect(copy).toMatchObject({
      origin: 'restore',
      label: '',
      values: sheet.values,
      templateVersion: 2
    });
    expect(await findSheet(db, 's1')).toMatchObject({
      values: { 'v-hp': 99 },
      updatedAt: '2026-12-19T09:00:00.000Z'
    });
  });

  it('puts nothing back on a sheet that is gone or has left the version', async () => {
    const { history, db } = await setup();
    await expect(history.restore('c1', 'none', 2, {})).rejects.toThrow(/gone/);
    await expect(history.restore('c1', 's1', 1, {})).rejects.toThrow(/no longer on/);
    expect(await listSnapshots(db, 's1')).toEqual([]);
    expect((await findSheet(db, 's1'))?.values).toEqual(sheet.values);
  });

  it('cuts a label at the limit, and works with the clock and random ids', async () => {
    expect(cleanLabel(` ${'x'.repeat(SNAPSHOT_LIMITS.label + 5)} `)).toHaveLength(
      SNAPSHOT_LIMITS.label
    );
    const db = nodeDatabase();
    await migrate(db, CAMPAIGN_MIGRATIONS);
    await db.batch([insertSheet(sheet)]);
    const made = await createHistoryLibrary({ database: async () => db }).take('c1', 's1', 'a');
    expect(made.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Date.parse(made.takenAt)).not.toBeNaN();
  });
});

describe('history store', () => {
  it('keeps the newest automatic copies, and every copy of the player', async () => {
    const { db } = await setup();
    const total = SNAPSHOT_LIMITS.automatic + 5;
    await db.batch([
      insertSnapshot(snapshot('1', { id: 'mine' })),
      insertSnapshot(snapshot('1', { id: 'other', sheetId: 's2', origin: 'restore' })),
      ...Array.from({ length: total }, (_, index) =>
        insertSnapshot(
          snapshot(String(index + 1), {
            id: `a${index}`,
            origin: index % 2 ? 'upgrade' : 'restore'
          })
        )
      ),
      pruneAutomatic('s1')
    ]);
    const kept = (await listSnapshots(db, 's1')).map(({ id }) => id);
    expect(kept).toHaveLength(SNAPSHOT_LIMITS.automatic + 1);
    expect(kept).toContain('mine');
    expect(kept).toContain('a24');
    expect(kept).not.toContain('a0');
    expect(await findSnapshot(db, 'other')).toBeDefined();
  });

  it('reads an unknown origin as the player’s and unreadable values as none', async () => {
    const { db } = await setup();
    await db.batch([
      {
        sql: `INSERT INTO sheet_snapshots (id, sheet_id, template_version, data, label, origin, taken_at)
          VALUES ('odd', 's1', 2, 'not json', 'x', 'alien', '2026-12-19')`,
        params: []
      }
    ]);
    expect(await findSnapshot(db, 'odd')).toMatchObject({ origin: 'manual', values: {} });
  });

  it('keeps only well-formed copies from a payload', () => {
    const good = snapshot('1');
    expect(
      snapshotsFromPayload([
        good,
        { ...good, id: 2 },
        { ...good, templateVersion: 1.5 },
        { ...good, origin: 'weird', values: { a: 'b', c: false } },
        null,
        'x'
      ])
    ).toEqual([good, { ...good, origin: 'manual', values: { a: 'b' } }]);
    expect(snapshotsFromPayload('nothing')).toEqual([]);
    expect(snapshotsFromPayload(undefined)).toEqual([]);
  });
});

describe('keepCopy', () => {
  it('is a copy and room for it', () => {
    expect(keepCopy(sheet, 'upgrade', 'k', 'now')).toHaveLength(2);
  });
});

describe('a sheet in the trash', () => {
  it('takes its history away and brings it back', async () => {
    const { db } = await setup();
    await db.batch([insertSnapshot(snapshot('1', { id: 'a' })), insertSnapshot(snapshot('2'))]);
    const history = await listSnapshots(db, 's1');
    const trash = createTrash(async () => db, { [SHEET_KIND]: sheetTrashKind });
    const entry = await trash.move({
      kind: SHEET_KIND,
      label: 'Élodie',
      payload: { ...sheet, history }
    });
    expect(await findSheet(db, 's1')).toBeUndefined();
    expect(await listSnapshots(db, 's1')).toEqual([]);
    await trash.restore(entry);
    expect(await findSheet(db, 's1')).toBeDefined();
    expect(await listSnapshots(db, 's1')).toEqual(history);
  });

  it('is still a sheet without any history in its payload', async () => {
    const { db } = await setup();
    const trash = createTrash(async () => db, { [SHEET_KIND]: sheetTrashKind });
    await db.batch([removeSheet('s1')]);
    const entry = await trash.move({ kind: SHEET_KIND, label: 'x', payload: sheet });
    await trash.restore(entry);
    expect(await findSheet(db, 's1')).toBeDefined();
    expect(await listSnapshots(db, 's1')).toEqual([]);
  });
});

describe('the sheet library keeping a copy while it moves a sheet', () => {
  it('writes the copy and the move in one step, or neither', async () => {
    const db = nodeDatabase();
    await migrate(db, CAMPAIGN_MIGRATIONS);
    const library = createSheetLibrary({
      database: async () => db,
      lock: async () => undefined,
      newId: () => 'new'
    });
    const made = await library.create('c1', 'Élodie', { templateId: 't1', version: 1 });
    await library.saveValues('c1', made.id, { 'v-hp': 4 });
    await library.move('c1', made.id, 1, { version: 2, values: {} }, 'upgrade');
    const [copy] = await listSnapshots(db, 'new');
    expect(copy).toMatchObject({ origin: 'upgrade', templateVersion: 1, values: { 'v-hp': 4 } });
    // A refused move leaves no copy behind.
    await expect(
      library.move('c1', made.id, 1, { version: 3, values: {} }, 'upgrade')
    ).rejects.toThrow(/no longer on/);
    expect(await listSnapshots(db, 'new')).toHaveLength(1);
    // Undoing does not keep one.
    await library.move('c1', made.id, 2, { version: 1, values: { 'v-hp': 4 } });
    expect(await listSnapshots(db, 'new')).toHaveLength(1);
  });
});
