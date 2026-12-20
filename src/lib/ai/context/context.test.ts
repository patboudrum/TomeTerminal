import { describe, expect, it } from 'vitest';
import type { CampaignElement, LoadedCampaign } from '$lib/campaigns/types';
import type { Roll } from '$lib/dice/history/store';
import type { JournalEntry } from '$lib/journal/types';
import type { OracleEntry } from '$lib/oracles/types';
import { pickEntries } from './journal';
import { buildPieces, clip, ELEMENT_LINES, PIECE_CHARS, type Words } from './pieces';
import { buildMessages, messagesTokens, systemText } from './prompt';
import { chosen, isOn, NO_TICKS, tick, ticksOfKinds, tokensOf } from './selection';
import { estimateTokens, gauge } from './tokens';

const words: Words = {
  t: (key, values) => (values ? `${key}${JSON.stringify(values)}` : key),
  number: (value) => `n${value}`,
  date: (iso) => `d${iso}`
};

const element = (over: Partial<CampaignElement>): CampaignElement => ({
  id: 'e',
  kind: 'character',
  name: 'Mira',
  formerNames: [],
  description: '',
  active: true,
  player: false,
  value: 0,
  size: 0,
  createdAt: '2026-12-13',
  ...over
});

const node = (id: string, children: never[] = []) => ({
  id,
  parentId: '',
  name: `name-${id}`,
  summary: `sum-${id}`,
  position: 0,
  createdAt: '',
  children
});

const campaign = (over: Partial<LoadedCampaign> = {}): LoadedCampaign => ({
  id: 'c',
  name: 'Terres',
  genre: 'Fantasy',
  system: '',
  language: 'fr-CA',
  skin: '',
  aiPrompt: 'Sois bref.',
  createdAt: '',
  archived: false,
  currentSceneId: 'sc',
  elements: [],
  media: [],
  tension: 0,
  scenarios: [{ ...node('a'), children: [{ ...node('s'), children: [node('sc')] }] } as never],
  ...over
});

const roll = (id: string, campaignId?: string): Roll => ({
  id,
  rolledAt: '2026-12-13',
  input: '2d6',
  result: { notation: '2d6', mode: 'sum', terms: [], total: 7, truncated: false },
  ...(campaignId && { context: { campaignId, campaign: 'x' } })
});

const oracle: OracleEntry = {
  id: 'o',
  askedAt: '2026-12-13',
  question: 'Le pont tient-il ?',
  answer: { likelihood: 'even', chance: 50, roll: 40, answer: 'yes', event: false }
};

const entry = (id: string, over: Partial<JournalEntry> = {}): JournalEntry => ({
  id,
  title: '',
  body: `corps ${id}`,
  storyId: '',
  tags: [],
  createdAt: '2026-12-14',
  updatedAt: '2026-12-14',
  ...over
});

describe('tokens', () => {
  it('estimates high, and says nothing of nothing', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcdefg')).toBe(2);
    expect(estimateTokens('abcdefgh')).toBe(3);
  });

  it('reads the window: ok, near, over, or unknown', () => {
    expect(gauge(100, undefined)).toEqual({ status: 'unknown' });
    expect(gauge(100, 0)).toEqual({ status: 'unknown' });
    expect(gauge(100, 1000)).toEqual({ status: 'ok', tokens: 100, window: 1000 });
    expect(gauge(601, 1000).status).toBe('near');
    // A quarter of the window is kept for the answer.
    expect(gauge(750, 1000).status).toBe('near');
    expect(gauge(751, 1000).status).toBe('over');
  });
});

describe('clip', () => {
  it('leaves a short text and cuts a long one at the end of a line', () => {
    expect(clip('  court  ')).toEqual({ text: 'court', truncated: false });
    expect(clip('aaaa\nbbbb\ncccc', 10)).toEqual({ text: 'aaaa\nbbbb …', truncated: true });
  });

  it('cuts in a line when the line is the whole text', () => {
    expect(clip('x'.repeat(20), 10)).toEqual({ text: `${'x'.repeat(10)} …`, truncated: true });
    // A newline too early is no place to stop: little would be left.
    expect(clip('a\n' + 'b'.repeat(30), 10).text).toBe(`a\n${'b'.repeat(8)} …`);
  });
});

