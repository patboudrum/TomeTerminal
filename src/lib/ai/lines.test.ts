import { describe, expect, it } from 'vitest';
import { lines, ndjson, sse } from './lines';
import { chunksOf, cut } from './testing/transport';

const all = async <T>(iterable: AsyncIterable<T>) => {
  const found: T[] = [];
  for await (const item of iterable) found.push(item);
  return found;
};

describe('lines', () => {
  it('cuts a text at its line ends, however it came', async () => {
    for (const size of [1, 2, 3, 100]) {
      expect(await all(lines(chunksOf(cut('un\ndeux\r\n\ntrois', size))))).toEqual([
        'un',
        'deux',
        '',
        'trois'
      ]);
    }
  });

  it('has no line for no text, and none after a last line end', async () => {
    expect(await all(lines(chunksOf([])))).toEqual([]);
    expect(await all(lines(chunksOf(['a\n'])))).toEqual(['a']);
  });

  it('refuses a line that never ends', async () => {
    await expect(all(lines(chunksOf(['x'.repeat(1024 * 1024 + 1)])))).rejects.toMatchObject({
      code: 'tooLarge'
    });
  });
});

describe('ndjson', () => {
  it('reads one value per line and skips the empty ones', async () => {
    expect(await all(ndjson(chunksOf(['{"a":1}\n\n', '  \n[2]\n"x"'])))).toEqual([
      { a: 1 },
      [2],
      'x'
    ]);
  });

  it('refuses a line that is not JSON', async () => {
    await expect(all(ndjson(chunksOf(['{"a":1}\nnope\n'])))).rejects.toMatchObject({
      code: 'badResponse'
    });
  });
});

describe('sse', () => {
  it('gives the data of each event, however the text was cut', async () => {
    const stream = 'data: {"a":1}\n\ndata: {"b":2}\n\ndata: [DONE]\n\n';
    for (const size of [1, 3, 7, 1000]) {
      expect(await all(sse(chunksOf(cut(stream, size))))).toEqual(['{"a":1}', '{"b":2}', '[DONE]']);
    }
  });

  it('ignores comments and the other fields, and reads CRLF', async () => {
    const stream =
      ': OPENROUTER PROCESSING\r\n\r\nevent: message\r\nid: 4\r\nretry: 10\r\ndata:no space\r\n\r\n';
    expect(await all(sse(chunksOf([stream])))).toEqual(['no space']);
  });

  it('joins the data lines of one event with a line break', async () => {
    expect(await all(sse(chunksOf(['data: a\ndata: b\n\n'])))).toEqual(['a\nb']);
  });

  it('counts the last event even when the stream ends without an empty line', async () => {
    expect(await all(sse(chunksOf(['data: last'])))).toEqual(['last']);
  });

  it('gives nothing for comments alone or empty lines', async () => {
    expect(await all(sse(chunksOf([': ping\n\n\n\n'])))).toEqual([]);
  });
});
