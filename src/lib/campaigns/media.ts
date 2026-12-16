/** Pictures and maps of a campaign: their rows, their trash and how they are listed (ADR-035). */
import type { Database, Row, Statement } from '$lib/storage/database';
import type { TrashKind } from '$lib/trash/trash';
import { MEDIA_KINDS, MEDIA_LIMITS, type CampaignMedia, type MediaKind } from './types';

/** A file as copied into the media folder of the campaign. */
export interface ImportedFile {
  readonly file: string;
  /** Name of the file the player picked, without its extension. */
  readonly name: string;
}

export interface Imported {
  readonly added: readonly ImportedFile[];
  readonly refused: readonly {
    readonly name: string;
    readonly reason: 'tooLarge' | 'notImage' | 'unreadable';
  }[];
}

const isKind = (value: unknown): value is MediaKind =>
  (MEDIA_KINDS as readonly unknown[]).includes(value);

/** The identifier of a media is the name of its file, without the extension. */
export function mediaFromFile(
  { file, name }: ImportedFile,
  kind: MediaKind,
  createdAt = new Date().toISOString()
): CampaignMedia {
  const id = file.slice(0, file.lastIndexOf('.'));
  // A file name may be very long, or nothing but spaces.
  const title = name.trim().slice(0, MEDIA_LIMITS.name) || id;
  return { id, kind, name: title, description: '', file, createdAt };
}

export function insertMedia(media: CampaignMedia): Statement {
  const { id, kind, name, description, file, createdAt } = media;
  return {
    sql: `INSERT INTO media (id, kind, name, description, file, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`,
    params: [id, kind, name, description, file, createdAt]
  };
}

export const removeMedia = (id: string): Statement => ({
  sql: 'DELETE FROM media WHERE id = ?',
  params: [id]
});

/** A row of a kind unknown here (written by another version) is left out, not lost. */
export const toMedia = (row: Row): CampaignMedia | undefined =>
  isKind(row.kind)
    ? {
        id: String(row.id),
        kind: row.kind,
        name: String(row.name),
        description: String(row.description),
        file: String(row.file),
        createdAt: String(row.created_at)
      }
    : undefined;

export async function mediaOf(db: Database): Promise<CampaignMedia[]> {
  const rows = await db.query('SELECT * FROM media ORDER BY created_at, rowid');
  return rows.map(toMedia).filter((media) => media !== undefined);
}

function fromPayload(payload: unknown): CampaignMedia {
  const media = payload as Partial<Record<keyof CampaignMedia, unknown>> | null;
  const strings = ['id', 'name', 'description', 'file', 'createdAt'] as const;
  if (!strings.every((key) => typeof media?.[key] === 'string') || !isKind(media?.kind)) {
    throw new Error('Invalid media payload');
  }
  return media as CampaignMedia;
}

/**
 * In the database of the campaign; the kind of the entry is that of the media. The file stays
 * where it is until the deletion is made permanent.
 */
export function mediaTrashKind(erase: (file: string) => Promise<void>): TrashKind {
  return {
    remove: (payload) => [removeMedia(fromPayload(payload).id)],
    restore: (payload) => [insertMedia(fromPayload(payload))],
    async purge(payload) {
      await erase(fromPayload(payload).file);
      return [];
    },
    // Once the file is erased, nothing may bring its row back.
    scopeOf: (payload) => fromPayload(payload).id
  };
}

/** By name, numbers read as numbers: "Level 2" before "Level 10". */
export const sortMedia = (media: readonly CampaignMedia[], locale: string): CampaignMedia[] =>
  [...media].sort((a, b) => a.name.localeCompare(b.name, locale, { numeric: true }));
