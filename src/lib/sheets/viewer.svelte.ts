import type { PickedPdf, PickFailure } from './picked';
import { pickFailure } from './picked';
import { PdfOpenError, type OpenFailure, type PdfDocument, type PdfEngine } from './pdf';

export type ViewerFailure = PickFailure | OpenFailure | 'unavailable';

export type ViewerState =
  | { readonly status: 'empty' }
  | { readonly status: 'loading'; readonly name: string }
  | {
      readonly status: 'ready';
      readonly name: string;
      /** SHA-256 of the file, in hexadecimal. */
      readonly hash: string;
      /** Size of the file, in bytes. */
      readonly size: number;
      /** The file as it was read: a template keeps a copy of it. Freed with the document. */
      readonly bytes: Uint8Array;
      readonly doc: PdfDocument;
    }
  | { readonly status: 'failed'; readonly reason: ViewerFailure; readonly name?: string };

/** A document that cannot be destroyed is gone all the same: its worker was lost with it. */
const dispose = (doc: PdfDocument) => doc.destroy().catch(() => undefined);

export interface ViewerDeps {
  readonly engine: PdfEngine;
  /** Asks the player for a file; `undefined` when the dialog is closed without a choice. */
  pick(): Promise<PickedPdf | undefined>;
  fingerprint(bytes: Uint8Array): Promise<string>;
}

/**
 * The PDF shown by one sheets screen. At most one document is held at a time: opening another,
 * or leaving, frees the first (pdf.js and its worker) before anything else is loaded.
 */
export function createViewer(deps: ViewerDeps) {
  let state = $state.raw<ViewerState>({ status: 'empty' });
  // Each opening takes a turn; one that finds it is no longer current gives up what it made.
  let turn = 0;
  let choosing = false;

  async function free(): Promise<void> {
    if (state.status !== 'ready') return;
    const { doc } = state;
    state = { status: 'empty' };
    await dispose(doc);
  }

  /** Shows bytes already in hand, in place of what is shown. */
  async function show(file: PickedPdf): Promise<void> {
    const mine = ++turn;
    await free();
    if (mine !== turn) return;
    state = { status: 'loading', name: file.name };
    try {
      const [doc, hash] = await Promise.all([
        deps.engine.open(file.bytes),
        deps.fingerprint(file.bytes)
      ]);
      if (mine !== turn) {
        await dispose(doc);
        return;
      }
      state = {
        status: 'ready',
        name: file.name,
        hash,
        size: file.bytes.byteLength,
        bytes: file.bytes,
        doc
      };
    } catch (error) {
      if (mine !== turn) return;
      const reason = error instanceof PdfOpenError ? error.reason : 'invalid';
      state = { status: 'failed', reason, name: file.name };
    }
  }

  return {
    get state() {
      return state;
    },
    show,
    /** Asks for a file and shows it; a closed dialog changes nothing. */
    async choose(): Promise<void> {
      if (choosing) return;
      choosing = true;
      try {
        const file = await deps.pick();
        if (file) await show(file);
      } catch (error) {
        turn++;
        await free();
        state = { status: 'failed', reason: pickFailure(error) };
      } finally {
        choosing = false;
      }
    },
    /** Frees everything: the screen is going away. */
    async close(): Promise<void> {
      turn++;
      await free();
      state = { status: 'empty' };
    }
  };
}

export type Viewer = ReturnType<typeof createViewer>;
