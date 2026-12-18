/** The sheet templates kept in the library database. */
import type { Database, Row, Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import { filesOf } from './make';
import { parseTemplate } from './parse';
import type { StoredTemplate, TemplateVersion } from './types';

export const TEMPLATE_KIND = 'sheetTemplate';

const insertVersion = (templateId: string, version: TemplateVersion): Statement => ({
  sql: `INSERT INTO sheet_template_versions (template_id, number, definition, created_at)
    VALUES (?, ?, ?, ?)`,
  params: [templateId, version.number, JSON.stringify(version), version.createdAt]
});

const insert = (template: StoredTemplate): Statement[] => [
  {
    sql: 'INSERT INTO sheet_templates (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
    params: [template.id, template.name, template.createdAt, template.updatedAt]
  },
  ...template.versions.map((version) => insertVersion(template.id, version))
];

/** The versions first: each row of them refers to the template. */
const remove = (id: string): Statement[] => [
  { sql: 'DELETE FROM sheet_template_versions WHERE template_id = ?', params: [id] },
  { sql: 'DELETE FROM sheet_templates WHERE id = ?', params: [id] }
];

/** Validates what comes from the trash; throws on anything else. */
const checkStored = (data: unknown): StoredTemplate => parseTemplate(data);

/**
 * An unreadable template (damaged, or written by another version of the application) is not
 * shown, but kept.
 */
function assemble(rows: readonly Row[], versions: readonly Row[]): StoredTemplate[] {
  const byTemplate = Map.groupBy(versions, (row) => String(row.template_id));
  return rows.flatMap((row) => {
    try {
      const own = (byTemplate.get(String(row.id)) ?? [])
        .map((version) => ({ number: Number(version.number), data: String(version.definition) }))
        .sort((a, b) => a.number - b.number)
        .map((version) => JSON.parse(version.data) as unknown);
      return [
        parseTemplate({
          id: row.id,
          name: row.name,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          versions: own
        })
      ];
    } catch (error) {
      console.error(error);
      return [];
    }
  });
}

/**
 * In the library database. The PDFs live outside it: they stay where they are until the deletion
 * is made permanent, then `erase` removes them.
 */
export function templateTrashKind(erase: (files: readonly string[]) => Promise<void>): TrashKind {
  return {
    remove: (payload) => remove(checkStored(payload).id),
    restore: (payload) => insert(checkStored(payload)),
    async purge(payload) {
      const template = checkStored(payload);
      await erase(filesOf(template));
      // No sheet can be made on it any more.
      return [
        { sql: 'DELETE FROM sheet_version_locks WHERE template_id = ?', params: [template.id] }
      ];
    },
    // Once the files are erased, nothing may bring the template back.
    scopeOf: (payload) => checkStored(payload).id
  };
}

export function createTemplateStore(open: () => Promise<Database>) {
  const run = async (statements: readonly Statement[]) => (await open()).batch(statements);
  return {
    async list(): Promise<StoredTemplate[]> {
      const db = await open();
      const [rows, versions] = await Promise.all([
        db.query('SELECT * FROM sheet_templates'),
        db.query('SELECT * FROM sheet_template_versions')
      ]);
      return assemble(rows, versions);
    },

    async find(id: string): Promise<StoredTemplate | undefined> {
      const db = await open();
      const [rows, versions] = await Promise.all([
        db.query('SELECT * FROM sheet_templates WHERE id = ?', [id]),
        db.query('SELECT * FROM sheet_template_versions WHERE template_id = ?', [id])
      ]);
      return assemble(rows, versions)[0];
    },

    /** The template and its versions, or nothing. */
    insert: (template: StoredTemplate) => run(insert(template)),

    /** The version that follows the latest; a number already taken is refused. */
    addVersion: (id: string, version: TemplateVersion, updatedAt: string) =>
      run([
        insertVersion(id, version),
        { sql: 'UPDATE sheet_templates SET updated_at = ? WHERE id = ?', params: [updatedAt, id] }
      ]),

    /** Replaces what a version holds (its zones and variables); false when there is no such version. */
    async updateVersion(id: string, version: TemplateVersion, updatedAt: string): Promise<boolean> {
      const db = await open();
      const rows = await db.query(
        'SELECT 1 FROM sheet_template_versions WHERE template_id = ? AND number = ?',
        [id, version.number]
      );
      if (rows.length === 0) return false;
      await db.batch([
        {
          sql: 'UPDATE sheet_template_versions SET definition = ? WHERE template_id = ? AND number = ?',
          params: [JSON.stringify(version), id, version.number]
        },
        { sql: 'UPDATE sheet_templates SET updated_at = ? WHERE id = ?', params: [updatedAt, id] }
      ]);
      return true;
    },

    /** Marks a version as the one a sheet was made on; marking it twice changes nothing. */
    lockVersion: (id: string, number: number) =>
      run([
        {
          sql: 'INSERT OR IGNORE INTO sheet_version_locks (template_id, number) VALUES (?, ?)',
          params: [id, number]
        }
      ]),

    async isLocked(id: string, number: number): Promise<boolean> {
      const rows = await (
        await open()
      ).query('SELECT 1 FROM sheet_version_locks WHERE template_id = ? AND number = ?', [
        id,
        number
      ]);
      return rows.length > 0;
    },

    rename: (id: string, name: string, updatedAt: string) =>
      run([
        {
          sql: 'UPDATE sheet_templates SET name = ?, updated_at = ? WHERE id = ?',
          params: [name, updatedAt, id]
        }
      ]),

    remove: (id: string) => run(remove(id))
  };
}

export type TemplateStore = ReturnType<typeof createTemplateStore>;
