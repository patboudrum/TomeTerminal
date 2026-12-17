/**
 * The journal as a document: oldest first, under the places of the story, ready to be written as
 * Markdown or HTML (ADR-043).
 */
import { GONE, placeName, timeline, type Place } from '../place';
import { plain } from '../results';
import type { JournalEntry } from '../types';
import { closeFence, demoteHeadings } from './nesting';

export interface ExportedEntry {
  readonly name: string;
  /** Its date, then its tags. */
  readonly meta: string;
  /** Markdown, to be read under a heading of level 3. */
  readonly body: string;
}

export interface Chapter {
  readonly heading: string;
  readonly entries: readonly ExportedEntry[];
}

export interface JournalDocument {
  readonly title: string;
  readonly language: string;
  readonly chapters: readonly Chapter[];
}

/** What is said in the language of the player. */
export interface Words {
  readonly title: string;
  readonly language: string;
  /** The place of what belongs to no scenario, session or scene. */
  readonly campaign: string;
  /** The place of what belonged to something deleted since. */
  readonly gone: string;
  readonly name: (entry: JournalEntry) => string;
  readonly date: (iso: string) => string;
}

/** `entries` come newest first, as the journal lists them. */
export function journalDocument(
  entries: readonly JournalEntry[],
  places: readonly Place[],
  words: Words
): JournalDocument {
  const heading = (storyId: string) => {
    if (storyId === GONE) return words.gone;
    const place = places.find((item) => item.id === storyId);
    return place ? placeName(place) : words.campaign;
  };
  const exported = (entry: JournalEntry): ExportedEntry => ({
    name: words.name(entry),
    meta: [words.date(entry.createdAt), ...entry.tags].join(' · '),
    body: closeFence(demoteHeadings(entry.body.replace(/\r\n?/g, '\n'), 3))
      // Blank lines around the text, not the indentation of its first line.
      .replace(/^\s*\n|\s+$/g, '')
  });
  return {
    title: words.title,
    language: words.language,
    chapters: timeline(entries, places).map((chapter) => ({
      heading: heading(chapter.storyId),
      entries: chapter.entries.map(exported)
    }))
  };
}

/** A name or a title is not Markdown: nothing in it may become a tag or a link elsewhere. */
const literal = (text: string) => plain(text).replace(/[<&[\]]/g, '\\$&');

/** The texts of the entries are kept as they were written. */
export function toMarkdown({ title, chapters }: JournalDocument): string {
  const blocks = chapters.flatMap((chapter) => [
    `## ${literal(chapter.heading)}`,
    ...chapter.entries.flatMap(({ name, meta, body }) => [
      `### ${literal(name)}`,
      `_${literal(meta)}_`,
      ...(body ? [body] : [])
    ])
  ]);
  return [`# ${literal(title)}`, ...blocks].join('\n\n') + '\n';
}
