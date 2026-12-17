/** The quick formatting of the editor, on plain text and a selection. */

export interface Selection {
  readonly from: number;
  readonly to: number;
}

export interface Change {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
}

export interface Edit {
  /** Sorted, not overlapping, in positions of the text before the edit. */
  readonly changes: readonly Change[];
  /** In positions of the text after the edit. */
  readonly selection: Selection;
}

export const INLINE_MARKS = { bold: '**', italic: '*', code: '`' } as const;
export type InlineFormat = keyof typeof INLINE_MARKS;

export const LINE_FORMATS = ['heading', 'bullet', 'numbered', 'quote'] as const;
export type LineFormat = (typeof LINE_FORMATS)[number];

/** `link` puts the selection between `[[` and `]]`. */
export type Format = InlineFormat | 'link' | LineFormat;

const isInline = (format: Format): format is InlineFormat => format in INLINE_MARKS;

/** How many times `mark` is repeated at the end (-1) or start (1) of the text. */
function run(text: string, mark: string, side: 1 | -1): number {
  let count = 0;
  while ((side === 1 ? text[count] : text[text.length - 1 - count]) === mark) count++;
  return count;
}

/** Whether the marks around hold this one: `**` is bold, not two italics. */
function isMarked(before: string, after: string, mark: string): boolean {
  const symbol = mark[0]!;
  const count = Math.min(run(before, symbol, -1), run(after, symbol, 1));
  return mark === '*' ? count % 2 === 1 : count >= mark.length;
}

function toggleInline(text: string, { from, to }: Selection, mark: string): Edit {
  const size = mark.length;
  const selected = text.slice(from, to);
  if (isMarked(text.slice(0, from), text.slice(to), mark)) {
    return {
      changes: [
        { from: from - size, to: from, insert: '' },
        { from: to, to: to + size, insert: '' }
      ],
      selection: { from: from - size, to: to - size }
    };
  }
  // A selection that holds its own marks loses them.
  if (selected.length >= 2 * size && selected.startsWith(mark) && selected.endsWith(mark)) {
    const inner = selected.slice(size, -size);
    if (!inner.startsWith(mark) || mark !== '*') {
      return {
        changes: [{ from, to, insert: inner }],
        selection: { from, to: from + inner.length }
      };
    }
  }
  // Spaces stay outside: `**word **` is not bold.
  const start = from + (selected.length - selected.trimStart().length);
  const end = Math.max(start, to - (selected.length - selected.trimEnd().length));
  return {
    changes: [
      { from: start, to: start, insert: mark },
      { from: end, to: end, insert: mark }
    ],
    selection: { from: start + size, to: end + size }
  };
}

function toggleLink(text: string, { from, to }: Selection): Edit {
  const marked = text.slice(from - 2, from) === '[[' && text.slice(to, to + 2) === ']]';
  if (marked) {
    return {
      changes: [
        { from: from - 2, to: from, insert: '' },
        { from: to, to: to + 2, insert: '' }
      ],
      selection: { from: from - 2, to: to - 2 }
    };
  }
  const selected = text.slice(from, to);
  // A name holds on one line.
  if (selected.includes('\n')) return { changes: [], selection: { from, to } };
  const start = from + (selected.length - selected.trimStart().length);
  const end = Math.max(start, to - (selected.length - selected.trimEnd().length));
  return {
    changes: [
      { from: start, to: start, insert: '[[' },
      { from: end, to: end, insert: ']]' }
    ],
    selection: { from: start + 2, to: end + 2 }
  };
}

const PREFIXES: Readonly<Record<LineFormat, RegExp>> = {
  heading: /^#{1,6} +/,
  bullet: /^[-*+] +/,
  numbered: /^\d{1,9}[.)] +/,
  quote: /^> ?/
};

const prefixOf = (format: LineFormat, rank: number): string =>
  ({ heading: '## ', bullet: '- ', numbered: `${rank}. `, quote: '> ' })[format];

/** Puts the prefix on every line of the selection, or removes it when all have it. */
function toggleLines(text: string, { from, to }: Selection, format: LineFormat): Edit {
  const first = text.lastIndexOf('\n', from - 1) + 1;
  // A selection ending at the start of a line does not include it.
  const last = to > from && text[to - 1] === '\n' ? to - 1 : to;
  const nextBreak = text.indexOf('\n', last);
  const end = nextBreak === -1 ? text.length : nextBreak;
  const lines = text.slice(from === 0 ? 0 : first, end).split('\n');
  const written = lines.filter((line) => line.trim() !== '');
  const remove = written.length > 0 && written.every((line) => PREFIXES[format].test(line));

  const changes: Change[] = [];
  let at = from === 0 ? 0 : first;
  let rank = 0;
  for (const line of lines) {
    // Blank lines of a longer selection are left alone.
    if (line.trim() !== '' || lines.length === 1) {
      // A list line changes kind instead of being both.
      const old =
        PREFIXES[format].exec(line)?.[0] ??
        (format === 'bullet' || format === 'numbered'
          ? (PREFIXES.bullet.exec(line) ?? PREFIXES.numbered.exec(line))?.[0]
          : undefined) ??
        '';
      const insert = remove ? '' : prefixOf(format, ++rank);
      if (insert !== old) changes.push({ from: at, to: at + old.length, insert });
    }
    at += line.length + 1;
  }

  const moved = (position: number): number => {
    let shift = 0;
    for (const change of changes) {
      if (change.from > position) break;
      const removed = change.to - change.from;
      // Inside what is replaced, or right where a prefix goes: after the new one.
      if (position <= change.to) return change.from + shift + change.insert.length;
      shift += change.insert.length - removed;
    }
    return position + shift;
  };
  return { changes, selection: { from: moved(from), to: moved(to) } };
}

export function formatText(text: string, selection: Selection, format: Format): Edit {
  if (format === 'link') return toggleLink(text, selection);
  return isInline(format)
    ? toggleInline(text, selection, INLINE_MARKS[format])
    : toggleLines(text, selection, format);
}
