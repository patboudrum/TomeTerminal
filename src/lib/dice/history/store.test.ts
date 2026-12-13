import { describe, expect, it } from 'vitest';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { KINDS } from '$lib/trash/kinds';
import { createTrash } from '$lib/trash/trash';
import { rollDice } from '../roll';
import { createRollStore, HISTORY_KIND, historyTrashKind, type Roll } from './store';

async function setup() {
  const db = nodeDatabase();
  await migrate(db, LIBRARY_MIGRATIONS);
  const open = async () => db;
  return { db, store: createRollStore(open), trash: createTrash(open, KINDS) };
}

/** The `second`th roll of the day. */
const made = (second: number, input = '2d6+1'): Roll => ({
  id: `roll-${second}`,
  rolledAt: new Date(Date.UTC(2026, 11, 12, 0, 0, second)).toISOString(),
  input,
  result: rollDice(input)
});

const label = (count: number) => `${count} rolls`;

describe('roll history', () => {
  it('gives back a roll with every die', async () => {
    const { store } = await setup();
    const roll = made(1, '4d6!kh3');
    await store.add(roll);
    expect(await store.page(10)).toEqual({ rolls: [roll], total: 1 });
  });

  it('lists the latest first, and counts those not shown', async () => {
    const { store } = await setup();
    for (const second of [2, 1, 3]) await store.add(made(second));
    const { rolls, total } = await store.page(2);
    expect(rolls.map((roll) => roll.id)).toEqual(['roll-3', 'roll-2']);
    expect(total).toBe(3);
  });

  it('records a roll once', async () => {
    const { store } = await setup();
    await store.add(made(1));
    await store.add(made(1));
    expect((await store.page(10)).total).toBe(1);
  });

  it('leaves out what it cannot read, without deleting it', async () => {
    const { db, store } = await setup();
    await store.add(made(1));
    await db.batch([
      { sql: "INSERT INTO rolls VALUES ('bad', '2030', 'd6', 'not json', NULL)" },
      { sql: "INSERT INTO rolls VALUES ('other', '2031', 'd6', '{\"total\":1}', NULL)" },
      {
        sql: `INSERT INTO rolls VALUES ('odd', '2032', 'd6', '{"total":1,"notation":"d6","terms":[{}]}', NULL)`
      }
    ]);
    const { rolls, total } = await store.page(10);
    expect(rolls.map((roll) => roll.id)).toEqual(['roll-1']);
    expect(total).toBe(4);
  });

  const context = { campaignId: 'c', campaign: 'Terres', sceneId: 's', scene: 'Le quai' };

  it('keeps the campaign and scene of a roll, also through the trash', async () => {
    const { store, trash } = await setup();
    await store.add({ ...made(1), context });
    await store.add(made(2));
    const before = await store.page(10);
    expect(before.rolls.map((roll) => roll.context)).toEqual([undefined, context]);
    await trash.restore(await trash.move((await store.clearing(label))!));
    expect(await store.page(10)).toEqual(before);
  });

  it('shows a roll whose context cannot be read', async () => {
    const { db, store } = await setup();
    await store.add(made(1));
    for (const bad of ['not json', '{"campaign":1}', 'null']) {
      await db.batch([{ sql: 'UPDATE rolls SET context = ?', params: [bad] }]);
      const { rolls } = await store.page(10);
      expect(rolls).toHaveLength(1);
      expect(rolls[0]?.context).toBeUndefined();
    }
  });

  it('brings back a history cleared before rolls had a context', async () => {
    const { store, trash } = await setup();
    const { id, rolledAt, input, result } = made(1);
    const row = { id, rolled_at: rolledAt, input, result: JSON.stringify(result) };
    const entry = await trash.move({ kind: HISTORY_KIND, label: 'old', payload: { rows: [row] } });
    await trash.restore(entry);
    expect((await store.page(10)).total).toBe(1);
  });
});

describe('clearing the history', () => {
  it('goes to the trash with every roll, and comes back unchanged', async () => {
    const { store, trash } = await setup();
    await store.add(made(1, 'd20adv'));
    await store.add(made(2, '6d10>=8'));
    const before = await store.page(10);

    const deletion = (await store.clearing(label))!;
    expect(deletion).toMatchObject({ kind: HISTORY_KIND, label: '2 rolls' });
    const id = await trash.move(deletion);
    expect(await store.page(10)).toEqual({ rolls: [], total: 0 });

    await trash.restore(id);
    expect(await store.page(10)).toEqual(before);
  });

  it('spares the rolls made since it was asked', async () => {
    const { store, trash } = await setup();
    await store.add(made(1));
    const deletion = (await store.clearing(label))!;
    await store.add(made(2));
    await trash.move(deletion);
    expect((await store.page(10)).rolls.map((roll) => roll.id)).toEqual(['roll-2']);
  });

  it('does nothing when there is nothing to clear', async () => {
    const { store } = await setup();
    expect(await store.clearing(label)).toBeUndefined();
  });

  it.each([null, {}, { rows: 'x' }, { rows: [{ id: 'a' }] }, { rows: [null] }])(
    'refuses the payload %j',
    (payload) => {
      expect(() => historyTrashKind.restore(payload)).toThrow('payload');
      expect(() => historyTrashKind.remove(payload)).toThrow('payload');
    }
  );
});

describe('library migration', () => {
  it('adds the history to an existing library, after a backup, keeping the trash', async () => {
    const db = nodeDatabase();
    await migrate(db, LIBRARY_MIGRATIONS.slice(0, 1));
    await db.batch([{ sql: "INSERT INTO trash VALUES ('a', 'sample', 'x', 'null', '2030')" }]);

    await migrate(db, LIBRARY_MIGRATIONS);
    expect(db.backups).toEqual([1]);
    expect(await db.query('SELECT id FROM trash')).toEqual([{ id: 'a' }]);
    expect(await db.query('SELECT count(*) AS n FROM rolls')).toEqual([{ n: 0 }]);
  });
});
