/** `[[Name]]` and `[[Name|shown text]]` in the preview (ADR-040). */
import type { MarkdownIt } from 'markdown-it';

export interface WikiLinks {
  /** What a name leads to, if anything, with what to say of it. */
  readonly find: (name: string) => { readonly id: string; readonly title: string } | undefined;
  /** Said of a name that leads nowhere. */
  readonly missing: string;
}

const SYNTAX = /\[\[([^[\]|\n]+)(?:\|([^[\]\n]+))?\]\]/y;

export function wikiLinks(markdown: MarkdownIt): void {
  const { escapeHtml } = markdown.utils;

  markdown.inline.ruler.before('link', 'wiki', (state, silent) => {
    SYNTAX.lastIndex = state.pos;
    const [whole, name, shown] = SYNTAX.exec(state.src) ?? [];
    if (!whole || !name?.trim()) return false;
    if (!silent) {
      const token = state.push('wiki', '', 0);
      token.meta = { name: name.trim(), text: shown?.trim() || name.trim() };
    }
    state.pos += whole.length;
    return true;
  });

  markdown.renderer.rules.wiki = (tokens, index, _options, env) => {
    const { name, text } = tokens[index]!.meta as { name: string; text: string };
    const { links, exported } = env as { links?: WikiLinks; exported?: boolean };
    // Outside the application there is nothing to lead to.
    if (exported) return escapeHtml(text);
    const target = links?.find(name);
    if (target) {
      return `<button type="button" class="wiki" data-element="${escapeHtml(target.id)}" title="${escapeHtml(target.title)}">${escapeHtml(text)}</button>`;
    }
    const missing = escapeHtml(links?.missing ?? '');
    return `<span class="wiki missing" title="${missing}">${escapeHtml(text)}<span class="visually-hidden"> (${missing})</span></span>`;
  };
}
