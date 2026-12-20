import { describe, expect, it } from 'vitest';
import { collectChat } from './chat';
import { chatBody, createOpenAiCompatible, parseOpenAiModels } from './openai';
import { cut, fakeTransport, reply } from './testing/transport';
import type { ChatEvent, ChatRequest } from './types';

// The shape of OpenRouter's `/models` (trimmed).
const OPENROUTER = JSON.stringify({
  data: [
    {
      id: 'anthropic/claude-sonnet-5',
      name: 'Anthropic: Claude Sonnet 5',
      context_length: 200000,
      pricing: { prompt: '0.000003', completion: '0.000015', request: '0' },
      architecture: { output_modalities: ['text'] }
    },
    {
      id: 'free/model:free',
      name: 'free/model:free',
      pricing: { prompt: '0', completion: '0' }
    },
    {
      id: 'openrouter/auto',
      name: 'Auto Router',
      pricing: { prompt: '-1', completion: '-1' }
    },
    {
      id: 'vendor/picture',
      architecture: { output_modalities: ['image'] }
    }
  ]
});

describe('parseOpenAiModels', () => {
  it('reads what OpenRouter sends, sorted by id', () => {
    expect(parseOpenAiModels(OPENROUTER)).toEqual([
      {
        id: 'anthropic/claude-sonnet-5',
        name: 'Anthropic: Claude Sonnet 5',
        contextLength: 200000,
        pricing: { promptPerToken: 0.000003, completionPerToken: 0.000015 },
        canChat: true
      },
      {
        id: 'free/model:free',
        pricing: { promptPerToken: 0, completionPerToken: 0 },
        canChat: true
      },
      { id: 'openrouter/auto', name: 'Auto Router', canChat: true },
      { id: 'vendor/picture', canChat: false }
    ]);
  });

  it('reads what LM Studio sends: ids and nothing more', () => {
    expect(
      parseOpenAiModels(
        '{"object":"list","data":[{"id":"qwen3-8b","object":"model","owned_by":"organization_owner"}]}'
      )
    ).toEqual([{ id: 'qwen3-8b', canChat: true }]);
  });

  it('believes nothing: bad entries dropped, bad fields left out, ids kept once, list bounded', () => {
    const models = parseOpenAiModels(
      JSON.stringify({
        data: [
          null,
          'x',
          {},
          { id: '' },
          { id: 'y'.repeat(201) },
          {
            id: 'ok',
            name: 3,
            context_length: -4,
            pricing: 'free',
            architecture: { output_modalities: 'text' }
          },
          { id: 'ok', context_length: 10 },
          { id: 'odd', pricing: { prompt: 'abc', completion: '1' } }
        ]
      })
    );
    expect(models).toEqual([
      { id: 'odd', canChat: true },
      { id: 'ok', canChat: true }
    ]);
    const many = Array.from({ length: 2_500 }, (_, index) => ({ id: `m${index}` }));
    expect(parseOpenAiModels(JSON.stringify({ data: many }))).toHaveLength(2_000);
  });

  it.each(['', 'nope', '[]', 'null', '{}', '{"data":{}}', '<html></html>'])(
    'takes %j for another service',
    (body) => {
      expect(() => parseOpenAiModels(body)).toThrow(
        expect.objectContaining({ code: 'wrongService' })
      );
    }
  );
});

describe('chatBody', () => {
  const request: ChatRequest = { model: 'm', messages: [{ role: 'user', content: 'hi' }] };

  it('asks for a stream, with the counts at its end', () => {
    expect(chatBody(request)).toEqual({
      model: 'm',
      messages: request.messages,
      stream: true,
      stream_options: { include_usage: true }
    });
    expect(chatBody({ ...request, temperature: 0, maxTokens: 20 })).toMatchObject({
      temperature: 0,
      max_tokens: 20
    });
  });
});

