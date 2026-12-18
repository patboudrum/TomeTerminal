import { describe, expect, it, vi } from 'vitest';
import { createPdfEngine, PdfOpenError } from './pdf';

/** A pdf.js with two pages, to follow what the adapter asks of it. */
function fakePdfJs(options: { render?: () => Promise<void>; open?: unknown } = {}) {
  const calls = {
    cleanup: vi.fn(),
    cancel: vi.fn(),
    destroy: vi.fn(async () => undefined),
    viewport: vi.fn(),
    renderArgs: vi.fn(),
    getDocument: vi.fn()
  };
  const page = {
    getViewport: ({ scale }: { scale: number }) => {
      calls.viewport(scale);
      return { width: 100 * scale, height: 200 * scale };
    },
    cleanup: calls.cleanup,
    render: (args: unknown) => {
      calls.renderArgs(args);
      return {
        promise: options.render?.() ?? Promise.resolve(),
        cancel: calls.cancel
      };
    }
  };
  const doc = { numPages: 2, getPage: async () => page };
  const pdfjs = {
    getDocument: (args: unknown) => {
      calls.getDocument(args);
      return {
        promise: options.open ? Promise.reject(options.open) : Promise.resolve(doc),
        destroy: calls.destroy
      };
    }
  };
  return { calls, load: async () => pdfjs as never };
}

const canvas = () => ({ width: 0, height: 0 }) as HTMLCanvasElement;

describe('PDF engine over pdf.js', () => {
  it('passes the assets, and leaves system fonts out', async () => {
    const { calls, load } = fakePdfJs();
    const assets = { wasm: '/w/', cmaps: '/c/', fonts: '/f/', icc: '/i/' };
    await createPdfEngine(load, assets).open(new Uint8Array(3));
    expect(calls.getDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        wasmUrl: '/w/',
        cMapUrl: '/c/',
        standardFontDataUrl: '/f/',
        iccUrl: '/i/',
        useSystemFonts: false
      })
    );
    // Each page measured is released at once.
    expect(calls.cleanup).toHaveBeenCalledTimes(2);
  });

  it('sizes the canvas and draws at the scale that fills it', async () => {
    const { calls, load } = fakePdfJs();
    const doc = await createPdfEngine(load).open(new Uint8Array(3));
    const target = canvas();
    await doc.render(1, target, { width: 150, height: 300 }, 2).done;
    expect(target.width).toBe(300);
    expect(target.height).toBe(600);
    // The viewport of the render fills the canvas: 300 px for a page 100 points wide.
    expect(calls.viewport).toHaveBeenLastCalledWith(3);
    expect(calls.renderArgs).toHaveBeenCalledWith(
      expect.objectContaining({ canvas: target, background: '#ffffff' })
    );
  });

  it('abandons a render before it starts, or while it runs', async () => {
    const { calls, load } = fakePdfJs({
      render: () =>
        Promise.reject(Object.assign(new Error('x'), { name: 'RenderingCancelledException' }))
    });
    const doc = await createPdfEngine(load).open(new Uint8Array(3));
    const early = doc.render(0, canvas(), { width: 10, height: 10 }, 1);
    early.cancel();
    await early.done;
    expect(calls.renderArgs).not.toHaveBeenCalled();

    const running = doc.render(0, canvas(), { width: 10, height: 10 }, 1);
    await vi.waitFor(() => expect(calls.renderArgs).toHaveBeenCalled());
    running.cancel();
    expect(calls.cancel).toHaveBeenCalled();
    await running.done;
  });

  it('reports a render that really fails', async () => {
    const { load } = fakePdfJs({ render: () => Promise.reject(new Error('broken')) });
    const doc = await createPdfEngine(load).open(new Uint8Array(3));
    await expect(doc.render(0, canvas(), { width: 10, height: 10 }, 1).done).rejects.toThrow(
      'broken'
    );
  });

  it('releases pages, then everything, and draws nothing afterwards', async () => {
    const { calls, load } = fakePdfJs();
    const doc = await createPdfEngine(load).open(new Uint8Array(3));
    calls.cleanup.mockClear();
    doc.release(0);
    await vi.waitFor(() => expect(calls.cleanup).toHaveBeenCalledTimes(1));
    const late = doc.render(0, canvas(), { width: 10, height: 10 }, 1);
    await doc.destroy();
    await late.done;
    expect(calls.destroy).toHaveBeenCalled();
    expect(calls.renderArgs).not.toHaveBeenCalled();
    doc.release(1);
    expect(calls.cleanup).toHaveBeenCalledTimes(1);
  });

  it('does not mind a page that cannot be released', async () => {
    const { load } = fakePdfJs();
    const doc = await createPdfEngine(async () => {
      const pdfjs = await load();
      return {
        getDocument: (args: unknown) => {
          const task = (
            pdfjs as never as { getDocument(a: unknown): { promise: Promise<object> } }
          ).getDocument(args);
          return {
            ...task,
            promise: task.promise.then((opened) => ({
              ...opened,
              getPage: vi
                .fn()
                .mockResolvedValueOnce({
                  getViewport: () => ({ width: 1, height: 1 }),
                  cleanup: () => undefined
                })
                .mockResolvedValueOnce({
                  getViewport: () => ({ width: 1, height: 1 }),
                  cleanup: () => undefined
                })
                .mockRejectedValue(new Error('gone'))
            }))
          };
        }
      } as never;
    }).open(new Uint8Array(3));
    doc.release(0);
    // Nothing to catch: the failure is absorbed.
    await new Promise((resolve) => setTimeout(resolve));
  });

  it('names a password and anything else that stops pdf.js', async () => {
    const encrypted = fakePdfJs({
      open: Object.assign(new Error('x'), { name: 'PasswordException' })
    });
    const error = await createPdfEngine(encrypted.load)
      .open(new Uint8Array(3))
      .catch((e) => e);
    expect(error).toBeInstanceOf(PdfOpenError);
    expect(error.reason).toBe('encrypted');
    // The loading task is destroyed whatever happened.
    expect(encrypted.calls.destroy).toHaveBeenCalled();

    // Even a loading task that cannot be destroyed does not hide why it failed.
    const stuck = fakePdfJs({ open: 'garbage' });
    stuck.calls.destroy.mockRejectedValue(new Error('worker gone'));
    expect(
      (
        await createPdfEngine(stuck.load)
          .open(new Uint8Array(3))
          .catch((e) => e)
      ).reason
    ).toBe('invalid');

    const broken = fakePdfJs({ open: 'garbage' });
    expect(
      (
        await createPdfEngine(broken.load)
          .open(new Uint8Array(3))
          .catch((e) => e)
      ).reason
    ).toBe('invalid');
  });
});
