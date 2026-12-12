/** Tables in Markdown: a heading per table, then a pipe table or a list. */
import type { Table } from '../types';
import { rowsFromTable, splitLinks, tableFromRows, type Headers, type Row } from './rows';
import { ExchangeError, type Candidate, type Failure, type ReadResult } from './types';

const HEADING = /^#{1,6}\s+(.*?)\s*#*$/;
const ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/;
/** `3× Dragon`: the item comes up three times as often. */
const WEIGHTED_ITEM = /^(\d+)\s*[×x]\s+(.*)$/;
const RULE = /^\s*\|?(?:\s*:?-+:?\s*\|)*\s*:?-+:?\s*\|?\s*$/;

/** The cells of `| a | b |`; `\|` is a bar inside a cell and `<br>` a new line. */
function cellsOf(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) =>
      cell
        .trim()
        .replace(/\\\|/g, '|')
        .replace(/<br\s*\/?>/gi, '\n')
    );
}

const escape = (cell: string) => cell.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');

export function tableToMarkdown(
  table: Table,
  headers: Headers,
  nameOf: (id: string) => string | undefined
): string {
  const [header, ...rows] = rowsFromTable(table, headers, nameOf);
  const line = (cells: readonly string[]) => `| ${cells.map(escape).join(' | ')} |`;
  return [`# ${table.name}`, '', line(header!), '| --- | --- |', ...rows.map(line), ''].join('\n');
}

interface Section {
  name: string;
  rows: Row[];
  items: string[];
}

function sectionsOf(text: string, fileName: string): Section[] {
  const sections: Section[] = [{ name: fileName, rows: [], items: [] }];
  text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .forEach((content, index) => {
      const section = sections.at(-1)!;
      const heading = HEADING.exec(content);
      if (heading) sections.push({ name: heading[1]!, rows: [], items: [] });
      else if (content.trim().startsWith('|')) {
        if (!RULE.test(content)) section.rows.push({ cells: cellsOf(content), line: index + 1 });
      } else {
        const item = ITEM.exec(content);
        if (item) section.items.push(item[1]!.trim());
      }
    });
  // A title or a paragraph alone is not a table.
  return sections.filter((section) => section.rows.length > 0 || section.items.length > 0);
}

function listTable(name: string, items: readonly string[]): Record<string, unknown> {
  const entries = items.map((item) => {
    const weighted = WEIGHTED_ITEM.exec(item);
    return {
      weight: weighted ? Number(weighted[1]) : 1,
      ...splitLinks(weighted ? weighted[2]! : item)
    };
  });
  return { name, mode: 'weighted', entries };
}

export function readMarkdown(text: string, fileName: string): ReadResult {
  const candidates: Candidate[] = [];
  const failures: Failure[] = [];
  for (const { name, rows, items } of sectionsOf(text, fileName)) {
    try {
      // A pipe table wins over the notes listed around it.
      const data = rows.length > 0 ? tableFromRows(name, rows) : listTable(name, items);
      candidates.push({ data, folder: '', tags: [] });
    } catch (error) {
      // Reading rows throws nothing else.
      failures.push({ name, error: error as ExchangeError });
    }
  }
  return { candidates, failures };
}
