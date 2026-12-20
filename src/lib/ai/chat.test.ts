import { describe, expect, it } from 'vitest';
import { collectChat } from './chat';
import { AiError, type AiProvider, type ChatEvent, type ChatRequest } from './types';

const request: ChatRequest = { model: 'm', messages: [] };

function providerOf(run: (signal?: AbortSignal) => AsyncGenerator<ChatEvent>): AiProvider {
  return {
    kind: 'ollama',
    baseUrl: 'http://x',
    inspect: async () => ({ models: [] }),
    chat: (_request, signal) => run(signal)
  };
}

describe('collectChat', () => {
  it('gathers the words and tells the text so far after each one', async () => {
    const heard: string[] = [];
    const outcome = await collectChat(
      providerOf(async function* () {
        yield { type: 'text', text: 'Bon' };
        yield { type: 'text', text: 'jour' };
        yield { type: 'done', usage: { promptTokens: 1, completionTokens: 2 } };
      }),
      request,
      new AbortController().signal,
      (text) => heard.push(text)
    );
    expect(heard).toEqual(['Bon', 'Bonjour']);
    expect(outcome).toEqual({
      status: 'done',
      text: 'Bonjour',
      usage: { promptTokens: 1, completionTokens: 2 }
    });
  });

  it('is done without counts when the provider gave none, and with no words when none came', async () => {
    const outcome = await collectChat(
      providerOf(async function* () {
        yield { type: 'done' };
      }),
      request,
      new AbortController().signal
    );
    expect(outcome).toEqual({ status: 'done', text: '' });
  });

  it('keeps the words that came before an error', async () => {
    const outcome = await collectChat(
      providerOf(async function* () {
        yield { type: 'text', text: 'Bon' };
        throw new AiError('quota', 429, 'slow');
      }),
      request,
      new AbortController().signal
    );
    expect(outcome).toMatchObject({
      status: 'error',
      text: 'Bon',
      error: { code: 'quota', status: 429 }
    });
  });

  it('reads anything thrown that is not ours as a failure', async () => {
    const outcome = await collectChat(
      providerOf(async function* () {
        yield { type: 'text', text: 'a' };
        throw new TypeError('x');
      }),
      request,
      new AbortController().signal
    );
    expect(outcome).toMatchObject({ status: 'error', error: { code: 'failed' } });
  });

  it('is interrupted when the events end without a `done`', async () => {
    const outcome = await collectChat(
      providerOf(async function* () {
        yield { type: 'text', text: 'a' };
      }),
      request,
      new AbortController().signal
    );
    expect(outcome).toMatchObject({ status: 'error', text: 'a', error: { code: 'interrupted' } });
  });

  it('is cancelled when aborted, whether the events just stop, a `done` comes late or an error does', async () => {
    const ends: ((controller: AbortController) => AsyncGenerator<ChatEvent>)[] = [
      async function* (controller) {
        yield { type: 'text', text: 'a' };
        controller.abort();
      },
      async function* (controller) {
        yield { type: 'text', text: 'a' };
        controller.abort();
        yield { type: 'done' };
      },
      async function* (controller) {
        yield { type: 'text', text: 'a' };
        controller.abort();
        throw new AiError('offline');
      }
    ];
    for (const end of ends) {
      const controller = new AbortController();
      const outcome = await collectChat(
        providerOf(() => end(controller)),
        request,
        controller.signal
      );
      expect(outcome).toEqual({ status: 'cancelled', text: 'a' });
    }
  });
});