describe('createOpenAiCompatible', () => {
  const base = 'https://openrouter.ai/api/v1';
  const request: ChatRequest = {
    model: 'vendor/m',
    messages: [{ role: 'user', content: 'Salut' }]
  };
  const data = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;
  const word = (content: string) =>
    data({ choices: [{ index: 0, delta: { content }, finish_reason: null }] });
  const finish = data({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
  const usage = data({ choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } });
  const events = async (
    provider: ReturnType<typeof createOpenAiCompatible>,
    signal?: AbortSignal
  ) => {
    const found: ChatEvent[] = [];
    for await (const event of provider.chat(request, signal)) found.push(event);
    return found;
  };

  describe('inspect', () => {
    it('lists the models, and knows no version', async () => {
      const { transport, asked } = fakeTransport({ '/api/v1/models': reply(200, OPENROUTER) });
      const provider = createOpenAiCompatible(transport, base, 'openrouter');
      expect(provider.kind).toBe('openrouter');
      expect(provider.baseUrl).toBe(base);
      const inspected = await provider.inspect();
      expect(inspected.version).toBeUndefined();
      expect(inspected.models).toHaveLength(4);
      // The provider is named so that the native side signs the request with its key.
      expect(asked).toEqual([{ url: `${base}/models`, timeoutMs: 10_000, provider: 'openrouter' }]);
    });

    it('is a generic server unless told otherwise', () => {
      expect(
        createOpenAiCompatible(fakeTransport().transport, 'http://localhost:1234/v1').kind
      ).toBe('openai');
    });

    it('says that a server without /models is another service, and keeps the other statuses', async () => {
      const none = fakeTransport({});
      await expect(createOpenAiCompatible(none.transport, base).inspect()).rejects.toMatchObject({
        code: 'wrongService'
      });
      const locked = fakeTransport({
        '/api/v1/models': reply(401, '{"error":{"message":"No auth"}}')
      });
      await expect(createOpenAiCompatible(locked.transport, base).inspect()).rejects.toMatchObject({
        code: 'unauthorized',
        status: 401,
        detail: 'No auth'
      });
    });
  });

  describe('chat', () => {
    it('streams the words, then the end with the counts, and posts what it should', async () => {
      const { transport, asked } = fakeTransport({
        '/api/v1/chat/completions': {
          status: 200,
          pieces: [
            ': OPENROUTER PROCESSING\n\n',
            word('Bon'),
            word('jour'),
            finish,
            usage,
            'data: [DONE]\n\n'
          ]
        }
      });
      expect(await events(createOpenAiCompatible(transport, base, 'openrouter'))).toEqual([
        { type: 'text', text: 'Bon' },
        { type: 'text', text: 'jour' },
        { type: 'done', usage: { promptTokens: 12, completionTokens: 3 } }
      ]);
      expect(asked[0]).toMatchObject({
        url: `${base}/chat/completions`,
        idleMs: 120_000,
        // The native side signs the request with the key of this provider.
        provider: 'openrouter',
        body: { model: 'vendor/m', stream: true, stream_options: { include_usage: true } }
      });
    });

    it('puts back events cut anywhere', async () => {
      const all = word('é') + word('à') + finish + 'data: [DONE]\n\n';
      for (const size of [1, 3, 11, 500]) {
        const { transport } = fakeTransport({
          '/api/v1/chat/completions': { status: 200, pieces: cut(all, size) }
        });
        expect(await events(createOpenAiCompatible(transport, base))).toEqual([
          { type: 'text', text: 'é' },
          { type: 'text', text: 'à' },
          { type: 'done' }
        ]);
      }
    });

    it('accepts a server that never says [DONE] once a choice is finished', async () => {
      const { transport } = fakeTransport({
        '/api/v1/chat/completions': { status: 200, pieces: [word('Oui'), finish, usage] }
      });
      expect(await events(createOpenAiCompatible(transport, base))).toEqual([
        { type: 'text', text: 'Oui' },
        { type: 'done', usage: { promptTokens: 12, completionTokens: 3 } }
      ]);
      const bare = fakeTransport({
        '/api/v1/chat/completions': { status: 200, pieces: [word('Oui'), finish] }
      });
      expect((await events(createOpenAiCompatible(bare.transport, base))).at(-1)).toEqual({
        type: 'done'
      });
    });

    it('is interrupted when the stream stops before its end', async () => {
      const { transport } = fakeTransport({
        '/api/v1/chat/completions': { status: 200, pieces: [word('Bon')] }
      });
      await expect(events(createOpenAiCompatible(transport, base))).rejects.toMatchObject({
        code: 'interrupted'
      });
    });

    it('says what a refusal is', async () => {
      const cases: [number, string, object][] = [
        [
          401,
          '{"error":{"message":"No auth credentials found","code":401}}',
          { code: 'unauthorized', detail: 'No auth credentials found' }
        ],
        [402, '{"error":{"message":"Insufficient credits"}}', { code: 'quota', status: 402 }],
        [429, '{"error":{"message":"Rate limit exceeded"}}', { code: 'quota', status: 429 }],
        [404, '{"error":{"message":"The model `x` does not exist"}}', { code: 'modelMissing' }],
        [
          400,
          '{"error":{"message":"bad request"}}',
          { code: 'http', status: 400, detail: 'bad request' }
        ]
      ];
      for (const [status, body, expected] of cases) {
        const { transport } = fakeTransport({
          '/api/v1/chat/completions': { status, pieces: [body] }
        });
        await expect(events(createOpenAiCompatible(transport, base))).rejects.toMatchObject(
          expected
        );
      }
    });

    it('says what the server says in the middle of an answer', async () => {
      const { transport } = fakeTransport({
        '/api/v1/chat/completions': {
          status: 200,
          pieces: [
            word('Bon'),
            data({ error: { message: 'Provider returned error', code: 'rate_limit_exceeded' } })
          ]
        }
      });
      await expect(events(createOpenAiCompatible(transport, base))).rejects.toMatchObject({
        code: 'quota',
        detail: 'Provider returned error'
      });
      const plain = fakeTransport({
        '/api/v1/chat/completions': { status: 200, pieces: [data({ error: 'boom' })] }
      });
      await expect(events(createOpenAiCompatible(plain.transport, base))).rejects.toMatchObject({
        code: 'failed'
      });
    });

    it('refuses events that are not JSON objects', async () => {
      for (const piece of ['data: nope\n\n', 'data: [1]\n\n', 'data: 3\n\n']) {
        const { transport } = fakeTransport({
          '/api/v1/chat/completions': { status: 200, pieces: [piece] }
        });
        await expect(events(createOpenAiCompatible(transport, base))).rejects.toMatchObject({
          code: 'badResponse'
        });
      }
    });

    it('skips events with no usable choice and keeps the last counts it was given', async () => {
      const { transport } = fakeTransport({
        '/api/v1/chat/completions': {
          status: 200,
          pieces: [
            data({ choices: 'x' }),
            data({ choices: [null] }),
            data({
              choices: [{ delta: { content: 4 } }],
              usage: { prompt_tokens: 1, completion_tokens: 'x' }
            }),
            data({ choices: [{ delta: 'x' }], usage: 'x' }),
            word('Oui'),
            'data: [DONE]\n\n'
          ]
        }
      });
      expect(await events(createOpenAiCompatible(transport, base))).toEqual([
        { type: 'text', text: 'Oui' },
        { type: 'done', usage: { promptTokens: 1 } }
      ]);
    });

    it('stops quietly when aborted, with what had come', async () => {
      const { transport } = fakeTransport({
        '/api/v1/chat/completions': { status: 200, pieces: [word('Bon'), word('jour'), word('!')] }
      });
      const controller = new AbortController();
      const outcome = await collectChat(
        createOpenAiCompatible(transport, base),
        request,
        controller.signal,
        (text) => {
          if (text === 'Bon') controller.abort();
        }
      );
      expect(outcome).toEqual({ status: 'cancelled', text: 'Bon' });
    });

    it('rejects with the native code when the request cannot be made', async () => {
      const { transport } = fakeTransport({ '/api/v1/chat/completions': 'tls' });
      await expect(events(createOpenAiCompatible(transport, base))).rejects.toMatchObject({
        code: 'tls'
      });
    });
  });
});
