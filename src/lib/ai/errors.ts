import { AiError, ERROR_CODES, type AiErrorCode } from './types';

const MAX_DETAIL = 300;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What a server says, made safe to show: one line, no control characters, cut short. */
export function cleanDetail(text: string): string | undefined {
  // Control characters (a bell, an escape sequence) become spaces, then spaces are made single.
  const printable = Array.from(text, (char) => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : char;
  }).join('');
  const clean = printable.replace(/\s+/g, ' ').trim();
  if (clean === '') return undefined;
  return clean.length > MAX_DETAIL ? `${clean.slice(0, MAX_DETAIL - 1)}…` : clean;
}

/** The sentence in an error body: `{"error":"x"}`, `{"error":{"message":"x"}}`, `{"message":"x"}`. */
export function messageOf(body: unknown): string | undefined {
  if (!isObject(body)) return undefined;
  const error = body['error'];
  if (typeof error === 'string') return error;
  if (isObject(error) && typeof error['message'] === 'string') return error['message'];
  return typeof body['message'] === 'string' ? body['message'] : undefined;
}

const sayModel = (text: string) =>
  /model/i.test(text) && /not\s*found|does not exist|unknown|no such/i.test(text);

/** An error the server sent in the middle of an answer, or after a refusal, by what it says. */
export function fromMessage(message: string | undefined, kind?: string): AiError {
  const label = `${kind ?? ''} ${message ?? ''}`;
  const detail = message === undefined ? undefined : cleanDetail(message);
  if (/rate.?limit|quota|insufficient|credit|billing|too many/i.test(label)) {
    return new AiError('quota', undefined, detail);
  }
  if (/unauthori[sz]ed|api.?key|authentication|permission/i.test(label)) {
    return new AiError('unauthorized', undefined, detail);
  }
  if (sayModel(label)) return new AiError('modelMissing', undefined, detail);
  return new AiError('failed', undefined, detail);
}

/** A refusal (a status other than success) with what the server said about it. */
export function fromStatus(status: number, body: string): AiError {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    parsed = undefined;
  }
  const message = messageOf(parsed);
  const detail = cleanDetail(message ?? body);
  if (status === 401 || status === 403) return new AiError('unauthorized', status, detail);
  if (status === 402 || status === 429) return new AiError('quota', status, detail);
  if (status === 404 && sayModel(message ?? body))
    return new AiError('modelMissing', status, detail);
  return new AiError('http', status, detail);
}

/** What a rejection of the native side is: the code it sent, or anything else as `failed`. */
export function asError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  const code = typeof error === 'string' ? error : '';
  return new AiError(
    (ERROR_CODES as readonly string[]).includes(code) ? (code as AiErrorCode) : 'failed'
  );
}
