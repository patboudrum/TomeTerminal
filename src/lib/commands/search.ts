import type { Command } from './command';

// Accents, case and apostrophe shape must not matter when typing quickly.
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/’/g, "'")
    .toLowerCase();

/**
 * Commands whose title contains every word of the query. Titles starting with it come first, then
 * those where a word starts with it; otherwise the original order is kept.
 */
export function searchCommands(commands: readonly Command[], query: string): Command[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const [first] = words;
  if (!first) return [...commands];

  return commands
    .map((command, index) => {
      const title = fold(command.title);
      const rank = title.startsWith(first)
        ? 0
        : title.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(first))
          ? 1
          : 2;
      return { command, index, rank, found: words.every((word) => title.includes(word)) };
    })
    .filter((match) => match.found)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((match) => match.command);
}
