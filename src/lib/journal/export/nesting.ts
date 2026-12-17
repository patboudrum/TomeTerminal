/** Making the Markdown of one entry fit inside a longer document. */
import MarkdownIt from 'markdown-it';

const parser = new MarkdownIt({ html: false });

/** Headings go `by` levels down (six at most), so that they stay under the title of their entry. */
export function demoteHeadings(source: string, by: number): string {
  const lines: (string | null)[] = source.split('\n');
  const tokens = parser.parse(source, {});
  tokens.forEach((token, index) => {
    if (token.type !== 'heading_open' || !token.map) return;
    const [start, end] = token.map;
    const marks = '#'.repeat(Math.min(6, Number(token.tag.slice(1)) + by));
    const line = lines[start]!;
    if (token.markup.startsWith('#')) {
      lines[start] = line.replace(/#{1,6}/, marks);
    } else {
      // Underlined: only two levels can be written that way.
      const quoting = /^(?:\s*>)*\s*/.exec(line)![0];
      lines[start] = `${quoting}${marks} ${tokens[index + 1]!.content.replaceAll('\n', ' ')}`;
      lines.fill(null, start + 1, end);
    }
  });
  return lines.filter((line) => line !== null).join('\n');
}

/** A block of code left open would take in everything that follows the entry. */
export function closeFence(source: string): string {
  const fence = parser.parse(source, {}).at(-1);
  // Inside a list or a quote, the end of the list or quote closes it.
  if (fence?.type !== 'fence' || fence.level !== 0 || !fence.map) return source;
  const [start, end] = fence.map;
  const last = source.split('\n')[end - 1]!.trim();
  const closed =
    end - 1 > start && last.startsWith(fence.markup) && last === last[0]!.repeat(last.length);
  return closed ? source : `${source.replace(/\n+$/, '')}\n${fence.markup}`;
}
