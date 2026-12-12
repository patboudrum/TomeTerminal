import { tableFromCsv } from './csv';
import { readJson } from './json';
import { readMarkdown } from './markdown';
import { ExchangeError, PACK_LIMITS, type ReadResult } from './types';

function parse(text: string, extension: string, name: string): ReadResult {
  if (extension === 'json') return readJson(text);
  if (extension === 'csv' || extension === 'tsv') {
    return {
      candidates: [{ data: tableFromCsv(text, name), folder: '', tags: [] }],
      failures: []
    };
  }
  if (extension === 'md' || extension === 'markdown' || extension === 'txt') {
    return readMarkdown(text, name);
  }
  throw new ExchangeError('unreadable');
}

/** Reads the tables of a file, by its extension; throws `ExchangeError`. */
export function readTables(fileName: string, text: string): ReadResult {
  const dot = fileName.lastIndexOf('.');
  const name = dot > 0 ? fileName.slice(0, dot) : fileName;
  const result = parse(text, fileName.slice(dot + 1).toLowerCase(), name);
  if (result.candidates.length === 0 && result.failures.length === 0) {
    throw new ExchangeError('noTables');
  }
  if (result.candidates.length > PACK_LIMITS.tables) throw new ExchangeError('tooManyTables');
  return result;
}
