/** CSV as spreadsheets write it (RFC 4180), with a comma, a semicolon or a tab. */
import { rowsFromTable, tableFromRows, type Headers, type Row } from './rows';
import type { Table } from '../types';

/** The separator of the first line; French spreadsheets use the semicolon. */
function delimiterOf(text: string): string {
  const first = text.split(/\r?\n/, 1)[0]!.replace(/"[^"]*"/g, '');
  const count = (delimiter: string) => first.split(delimiter).length - 1;
  return [';', '\t'].reduce(
    (best, delimiter) => (count(delimiter) > count(best) ? delimiter : best),
    ','
  );
}

export function parseCsv(input: string): Row[] {
  const text = input.replace(/^\uFEFF/, '');
  const delimiter = delimiterOf(text);
  const rows: Row[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;

  const endRow = () => {
    cells.push(cell);
    // Blank lines carry nothing.
    if (cells.some((value) => value.trim())) rows.push({ cells, line: start });
    cells = [];
    cell = '';
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (char === '\n') line += 1;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = false;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === delimiter) {
      cells.push(cell);
      cell = '';
    } else if (char === '\n') {
      endRow();
      start = line;
    } else if (char !== '\r') cell += char;
  }
  endRow();
  return rows;
}

// A spreadsheet runs what starts like a formula: such a cell is marked as text.
const FORMULA = /^(?:[=@]|[+-](?![\d\s]))/;

const guard = (cell: string) => (FORMULA.test(cell) ? `'${cell}` : cell);

const unguard = (cell: string) =>
  cell.startsWith("'") && FORMULA.test(cell.slice(1)) ? cell.slice(1) : cell;

const quote = (cell: string) => (/[",;\t\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);

export function tableToCsv(
  table: Table,
  headers: Headers,
  nameOf: (id: string) => string | undefined
): string {
  const lines = rowsFromTable(table, headers, nameOf)
    .map((cells) => cells.map((cell) => quote(guard(cell))).join(','))
    .join('\r\n');
  // Spreadsheets only read accents in a UTF-8 file that says it is one.
  return `\uFEFF${lines}\r\n`;
}

/** A CSV file holds one table; it takes its name from the file. */
export function tableFromCsv(text: string, name: string): Record<string, unknown> {
  const rows = parseCsv(text).map(({ cells, line }) => ({ cells: cells.map(unguard), line }));
  return tableFromRows(name, rows);
}
