/**
 * The actions of the assistant (ADR-058): a question already written, and the pieces of context it
 * needs already ticked. An action never sends anything: it fills the box and the ticks, and the
 * player reads, changes, and sends.
 */
import type { MessageKey } from '$lib/i18n';
import { oracleBlock, type Say } from '$lib/journal/results';
import type { OracleEntry } from '$lib/oracles/types';
import { unquote, type PieceKind } from '../context/pieces';

export const ACTION_IDS = ['interpret', 'develop', 'npc', 'place', 'table', 'summarize'] as const;
export type ActionId = (typeof ACTION_IDS)[number];

export interface Action {
  readonly id: ActionId;
  /** What the action needs to know, and nothing more. */
  readonly kinds: readonly PieceKind[];
  /** The question takes a result of the oracle. */
  readonly needsOracle: boolean;
}

const WHO: readonly PieceKind[] = ['instructions', 'campaign', 'scene'];

export const ACTIONS: readonly Action[] = [
  { id: 'interpret', kinds: WHO, needsOracle: true },
  { id: 'develop', kinds: [...WHO, 'elements', 'journal'], needsOracle: false },
  { id: 'npc', kinds: [...WHO, 'elements'], needsOracle: false },
  { id: 'place', kinds: [...WHO, 'elements'], needsOracle: false },
  { id: 'table', kinds: ['instructions', 'campaign'], needsOracle: false },
  { id: 'summarize', kinds: [...WHO, 'journal'], needsOracle: false }
];

export const actionOf = (id: ActionId): Action => ACTIONS.find((action) => action.id === id)!;

export const labelKey = (id: ActionId): MessageKey => `ai.action.${id}`;

/**
 * What goes into the box. An oracle result is written into the question itself, where the player
 * sees it and can change it.
 */
export function actionText(
  id: ActionId,
  t: Say['t'],
  oracle?: { readonly entry: OracleEntry; readonly say: Say }
): string {
  const question = t(`ai.action.${id}.prompt`);
  if (!oracle) return question;
  return `${question}\n\n${unquote(oracleBlock(oracle.entry, oracle.say))}`;
}
