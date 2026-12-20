/**
 * Pieces that arrive when the native side decides, read when the page asks: a push side for the
 * channel, an async iterable for the reader. Ends with `end()`, or throws what `fail()` was given
 * once the pieces that came before it have been read.
 */
export interface ChunkQueue {
  push(text: string): void;
  end(): void;
  fail(error: unknown): void;
  readonly chunks: AsyncIterable<string>;
}

export function createChunkQueue(): ChunkQueue {
  const pending: string[] = [];
  let finished = false;
  let failure: { error: unknown } | null = null;
  let wake: (() => void) | null = null;
  const poke = () => {
    wake?.();
    wake = null;
  };
  return {
    push(text) {
      if (finished) return;
      pending.push(text);
      poke();
    },
    end() {
      finished = true;
      poke();
    },
    fail(error) {
      if (finished) return;
      finished = true;
      failure = { error };
      poke();
    },
    chunks: {
      async *[Symbol.asyncIterator]() {
        for (;;) {
          const next = pending.shift();
          if (next !== undefined) {
            yield next;
          } else if (failure) {
            throw failure.error;
          } else if (finished) {
            return;
          } else {
            await new Promise<void>((resolve) => (wake = resolve));
          }
        }
      }
    }
  };
}
