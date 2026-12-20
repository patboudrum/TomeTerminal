import { Channel, convertFileSrc, invoke } from '@tauri-apps/api/core';
import type { CopyPlan } from '$lib/campaigns/archive';
import type { Imported } from '$lib/campaigns/media';
import { createChunkQueue } from '$lib/ai/queue';
import type { KeyApi } from '$lib/ai/keys';
import type { AiTransport, HttpStream } from '$lib/ai/types';
import type { SettingsIO } from '$lib/settings/store';
import type { DataFolder, DataFolderService } from './data-folder';
import type { Database, Row } from './database';

/** A campaign database, or the library (what belongs to no campaign) for `null`. */
export function tauriDatabase(campaign: string | null): Database {
  return {
    query: (sql, params = []) =>
      invoke<Row[]>('db_query', { campaign, statement: { sql, params } }),
    batch: (statements) => invoke('db_batch', { campaign, statements }),
    backup: (version) => invoke('db_backup', { campaign, version })
  };
}

export const tauriSettingsIO: SettingsIO = {
  load: () => invoke<string | null>('settings_load'),
  save: (contents) => invoke('settings_save', { contents })
};

/** The campaign folders of the data folder. */
export const tauriCampaignFolders = {
  list: () => invoke<string[]>('list_campaigns'),
  /** Erases the folder and everything in it, for good. */
  remove: (campaign: string) => invoke<void>('delete_campaign', { campaign })
};

export const tauriDataFolder: DataFolderService = {
  info: () => invoke<DataFolder>('data_folder'),
  choose: (title) => invoke<string | null>('choose_data_folder', { title })
};

/** What a file dialog offers, such as `{ name: 'CSV', extensions: ['csv'] }`. */
export interface FileFilter {
  readonly name: string;
  readonly extensions: readonly string[];
}

export interface PickedFile {
  readonly name: string;
  readonly contents: string;
}

/** The player picks the file in a native dialog; the page never names a path. */
export const tauriFiles = {
  /** `null` when the player gives up; rejects with `tooLarge` or a system message. */
  open: (title: string, filters: readonly FileFilter[]) =>
    invoke<PickedFile | null>('import_file', { title, filters }),
  /** False when the player gives up. */
  save: (title: string, fileName: string, filters: readonly FileFilter[], contents: string) =>
    invoke<boolean>('export_file', { title, fileName, filters, contents }),
  /** A PDF the page made; false when the player gives up. Names travel percent-encoded. */
  savePdf: (title: string, fileName: string, bytes: Uint8Array) =>
    invoke<boolean>('export_pdf', bytes, {
      headers: { title: encodeURIComponent(title), 'file-name': encodeURIComponent(fileName) }
    })
};

/** The pictures and maps in the folder of each campaign. */
export const tauriMedia = {
  /**
   * The player picks images in a native dialog and they are copied as `<batch>-<rank>`; `null`
   * when the player gives up.
   */
  pick: (campaign: string, batch: string, title: string, filters: readonly FileFilter[]) =>
    invoke<Imported | null>('pick_media', { title, filters, campaign, batch }),
  /** Erases a file for good. */
  remove: (campaign: string, file: string) => invoke<void>('delete_media', { campaign, file }),
  /** Where the page reads a file from: served by the application, never a path. */
  url: (campaign: string, file: string) => convertFileSrc(`${campaign}/${file}`, 'media')
};

/** The PDFs of the template library, kept in the data folder (ADR-045). */
export const tauriSheets = {
  /** Copies the bytes as `sheets/<file>.pdf`; rejects when that file exists or these are not a PDF. */
  keep: (file: string, bytes: Uint8Array) =>
    invoke<void>('keep_sheet', bytes, { headers: { file } }),
  /** The framed answer of `read_sheet`: rejects with `missing` for a file that is gone. */
  read: (file: string) => invoke<ArrayBuffer>('read_sheet', { file }),
  /** Erases for good; a file already gone is not an error. */
  erase: (files: readonly string[]) => invoke<void>('erase_sheets', { files })
};

/** What an export writes beside the campaign, and what its dialog offers. */
export interface ExportRequest {
  readonly name: string;
  /** ISO 8601. */
  readonly exportedAt: string;
  readonly title: string;
  readonly fileName: string;
  readonly filters: readonly FileFilter[];
}

/** Whole campaigns copied: in the data folder, or to and from a zip the player picks. */
export const tauriArchive = {
  duplicate: (source: string, target: string, plan: CopyPlan) =>
    invoke<number>('copy_campaign', { source, target, plan }),
  /** `null` when the player gives up, else how many media files were not found. */
  export: (campaign: string, plan: CopyPlan, request: ExportRequest) =>
    invoke<number | null>('export_campaign', { campaign, plan, ...request }),
  /** False when the player gives up; rejects with why the archive was refused. */
  import: (title: string, filters: readonly FileFilter[], target: string) =>
    invoke<boolean>('import_campaign', { title, filters, target })
};

/** What `ai_stream` tells through its channel (`src-tauri/src/ai.rs`). */
type AiStreamEvent =
  { kind: 'head'; status: number } | { kind: 'text'; text: string } | { kind: 'end' };

let nextStream = 1;

/**
 * A POST whose answer comes in pieces. Aborting `signal` stops the native request (and its
 * connection); the pieces already there are still read, then they end without an error.
 */
const tauriAiStream: HttpStream = (url, body, idleMs, signal, provider) => {
  const id = nextStream++;
  const queue = createChunkQueue();
  // Stopped before it began: there is nothing to ask.
  if (signal?.aborted) {
    queue.end();
    return Promise.resolve({ status: 200, chunks: queue.chunks });
  }
  return new Promise((resolve, reject) => {
    let headed = false;
    let over: () => void = () => {};
    const finished = new Promise<void>((resolve) => (over = resolve));
    const channel = new Channel<AiStreamEvent>();
    channel.onmessage = (event) => {
      if (event.kind === 'head') {
        headed = true;
        resolve({ status: event.status, chunks: queue.chunks });
      } else if (event.kind === 'text') {
        queue.push(event.text);
      } else {
        // Only this says that every message is there: the command can answer before the last ones.
        queue.end();
        over();
      }
    };
    invoke<void>('ai_stream', { id, url, body, idleMs, provider, onEvent: channel }).catch(
      (error: unknown) => {
        over();
        if (signal?.aborted) {
          // Stopped by the player: what came is kept, nothing is an error.
          queue.end();
          if (!headed) resolve({ status: 200, chunks: queue.chunks });
        } else if (headed) {
          queue.fail(error);
        } else {
          reject(error);
        }
      }
    );
    // Only while the stream is under way: a stop that comes after its end must not wait for a
    // stream that will not come.
    const stop = () => void invoke('ai_cancel', { id }).catch(() => undefined);
    signal?.addEventListener('abort', stop, { once: true });
    void finished.then(() => signal?.removeEventListener('abort', stop));
  });
};

/** The only way out to a provider of AI: the native side makes the request (ADR-054, ADR-055). */
export const tauriAi: AiTransport = {
  get: (url, timeoutMs, provider) => invoke('ai_get', { url, timeoutMs, provider }),
  stream: tauriAiStream
};

/** The keys of the providers: kept by the native side in the system's credential store (ADR-056). */
export const tauriKeys: KeyApi = {
  status: (provider, url) => invoke<string>('ai_key_status', { provider, url }),
  save: (provider, url, key) => invoke<void>('ai_key_save', { provider, url, key }),
  clear: (provider) => invoke<void>('ai_key_clear', { provider })
};
