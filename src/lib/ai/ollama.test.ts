import { describe, expect, it } from 'vitest';
import { chatBody, createOllama, parseModels, parseVersion } from './ollama';
import { collectChat } from './chat';
import { chunksOf, cut, fakeTransport, reply } from './testing/transport';
import { AiError, type ChatEvent, type ChatRequest } from './types';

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

describe('parseVersion', () => {
  it('reads the version', () => {
    expect(parseVersion('{"version":"0.40.19"}')).toBe('0.40.19');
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
  ])('takes %j for another service', (body) => {
    expect(() => parseVersion(body)).toThrow(expect.objectContaining({ code: 'wrongService' }));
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
  const request: ChatRequest = {
    model: 'gemma3:12b',
    messages: [{ role: 'user', content: 'Salut' }]
  };
  const line = (value: unknown) => `${JSON.stringify(value)}\n`;
  const said = (content: string, done = false) =>
    line({ message: { role: 'assistant', content }, done });
  const events = async (provider: ReturnType<typeof createOllama>, signal?: AbortSignal) => {
    const found: ChatEvent[] = [];
    for await (const event of provider.chat(request, signal)) found.push(event);
    return found;
  };

  describe('inspect', () => {
    it('asks the right addresses, with a short delay to detect', async () => {
      const { transport, asked } = fakeTransport({
        '/api/version': reply(200, '{"version":"0.40.19"}'),
        '/api/tags': reply(200, TAGS)
      });
      const ollama = createOllama(transport, base);
      expect(ollama.kind).toBe('ollama');
      expect(ollama.baseUrl).toBe(base);
      const inspected = await ollama.inspect();
      expect(inspected.version).toBe('0.40.19');
      expect(inspected.models).toHaveLength(2);
      expect(asked).toEqual([
        { url: `${base}/api/version`, timeoutMs: 3_000 },
        { url: `${base}/api/tags`, timeoutMs: 10_000 }
      ]);
    });

    it('keeps the path of a base address behind a proxy', async () => {
      const { transport, asked } = fakeTransport({
        '/ollama/api/version': reply(200, '{"version":"1"}')
      });
      await createOllama(transport, `${base}/ollama`)
        .inspect()
        .catch(() => undefined);
      expect(asked[0]?.url).toBe(`${base}/ollama/api/version`);
    });

    it('says that a server without these routes is another service', async () => {
      const { transport } = fakeTransport({});
      await expect(createOllama(transport, base).inspect()).rejects.toMatchObject({
        code: 'wrongService'
      });
    });

    it('says that a success that is not what was asked for is another service', async () => {
      const { transport } = fakeTransport({ '/api/version': reply(200, '<html>hello</html>') });
      await expect(createOllama(transport, base).inspect()).rejects.toMatchObject({
        code: 'wrongService'
      });
    });

    it('keeps the status and the words of any other failure', async () => {
      const { transport } = fakeTransport({
        '/api/version': reply(200, '{"version":"1"}'),
        '/api/tags': reply(500, '{"error":"disk on fire"}')
      });
      const error = await createOllama(transport, base)
        .inspect()
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(AiError);
      expect(error).toMatchObject({ code: 'http', status: 500, detail: 'disk on fire' });
    });

    it('turns what the native side rejects with into an error of its own', async () => {
      for (const code of ['offline', 'timeout', 'tls', 'tooLarge', 'badResponse', 'invalidUrl']) {
        const { transport } = fakeTransport({ '/api/version': code });
        await expect(createOllama(transport, base).inspect()).rejects.toMatchObject({ code });
      }
    });

    it('reads anything else, or something unknown, as a failure', async () => {
      for (const rejection of ['a message nobody planned', new Error('x'), 42, undefined]) {
        const { transport } = fakeTransport({ '/api/version': rejection });
        // `undefined` is "no route": make it a real rejection.
        const failing = { ...transport, get: () => Promise.reject(rejection) };
        await expect(createOllama(failing, base).inspect()).rejects.toMatchObject({
          code: 'failed'
        });
      }
    });

    it('lets an error of ours through as it is', async () => {
      const own = new AiError('unavailable');
      const { transport } = fakeTransport();
      const failing = { ...transport, get: () => Promise.reject(own) };
      await expect(createOllama(failing, base).inspect()).rejects.toBe(own);
    });
  });

  describe('chatBody', () => {
    it('writes the options Ollama knows, only when there are some', () => {
      expect(chatBody(request)).toEqual({
        model: 'gemma3:12b',
        messages: request.messages,
        stream: true
      });
      expect(chatBody({ ...request, temperature: 0.2, maxTokens: 50 })).toEqual({
        model: 'gemma3:12b',
        messages: request.messages,
        stream: true,
        options: { temperature: 0.2, num_predict: 50 }
      });
    });
  });

  describe('chat', () => {
    it('streams the words, then the end with the counts, and posts what it should', async () => {
      const { transport, asked } = fakeTransport({
        '/api/chat': {
          status: 200,
          pieces: [
            said('Bon'),
            said('jour'),
            line({ message: { content: '' }, done: true, prompt_eval_count: 12, eval_count: 3 })
          ]
        }
      });
      const found = await events(createOllama(transport, base));
      expect(found).toEqual([
        { type: 'text', text: 'Bon' },
        { type: 'text', text: 'jour' },
        { type: 'done', usage: { promptTokens: 12, completionTokens: 3 } }
      ]);
      expect(asked).toEqual([
        {
          url: `${base}/api/chat`,
          idleMs: 120_000,
          body: { model: 'gemma3:12b', messages: request.messages, stream: true }
        }
      ]);
    });

    it('puts back lines cut anywhere, and ends without counts when there are none', async () => {
      const all = said('é') + said('à') + line({ done: true });
      for (const size of [1, 2, 5, 13]) {
        const { transport } = fakeTransport({
          '/api/chat': { status: 200, pieces: cut(all, size) }
        });
        expect(await events(createOllama(transport, base))).toEqual([
          { type: 'text', text: 'é' },
          { type: 'text', text: 'à' },
          { type: 'done' }
        ]);
      }
    });

    it('says what a refusal is', async () => {
      const cases: [number, string, object][] = [
        [404, '{"error":"model \'x\' not found"}', { code: 'modelMissing', status: 404 }],
        [401, '{"error":"no"}', { code: 'unauthorized' }],
        [429, 'slow down', { code: 'quota', detail: 'slow down' }],
        [500, '{"error":"boom"}', { code: 'http', status: 500, detail: 'boom' }]
      ];
      for (const [status, body, expected] of cases) {
        const { transport } = fakeTransport({ '/api/chat': { status, pieces: [body] } });
        await expect(events(createOllama(transport, base))).rejects.toMatchObject(expected);
      }
    });

    it('says what the server says in the middle of an answer', async () => {
      const { transport } = fakeTransport({
        '/api/chat': {
          status: 200,
          pieces: [said('Bon'), line({ error: 'model runner has unexpectedly stopped' })]
        }
      });
      await expect(events(createOllama(transport, base))).rejects.toMatchObject({
        code: 'failed',
        detail: 'model runner has unexpectedly stopped'
      });
    });

    it('is interrupted when the stream stops before its last line', async () => {
      const { transport } = fakeTransport({ '/api/chat': { status: 200, pieces: [said('Bon')] } });
      await expect(events(createOllama(transport, base))).rejects.toMatchObject({
        code: 'interrupted'
      });
    });

    it('refuses lines that are not JSON objects', async () => {
      for (const piece of ['nope\n', '[1]\n', '3\n']) {
        const { transport } = fakeTransport({ '/api/chat': { status: 200, pieces: [piece] } });
        await expect(events(createOllama(transport, base))).rejects.toMatchObject({
          code: 'badResponse'
        });
      }
    });

    it('rejects with the native code when the connection drops while the answer is read', async () => {
      const { transport } = fakeTransport({
        '/api/chat': { status: 200, pieces: [said('Bon')], then: 'timeout' }
      });
      await expect(events(createOllama(transport, base))).rejects.toMatchObject({
        code: 'timeout'
      });
    });

    it('keeps the status of a refusal even when what the server said cannot be read', async () => {
      const { transport } = fakeTransport({
        '/api/chat': { status: 503, pieces: [], then: 'offline' }
      });
      await expect(events(createOllama(transport, base))).rejects.toMatchObject({
        code: 'http',
        status: 503
      });
    });

    it('rejects with the native code when the request cannot be made', async () => {
      const { transport } = fakeTransport({ '/api/chat': 'offline' });
      await expect(events(createOllama(transport, base))).rejects.toMatchObject({
        code: 'offline'
      });
    });

    it('stops quietly when aborted, with what had come', async () => {
      const { transport } = fakeTransport({
        '/api/chat': { status: 200, pieces: [said('Bon'), said('jour'), said('!')] }
      });
      const controller = new AbortController();
      const outcome = await collectChat(
        createOllama(transport, base),
        request,
        controller.signal,
        (text) => {
          if (text === 'Bon') controller.abort();
        }
      );
      expect(outcome).toEqual({ status: 'cancelled', text: 'Bon' });
    });

    it('ignores the thinking of a reasoning model', async () => {
      const { transport } = fakeTransport({
        '/api/chat': {
          status: 200,
          pieces: [
            line({ message: { content: '', thinking: 'hmm' }, done: false }),
            said('Oui', true)
          ]
        }
      });
      expect(await events(createOllama(transport, base))).toEqual([
        { type: 'text', text: 'Oui' },
        { type: 'done' }
      ]);
    });

    it('is happy to be given its chunks by any iterable', async () => {
      const seen: string[] = [];
      for await (const piece of chunksOf(['a', 'b'])) seen.push(piece);
      expect(seen).toEqual(['a', 'b']);
    });
  });
});
