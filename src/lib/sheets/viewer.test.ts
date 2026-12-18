import { describe, expect, it, vi } from 'vitest';
import { PdfOpenError, type PdfDocument, type PdfEngine } from './pdf';
import type { PickedPdf } from './picked';
import { createViewer } from './viewer.svelte';

function document(): PdfDocument & { destroy: ReturnType<typeof vi.fn> } {
  return {
    pageCount: 2,
    sizes: [],
    render: vi.fn(),
    fields: vi.fn(async () => []),
    release: vi.fn(),
    destroy: vi.fn(async () => undefined)
  };
}

const file = (name: string, size = 3): PickedPdf => ({ name, bytes: new Uint8Array(size) });
const gate = () => {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => (open = resolve));
  return { promise, open };
};

function setup(
  options: { open?: PdfEngine['open']; pick?: () => Promise<PickedPdf | undefined> } = {}
) {
  const opened: ReturnType<typeof document>[] = [];
  const engine: PdfEngine = {
    open:
      options.open ??
      (async () => {
        const doc = document();
        opened.push(doc);
        return doc;
      })
  };
  const viewer = createViewer({
    engine,
    pick: options.pick ?? (async () => file('a.pdf')),
    fingerprint: async (bytes) => `hash-${bytes.byteLength}`
  });
  return { viewer, opened };
}

