import { describe, expect, it } from 'vitest';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { KINDS } from '$lib/trash/kinds';
import { createTrash } from '$lib/trash/trash';
import { builtinPack } from '../builtin';
import { consult, drawFocus, generate, inspire } from '../entry';
import type { OracleEntry } from '../types';
import { createOracleStore, ORACLE_HISTORY_KIND, oracleHistoryTrashKind } from './store';

async function setup() {
  const db = nodeDatabase();
  await migrate(db, LIBRARY_MIGRATIONS);
  const open = async () => db;
  return { db, store: createOracleStore(open), trash: createTrash(open, KINDS) };
}

/** The `second`th consultation of the day. */
const made = (second: number, entry: OracleEntry = consult('?', 'even', 'en')): OracleEntry => ({
  ...entry,
  id: `entry-${second}`,
  askedAt: new Date(Date.UTC(2026, 11, 12, 0, 0, second)).toISOString()
});

const label = (count: number) => `${count} entries`;

const scene = { id: 's', kind: 'thread', name: 'Marta', active: true, createdAt: '' } as const;

describe('oracle history', () => {
  it('gives back an answer, an event and a pair of words', async () => {
    const { store } = await setup();
    const entries = [
      made(
        3,
        consult('a', 'likely', 'en', () => 2)
      ),
      made(
        2,
        consult('b', 'likely', 'en', () => 22)
      ),
      made(1, inspire('', 'traitSubject', 'fr-CA')),
      made(0, drawFocus('', 'thread', [scene])!),
      made(-1, generate('', builtinPack('en'), builtinPack('en').generators[0]!))
    ];
    for (const entry of entries) await store.add(entry);
    expect(await store.page(10)).toEqual({ entries, total: 5 });
  });

  it('lists the latest first, counts those not shown, and records an entry once', async () => {
    const { store } = await setup();
    for (const second of [2, 1, 3, 3]) await store.add(made(second));
    const { entries, total } = await store.page(2);
    expect(entries.map((entry) => entry.id)).toEqual(['entry-3', 'entry-2']);
    expect(total).toBe(3);
  });

  it('leaves out what it cannot read, without deleting it', async () => {
    const { db, store } = await setup();
    const good = consult('', 'even', 'en', () => 40);
    const words = inspire('', 'actionTheme', 'en');
    const drawn = drawFocus('', 'thread', [scene])!;
    const made = generate('', builtinPack('en'), builtinPack('en').generators[3]!);
    const damaged = [
      'not JSON',
      'null',
      JSON.stringify({ question: '' }),
      JSON.stringify({ ...good, question: 4 }),
      JSON.stringify({ ...good, answer: { ...good.answer, likelihood: 'sure' } }),
      JSON.stringify({ ...good, answer: { ...good.answer, answer: 'maybe' } }),
      JSON.stringify({ ...words, meaning: { ...words.meaning, oracle: 'other' } }),
      JSON.stringify({ ...words, meaning: { ...words.meaning, draws: [{ roll: 1 }] } }),
      JSON.stringify({ ...good, answer: { ...good.answer, tension: { level: 2 } } }),
      JSON.stringify({ ...drawn, focus: { ...drawn.focus, kind: 'faction' } }),
      JSON.stringify({ ...drawn, focus: { ...drawn.focus, name: 3 } }),
      JSON.stringify({ ...made, generated: { ...made.generated, parts: [] } }),
      JSON.stringify({ ...made, generated: { ...made.generated, parts: [{ name: 'a' }] } })
    ];
    await db.batch(
      damaged.map((entry, index) => ({
        sql: 'INSERT INTO oracle_entries (id, asked_at, entry) VALUES (?, ?, ?)',
        params: [`damaged-${index}`, '2026-12-12', entry]
      }))
    );
    expect(await store.page(20)).toEqual({ entries: [], total: damaged.length });
  });

  it('clears everything to the trash, and takes it back', async () => {
    const { store, trash } = await setup();
    expect(await store.clearing(label)).toBeUndefined();
    for (const second of [1, 2]) await store.add(made(second));
    const before = await store.page(10);

    const deletion = (await store.clearing(label))!;
    expect(deletion).toMatchObject({ kind: ORACLE_HISTORY_KIND, label: '2 entries' });
    const id = await trash.move(deletion);
    expect((await store.page(10)).total).toBe(0);

    await trash.restore(id);
    expect(await store.page(10)).toEqual(before);
  });

  it('refuses a payload it did not make', () => {
    for (const payload of [null, {}, { rows: [{ id: 'a' }] }]) {
      expect(() => oracleHistoryTrashKind.restore(payload)).toThrow(/payload/);
    }
  });
});
