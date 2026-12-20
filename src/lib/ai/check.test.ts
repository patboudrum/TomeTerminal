import { describe, expect, it } from 'vitest';
import { checkProvider, chosenModel } from './check';
import { AiError, type AiProvider, type ModelInfo } from './types';

const model = (id: string, canChat = true): ModelInfo => ({ id, canChat });

function provider(overrides: Partial<AiProvider>): AiProvider {
  return {
    kind: 'ollama',
    baseUrl: 'http://localhost:11434',
    inspect: async () => ({ version: '1.2.3', models: [model('a')] }),
    // eslint-disable-next-line require-yield
    async *chat() {
      throw new Error('not used');
    },
    ...overrides
  };
}

describe('checkProvider', () => {
  it('reports a provider that answers', async () => {
    expect(await checkProvider(provider({}))).toEqual({
      status: 'online',
      inspected: { version: '1.2.3', models: [model('a')] }
    });
  });

  it('reports an online provider with no model at all, or no version', async () => {
    expect(await checkProvider(provider({ inspect: async () => ({ models: [] }) }))).toEqual({
      status: 'online',
      inspected: { models: [] }
    });
  });

  it('reports the error', async () => {
    const report = await checkProvider(
      provider({ inspect: () => Promise.reject(new AiError('http', 503)) })
    );
    expect(report).toMatchObject({ status: 'error', error: { code: 'http', status: 503 } });
  });

  it('never throws, whatever the provider throws', async () => {
    const report = await checkProvider(
      provider({ inspect: () => Promise.reject(new TypeError('x')) })
    );
    expect(report).toMatchObject({ status: 'error', error: { code: 'failed' } });
  });
});

describe('chosenModel', () => {
  const models = [model('a'), model('embed', false)];

  it('is none until the player chooses', () => {
    expect(chosenModel(models, undefined)).toEqual({ kind: 'none' });
    expect(chosenModel(models, '')).toEqual({ kind: 'none' });
  });

  it('finds the model that was chosen', () => {
    expect(chosenModel(models, 'a')).toEqual({ kind: 'chosen', model: model('a') });
  });

  it('says that the chosen model is gone', () => {
    expect(chosenModel(models, 'gone:1b')).toEqual({ kind: 'missing', id: 'gone:1b' });
    expect(chosenModel([], 'a')).toEqual({ kind: 'missing', id: 'a' });
  });

  it('says that the chosen model cannot write', () => {
    expect(chosenModel(models, 'embed')).toEqual({
      kind: 'cannotChat',
      model: model('embed', false)
    });
  });
});
