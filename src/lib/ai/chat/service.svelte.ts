/**
 * The talk as the screen sees it. It lives here, not in the screen: going to the journal and back
 * does not lose it. One talk per window, about one campaign.
 */
import { createConversation, EMPTY, type ConversationState } from './conversation';
import { NO_TICKS, tick, type Ticks } from '../context/selection';
import type { AiProvider } from '../types';

let state = $state.raw<ConversationState>(EMPTY);
let ticks = $state.raw<Ticks>(NO_TICKS);
let draft = $state('');
/** `null` until the screen first says which campaign it is about. */
let about: string | undefined | null = null;

const conversation = createConversation((next) => {
  state = next;
});

export const getTalk = (): ConversationState => state;
export const getTicks = (): Ticks => ticks;
export const getDraft = (): string => draft;
export const setDraft = (text: string): void => {
  draft = text;
};

export function setTick(id: string, on: boolean): void {
  ticks = tick(ticks, id, on);
}

/** Another campaign is another story: its talk and its choices do not carry over. */
export function talkAbout(campaignId: string | undefined): void {
  if (campaignId === about) return;
  if (about !== null) {
    conversation.clear();
    ticks = NO_TICKS;
    draft = '';
  }
  about = campaignId;
}

export function ask(provider: AiProvider, model: string, system: string): Promise<void> {
  if (state.running || draft.trim() === '') return Promise.resolve();
  const question = draft;
  draft = '';
  return conversation.send({ provider, model, system, question });
}

/** Takes the last exchange back into the box, to change it and ask again. */
export function retract(): void {
  const question = conversation.retract();
  if (question !== undefined) draft = question;
}

export const stopTalk = (): void => conversation.stop();
export const clearTalk = (): void => conversation.clear();