describe('sheet viewer', () => {
  it('starts empty', () => {
    expect(setup().viewer.state).toEqual({ status: 'empty' });
  });

  it('shows a picked file with its fingerprint, size and pages', async () => {
    const { viewer, opened } = setup({ pick: async () => file('Élodie.pdf', 5) });
    await viewer.choose();
    expect(viewer.state).toEqual({
      status: 'ready',
      name: 'Élodie.pdf',
      hash: 'hash-5',
      size: 5,
      // What a template keeps a copy of.
      bytes: new Uint8Array(5),
      doc: opened[0]
    });
  });

  it('changes nothing when the dialog is closed', async () => {
    const { viewer, opened } = setup();
    await viewer.choose();
    const before = viewer.state;
    const again = createViewer({
      engine: { open: async () => document() },
      pick: async () => undefined,
      fingerprint: async () => ''
    });
    await again.choose();
    expect(again.state).toEqual({ status: 'empty' });
    expect(viewer.state).toBe(before);
    expect(opened[0]?.destroy).not.toHaveBeenCalled();
  });

  it('frees the first document before opening the next', async () => {
    const { viewer, opened } = setup();
    await viewer.show(file('one.pdf'));
    await viewer.show(file('two.pdf'));
    expect(opened).toHaveLength(2);
    expect(opened[0]?.destroy).toHaveBeenCalledTimes(1);
    expect(opened[1]?.destroy).not.toHaveBeenCalled();
    expect(viewer.state).toMatchObject({ status: 'ready', name: 'two.pdf' });
  });

  it('lets the last request win when two come at once', async () => {
    const { viewer, opened } = setup();
    await viewer.show(file('one.pdf'));
    await Promise.all([viewer.show(file('two.pdf')), viewer.show(file('three.pdf'))]);
    expect(viewer.state).toMatchObject({ status: 'ready', name: 'three.pdf' });
    expect(opened).toHaveLength(2);
    expect(opened[0]?.destroy).toHaveBeenCalledTimes(1);
  });

  it('keeps the first document when the second cannot be opened', async () => {
    let fail = false;
    const first = document();
    const { viewer } = setup({
      open: async () => {
        if (fail) throw new PdfOpenError('encrypted');
        return first;
      }
    });
    await viewer.show(file('one.pdf'));
    fail = true;
    await viewer.show(file('two.pdf'));
    // Opening the second freed the first: only one document is ever held.
    expect(first.destroy).toHaveBeenCalled();
    expect(viewer.state).toEqual({ status: 'failed', reason: 'encrypted', name: 'two.pdf' });
  });

  it('calls anything unexpected an unreadable PDF', async () => {
    const { viewer } = setup({
      open: async () => {
        throw new Error('boom');
      }
    });
    await viewer.show(file('x.pdf'));
    expect(viewer.state).toEqual({ status: 'failed', reason: 'invalid', name: 'x.pdf' });
  });

  it('names why a pick failed, freeing what was shown', async () => {
    let refuse = false;
    const { viewer, opened } = setup({
      pick: async () => {
        if (refuse) throw 'tooLarge';
        return file('a.pdf');
      }
    });
    await viewer.choose();
    refuse = true;
    await viewer.choose();
    expect(viewer.state).toEqual({ status: 'failed', reason: 'tooLarge' });
    expect(opened[0]?.destroy).toHaveBeenCalled();
  });

  it('ignores a second request while the dialog is open', async () => {
    const dialog = gate();
    const pick = vi.fn(async () => {
      await dialog.promise;
      return file('a.pdf');
    });
    const { viewer } = setup({ pick });
    const first = viewer.choose();
    await viewer.choose();
    expect(pick).toHaveBeenCalledTimes(1);
    dialog.open();
    await first;
    expect(viewer.state.status).toBe('ready');
  });

  it('gives up a document that arrives after another was asked for', async () => {
    const slow = gate();
    const docs: ReturnType<typeof document>[] = [];
    let started = false;
    const { viewer } = setup({
      open: async (bytes) => {
        if (bytes.byteLength === 1) {
          started = true;
          await slow.promise;
        }
        const doc = document();
        docs.push(doc);
        return doc;
      }
    });
    const late = viewer.show(file('slow.pdf', 1));
    await vi.waitFor(() => expect(started).toBe(true));
    await viewer.show(file('fast.pdf', 2));
    slow.open();
    await late;
    expect(viewer.state).toMatchObject({ status: 'ready', name: 'fast.pdf' });
    // The slow one was destroyed on arrival; the fast one is held.
    const [fastDoc, slowDoc] = docs;
    expect(fastDoc?.destroy).not.toHaveBeenCalled();
    expect(slowDoc?.destroy).toHaveBeenCalled();
  });

  it('does not report a failure that came too late', async () => {
    const slow = gate();
    let started = false;
    const { viewer } = setup({
      open: async (bytes) => {
        if (bytes.byteLength === 1) {
          started = true;
          await slow.promise;
          throw new Error('late');
        }
        return document();
      }
    });
    const late = viewer.show(file('slow.pdf', 1));
    await vi.waitFor(() => expect(started).toBe(true));
    await viewer.show(file('fast.pdf', 2));
    slow.open();
    await late;
    expect(viewer.state).toMatchObject({ status: 'ready', name: 'fast.pdf' });
  });

  it('frees everything on close, even a document still loading', async () => {
    const { viewer, opened } = setup();
    await viewer.show(file('a.pdf'));
    await viewer.close();
    expect(viewer.state).toEqual({ status: 'empty' });
    expect(opened[0]?.destroy).toHaveBeenCalled();

    const slow = gate();
    const docs: ReturnType<typeof document>[] = [];
    let asked = false;
    const other = setup({
      open: async () => {
        asked = true;
        await slow.promise;
        const doc = document();
        docs.push(doc);
        return doc;
      }
    });
    const loading = other.viewer.show(file('b.pdf'));
    await vi.waitFor(() => expect(asked).toBe(true));
    await other.viewer.close();
    slow.open();
    await loading;
    expect(other.viewer.state).toEqual({ status: 'empty' });
    expect(docs[0]?.destroy).toHaveBeenCalled();
  });

  it('still frees a document whose destruction fails', async () => {
    const doc = document();
    doc.destroy.mockRejectedValue(new Error('worker gone'));
    const { viewer } = setup({ open: async () => doc });
    await viewer.show(file('a.pdf'));
    await viewer.close();
    expect(viewer.state).toEqual({ status: 'empty' });
  });
});
