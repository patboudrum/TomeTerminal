/**
 * The talk as the screen sees it. It lives here, not in the screen: going to the journal and back
 * does not lose it. One talk per window, about one campaign.
 */
import { getCurrentCampaign } from '$lib/campaigns/service.svelte';
import type { OracleEntry } from '$lib/oracles/types';
import { actionOf, actionText, type ActionId } from '../actions/actions';
import { createConversation, EMPTY, type ConversationState } from './conversation';
import { NO_TICKS, tick, ticksOfKinds, type Ticks } from '../context/selection';
import { say } from '$lib/journal/send';
import { t } from '$lib/i18n';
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

/** Grows each time an action is staged: the screen takes the focus to the box. */
let staged = $state(0);
/** An action staged and not yet shown: the screen that shows it takes the focus to the box. */
let unseen = false;
export const getStaged = (): number => staged;
export function takeFocus(): boolean {
  const was = unseen;
  unseen = false;
  return was;
}

/**
 * Prepares an action: its question in the box and its context ticked. Nothing is sent: the player
 * reads, changes and sends. The talk so far is kept, so that an action can follow on from it.
 */
export function stageAction(id: ActionId, oracle?: OracleEntry): void {
  // Before the screen is opened, so that it does not take this for another campaign's leftovers.
  talkAbout(getCurrentCampaign()?.id);
  const action = actionOf(id);
  ticks = ticksOfKinds(action.kinds);
  draft = actionText(id, t, oracle && { entry: oracle, say });
  unseen = true;
  staged += 1;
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
