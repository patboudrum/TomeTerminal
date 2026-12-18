/** What a copy of a campaign keeps, whether duplicated or exported (ADR-037). */
import type { Statement } from '$lib/storage/database';
import { safeName } from '$lib/storage/file-name';
import { DROP_SEARCH } from '$lib/storage/journal-search-schema';
import { deleteMeta, META, writeMeta } from './meta';
import { CAMPAIGN_LIMITS, type Campaign } from './types';

/** Sent to the native side, which runs it on the copy only. */
export interface CopyPlan {
  readonly statements: readonly Statement[];
  /** Names, in the copy, the media files that go with it. */
  readonly files: Statement;
}

/** Everything, or what a new game starts from. */
export type CopyMode = 'full' | 'template';

/** What was deleted stays behind: a copy starts with an empty trash. */
export const CLEAR_TRASH: Statement = { sql: 'DELETE FROM trash' };
const MEDIA_FILES: Statement = { sql: 'SELECT file FROM media' };

/** Leaves out what was played; scenes first, as they belong to sessions. */
const FRESH_START: readonly Statement[] = [
  { sql: 'DELETE FROM scenes' },
  { sql: 'DELETE FROM sessions' },
  { sql: 'DELETE FROM journal' },
  { sql: 'DELETE FROM sheets' },
  deleteMeta(META.currentScene),
  deleteMeta(META.tension),
  // Clocks and gauges at zero, threads reopened, characters back.
  { sql: 'UPDATE elements SET value = 0, active = 1' }
];

/** First in every copy: the index of the journal stays behind, and nothing has to follow it. */
const ALWAYS: readonly Statement[] = [...DROP_SEARCH, CLEAR_TRASH];

export const exportPlan = (): CopyPlan => ({ statements: ALWAYS, files: MEDIA_FILES });

/** A second campaign, described by `definition`. */
export function duplicatePlan(campaign: Campaign, mode: CopyMode): CopyPlan {
  return {
    statements: [
      ...ALWAYS,
      deleteMeta(META.archived),
      // The folder name is the identifier: the definition does not repeat it.
      writeMeta(META.definition, JSON.stringify({ ...campaign, id: undefined })),
      ...(mode === 'template' ? FRESH_START : [])
    ],
    files: MEDIA_FILES
  };
}

/** The name of a copy, cut so that what tells it apart still fits. */
export function copyName(name: string, label: (name: string) => string): string {
  const excess = label(name).length - CAMPAIGN_LIMITS.name;
  return excess > 0 ? label(name.slice(0, -excess).trimEnd()) : label(name);
}

/** ISO 8601, for what a copy or an archive is dated. */
export const timestamp = (): string => new Date().toISOString();

export const archiveFileName = (name: string): string => `${safeName(name) || 'campaign'}.zip`;

const REFUSALS = ['notArchive', 'tooNew', 'tooLarge'] as const;
export type Refusal = (typeof REFUSALS)[number] | 'failed';

/** Why an import failed, from what the native side or the main window said. */
export function refusalOf(error: unknown): Refusal {
  const message = String(error);
  return REFUSALS.find((reason) => message.includes(reason)) ?? 'failed';
}
