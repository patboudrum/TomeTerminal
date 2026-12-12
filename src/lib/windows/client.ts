/** The side of a detached window: asking the main window, and following what it publishes. */
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { isTauri } from '$lib/app-info';
import { detachedModule, MAIN_WINDOW } from './label';
import {
  REPLY_EVENT,
  REQUEST_EVENT,
  STATE_EVENT,
  type Operations,
  type Snapshot
} from './protocol';
import { createCaller, type Reply } from './remote';

/** Set in a detached window: the module it shows. */
export const ownModule = isTauri() ? detachedModule(getCurrentWebviewWindow().label) : undefined;

export const isDetached = (): boolean => ownModule !== undefined;

let connection: Promise<ReturnType<typeof createCaller>> | undefined;

async function open() {
  const own = getCurrentWebviewWindow();
  const caller = createCaller(own.label, (request) =>
    own.emitTo(MAIN_WINDOW, REQUEST_EVENT, request)
  );
  await own.listen<Reply>(REPLY_EVENT, (event) => caller.receive(event.payload));
  return caller;
}

type Argument<K extends keyof Operations> = Operations[K] extends undefined ? [] : [Operations[K]];

export async function callMain<K extends keyof Operations>(
  op: K,
  ...[arg]: Argument<K>
): Promise<void> {
  connection ??= open();
  return (await connection).call(op, arg);
}

/** Like `callMain`, for the callers that have nothing to do about a failure. */
export function tellMain<K extends keyof Operations>(op: K, ...arg: Argument<K>): Promise<void> {
  return callMain(op, ...arg).catch((error: unknown) => console.error(error));
}

/** Applies the shared state now and at each change. */
export async function followMain(apply: (snapshot: Snapshot) => void): Promise<void> {
  await getCurrentWebviewWindow().listen<Snapshot>(STATE_EVENT, (event) => apply(event.payload));
  // Listening first: the answer to `hello` publishes the current state.
  await callMain('hello');
}
