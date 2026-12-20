import { describe, expect, it } from 'vitest';
import { createOllama, parseModels, parseVersion } from './ollama';
import { AiError, type HttpGet, type HttpReply } from './types';

// The shape of `/api/tags` as Ollama 0.40 sends it (trimmed).
const TAGS = JSON.stringify({
  models: [
    {
      name: 'mistral-small3.2:24b',
      model: 'mistral-small3.2:24b',
      modified_at: '2026-11-28T12:25:12.413229549-05:00',
      size: 15177384862,
      digest: '5a40',
      details: {
        parent_model: '',
        format: 'gguf',
        family: 'mistral3',
        families: ['mistral3'],
        parameter_size: '24.0B',
        quantization_level: 'Q4_K_M',
        context_length: 131072
      },
      capabilities: ['completion', 'vision', 'tools']
    },
    {
      name: 'gemma3:12b',
      model: 'gemma3:12b',
      size: 8164039732,
      details: { family: 'gemma3', parameter_size: '11.8B', quantization_level: 'Q4_K_M' },
      capabilities: ['completion', 'vision']
    }
  ]
});

const reply = (status: number, body: string): HttpReply => ({ status, body });

/** A server that answers by path, and remembers what it was asked. */
function server(routes: Record<string, HttpReply | unknown>) {
  const asked: { url: string; timeoutMs: number }[] = [];
  const get: HttpGet = async (url, timeoutMs) => {
    asked.push({ url, timeoutMs });
    const answer = routes[new URL(url).pathname];
    if (answer instanceof Error || typeof answer === 'string') throw answer;
    if (answer === undefined) return reply(404, '{"error":"not found"}');
    return answer as HttpReply;
  };
  return { get, asked };
}

describe('parseVersion', () => {
  it('reads the version', () => {
    expect(parseVersion('{"version":"0.40.19"}')).toEqual({ version: '0.40.19' });
  });

  it.each([
    '',
    'not json',
    '[]',
    'null',
    '{}',
    '{"version":""}',
    '{"version":4}',
    `{"version":"${'x'.repeat(201)}"}`
  ])('takes %j for something that is not Ollama', (body) => {
    expect(() => parseVersion(body)).toThrow(expect.objectContaining({ code: 'notOllama' }));
  });
});

describe('parseModels', () => {
  it('reads what Ollama sends, sorted by name', () => {
    expect(parseModels(TAGS)).toEqual([
      {
        id: 'gemma3:12b',
        sizeBytes: 8164039732,
        family: 'gemma3',
        parameterSize: '11.8B',
        quantization: 'Q4_K_M',
        canChat: true
      },
      {
        id: 'mistral-small3.2:24b',
        sizeBytes: 15177384862,
        family: 'mistral3',
        parameterSize: '24.0B',
        quantization: 'Q4_K_M',
        contextLength: 131072,
        canChat: true
      }
    ]);
  });

  it('accepts an empty list', () => {
    expect(parseModels('{"models":[]}')).toEqual([]);
  });

  it('says that a model that does not complete cannot chat, and assumes it can when nothing is said', () => {
    const [embedding, plain, odd] = parseModels(
      JSON.stringify({
        models: [
          { name: 'a-embed', capabilities: ['embedding'] },
          { name: 'b-old' },
          { name: 'c-odd', capabilities: 'completion' }
        ]
      })
    );
    expect(embedding?.canChat).toBe(false);
    expect(plain).toEqual({ id: 'b-old', canChat: true });
    // Not a list: treated as unsaid.
    expect(odd?.canChat).toBe(true);
  });

  it('falls back on `model` for the name', () => {
    expect(parseModels('{"models":[{"model":"x:1"}]}')).toEqual([{ id: 'x:1', canChat: true }]);
  });

  it('believes nothing: bad entries are dropped, bad fields left out, names kept once', () => {
    const models = parseModels(
      JSON.stringify({
        models: [
          null,
          'text',
          [],
          {},
          { name: '' },
          { name: 'y'.repeat(201) },
          { name: 'ok:1', size: -5, details: 'x' },
          { name: 'ok:1', size: 10 },
          { name: 'ok:2', size: '10', details: { family: 3, context_length: Infinity } },
          { name: 'ok:3', size: Number.NaN }
        ]
      })
    );
    expect(models).toEqual([
      { id: 'ok:1', canChat: true },
      { id: 'ok:2', canChat: true },
      { id: 'ok:3', canChat: true }
    ]);
  });

  it('bounds the list', () => {
    const many = Array.from({ length: 2_500 }, (_, index) => ({ name: `m${index}` }));
    expect(parseModels(JSON.stringify({ models: many }))).toHaveLength(2_000);
  });

  it.each(['', 'nope', '[]', 'null', '{}', '{"models":{}}', '{"models":"x"}'])(
    'refuses %j as a bad response',
    (body) => {
      expect(() => parseModels(body)).toThrow(expect.objectContaining({ code: 'badResponse' }));
    }
  );
});

