/**
 * Markdown to the HTML of the preview. A journal may come from an imported campaign, hence from
 * someone else: raw HTML is shown as text, nothing is fetched and nothing can be followed.
 */
import MarkdownIt from 'markdown-it';
import { AI_MARK } from './ai-block';
import { wikiLinks, type WikiLinks } from './wiki';

const markdown = new MarkdownIt({ html: false, linkify: false, breaks: true }).use(wikiLinks);
const { escapeHtml } = markdown.utils;

interface RenderState {
  readonly exported?: boolean;
  /** Whether the link being written can be followed. */
  anchor?: boolean;
}

/** Only what leaves for a browser or a mail program can be followed, and only once exported. */
const FOLLOWABLE = /^(https?|mailto):/i;

// A link would take the whole application elsewhere: its address is only shown.
markdown.renderer.rules.link_open = (tokens, index, _options, env) => {
  const href = String(tokens[index]!.attrGet('href') ?? '');
  const state = env as RenderState;
  // Links do not nest: one at a time is open.
  state.anchor = state.exported === true && FOLLOWABLE.test(href);
  return state.anchor
    ? `<a href="${escapeHtml(href)}" rel="noreferrer">`
    : `<span class="link" title="${escapeHtml(href)}">`;
};
markdown.renderer.rules.link_close = (_tokens, _index, _options, env) =>
  (env as RenderState).anchor ? '</a>' : '</span>';

// Pictures of the campaign are not embedded in entries yet, and remote ones are never fetched.
markdown.renderer.rules.image = (tokens, index, options, env, self) =>
  `<span class="image">${escapeHtml(self.renderInlineAsText(tokens[index]!.children ?? [], options, env))}</span>`;

// A quotation that starts with the sign of a text written by a model is shown as such (ADR-059).
markdown.core.ruler.push('ai_generated', (state) => {
  const { tokens } = state;
  tokens.forEach((token, index) => {
    if (token.type !== 'blockquote_open') return;
    const first = tokens[index + 2];
    // An empty piece of text comes first when the line begins with a mark of emphasis.
    const [open, text] = (first?.type === 'inline' ? (first.children ?? []) : []).filter(
      (piece) => piece.type !== 'text' || piece.content !== ''
    );
    if (open?.type === 'strong_open' && text?.content.startsWith(AI_MARK)) {
      token.attrJoin('class', 'ai-generated');
    }
  });
});

export const renderMarkdown = (source: string, links?: WikiLinks): string =>
  markdown.render(source, { links });

/** For a document that leaves the application: web links work, `[[ ]]` links are plain text. */
export const renderForExport = (source: string): string =>
  markdown.render(source, { exported: true });

export { escapeHtml };
