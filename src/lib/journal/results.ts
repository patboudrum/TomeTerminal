/**
 * A roll, an oracle consultation or a draw as Markdown for the journal, with what it took to get
 * it (ADR-041). The text is frozen as it is said when inserted. Pure.
 */
import type { Roll } from '$lib/dice/history/store';
import { face, termNotation } from '$lib/dice/ui/present';
import { LIMITS, type DieResult, type Term } from '$lib/dice/types';
import type { MessageKey, MessageValues } from '$lib/i18n';
import type { OracleEntry } from '$lib/oracles/types';
import type { DrawResult, Followed } from '$lib/tables/types';
import type { LastDraw } from '$lib/tables/ui/last-draw';

/** How things are said, in the language of the player. */
export interface Say {
  readonly t: (key: MessageKey, values?: MessageValues) => string;
  readonly number: (value: number) => string;
}

/** Dice of one term written one by one. */
const DICE_SHOWN = 60;

/** Keeps a name or a text from turning into formatting. Links `[[ ]]` stay links. */
export const plain = (text: string): string =>
  text
    .trim()
    .replace(/[\\`*]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\$&')
    .replace(/\n\s*\n/g, '\n')
    .replace(/^(\s*)([#>+-]|\d+(?=[.)]))/gm, (_, space: string, mark: string) =>
      /\d/.test(mark) ? `${space}${mark}\\` : `${space}\\${mark}`
    );

const quote = (lines: readonly string[]): string =>
  lines
    .flatMap((line) => line.split('\n'))
    .map((line) => `> ${line}`.trimEnd())
    .join('\n');

function die(term: Term, { value, status, success, fromExplosion }: DieResult, say: Say): string {
  let shown = face(term, value);
  if (success) shown = `**${shown}**`;
  if (status !== 'kept') shown = `~~${shown}~~`;
  return fromExplosion ? `${shown} (${say.t('dice.mark.explosion')})` : shown;
}

export function rollBlock({ result }: Roll, say: Say): string {
  const { notation, mode, terms, total, truncated } = result;
  const counted = mode === 'successes' ? ` ${say.t('dice.successes', { count: total })}` : '';
  const detail = terms.map(({ term, dice }, index) => {
    const sign = term.sign < 0 ? '− ' : index > 0 ? '+ ' : '';
    if (dice.length === 0) return `${sign}${termNotation(term)}`;
    const shown = dice.slice(0, DICE_SHOWN).map((each) => die(term, each, say));
    if (dice.length > DICE_SHOWN) shown.push('…');
    return `${sign}${termNotation(term)} (${shown.join(', ')})`;
  });
  const lines = [
    `**${say.t('journal.result.roll')}** ${notation} = **${say.number(total)}${counted}**`,
    detail.join(' ')
  ];
  if (truncated) lines.push(say.t('dice.truncated', { limit: LIMITS.draws }));
  return quote(lines);
}

export function oracleBlock(entry: OracleEntry, say: Say): string {
  const { question, answer, meaning, focus, generated } = entry;
  const { t, number } = say;
  const asked = question.trim() ? ` ${plain(question)}` : '';
  const lines = [`**${t('journal.result.oracle')}**${asked}`];

  if (answer) {
    const roll = t('oracle.roll', {
      roll: number(answer.roll),
      chance: number(answer.chance),
      likelihood: t(`oracle.likelihood.${answer.likelihood}`)
    });
    lines.push(`**${t(`oracle.answer.${answer.answer}`)}** — ${roll}`);
    if (answer.tension) {
      const { level, roll: die } = answer.tension;
      lines.push(t('oracle.tension.roll', { level: number(level), roll: number(die) }));
    }
    if (answer.event) lines.push(t(answer.tension ? 'oracle.event.tension' : 'oracle.event'));
  }
  if (meaning) {
    if (!answer) lines.push(t(`oracle.meaning.${meaning.oracle}`));
    const words = meaning.draws.map((draw) => plain(draw.word)).join(' · ');
    const rolls = meaning.draws.map((draw) => number(draw.roll)).join(' · ');
    lines.push(`**${words}** — ${t('oracle.words.rolls', { rolls })}`);
  }
  if (focus) {
    const roll = t('oracle.focus.roll', { roll: number(focus.roll), count: number(focus.outOf) });
    lines.push(`${t(`oracle.focus.${focus.kind}`)} — **${plain(focus.name)}** — ${roll}`);
  }
  if (generated) {
    lines.push(plain(generated.name));
    for (const part of generated.parts) {
      const die = t('oracle.die', { sides: number(part.outOf), roll: number(part.roll) });
      lines.push(`${plain(part.name)} — **${plain(part.text)}** (${die})`);
    }
  }
  return quote(lines);
}

function drawLines(result: DrawResult, depth: number, say: Say): string[] {
  const { t, number } = say;
  const prefix = '↳ '.repeat(depth);
  const { draw, tableName, text, followed } = result;
  const how =
    draw.kind === 'weighted'
      ? t('tables.draw.weighted', { value: draw.value, total: draw.outOf })
      : `${draw.roll.notation} → ${number(draw.roll.total)}`;
  const linked = (item: Followed): string[] => {
    if (item.kind === 'drawn') return drawLines(item.result, depth + 1, say);
    const said =
      item.kind === 'missing'
        ? t('tables.link.missing')
        : t(`tables.link.${item.kind}`, { name: item.tableName });
    return [`${prefix}↳ ${plain(said)}`];
  };
  return [
    ...(text.trim() ? [`${prefix}**${plain(text)}**`] : []),
    `${prefix}${plain(tableName)} · ${how}`,
    ...followed.flatMap(linked)
  ];
}

export function drawBlock({ results }: LastDraw, say: Say): string {
  const lines = results.flatMap((result, index) => [
    // Several draws are told apart by a blank line.
    ...(index > 0 ? [''] : []),
    ...drawLines(result, 0, say)
  ]);
  return quote([`**${say.t('journal.result.table')}**`, ...lines]);
}
