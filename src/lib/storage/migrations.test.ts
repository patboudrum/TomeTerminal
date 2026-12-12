import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MIGRATIONS } from './campaign-schema';
import { migrate, SchemaTooNewError, type Migration } from './migrations';
import { nodeDatabase } from './testing/node-database';

const two: Migration[] = [
  { version: 1, statements: ['CREATE TABLE a (x)'] },
  { version: 2, statements: ['CREATE TABLE b (y)'] }
];

const tables = async (db: ReturnType<typeof nodeDatabase>) =>
  (await db.query("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")).map(
    (row) => row.name
  );

const version = async (db: ReturnType<typeof nodeDatabase>) =>
  (await db.query('PRAGMA user_version'))[0]?.user_version;

describe('migrate', () => {
  it('creates a new database without a backup', async () => {
    const db = nodeDatabase();
    expect(await migrate(db, two)).toBe(2);
    expect(await tables(db)).toEqual(['a', 'b']);
    expect(await version(db)).toBe(2);
    expect(db.backups).toEqual([]);
  });

  it('applies only what is missing, after a backup', async () => {
    const db = nodeDatabase();
    await migrate(db, two.slice(0, 1));
    await migrate(db, two);
    expect(await tables(db)).toEqual(['a', 'b']);
    expect(db.backups).toEqual([1]);
  });

  it('does nothing on an up-to-date database', async () => {
    const db = nodeDatabase();
    await migrate(db, two);
    await migrate(db, two);
    expect(db.backups).toEqual([]);
  });

  it('keeps the previous version when a migration fails', async () => {
    const db = nodeDatabase();
    const broken = [two[0]!, { version: 2, statements: ['CREATE TABLE b (y)', 'NOT SQL'] }];
    await expect(migrate(db, broken)).rejects.toThrow();
    expect(await tables(db)).toEqual(['a']);
    expect(await version(db)).toBe(1);
  });

  it('refuses a database from a newer application', async () => {
    const db = nodeDatabase();
    await migrate(db, two);
    await expect(migrate(db, two.slice(0, 1))).rejects.toThrow(SchemaTooNewError);
  });
});

describe('campaign schema', () => {
  it('has consecutive versions starting at 1', () => {
    expect(CAMPAIGN_MIGRATIONS.map((m) => m.version)).toEqual(
      CAMPAIGN_MIGRATIONS.map((_, index) => index + 1)
    );
  });

  it('applies to an empty database', async () => {
    const db = nodeDatabase();
    await migrate(db, CAMPAIGN_MIGRATIONS);
    expect(await tables(db)).toContain('meta');
  });
});
