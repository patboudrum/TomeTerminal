import { describe, expect, it } from 'vitest';
import { clearKey, hasKey, keyState, saveKey, type KeyApi } from './keys';

function api(overrides: Partial<KeyApi> = {}): KeyApi & { saved: unknown[] } {
  const saved: unknown[] = [];
  return {
    saved,
    status: async () => 'saved',
    save: async (...args) => void saved.push(args),
    clear: async () => undefined,
    ...overrides
  };
}

describe('hasKey', () => {
  it('is for the online providers and the servers that may ask, not for Ollama', () => {
    expect(hasKey('openai')).toBe(true);
    expect(hasKey('openrouter')).toBe(true);
    expect(hasKey('ollama')).toBe(false);
  });
});

describe('keyState', () => {
  it.each(['none', 'saved', 'otherAddress', 'unavailable'])('passes %s on', async (state) => {
    expect(await keyState(api({ status: async () => state }), 'openai', 'http://x')).toBe(state);
  });

  it('takes what it does not know, or a failure, for unavailable', async () => {
    expect(await keyState(api({ status: async () => 'sk-secret' }), 'openai', 'http://x')).toBe(
      'unavailable'
    );
    const broken = api({ status: () => Promise.reject('failed') });
    expect(await keyState(broken, 'openai', 'http://x')).toBe('unavailable');
  });
});

describe('saveKey', () => {
  it('trims what was typed (a pasted key often has a newline)', async () => {
    const native = api();
    expect(await saveKey(native, 'openrouter', 'https://openrouter.ai/api/v1', ' sk-1\n')).toEqual({
      ok: true
    });
    expect(native.saved).toEqual([['openrouter', 'https://openrouter.ai/api/v1', 'sk-1']]);
  });

  it.each(['insecureKey', 'invalidKey', 'unavailable', 'invalidUrl'])(
    'tells %s as it is',
    async (code) => {
      const outcome = await saveKey(api({ save: () => Promise.reject(code) }), 'openai', 'x', 'k');
      expect(outcome).toMatchObject({ ok: false, error: { code } });
    }
  );

  it('takes any other failure for failed', async () => {
    const outcome = await saveKey(
      api({ save: () => Promise.reject(new Error('boom')) }),
      'openai',
      'x',
      'k'
    );
    expect(outcome).toMatchObject({ ok: false, error: { code: 'failed' } });
  });
});

describe('clearKey', () => {
  it('forgets, or says why not', async () => {
    expect(await clearKey(api(), 'openai')).toEqual({ ok: true });
    const outcome = await clearKey(api({ clear: () => Promise.reject('unavailable') }), 'openai');
    expect(outcome).toMatchObject({ ok: false, error: { code: 'unavailable' } });
  });
});