describe('buildPieces', () => {
  it('offers instructions, campaign and scene ticked, and the rest not', () => {
    const pieces = buildPieces(
      { campaign: campaign(), rolls: [roll('r', 'c')], oracles: [oracle], journal: [entry('j')] },
      words
    );
    expect(pieces.map((p) => [p.id, p.on])).toEqual([
      ['instructions', true],
      ['campaign', true],
      ['scene', true],
      ['rolls', false],
      ['oracles', false],
      ['journal:j', false]
    ]);
    expect(pieces[0]!.text).toBe('Sois bref.');
    expect(pieces[1]!.text).toContain('ai.context.name : Terres');
    expect(pieces[1]!.text).toContain('ai.context.genre : Fantasy');
    expect(pieces[1]!.text).not.toContain('ai.context.system');
    expect(pieces[2]!.text).toBe(
      'ai.context.scenario : name-a — sum-a\nai.context.session : name-s — sum-s\nai.context.scene : name-sc — sum-sc'
    );
    expect(pieces[5]!.title).toBe('journal.untitled{"date":"d2026-12-14"}');
    expect(pieces.every((p) => p.tokens === estimateTokens(p.text))).toBe(true);
  });

  it('keeps only the rolls of this campaign, and only the latest ones', () => {
    const rolls = [
      roll('free'),
      roll('other', 'z'),
      ...Array.from({ length: 12 }, (_, i) => roll(`r${i}`, 'c'))
    ];
    const [mine] = buildPieces(
      { campaign: campaign(), rolls, oracles: [], journal: [] },
      words
    ).filter((p) => p.kind === 'rolls');
    expect(mine!.text.split('\n')).toHaveLength(10);
    // Outside a campaign, the rolls made outside a campaign.
    const free = buildPieces({ rolls, oracles: [], journal: [] }, words);
    expect(free).toHaveLength(1);
    expect(free[0]!.text.split('\n')).toHaveLength(1);
  });

  it('names the active elements by kind, with the level of clocks and gauges', () => {
    const elements = [
      element({ id: '1', name: 'Mira', description: ' une  voleuse\ntimide ' }),
      element({ id: '2', name: 'Retard', kind: 'clock', value: 2, size: 6 }),
      element({ id: '3', name: 'Oublié', active: false }),
      element({ id: '4', name: 'Fer', kind: 'item' })
    ];
    const piece = buildPieces(
      { campaign: campaign({ elements }), rolls: [], oracles: [], journal: [] },
      words
    ).find((p) => p.kind === 'elements')!;
    expect(piece.title).toBe('ai.context.elements{"count":"n3"}');
    expect(piece.text).toBe(
      'elements.character.title\n- Mira : une voleuse timide\n\nelements.item.title\n- Fer\n\nelements.clock.title\n- Retard (2/6)'
    );
    expect(piece.on).toBe(false);
  });

  it('keeps the elements to a number of lines', () => {
    const elements = Array.from({ length: ELEMENT_LINES + 5 }, (_, i) =>
      element({ id: `${i}`, name: `N${i}` })
    );
    const piece = buildPieces(
      { campaign: campaign({ elements }), rolls: [], oracles: [], journal: [] },
      words
    ).find((p) => p.kind === 'elements')!;
    expect(piece.text.split('\n')).toHaveLength(ELEMENT_LINES + 1);
  });

  it('leaves out what is empty, and tells a cut text', () => {
    const bare = buildPieces(
      {
        campaign: campaign({
          aiPrompt: ' ',
          name: '',
          genre: '',
          language: '',
          currentSceneId: ''
        }),
        rolls: [],
        oracles: [],
        journal: []
      },
      words
    );
    expect(bare.map((p) => p.id)).toEqual([]);
    const long = buildPieces(
      {
        campaign: campaign({ aiPrompt: 'x'.repeat(PIECE_CHARS + 1) }),
        rolls: [],
        oracles: [],
        journal: []
      },
      words
    );
    expect(long[0]!.truncated).toBe(true);
    const entries = buildPieces(
      {
        rolls: [],
        oracles: [],
        journal: [
          entry('a', { title: 'Le pont', body: 'x'.repeat(4000) }),
          ...'bcdef'.split('').map((id) => entry(id))
        ]
      },
      words
    );
    expect(entries).toHaveLength(4);
    expect(entries[0]!.title).toBe('Le pont');
    expect(entries[0]!.text.startsWith('# Le pont\n\n')).toBe(true);
    expect(entries[0]!.truncated).toBe(true);
  });

  it('writes an oracle consultation without its quotation marks', () => {
    const [piece] = buildPieces({ rolls: [], oracles: [oracle], journal: [] }, words);
    expect(piece!.text.startsWith('>')).toBe(false);
    expect(piece!.text).toContain('Le pont tient-il ?');
  });
});

