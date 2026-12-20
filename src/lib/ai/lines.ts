import { AiError } from './types';

/** A line longer than this is not a line of a provider. */
const MAX_LINE = 1024 * 1024;

/** The lines of a text that comes in pieces: a line cut between two pieces is put back. */
export async function* lines(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  let carry = '';
  for await (const chunk of chunks) {
    carry += chunk;
    let end = carry.indexOf('\n');
    while (end !== -1) {
      yield carry.slice(0, end).replace(/\r$/, '');
      carry = carry.slice(end + 1);
      end = carry.indexOf('\n');
    }
    if (carry.length > MAX_LINE) throw new AiError('tooLarge');
  }
  if (carry !== '') yield carry.replace(/\r$/, '');
}

/** One JSON value per line (Ollama's stream); an empty line is nothing. */
export async function* ndjson(chunks: AsyncIterable<string>): AsyncGenerator<unknown> {
  for await (const line of lines(chunks)) {
    if (line.trim() === '') continue;
    try {
      yield JSON.parse(line);
    } catch {
      throw new AiError('badResponse');
    }
  }
}

/**
 * The `data` of each event of a server-sent stream (OpenAI, OpenRouter, LM Studio). Comment
 * lines (`: keep-alive`) and the other fields (`event`, `id`, `retry`) are not read. An event is
 * what lies between two empty lines; the last one counts even if the stream ends without one.
 */
export async function* sse(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  let data: string[] = [];
  for await (const line of lines(chunks)) {
    if (line === '') {
      if (data.length > 0) yield data.join('\n');
      data = [];
    } else if (line.startsWith('data:')) {
      data.push(line.slice(5).replace(/^ /, ''));
    }
  }
  if (data.length > 0) yield data.join('\n');
}
