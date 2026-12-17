import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import type { JournalEntry } from '../types';
import { journalDocument, toMarkdown, type Words } from './document';
import { toHtml } from './html';

const entry = (id: string, changes: Partial<JournalEntry> = {}): JournalEntry => ({
  id,
  title: id,
  body: '',
  storyId: '',
  tags: [],
  createdAt: id,
  updatedAt: id,
  ...changes
});

const words: Words = {
  title: 'Journal — *Lands*',
  language: 'en',
  campaign: 'The whole campaign',
  gone: 'Deleted item',
  name: (item) => item.title,
  date: (iso) => `day ${iso}`
};

const places = [{ id: 's', names: ['Ruins', 'Night'] }];

/** Newest first, as the journal lists them. */
const written = [
  entry('3', { storyId: 'nowhere', body: 'last' }),
  entry('2', { storyId: 's', tags: ['dream', 'oath'], body: '```\nleft open' }),
  entry('1', { body: '# Big\n\n[[Maren|the stranger]] [site](https://example.org)\n\n' })
];

const journal = journalDocument(written, places, words);

describe('the journal as a document', () => {
  it('goes from the oldest to the newest, under the places of the story', () => {
    expect(journal.chapters.map((chapter) => chapter.heading)).toEqual([
      'The whole campaign',
      'Ruins › Night',
      'Deleted item'
    ]);
    expect(journal.chapters[1]!.entries[0]).toEqual({
      name: '2',
      meta: 'day 2 · dream · oath',
      body: '```\nleft open\n```'
    });
  });

  it('is written in Markdown that keeps each entry in its place', () => {
    const markdown = toMarkdown(journal);
    expect(markdown).toContain('# Journal — \\*Lands\\*\n\n## The whole campaign\n\n### 1\n');
    expect(markdown).toContain('#### Big\n\n[[Maren|the stranger]]');
    const headings = new MarkdownIt()
      .parse(markdown, {})
      .filter((token) => token.type === 'heading_open')
      .map((token) => token.tag);
    expect(headings).toEqual(['h1', 'h2', 'h3', 'h4', 'h2', 'h3', 'h2', 'h3']);
  });

  it('keeps a title as it reads, and a text as it was written', () => {
    const titled = entry('1', { title: 'The <king> [x](y) & co', body: '<b>as typed</b>' });
    const markdown = toMarkdown(journalDocument([titled], [], words));
    expect(markdown).toContain('### The \\<king> \\[x\\](y) \\& co\n');
    expect(markdown).toContain('\n\n<b>as typed</b>\n');
  });

  it('leaves out the text of an empty entry', () => {
    const empty = journalDocument([entry('1')], [], words);
    expect(toMarkdown(empty)).toBe(
      '# Journal — \\*Lands\\*\n\n## The whole campaign\n\n### 1\n\n_day 1_\n'
    );
  });
});

describe('the journal as a web page', () => {
  const page = toHtml(journal);

  it('holds its style, and lets nothing be fetched or run', () => {
    expect(page).toContain('<html lang="en">');
    expect(page).toContain("default-src 'none'; style-src 'unsafe-inline'");
    expect(page).toContain('.journal-export');
    expect(page).not.toMatch(/<script|<link |<img/);
  });

  it('keeps the order of its headings and can be followed to the web only', () => {
    expect(page).toContain('<h4>Big</h4>');
    expect(page).toContain('the stranger <a href="https://example.org" rel="noreferrer">site</a>');
    expect(page).not.toContain('class="wiki');
  });

  it('shows what was typed as text', () => {
    const hostile = toHtml(
      journalDocument(
        [
          entry('1', {
            title: '<img src=x onerror=alert(1)>',
            tags: ['<script>'],
            body: '<script>alert(2)</script> [bad](javascript:alert(3)) [file](file:///etc/passwd)'
          })
        ],
        [{ id: 'none', names: ['<b>'] }],
        { ...words, title: '</title><script>alert(4)</script>' }
      )
    );
    expect(hostile).not.toMatch(/<script|<img|<b>|href=/);
  });
});
