/** What the `pick_pdf` command sends: the length of the name (4 bytes, big-endian), the name, the file. */
export interface PickedPdf {
  readonly name: string;
  readonly bytes: Uint8Array;
}

/** Why a file was refused, as the native side names it. */
export type PickFailure = 'tooLarge' | 'notPdf' | 'unreadable';

const FAILURES: readonly PickFailure[] = ['tooLarge', 'notPdf', 'unreadable'];

export function pickFailure(error: unknown): PickFailure {
  const reason = String(error);
  return FAILURES.find((failure) => failure === reason) ?? 'unreadable';
}

/** `undefined` when the dialog was closed without a choice (an empty answer). */
export function decodePicked(framed: ArrayBuffer): PickedPdf | undefined {
  if (framed.byteLength === 0) return undefined;
  const view = new DataView(framed);
  const length = view.byteLength >= 4 ? view.getUint32(0) : Infinity;
  if (4 + length > view.byteLength) throw new Error('truncated PDF message');
  const name = new TextDecoder().decode(new Uint8Array(framed, 4, length));
  return { name, bytes: new Uint8Array(framed, 4 + length) };
}
