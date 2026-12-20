/**
 * A talk with the assistant: the turns, and the one answer being written. No Svelte here: the
 * screen is told of every change and keeps the state it is given.
 */
import { collectChat } from '../chat';
import { buildMessages, type Said } from '../context/prompt';
import { AiError, type AiProvider, type Usage } from '../types';

export interface Turn {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly text: string;
  /** For an answer: the model that wrote it, as it was when it was asked. */
  readonly model?: string;
  /** For an answer: how it ended; absent while it is being written. */
  readonly end?: 'done' | 'cancelled' | 'error';
  readonly error?: AiError;
  readonly usage?: Usage;
}

export interface ConversationState {
  readonly turns: readonly Turn[];
  readonly running: boolean;
}

export const EMPTY: ConversationState = { turns: [], running: false };

/** The most turns kept: an old talk is not a reason for memory to grow without end. */
export const TURN_LIMIT = 200;

/**
 * What goes back to the model: each question with the answer it got. A question that got no word
 * (an error, a stop at once) is not told again; asking it again is the player's to do.
 */
export function history(turns: readonly Turn[]): Said[] {
  const said: Said[] = [];
  for (let at = 0; at + 1 < turns.length; at += 2) {
    const [asked, answered] = [turns[at]!, turns[at + 1]!];
    if (answered.text.trim() === '') continue;
    said.push({ role: 'user', text: asked.text }, { role: 'assistant', text: answered.text });
  }
  return said;
}

export interface Ask {
  readonly provider: AiProvider;
  readonly model: string;
  /** The system message, made from the pieces ticked at this moment. */
  readonly system: string;
  readonly question: string;
}

export function createConversation(onChange: (state: ConversationState) => void) {
  let state = EMPTY;
  let controller: AbortController | null = null;

  const set = (next: ConversationState) => {
    state = next;
    onChange(state);
  };
  const patchLast = (change: Partial<Turn>) =>
    set({
      ...state,
      turns: state.turns.map((turn, index) =>
        index === state.turns.length - 1 ? { ...turn, ...change } : turn
      )
    });

  async function send({ provider, model, system, question }: Ask): Promise<void> {
    const text = question.trim();
    if (state.running || text === '') return;
    const own = new AbortController();
    controller = own;
    const before = history(state.turns);
    const turns = [
      ...state.turns,
      { id: crypto.randomUUID(), role: 'user' as const, text },
      { id: crypto.randomUUID(), role: 'assistant' as const, text: '', model }
    ].slice(-TURN_LIMIT);
    set({ turns, running: true });
    const outcome = await collectChat(
      provider,
      { model, messages: buildMessages(system, before, text) },
      own.signal,
      (so_far) => {
        if (controller === own) patchLast({ text: so_far });
      }
    );
    // `clear` may have come while this waited: nothing of this answer belongs to the new talk.
    if (controller !== own) return;
    controller = null;
    patchLast({
      text: outcome.text,
      end: outcome.status,
      ...(outcome.status === 'error' && { error: outcome.error }),
      ...(outcome.status === 'done' && outcome.usage && { usage: outcome.usage })
    });
    set({ ...state, running: false });
  }

  return {
    state: () => state,
    send,
    /** Ends the answer being written; what came stays. */
    stop: () => controller?.abort(),
    /** Forgets the talk, and what was still coming with it. */
    clear: () => {
      controller?.abort();
      controller = null;
      set(EMPTY);
    },
    /** Takes off the last exchange, to ask it again. Returns the question. */
    retract: (): string | undefined => {
      if (state.running) return undefined;
      const last = state.turns.at(-1);
      const asked = state.turns.at(-2);
      if (last?.role !== 'assistant' || asked?.role !== 'user') return undefined;
      set({ ...state, turns: state.turns.slice(0, -2) });
      return asked.text;
    }
  };
}

export type Conversation = ReturnType<typeof createConversation>;
