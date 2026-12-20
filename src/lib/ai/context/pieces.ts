/**
 * What the assistant may be told about the game, as pieces the player ticks one by one before
 * anything is sent (ADR-057). Pure: the screen reads the data, this makes the text.
 */
import { currentScene } from '$lib/campaigns/story';
import { ELEMENT_KINDS, type LoadedCampaign } from '$lib/campaigns/types';
import type { Roll } from '$lib/dice/history/store';
import type { MessageKey, MessageValues } from '$lib/i18n';
import { entryName } from '$lib/journal/name';
import { oracleBlock, rollBlock, type Say } from '$lib/journal/results';
import type { JournalEntry } from '$lib/journal/types';
import type { OracleEntry } from '$lib/oracles/types';
import { estimateTokens } from './tokens';

export const PIECE_KINDS = [
  'instructions',
  'campaign',
  'scene',
  'elements',
  'rolls',
  'oracles',
  'journal'
] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];

export interface Piece {
  /** Stable while the data does not change: the player's ticks are kept by it. */
  readonly id: string;
  readonly kind: PieceKind;
  /** What the list shows. */
  readonly title: string;
  /** What is sent, as it is sent. */
  readonly text: string;
  readonly tokens: number;
  /** Cut short to stay within `PIECE_CHARS`. */
  readonly truncated: boolean;
  /** Ticked when the screen opens. What is private to the game stays off until chosen. */
  readonly on: boolean;
}

/** What a piece may hold, whatever it is. */
export const PIECE_CHARS = 6000;
export const ELEMENT_LINES = 40;
export const RECENT_RESULTS = 10;
export const JOURNAL_PIECES = 4;

/** What the screen read. */
export interface ContextSource {
  readonly campaign?: LoadedCampaign | undefined;
  /** Latest first, as the history keeps them. */
  readonly rolls: readonly Roll[];
  readonly oracles: readonly OracleEntry[];
  /** Whole entries, latest first. */
  readonly journal: readonly JournalEntry[];
}

export interface Words {
  readonly t: (key: MessageKey, values?: MessageValues) => string;
  readonly number: (value: number) => string;
  /** A date and a time, for an entry. */
  readonly date: (iso: string) => string;
}

/** Cuts at the end of a line when it can: half a sentence is still read, half a word is not. */
export function clip(text: string, limit = PIECE_CHARS): { text: string; truncated: boolean } {
  const whole = text.trim();
  if (whole.length <= limit) return { text: whole, truncated: false };
  const cut = whole.slice(0, limit);
  const line = cut.lastIndexOf('\n');
  return { text: `${(line > limit / 2 ? cut.slice(0, line) : cut).trimEnd()} …`, truncated: true };
}

function piece(
  id: string,
  kind: PieceKind,
  title: string,
  body: string,
  on: boolean,
  limit?: number
): Piece | undefined {
  const { text, truncated } = clip(body, limit);
  return text === ''
    ? undefined
    : { id, kind, title, text, tokens: estimateTokens(text), truncated, on };
}

const line = (label: string, value: string) =>
  value.trim() === '' ? '' : `${label} : ${value.trim()}`;

function campaignPieces(campaign: LoadedCampaign, w: Words): (Piece | undefined)[] {
  const { t } = w;
  const facts = [
    line(t('ai.context.name'), campaign.name),
    line(t('ai.context.genre'), campaign.genre),
    line(t('ai.context.system'), campaign.system),
    line(t('ai.context.language'), campaign.language)
  ]
    .filter(Boolean)
    .join('\n');
  const placed = currentScene(campaign);
  const where = placed
    ? [
        line(
          t('ai.context.scenario'),
          [placed.scenario.name, placed.scenario.summary].filter(Boolean).join(' — ')
        ),
        line(
          t('ai.context.session'),
          [placed.session.name, placed.session.summary].filter(Boolean).join(' — ')
        ),
        line(
          t('ai.context.scene'),
          [placed.scene.name, placed.scene.summary].filter(Boolean).join(' — ')
        )
      ]
        .filter(Boolean)
        .join('\n')
    : '';
  const active = campaign.elements.filter((element) => element.active);
  const shown = active.slice(0, ELEMENT_LINES);
  const elements = ELEMENT_KINDS.map((kind) => ({
    kind,
    list: shown.filter((element) => element.kind === kind)
  }))
    .filter(({ list }) => list.length > 0)
    .map(({ kind, list }) => {
      const lines = list.map((element) => {
        const about = element.description.trim().replace(/\s+/g, ' ').slice(0, 300);
        const level =
          kind === 'clock' || kind === 'gauge' ? ` (${element.value}/${element.size})` : '';
        return `- ${element.name}${level}${about ? ` : ${about}` : ''}`;
      });
      return `${t(`elements.${kind}.title`)}\n${lines.join('\n')}`;
    })
    .join('\n\n');
  return [
    piece('instructions', 'instructions', t('ai.context.instructions'), campaign.aiPrompt, true),
    piece('campaign', 'campaign', t('ai.context.campaign'), facts, true),
    piece('scene', 'scene', t('ai.context.where'), where, true),
    piece(
      'elements',
      'elements',
      t('ai.context.elements', { count: w.number(Math.min(active.length, ELEMENT_LINES)) }),
      elements,
      false
    )
  ];
}

/** A block of the journal as plain lines: the quotation marks are for a reader of Markdown. */
export const unquote = (block: string): string => block.replace(/^> ?/gm, '');

/** Every piece the data allows, in the order they are listed and sent. */
export function buildPieces(source: ContextSource, w: Words): Piece[] {
  const { campaign } = source;
  const say: Say = { t: w.t, number: w.number };
  const here = (roll: Roll) => (roll.context?.campaignId ?? '') === (campaign?.id ?? '');
  const rolls = source.rolls
    .filter(here)
    .slice(0, RECENT_RESULTS)
    .map((roll) => unquote(rollBlock(roll, say)).split('\n')[0]!)
    .join('\n');
  const oracles = source.oracles
    .slice(0, RECENT_RESULTS)
    .map((entry) => unquote(oracleBlock(entry, say)))
    .join('\n\n');
  const entries = source.journal.slice(0, JOURNAL_PIECES).map((entry) =>
    piece(
      `journal:${entry.id}`,
      'journal',
      entryName(entry, (at) => w.t('journal.untitled', { date: w.date(at) })),
      `${entry.title ? `# ${entry.title}\n\n` : ''}${entry.body}`,
      false,
      3000
    )
  );
  return [
    ...(campaign ? campaignPieces(campaign, w) : []),
    piece('rolls', 'rolls', w.t('ai.context.rolls'), rolls, false),
    piece('oracles', 'oracles', w.t('ai.context.oracles'), oracles, false),
    ...entries
  ].filter((each): each is Piece => each !== undefined);
}