describe('createOllama', () => {
  const base = 'http://localhost:11434';

  it('asks the right addresses, with a short delay to detect', async () => {
    const { get, asked } = server({
      '/api/version': reply(200, '{"version":"0.40.19"}'),
      '/api/tags': reply(200, TAGS)
    });
    const ollama = createOllama(get, base);
    expect(ollama.kind).toBe('ollama');
    expect(ollama.baseUrl).toBe(base);
    expect(await ollama.detect()).toEqual({ version: '0.40.19' });
    expect(await ollama.listModels()).toHaveLength(2);
    expect(asked).toEqual([
      { url: `${base}/api/version`, timeoutMs: 3_000 },
      { url: `${base}/api/tags`, timeoutMs: 10_000 }
    ]);
  });

  it('keeps the path of a base address behind a proxy', async () => {
    const { get, asked } = server({ '/ollama/api/version': reply(200, '{"version":"1"}') });
    await createOllama(get, `${base}/ollama`).detect();
    expect(asked[0]?.url).toBe(`${base}/ollama/api/version`);
  });

  it('says that a server without these routes is not Ollama', async () => {
    const { get } = server({});
    await expect(createOllama(get, base).detect()).rejects.toMatchObject({ code: 'notOllama' });
    await expect(createOllama(get, base).listModels()).rejects.toMatchObject({ code: 'notOllama' });
  });

  it('keeps the status of any other failure', async () => {
    const { get } = server({ '/api/tags': reply(500, 'boom') });
    const error = await createOllama(get, base)
      .listModels()
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect(error).toMatchObject({ code: 'http', status: 500, message: 'http (500)' });
  });

  it('refuses a success that is not what was asked for', async () => {
    const { get } = server({ '/api/version': reply(200, '<html>hello</html>') });
    await expect(createOllama(get, base).detect()).rejects.toMatchObject({ code: 'notOllama' });
  });

  it('turns what the native side rejects with into an error of its own', async () => {
    for (const code of ['offline', 'timeout', 'tooLarge', 'badResponse', 'invalidUrl']) {
      const { get } = server({ '/api/version': code });
      await expect(createOllama(get, base).detect()).rejects.toMatchObject({ code });
    }
  });

  it('reads anything else, or something unknown, as a failure', async () => {
    for (const rejection of ['a message nobody planned', new Error('x'), 42, undefined]) {
      const get: HttpGet = () => Promise.reject(rejection);
      await expect(createOllama(get, base).detect()).rejects.toMatchObject({ code: 'failed' });
    }
  });

  it('lets an error of ours through as it is', async () => {
    const own = new AiError('unavailable');
    const get: HttpGet = () => Promise.reject(own);
    await expect(createOllama(get, base).detect()).rejects.toBe(own);
  });
});
