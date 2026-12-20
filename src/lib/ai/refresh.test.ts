import { describe, expect, it } from 'vitest';
import { createRefresh, type RefreshDeps } from './refresh';
import type { HttpGet, Report } from './types';

const TAGS = '{"models":[{"name":"a:1"}]}';

function setup(overrides: Partial<RefreshDeps> = {}, get?: HttpGet) {
  const published: Report[] = [];
  const asked: string[] = [];
  const answer: HttpGet = async (url) => {
    asked.push(url);
    return url.endsWith('/api/version')
      ? { status: 200, body: '{"version":"9"}' }
      : { status: 200, body: TAGS };
  };
  const refresh = createRefresh({
    choices: () => ({ enabled: true }),
    available: () => true,
    get: get ?? answer,
    publish: (report) => published.push(report),
    ...overrides
  });
  return { refresh, published, asked };
}

describe('createRefresh', () => {
  it('asks nothing while the assistant is off', async () => {
    const { refresh, published, asked } = setup({ choices: () => ({ enabled: false }) });
    await refresh();
    expect(published).toEqual([{ status: 'off' }]);
    expect(asked).toEqual([]);
    const second = setup({ choices: () => ({}) });
    await second.refresh();
    expect(second.published).toEqual([{ status: 'off' }]);
    expect(second.asked).toEqual([]);
  });

  it('checks the usual address, then reports', async () => {
    const { refresh, published, asked } = setup();
    await refresh();
    expect(asked).toEqual([
      'http://localhost:11434/api/version',
      'http://localhost:11434/api/tags'
    ]);
    expect(published).toEqual([
      { status: 'checking' },
      { status: 'online', version: '9', models: [{ id: 'a:1', canChat: true }] }
    ]);
  });

  it('checks the address the player gave, written loosely', async () => {
    const { refresh, asked } = setup({
      choices: () => ({ enabled: true, url: ' 192.168.1.5:11434/ ' })
    });
    await refresh();
    expect(asked[0]).toBe('http://192.168.1.5:11434/api/version');
  });

  it('says that an address is not one, without asking', async () => {
    const { refresh, published, asked } = setup({
      choices: () => ({ enabled: true, url: 'https://x' })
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
    const { refresh, published } = setup({}, () => Promise.reject('offline'));
    await refresh();
    expect(published.at(-1)).toMatchObject({ status: 'error', error: { code: 'offline' } });
  });

  it('lets only the last check publish, whatever the order the answers come in', async () => {
    let open: () => void = () => {};
    let calls = 0;
    // The first question of the first check is slow; everything else answers at once.
    const get: HttpGet = (url) => {
      const slow = calls++ === 0;
      const version = url.endsWith('/api/version');
      const reply = (name: string) => ({
        status: 200,
        body: version ? `{"version":"${name}"}` : TAGS
      });
      return slow
        ? new Promise((resolve) => {
            open = () => resolve(reply('old'));
          })
        : Promise.resolve(reply('new'));
    };
    const { refresh, published } = setup({}, get);
    const old = refresh();
    await refresh();
    // The old check answers now, too late.
    open();
    await old;
    expect(published.filter((report) => report.status !== 'checking')).toEqual([
      { status: 'online', version: 'new', models: [{ id: 'a:1', canChat: true }] }
    ]);
  });

  it('turns the assistant off at once, even with a check on its way', async () => {
    let enabled = true;
    let open: () => void = () => {};
    let calls = 0;
    const get: HttpGet = () =>
      calls++ === 0
        ? new Promise((resolve) => {
            open = () => resolve({ status: 200, body: '{"version":"1"}' });
          })
        : Promise.resolve({ status: 200, body: TAGS });
    const { refresh, published } = setup({ choices: () => ({ enabled }) }, get);
    const pending = refresh();
    enabled = false;
    await refresh();
    open();
    await pending;
    expect(published.at(-1)).toEqual({ status: 'off' });
  });
});
