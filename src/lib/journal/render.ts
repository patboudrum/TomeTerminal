/**
 * Markdown to the HTML of the preview. A journal may come from an imported campaign, hence from
 * someone else: raw HTML is shown as text, nothing is fetched and nothing can be followed.
 */
import MarkdownIt from 'markdown-it';
import { wikiLinks, type WikiLinks } from './wiki';

const markdown = new MarkdownIt({ html: false, linkify: false, breaks: true }).use(wikiLinks);
const { escapeHtml } = markdown.utils;

// A link would take the whole application elsewhere: its address is only shown.
markdown.renderer.rules.link_open = (tokens, index) =>
  `<span class="link" title="${escapeHtml(String(tokens[index]!.attrGet('href') ?? ''))}">`;
markdown.renderer.rules.link_close = () => '</span>';

// Pictures of the campaign are not embedded in entries yet, and remote ones are never fetched.
markdown.renderer.rules.image = (tokens, index, options, env, self) =>
  `<span class="image">${escapeHtml(self.renderInlineAsText(tokens[index]!.children ?? [], options, env))}</span>`;

export const renderMarkdown = (source: string, links?: WikiLinks): string =>
  markdown.render(source, { links });
