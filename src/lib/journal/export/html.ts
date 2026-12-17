/** The journal document as a web page that holds all it needs, or as the page to print. */
import { escapeHtml, renderForExport } from '../render';
import type { JournalDocument } from './document';
import style from './export.css?raw';

export function toHtmlBody({ title, chapters }: JournalDocument): string {
  const sections = chapters.map(
    (chapter) =>
      `<section>\n<h2>${escapeHtml(chapter.heading)}</h2>\n` +
      chapter.entries
        .map(
          ({ name, meta, body }) =>
            // Each text on its own: what one defines or leaves open stays in it.
            `<article>\n<h3>${escapeHtml(name)}</h3>\n<p class="meta">${escapeHtml(meta)}</p>\n` +
            `${renderForExport(body)}</article>\n`
        )
        .join('') +
      '</section>\n'
  );
  return `<h1>${escapeHtml(title)}</h1>\n${sections.join('')}`;
}

/** Nothing is fetched and nothing runs, whatever the entries hold. */
export function toHtml(journal: JournalDocument): string {
  return `<!doctype html>
<html lang="${escapeHtml(journal.language)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(journal.title)}</title>
<style>
${style}</style>
</head>
<body class="journal-export">
${toHtmlBody(journal)}</body>
</html>
`;
}
