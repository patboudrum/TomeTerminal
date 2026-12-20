import { describe, expect, it } from 'vitest';
import { asError, cleanDetail, fromMessage, fromStatus, messageOf } from './errors';
import { AiError } from './types';

describe('cleanDetail', () => {
  it('makes one safe line of what a server says', () => {
    expect(cleanDetail('  two\nlines\t and \u0007 bell ')).toBe('two lines and bell');
    expect(cleanDetail('<b>html</b>')).toBe('<b>html</b>');
  });

  it('has nothing to say about nothing', () => {
    expect(cleanDetail('')).toBeUndefined();
    expect(cleanDetail(' \n\t ')).toBeUndefined();
  });

  it('cuts a long text short', () => {
    const cut = cleanDetail('x'.repeat(1000));
    expect(cut).toHaveLength(300);
    expect(cut?.endsWith('…')).toBe(true);
  });
});

describe('messageOf', () => {
  it.each([
    [{ error: 'a' }, 'a'],
    [{ error: { message: 'b' } }, 'b'],
    [{ message: 'c' }, 'c']
  ])('finds the sentence in %j', (body, expected) => {
    expect(messageOf(body)).toBe(expected);
  });

  it.each([null, 3, 'x', [], {}, { error: 4 }, { error: {} }, { message: 5 }])(
    'finds none in %j',
    (body) => {
      expect(messageOf(body)).toBeUndefined();
    }
  );
});

describe('fromStatus', () => {
  it.each([
    [401, 'unauthorized'],
    [403, 'unauthorized'],
    [402, 'quota'],
    [429, 'quota'],
    [400, 'http'],
    [500, 'http'],
    [503, 'http']
  ])('reads %i as %s', (status, code) => {
    expect(fromStatus(status, '')).toMatchObject({ code, status });
  });

  it('reads a 404 that talks about a model as a missing model, and any other 404 as a status', () => {
    expect(
      fromStatus(404, '{"error":"model \'x\' not found, try pulling it first"}')
    ).toMatchObject({
      code: 'modelMissing',
      status: 404
    });
    expect(
      fromStatus(404, '{"error":{"message":"The model `gpt-9` does not exist"}}')
    ).toMatchObject({
      code: 'modelMissing'
    });
    expect(fromStatus(404, '<html>Not Found</html>')).toMatchObject({ code: 'http', status: 404 });
  });

  it('keeps the words of the server, JSON or not', () => {
    expect(fromStatus(401, '{"error":{"message":"No auth credentials found"}}').detail).toBe(
      'No auth credentials found'
    );
    expect(fromStatus(500, 'plain text').detail).toBe('plain text');
    expect(fromStatus(500, '').detail).toBeUndefined();
  });
});

describe('fromMessage', () => {
  it.each([
    ['Rate limit exceeded', undefined, 'quota'],
    ['You exceeded your current quota', undefined, 'quota'],
    ['Insufficient credits', undefined, 'quota'],
    ['x', 'rate_limit_error', 'quota'],
    ['Invalid API key', undefined, 'unauthorized'],
    ['Unauthorized', undefined, 'unauthorized'],
    ['The model `x` does not exist', undefined, 'modelMissing'],
    ["model 'x' not found", undefined, 'modelMissing'],
    ['the runner crashed', undefined, 'failed'],
    [undefined, undefined, 'failed']
  ])('reads %j (%j) as %s', (message, kind, code) => {
    expect(fromMessage(message, kind)).toMatchObject({ code });
  });

  it('keeps the words', () => {
    expect(fromMessage('boom').detail).toBe('boom');
    expect(fromMessage(undefined).detail).toBeUndefined();
  });
});

describe('asError', () => {
  it('knows the codes of the native side', () => {
    for (const code of ['offline', 'timeout', 'tls', 'tooLarge', 'badResponse', 'invalidUrl']) {
      expect(asError(code)).toMatchObject({ code });
    }
  });

  it('reads anything else as a failure, and keeps errors of ours', () => {
    for (const other of ['cancelled', 'unknown', 3, null, new Error('x')]) {
      expect(asError(other)).toMatchObject({ code: 'failed' });
    }
    const own = new AiError('quota', 429);
    expect(asError(own)).toBe(own);
  });
});
