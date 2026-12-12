/**
 * The layout CSV and Markdown share: a first column headed by the die (`d6`) or by the word for
 * weight, then the text, which may end with links written `[[Table name]] ×2`.
 */
import { fold } from '$lib/commands/search';
import { tableDie } from '../die';
import type { Table, TableLink } from '../types';
import { ExchangeError } from './types';

export interface Row {
  readonly cells: readonly string[];
  readonly line: number;
}

export interface Headers {
  readonly weight: string;
  readonly result: string;
}

/** Headers are read in either language, whatever the accents. */
const WEIGHT_WORDS = ['weight', 'poids'];
const TEXT_WORDS = ['text', 'result', 'texte', 'resultat'];

const word = (cell: string) => fold(cell.trim());

export const isTextHeader = (cell: string): boolean => TEXT_WORDS.includes(word(cell));

function isDie(cell: string): boolean {
  try {
    tableDie(cell);
    return true;
  } catch {
    return false;
  }
}

const LINK = /\s*\[\[([^[\]]+)\]\](?:\s*[×x]\s*(\d+))?/g;
const TRAILING_LINKS = /(?:\s*\[\[[^[\]]+\]\](?:\s*[×x]\s*\d+)?)+\s*$/;

/** Takes the links off the end of a text; elsewhere, double brackets are just text. */
export function splitLinks(typed: string): {
  text: string;
  links: { name: string; times: number }[];
} {
  const tail = TRAILING_LINKS.exec(typed)?.[0] ?? '';
  const links = [...tail.matchAll(LINK)].map(([, name, times]) => ({
    name: name!.trim(),
    times: Number(times ?? 1)
  }));
  return { text: typed.slice(0, typed.length - tail.length).trim(), links };
}

/** A link whose table has no known name is left out. */
export function joinLinks(
  text: string,
  links: readonly TableLink[] = [],
  nameOf: (id: string) => string | undefined
): string {
  const written = links.flatMap(({ table, times }) => {
    const name = nameOf(table);
    return name ? [`[[${name}]]${times > 1 ? ` ×${times}` : ''}`] : [];
  });
  return [text, ...written].filter(Boolean).join(' ');
}

/** `4`, `1-3`, `96-00`. */
function readRange(cell: string, line: number): { from: number; to: number } {
  const found = /^\s*(-?\d+)\s*(?:[-–—]\s*(-?\d+))?\s*$/.exec(cell);
  if (!found) throw new ExchangeError('badValue', line);
  // On a percentile table, 00 is the hundred.
  const number = (digits: string) => (digits === '00' ? 100 : Number(digits));
  const from = number(found[1]!);
  return { from, to: found[2] === undefined ? from : number(found[2]) };
}

const entryOf = (value: object, typed: string) => ({ ...value, ...splitLinks(typed) });

/** The table written by these rows, header first; throws `ExchangeError`. */
export function tableFromRows(name: string, rows: readonly Row[]): Record<string, unknown> {
  const [header, ...body] = rows;
  if (!header) throw new ExchangeError('noTables');
  const [first = '', second = ''] = header.cells;

  if (WEIGHT_WORDS.includes(word(first))) {
    const entries = body.map(({ cells: [weight = '', text = ''], line }) => {
      const value = weight.trim() === '' ? 1 : Number(weight);
      if (!Number.isInteger(value)) throw new ExchangeError('badValue', line);
      return entryOf({ weight: value }, text);
    });
    return { name, mode: 'weighted', entries };
  }
  if (header.cells.length >= 2 && isTextHeader(second) && isDie(first)) {
    const entries = body.map(({ cells: [range = '', text = ''], line }) =>
      entryOf(readRange(range, line), text)
    );
    return { name, mode: 'range', dice: first.trim(), entries };
  }
  // A single column is a plain list, with or without a heading word.
  if (rows.every((row) => row.cells.slice(1).every((cell) => !cell.trim()))) {
    const list = isTextHeader(first) ? body : rows;
    const entries = list.map(({ cells: [text = ''] }) => entryOf({ weight: 1 }, text));
    return { name, mode: 'weighted', entries };
  }
  throw new ExchangeError('noHeader', header.line);
}

/** Header first, then one row per entry. */
export function rowsFromTable(
  table: Table,
  headers: Headers,
  nameOf: (id: string) => string | undefined
): string[][] {
  if (table.mode === 'weighted') {
    return [
      [headers.weight, headers.result],
      ...table.entries.map(({ weight, text, links }) => [
        String(weight),
        joinLinks(text, links, nameOf)
      ])
    ];
  }
  return [
    [table.dice, headers.result],
    ...table.entries.map(({ from, to, text, links }) => [
      from === to ? String(from) : `${from}-${to}`,
      joinLinks(text, links, nameOf)
    ])
  ];
}