describe('selection', () => {
  const pieces = buildPieces(
    { campaign: campaign(), rolls: [], oracles: [oracle], journal: [] },
    words
  );

  it('follows the default until the player ticks, and keeps what was ticked', () => {
    const none = NO_TICKS;
    expect(chosen(pieces, none).map((p) => p.id)).toEqual(['instructions', 'campaign', 'scene']);
    const ticks = tick(tick(none, 'oracles', true), 'campaign', false);
    expect(none.ids.size).toBe(0);
    expect(chosen(pieces, ticks).map((p) => p.id)).toEqual(['instructions', 'scene', 'oracles']);
    expect(isOn(pieces[0]!, ticks)).toBe(true);
    expect(tokensOf(chosen(pieces, ticks))).toBe(
      pieces.filter((p) => p.id !== 'campaign').reduce((sum, p) => sum + p.tokens, 0)
    );
  });

  it('ticks by kind for an action, and a tick by hand wins over it', () => {
    const asked = ticksOfKinds(['instructions', 'oracles']);
    expect(chosen(pieces, asked).map((p) => p.id)).toEqual(['instructions', 'oracles']);
    const by_hand = tick(asked, 'scene', true);
    expect(chosen(pieces, by_hand).map((p) => p.id)).toEqual(['instructions', 'scene', 'oracles']);
    // The kinds survive a tick by hand, and a new action starts again from nothing by hand.
    expect(by_hand.kinds).toBe(asked.kinds);
    expect(ticksOfKinds([]).ids.size).toBe(0);
  });
});

describe('prompt', () => {
  const pieces = buildPieces({ campaign: campaign(), rolls: [], oracles: [], journal: [] }, words);

  it('puts the instructions first, as they are, and titles the rest', () => {
    const text = systemText(pieces, 'RÈGLES');
    expect(text.startsWith('RÈGLES\n\nSois bref.\n\n## ai.context.campaign\n')).toBe(true);
    expect(systemText([], '  ')).toBe('');
  });

  it('asks with the system message, the talk so far and the question', () => {
    const messages = buildMessages(
      'SYS',
      [
        { role: 'user', text: 'a' },
        { role: 'assistant', text: 'b' }
      ],
      'c'
    );
    expect(messages).toEqual([
      { role: 'system', content: 'SYS' },
      { role: 'user', content: 'a' },
      { role: 'assistant', content: 'b' },
      { role: 'user', content: 'c' }
    ]);
    expect(buildMessages(' ', [], 'c')).toEqual([{ role: 'user', content: 'c' }]);
    expect(messagesTokens(messages)).toBe(4);
  });
});

describe('pickEntries', () => {
  const summary = (id: string, storyId = '') => ({
    id,
    title: '',
    storyId,
    tags: [],
    createdAt: '',
    updatedAt: ''
  });

  it('puts the scene first, then the latest, up to the limit', () => {
    const all = ['1', '2', '3', '4', '5'].map((id) => summary(id, id === '4' ? 'sc' : ''));
    expect(pickEntries(all, 'sc', 3).map((e) => e.id)).toEqual(['4', '1', '2']);
    expect(pickEntries(all, '').map((e) => e.id)).toEqual(['1', '2', '3', '4']);
    expect(pickEntries([], 'sc')).toEqual([]);
  });
});
