import { describe, expect, it, vi } from 'vitest';
import { LIBRARY_MIGRATIONS } from '$lib/storage/library-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { createTrash } from '$lib/trash/trash';
import { pdfRef, version } from '../testing/template';
import { newTemplate, nextVersion } from './make';
import { createTemplateStore, TEMPLATE_KIND, templateTrashKind } from './store';

const NOW = '2026-12-19T08:00:00.000Z';
const LATER = '2026-12-20T08:00:00.000Z';

async function setup(erase: (files: readonly string[]) => Promise<void> = async () => undefined) {
  const db = nodeDatabase();
  await migrate(db, LIBRARY_MIGRATIONS);
  const open = async () => db;
  const kinds = { [TEMPLATE_KIND]: templateTrashKind(erase) };
  return { db, store: createTemplateStore(open), trash: createTrash(open, kinds) };
}

const template = (id = 't1', name = 'Feuille') => newTemplate(id, name, version(), NOW);

describe('template store', () => {
  it('keeps a template with its versions and reads it back as it was', async () => {
    const { store } = await setup();
    const made = template();
    const { version: next } = nextVersion(
      made,
      pdfRef({ hash: 'b'.repeat(64), file: 'file-2' }),
      LATER
    );
    await store.insert(made);
    await store.addVersion(made.id, next, LATER);
    const expected = { ...made, updatedAt: LATER, versions: [...made.versions, next] };
    expect(await store.find(made.id)).toEqual(expected);
    expect(await store.list()).toEqual([expected]);
  });

  it('keeps nothing of a template whose version cannot be written', async () => {
    const { store } = await setup();
    const made = template();
    const clash = { ...made, versions: [made.versions[0]!, made.versions[0]!] };
    await expect(store.insert(clash)).rejects.toThrow();
    expect(await store.list()).toEqual([]);
  });

  it('refuses a version number that is taken, and changes nothing', async () => {
    const { store } = await setup();
    const made = template();
    await store.insert(made);
    await expect(store.addVersion(made.id, made.versions[0]!, LATER)).rejects.toThrow();
    expect((await store.find(made.id))?.updatedAt).toBe(NOW);
  });

  it('replaces what a version holds, and says when there is no such version', async () => {
    const { store } = await setup();
    const made = template();
    await store.insert(made);
    const edited = { ...made.versions[0]!, zones: [], variables: [] };
    expect(await store.updateVersion('t1', edited, LATER)).toBe(true);
    expect(await store.find('t1')).toEqual({ ...made, updatedAt: LATER, versions: [edited] });
    expect(await store.updateVersion('t1', { ...edited, number: 2 }, LATER)).toBe(false);
    expect(await store.updateVersion('other', edited, LATER)).toBe(false);
  });

  it('renames a template', async () => {
    const { store } = await setup();
    await store.insert(template());
    await store.rename('t1', 'Nouveau nom', LATER);
    expect(await store.find('t1')).toMatchObject({ name: 'Nouveau nom', updatedAt: LATER });
  });

  it('removes a template and its versions, and no other', async () => {
    const { store, db } = await setup();
    await store.insert(template('t1'));
    await store.insert(template('t2', 'Autre'));
    await store.remove('t1');
    expect((await store.list()).map((stored) => stored.id)).toEqual(['t2']);
    expect(await db.query('SELECT template_id FROM sheet_template_versions')).toEqual([
      { template_id: 't2' }
    ]);
  });

  it('marks the versions a sheet was made on, once each', async () => {
    const { store, db } = await setup();
    expect(await store.isLocked('t1', 1)).toBe(false);
    await store.lockVersion('t1', 1);
    await store.lockVersion('t1', 1);
    expect(await store.isLocked('t1', 1)).toBe(true);
    expect(await store.isLocked('t1', 2)).toBe(false);
    expect(await store.isLocked('t2', 1)).toBe(false);
    expect(await db.query('SELECT * FROM sheet_version_locks')).toHaveLength(1);
  });

  it('finds nothing for an unknown template', async () => {
    const { store } = await setup();
    expect(await store.find('none')).toBeUndefined();
  });

  it('does not show a template that has lost its versions', async () => {
    const { store, db } = await setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await store.insert(template('empty'));
    await db.batch([{ sql: 'DELETE FROM sheet_template_versions' }]);
    expect(await store.list()).toEqual([]);
  });

  it('does not show a template it cannot read, but keeps it', async () => {
    const { store, db } = await setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await store.insert(template('good'));
    await store.insert(template('bad'));
    await db.batch([
      {
        sql: "UPDATE sheet_template_versions SET definition = '{\"format\":99}' WHERE template_id = 'bad'"
      }
    ]);
    expect((await store.list()).map((stored) => stored.id)).toEqual(['good']);
    expect(await db.query("SELECT id FROM sheet_templates WHERE id = 'bad'")).toHaveLength(1);
  });
});

describe('template trash', () => {
  it('takes a template out of the library and brings it back whole', async () => {
    const { store, trash } = await setup();
    const made = template();
    await store.insert(made);
    const id = await trash.move({ kind: TEMPLATE_KIND, label: made.name, payload: made });
    expect(await store.list()).toEqual([]);
    await trash.restore(id);
    expect(await store.list()).toEqual([made]);
  });

  it('erases the PDFs once, only when the deletion is made permanent', async () => {
    const erase = vi.fn(async () => undefined);
    const { store, trash } = await setup(erase);
    const made = template();
    const { version: next } = nextVersion(made, pdfRef(), LATER);
    const two = { ...made, versions: [...made.versions, next] };
    await store.insert(two);
    const id = await trash.move({ kind: TEMPLATE_KIND, label: two.name, payload: two });
    expect(erase).not.toHaveBeenCalled();
    await trash.purge(id);
    // Two versions on the same PDF: one copy.
    expect(erase).toHaveBeenCalledExactlyOnceWith(['file-1']);
    expect(await trash.list()).toEqual([]);
  });

  it('keeps the marks through the trash, and drops them with the template for good', async () => {
    const { store, trash } = await setup();
    const made = template();
    await store.insert(made);
    await store.lockVersion('t1', 1);
    await store.lockVersion('other', 1);
    const id = await trash.move({ kind: TEMPLATE_KIND, label: made.name, payload: made });
    await trash.restore(id);
    expect(await store.isLocked('t1', 1)).toBe(true);
    const again = await trash.move({ kind: TEMPLATE_KIND, label: made.name, payload: made });
    expect(await store.isLocked('t1', 1)).toBe(true);
    await trash.purge(again);
    expect(await store.isLocked('t1', 1)).toBe(false);
    expect(await store.isLocked('other', 1)).toBe(true);
  });

  it('keeps the entry when the files cannot be erased', async () => {
    const { store, trash } = await setup(async () => {
      throw new Error('busy');
    });
    const made = template();
    await store.insert(made);
    const id = await trash.move({ kind: TEMPLATE_KIND, label: made.name, payload: made });
    await expect(trash.purge(id)).rejects.toThrow('busy');
    expect(await trash.list()).toHaveLength(1);
  });

  it('names the template as the scope its history ends with', () => {
    expect(templateTrashKind(async () => undefined).scopeOf?.(template('t9'))).toBe('t9');
  });

  it('refuses a payload that is not a template', async () => {
    const { trash } = await setup();
    await expect(
      trash.move({ kind: TEMPLATE_KIND, label: 'x', payload: { id: 't' } })
    ).rejects.toThrow();
  });
});
