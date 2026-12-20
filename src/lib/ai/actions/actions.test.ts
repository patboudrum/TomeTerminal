import { describe, expect, it } from 'vitest';
import type { Say } from '$lib/journal/results';
import type { OracleEntry } from '$lib/oracles/types';
import { PIECE_KINDS } from '../context/pieces';
import { ACTION_IDS, ACTIONS, actionOf, actionText, labelKey } from './actions';

const say: Say = {
  t: (key) => key,
  number: (value) => String(value)
};

const entry: OracleEntry = {
  id: 'o',
  askedAt: '',
  question: 'Le troll attaque-t-il ?',
  answer: { likelihood: 'even', chance: 50, roll: 40, answer: 'yes', event: false }
};

describe('actions', () => {
  it('has one action per id, asking only for kinds of context that exist', () => {
    expect(ACTIONS.map((action) => action.id)).toEqual([...ACTION_IDS]);
    for (const action of ACTIONS) {
      expect(action.kinds.every((kind) => PIECE_KINDS.includes(kind))).toBe(true);
      // The instructions of the campaign are the player's own words to the model: always asked.
      expect(action.kinds).toContain('instructions');
    }
  });

  it('wants the oracle result only for interpreting', () => {
    expect(ACTIONS.filter((action) => action.needsOracle).map((action) => action.id)).toEqual([
      'interpret'
    ]);
  });

  it('keeps the journal and the elements for the actions that need them', () => {
    expect(actionOf('summarize').kinds).toContain('journal');
    expect(actionOf('table').kinds).not.toContain('scene');
    expect(actionOf('npc').kinds).not.toContain('journal');
  });

  it('names its label and its question after the id', () => {
    expect(labelKey('npc')).toBe('ai.action.npc');
    expect(actionText('npc', say.t)).toBe('ai.action.npc.prompt');
  });

  it('writes an oracle result under the question, without quotation marks', () => {
    const text = actionText('interpret', say.t, { entry, say });
    expect(text.startsWith('ai.action.interpret.prompt\n\n')).toBe(true);
    expect(text).toContain('Le troll attaque-t-il ?');
    expect(text).not.toMatch(/^>/m);
  });
});
