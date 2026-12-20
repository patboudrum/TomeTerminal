import { describe, expect, it } from 'vitest';
import { createRefresh, providerFor, type RefreshDeps } from './refresh';
import { fakeTransport, reply } from './testing/transport';
import type { AiTransport, Report } from './types';

const TAGS = '{"models":[{"name":"a:1"}]}';
const OLLAMA = {
  '/api/version': reply(200, '{"version":"9"}'),
  '/api/tags': reply(200, TAGS)
};

function setup(overrides: Partial<RefreshDeps> = {}, transport?: AiTransport) {
  const published: Report[] = [];
  const fake = fakeTransport(OLLAMA);
  const refresh = createRefresh({
    choices: () => ({ enabled: true }),
    available: () => true,
    transport: transport ?? fake.transport,
    publish: (report) => published.push(report),
    ...overrides
  });
  return { refresh, published, asked: fake.asked };
}

const urls = (asked: { url: string }[]) => asked.map((entry) => entry.url);

describe('providerFor', () => {
  const { transport } = fakeTransport();

  it('makes the provider the choices describe', () => {
    const made = providerFor({ provider: 'openrouter' }, transport, true);
    expect(made).toMatchObject({
      provider: { kind: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1' }
    });
    expect(providerFor({}, transport, true)).toMatchObject({ provider: { kind: 'ollama' } });
    expect(
      providerFor({ provider: 'openai', openAiUrl: 'localhost:8080/v1/' }, transport, true)
    ).toMatchObject({
      provider: { kind: 'openai', baseUrl: 'http://localhost:8080/v1' }
    });
  });

  it('knows the errors that keep it from being one', () => {
    expect(providerFor({ ollamaUrl: 'ftp://x' }, transport, true)).toMatchObject({
      error: { code: 'invalidUrl' }
    });
    expect(providerFor({}, transport, false)).toMatchObject({ error: { code: 'unavailable' } });
    // A wrong address wins over a missing native side: it is the player's to fix.
    expect(providerFor({ ollamaUrl: 'x y' }, transport, false)).toMatchObject({
      error: { code: 'invalidUrl' }
    });
  });

  it('does not ask for an address that OpenRouter does not have', () => {
    expect(
      providerFor({ provider: 'openrouter', ollamaUrl: 'ftp://x' }, transport, true)
    ).toMatchObject({
      provider: { kind: 'openrouter' }
    });
  });
});

describe('createRefresh', () => {
  it('asks nothing while the assistant is off', async () => {
    for (const choices of [{ enabled: false }, {}]) {
      const { refresh, published, asked } = setup({ choices: () => choices });
      await refresh();
      expect(published).toEqual([{ status: 'off' }]);
      expect(asked).toEqual([]);
    }
  });

  it('checks the usual address, then reports', async () => {
    const { refresh, published, asked } = setup();
    await refresh();
    expect(urls(asked)).toEqual([
      'http://localhost:11434/api/version',
      'http://localhost:11434/api/tags'
    ]);
    expect(published).toEqual([
      { status: 'checking' },
      { status: 'online', inspected: { version: '9', models: [{ id: 'a:1', canChat: true }] } }
    ]);
  });

  it('checks the address the player gave, written loosely', async () => {
    const { refresh, asked } = setup({
      choices: () => ({ enabled: true, ollamaUrl: ' 192.168.1.5:11434/ ' })
    });
    await refresh();
    expect(asked[0]?.url).toBe('http://192.168.1.5:11434/api/version');
  });

  it('checks the provider the player chose', async () => {
    const fake = fakeTransport({ '/v1/models': reply(200, '{"data":[{"id":"qwen"}]}') });
    const { refresh, published } = setup(
      { choices: () => ({ enabled: true, provider: 'openai' }) },
      fake.transport
    );
    await refresh();
    expect(urls(fake.asked)).toEqual(['http://localhost:1234/v1/models']);
    expect(published.at(-1)).toMatchObject({
      status: 'online',
      inspected: { models: [{ id: 'qwen' }] }
    });
  });

  it('says that an address is not one, without asking', async () => {
    const { refresh, published, asked } = setup({
      choices: () => ({ enabled: true, ollamaUrl: 'ftp://x' })
    });
    await refresh();
    expect(published).toMatchObject([{ status: 'error', error: { code: 'invalidUrl' } }]);
    expect(asked).toEqual([]);
  });

  it('says that there is no native side, without asking', async () => {
    const { refresh, published, asked } = setup({ available: () => false });
    await refresh();
    expect(published).toMatchObject([{ status: 'error', error: { code: 'unavailable' } }]);
    expect(asked).toEqual([]);
  });

  it('reports a provider that does not answer', async () => {
    const { transport } = fakeTransport({ '/api/version': 'offline' });
    const { refresh, published } = setup({}, transport);
    await refresh();
    expect(published.at(-1)).toMatchObject({ status: 'error', error: { code: 'offline' } });
  });

  it('lets only the last check publish, whatever the order the answers come in', async () => {
    let open: () => void = () => {};
    let calls = 0;
    const fake = fakeTransport(OLLAMA);
    // The first question of the first check is slow; everything else answers at once.
    const transport: AiTransport = {
      ...fake.transport,
      get: (url, timeoutMs) => {
        const slow = calls++ === 0;
        const answer = fake.transport.get(url, timeoutMs);
        return slow
          ? new Promise((resolve) => {
              open = () => resolve({ status: 200, body: '{"version":"old"}' });
            })
          : answer;
      }
    };
    const { refresh, published } = setup({}, transport);
    const old = refresh();
    await refresh();
    open();
    await old;
    expect(published.filter((report) => report.status !== 'checking')).toEqual([
      { status: 'online', inspected: { version: '9', models: [{ id: 'a:1', canChat: true }] } }
    ]);
  });

  it('turns the assistant off at once, even with a check on its way', async () => {
    let enabled = true;
    let open: () => void = () => {};
    let calls = 0;
    const fake = fakeTransport(OLLAMA);
    const transport: AiTransport = {
      ...fake.transport,
      get: (url, timeoutMs) =>
        calls++ === 0
          ? new Promise((resolve) => {
              open = () => resolve({ status: 200, body: '{"version":"1"}' });
            })
          : fake.transport.get(url, timeoutMs)
    };
    const { refresh, published } = setup({ choices: () => ({ enabled }) }, transport);
    const pending = refresh();
    enabled = false;
    await refresh();
    open();
    await pending;
    expect(published.at(-1)).toEqual({ status: 'off' });
  });
});
