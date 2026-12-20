import { describe, expect, it } from 'vitest';
import { AiError, type AiProvider, type ChatEvent, type ChatRequest } from '../types';
import {
  createConversation,
  EMPTY,
  history,
  TURN_LIMIT,
  type ConversationState
} from './conversation';

function providerOf(
  run: (request: ChatRequest, signal?: AbortSignal) => AsyncGenerator<ChatEvent>,
  seen: ChatRequest[] = []
): AiProvider {
  return {
    kind: 'ollama',
    baseUrl: 'http://x',
    inspect: async () => ({ models: [] }),
    chat: (request, signal) => {
      seen.push(request);
      return run(request, signal);
    }
  };
}

const answer = (text: string) =>
  providerOf(async function* () {
    yield { type: 'text', text };
    yield { type: 'done', usage: { promptTokens: 3, completionTokens: 4 } };
  });

function started() {
  const states: ConversationState[] = [];
  const conversation = createConversation((state) => states.push(state));
  return { conversation, states };
}

describe('history', () => {
  it('keeps each question with its answer, and drops what got no word', () => {
    const turn = (role: 'user' | 'assistant', text: string) => ({ id: text, role, text });
    expect(
      history([
        turn('user', 'q1'),
        turn('assistant', 'a1'),
        turn('user', 'q2'),
        turn('assistant', ''),
        turn('user', 'q3'),
        turn('assistant', 'a3')
      ])
    ).toEqual([
      { role: 'user', text: 'q1' },
      { role: 'assistant', text: 'a1' },
      { role: 'user', text: 'q3' },
      { role: 'assistant', text: 'a3' }
    ]);
    expect(history([turn('user', 'alone')])).toEqual([]);
  });
});

describe('conversation', () => {
  it('asks, shows the words as they come, and keeps the end', async () => {
    const { conversation, states } = started();
    const seen: ChatRequest[] = [];
    const provider = providerOf(async function* () {
      yield { type: 'text', text: 'Bon' };
      yield { type: 'text', text: 'jour' };
      yield { type: 'done', usage: { promptTokens: 3, completionTokens: 4 } };
    }, seen);
    await conversation.send({ provider, model: 'm', system: 'SYS', question: ' Salut ' });
    expect(seen[0]).toEqual({
      model: 'm',
      messages: [
        { role: 'system', content: 'SYS' },
        { role: 'user', content: 'Salut' }
      ]
    });
    expect(states[0]!.running).toBe(true);
    expect(states.map((s) => s.turns[1]?.text)).toContain('Bon');
    const end = conversation.state();
    expect(end.running).toBe(false);
    expect(end.turns.map((t) => [t.role, t.text, t.end])).toEqual([
      ['user', 'Salut', undefined],
      ['assistant', 'Bonjour', 'done']
    ]);
    expect(end.turns[1]!.usage).toEqual({ promptTokens: 3, completionTokens: 4 });
    // The answer remembers who wrote it, even if the model is changed afterwards.
    expect(end.turns[1]!.model).toBe('m');
    expect(end.turns[0]!.model).toBeUndefined();
  });

  it('sends the talk so far with the next question, and the context of that moment', async () => {
    const { conversation } = started();
    const seen: ChatRequest[] = [];
    const provider = providerOf(async function* () {
      yield { type: 'text', text: 'ok' };
      yield { type: 'done' };
    }, seen);
    await conversation.send({ provider, model: 'm', system: 'A', question: 'un' });
    await conversation.send({ provider, model: 'm', system: '', question: 'deux' });
    expect(seen[1]!.messages).toEqual([
      { role: 'user', content: 'un' },
      { role: 'assistant', content: 'ok' },
      { role: 'user', content: 'deux' }
    ]);
    expect(conversation.state().turns[3]!.usage).toBeUndefined();
  });

  it('does nothing for an empty question, or while an answer is coming', async () => {
    const { conversation, states } = started();
    await conversation.send({ provider: answer('x'), model: 'm', system: '', question: '   ' });
    expect(states).toEqual([]);
    let release = () => {};
    const slow = providerOf(async function* () {
      await new Promise<void>((resolve) => (release = resolve));
      yield { type: 'done' };
    });
    const first = conversation.send({ provider: slow, model: 'm', system: '', question: 'a' });
    await conversation.send({ provider: answer('x'), model: 'm', system: '', question: 'b' });
    expect(conversation.state().turns).toHaveLength(2);
    release();
    await first;
    expect(conversation.state().running).toBe(false);
  });

  it('stops an answer and keeps what had come', async () => {
    const { conversation } = started();
    const provider = providerOf(async function* (_request, signal) {
      yield { type: 'text', text: 'début' };
      await new Promise<void>((resolve) => signal?.addEventListener('abort', () => resolve()));
    });
    const sent = conversation.send({ provider, model: 'm', system: '', question: 'q' });
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    conversation.stop();
    await sent;
    const last = conversation.state().turns[1]!;
    expect([last.text, last.end]).toEqual(['début', 'cancelled']);
    expect(conversation.state().running).toBe(false);
  });

  it('says why an answer failed, and keeps the words that had come', async () => {
    const { conversation } = started();
    const provider = providerOf(async function* () {
      yield { type: 'text', text: 'mi' };
      throw new AiError('quota');
    });
    await conversation.send({ provider, model: 'm', system: '', question: 'q' });
    const last = conversation.state().turns[1]!;
    expect([last.text, last.end, last.error?.code]).toEqual(['mi', 'error', 'quota']);
  });

  it('forgets the talk, and what was still coming does not come back', async () => {
    const { conversation } = started();
    let release = () => {};
    const slow = providerOf(async function* () {
      yield { type: 'text', text: 'tard' };
      await new Promise<void>((resolve) => (release = resolve));
      // A provider that does not hear the stop goes on.
      yield { type: 'text', text: ' après' };
      yield { type: 'done' };
    });
    const sent = conversation.send({ provider: slow, model: 'm', system: '', question: 'q' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    conversation.clear();
    release();
    await sent;
    expect(conversation.state()).toBe(EMPTY);
    // Nothing to stop in a talk with nothing going on.
    conversation.stop();
  });

  it('takes back the last exchange to ask it again', async () => {
    const { conversation } = started();
    expect(conversation.retract()).toBeUndefined();
    await conversation.send({ provider: answer('r'), model: 'm', system: '', question: 'q1' });
    await conversation.send({ provider: answer('r'), model: 'm', system: '', question: 'q2' });
    expect(conversation.retract()).toBe('q2');
    expect(conversation.state().turns.map((t) => t.text)).toEqual(['q1', 'r']);
    // The last turn is an answer only after a question: a lone question is not taken back.
    let release = () => {};
    const slow = providerOf(async function* () {
      await new Promise<void>((resolve) => (release = resolve));
      yield { type: 'done' };
    });
    const sent = conversation.send({ provider: slow, model: 'm', system: '', question: 'q3' });
    expect(conversation.retract()).toBeUndefined();
    release();
    await sent;
  });

  it('keeps the talk to a number of turns', async () => {
    const { conversation } = started();
    for (let i = 0; i < TURN_LIMIT / 2 + 3; i += 1) {
      await conversation.send({ provider: answer('r'), model: 'm', system: '', question: `q${i}` });
    }
    const { turns } = conversation.state();
    expect(turns).toHaveLength(TURN_LIMIT);
    expect(turns[0]!.role).toBe('user');
  });
});
