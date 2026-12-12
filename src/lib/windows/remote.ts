/** Request and reply between two windows, independent of how messages travel. */

export interface Request {
  readonly id: number;
  /** Label of the calling window, where the reply goes. */
  readonly from: string;
  readonly op: string;
  readonly arg?: unknown;
}

export interface Reply {
  readonly id: number;
  readonly error?: string;
}

interface Pending {
  resolve(): void;
  reject(error: unknown): void;
}

export function createCaller(from: string, send: (request: Request) => Promise<unknown>) {
  const pending = new Map<number, Pending>();
  let last = 0;

  return {
    /** Resolves once the other window has done it. */
    call(op: string, arg?: unknown): Promise<void> {
      const id = ++last;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        send({ id, from, op, arg }).catch((error: unknown) => {
          pending.delete(id);
          reject(error);
        });
      });
    },

    receive({ id, error }: Reply): void {
      const waiting = pending.get(id);
      pending.delete(id);
      if (error === undefined) waiting?.resolve();
      else waiting?.reject(new Error(error));
    }
  };
}

export type Handlers = Readonly<Record<string, (arg: never) => unknown>>;

export function createResponder(
  handlers: Handlers,
  reply: (to: string, reply: Reply) => Promise<unknown>
) {
  return async ({ id, from, op, arg }: Request): Promise<void> => {
    let answer: Reply = { id };
    try {
      const handler = Object.hasOwn(handlers, op) ? handlers[op] : undefined;
      if (!handler) throw new Error(`Unknown operation: ${op}`);
      await handler(arg as never);
    } catch (error) {
      answer = { id, error: String(error) };
    }
    // The caller may have been closed by the very operation it asked for.
    await reply(from, answer).catch(() => undefined);
  };
}
