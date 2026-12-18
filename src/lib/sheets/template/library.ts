/**
 * What the template library does with the database and the copies of the PDFs, in the order
 * that keeps them agreeing: a copy is made before the row that names it, and goes again if the
 * row cannot be written. The ends are given, so that this is testable without them.
 */
import { PackError, versionFromPack, type TemplatePack } from '../pack/pack';
import { VersionLockedError } from './errors';
import { firstVersion, newTemplate, nextVersion } from './make';
import { parseVersion } from './parse';
import {
  TEMPLATE_LIMITS,
  latestVersion,
  type PageSize,
  type PdfRef,
  type StoredTemplate,
  type Variable,
  type Zone
} from './types';
import type { TemplateStore } from './store';

/** A PDF the player has opened, as the viewer holds it. */
export interface PdfSource {
  readonly name: string;
  readonly hash: string;
  readonly size: number;
  readonly bytes: Uint8Array;
  /** In points. */
  readonly pages: readonly PageSize[];
}

export interface SheetFiles {
  keep(file: string, bytes: Uint8Array): Promise<void>;
  /** The bytes of a copy; rejects with `missing` when it is gone. */
  read(file: string): Promise<Uint8Array>;
  erase(files: readonly string[]): Promise<void>;
}

/** Why a kept PDF cannot be shown: its file is gone, or no longer what it was. */
export class SheetFileError extends Error {
  constructor(readonly reason: 'missing' | 'corrupted') {
    super(`The PDF of the template is ${reason}`);
    this.name = 'SheetFileError';
  }
}

export interface LibraryDeps {
  readonly store: TemplateStore;
  readonly files: SheetFiles;
  fingerprint(bytes: Uint8Array): Promise<string>;
  readonly now?: () => Date;
  readonly newId?: () => string;
}

export const cleanName = (name: string): string => name.trim().slice(0, TEMPLATE_LIMITS.name);

export function createTemplateLibrary(deps: LibraryDeps) {
  const { store, files, fingerprint } = deps;
  const now = () => (deps.now ?? (() => new Date()))().toISOString();
  const newId = deps.newId ?? (() => crypto.randomUUID());

  const refOf = (source: PdfSource, file: string): PdfRef => ({
    file,
    hash: source.hash,
    size: source.size,
    name: source.name,
    pages: source.pages
  });

  /** Keeps the copy, then runs the write; the copy goes again when the write fails. */
  async function keeping<T>(file: string, bytes: Uint8Array, write: () => Promise<T>): Promise<T> {
    await files.keep(file, bytes);
    try {
      return await write();
    } catch (error) {
      await files.erase([file]).catch((cause: unknown) => console.error(cause));
      throw error;
    }
  }

  /** The bytes of a kept PDF, checked against the fingerprint taken when it was kept. */
  async function read(pdf: PdfRef): Promise<Uint8Array> {
    let bytes: Uint8Array;
    try {
      bytes = await files.read(pdf.file);
    } catch (error) {
      if (String(error) === 'missing') throw new SheetFileError('missing');
      throw error;
    }
    if ((await fingerprint(bytes)) !== pdf.hash) throw new SheetFileError('corrupted');
    return bytes;
  }

  /**
   * The version after the latest, on this PDF. `dropped`: zones that no longer fit it.
   * Nothing is kept when the PDF is the very file of the latest version.
   */
  async function addVersion(
    id: string,
    source: PdfSource,
    note = ''
  ): Promise<{ template: StoredTemplate; dropped: number }> {
    const template = await store.find(id);
    if (!template) throw new Error('The template no longer exists');
    const stamp = now();
    const file = newId();
    const { version, dropped } = nextVersion(template, refOf(source, file), stamp, note.trim());
    const write = () => store.addVersion(id, version, stamp);
    if (version.pdf.file === file) await keeping(file, source.bytes, write);
    else await write();
    return {
      template: { ...template, updatedAt: stamp, versions: [...template.versions, version] },
      dropped
    };
  }

  return {
    /** A template of one version, holding nothing on its pages yet. */
    async create(name: string, source: PdfSource): Promise<StoredTemplate> {
      const clean = cleanName(name);
      if (!clean) throw new Error('A template needs a name');
      const stamp = now();
      const file = newId();
      const made = newTemplate(newId(), clean, firstVersion(refOf(source, file), stamp), stamp);
      await keeping(file, source.bytes, () => store.insert(made));
      return made;
    },

    addVersion,

    /**
     * A template made from a pack and the PDF it is for (ADR-053). Rejects with a `PackError` when
     * the PDF is not the pack's (by fingerprint) or the zones do not fit its pages.
     */
    async createFromPack(pack: TemplatePack, source: PdfSource): Promise<StoredTemplate> {
      if (source.hash !== pack.pdf.hash) throw new PackError('hash');
      const clean = cleanName(pack.name);
      if (!clean) throw new Error('A template needs a name');
      const stamp = now();
      const file = newId();
      const version = versionFromPack(pack, refOf(source, file), stamp);
      const made = newTemplate(newId(), clean, version, stamp);
      await keeping(file, source.bytes, () => store.insert(made));
      return made;
    },

    /**
     * Writes the zones and variables of the latest version, which is the only one that can be
     * edited: the earlier ones are what sheets may have been made from. Checked like any
     * template before it is kept; rejects when it is not valid.
     */
    async saveContent(
      id: string,
      number: number,
      content: { readonly zones: readonly Zone[]; readonly variables: readonly Variable[] }
    ): Promise<StoredTemplate> {
      const template = await store.find(id);
      if (!template) throw new Error('The template no longer exists');
      const latest = latestVersion(template);
      if (latest.number !== number) throw new Error('Only the latest version can be edited');
      if (await store.isLocked(id, number)) throw new VersionLockedError();
      const version = parseVersion({ ...latest, ...content });
      const stamp = now();
      if (!(await store.updateVersion(id, version, stamp))) {
        throw new Error('The version no longer exists');
      }
      return {
        ...template,
        updatedAt: stamp,
        versions: [...template.versions.slice(0, -1), version]
      };
    },

    async rename(id: string, name: string): Promise<void> {
      const clean = cleanName(name);
      if (!clean) throw new Error('A template needs a name');
      await store.rename(id, clean, now());
    },

    read,

    /** Marks the version a sheet is made on: it is not edited any more. */
    lockVersion: (id: string, number: number) => store.lockVersion(id, number),

    /**
     * The template with a latest version that can be edited: itself, or, when a sheet was made on
     * it, a new version on the same PDF (the zones and variables are carried over).
     */
    async editable(id: string): Promise<{ template: StoredTemplate; added: boolean }> {
      const template = await store.find(id);
      if (!template) throw new Error('The template no longer exists');
      const latest = latestVersion(template);
      if (!(await store.isLocked(id, latest.number))) return { template, added: false };
      const { pdf } = latest;
      const bytes = await read(pdf);
      const added = await addVersion(
        id,
        { name: pdf.name, hash: pdf.hash, size: pdf.size, bytes, pages: pdf.pages },
        ''
      );
      return { template: added.template, added: true };
    }
  };
}

export type TemplateLibrary = ReturnType<typeof createTemplateLibrary>;
