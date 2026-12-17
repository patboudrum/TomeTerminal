/** The CodeMirror side of the journal: Markdown, its shortcuts and the colours of the skin. */
import {
  autocompletion,
  startCompletion,
  type CompletionContext,
  type CompletionResult
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, isolateHistory } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorState, Prec, type TransactionSpec } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  keymap,
  MatchDecorator,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { formatText, type Format } from '../format';

/**
 * What was added from outside the editor, as a step of its own: the history would otherwise merge
 * it with a change made just before or after, and undoing it would take that change too.
 */
export const addedAtEnd = (end: number, insert: string): TransactionSpec => ({
  changes: { from: end, insert },
  annotations: isolateHistory.of('full')
});

export function applyFormat(view: EditorView, format: Format): boolean {
  const { from, to } = view.state.selection.main;
  const { changes, selection } = formatText(view.state.doc.toString(), { from, to }, format);
  view.dispatch({
    changes: [...changes],
    selection: { anchor: selection.from, head: selection.to },
    scrollIntoView: true,
    userEvent: 'input.format'
  });
  // An empty link: offer what can go in it.
  if (format === 'link' && from === to) startCompletion(view);
  return true;
}

/** Something a `[[ ]]` can name. */
export interface LinkChoice {
  readonly name: string;
  readonly kind: string;
}

export type OfferLinks = (typed: string) => readonly LinkChoice[];

/**
 * What a link can name, as the screen now shown knows it: a state that was kept outlives the
 * screen it was made for.
 */
export const linking: { offer: OfferLinks } = { offer: () => [] };

/** Puts the name in the link being typed, replacing what is left of the old one. */
function insertName(view: EditorView, name: string, from: number, to: number): void {
  const after = view.state.sliceDoc(to, view.state.doc.lineAt(to).to);
  const rest = /^[^[\]|]*(?=\]\]|\|)/.exec(after)?.[0];
  const closed = rest !== undefined;
  view.dispatch({
    changes: { from, to: to + (rest?.length ?? 0), insert: closed ? name : `${name}]]` },
    // After the closing brackets, unless a shown text follows.
    selection: { anchor: from + name.length + (after[rest?.length ?? 0] === '|' ? 0 : 2) },
    userEvent: 'input.complete'
  });
}

function linkCompletions(context: CompletionContext): CompletionResult | null {
  const match = context.matchBefore(/\[\[[^[\]|\n]*/);
  if (!match) return null;
  return {
    from: match.from + 2,
    // Already filtered, without minding accents.
    filter: false,
    options: linking.offer(match.text.slice(2)).map(({ name, kind }) => ({
      label: name,
      detail: kind,
      apply: (view, _completion, from, to) => insertName(view, name, from, to)
    }))
  };
}

const wikiMatcher = new MatchDecorator({
  regexp: /\[\[[^[\]\n]+\]\]/g,
  decoration: Decoration.mark({ class: 'cm-wiki' })
});

const wikiHighlight = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = wikiMatcher.createDeco(view);
    }
    update(update: ViewUpdate) {
      this.decorations = wikiMatcher.updateDeco(update, this.decorations);
    }
  },
  { decorations: (plugin) => plugin.decorations }
);

const highlight = HighlightStyle.define([
  { tag: tags.heading, color: 'var(--accent)', fontWeight: '700' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: [tags.link, tags.url], color: 'var(--accent)' },
  { tag: [tags.quote, tags.monospace, tags.processingInstruction], color: 'var(--muted)' }
]);

const theme = EditorView.theme({
  '&': { height: '100%', color: 'var(--fg)' },
  '&.cm-focused': { outline: '2px solid var(--accent)', outlineOffset: '-2px' },
  '.cm-scroller': { fontFamily: 'var(--font-ui)', lineHeight: '1.6', overflow: 'auto' },
  '.cm-content': { padding: '0.75rem', caretColor: 'var(--fg)' },
  '.cm-line': { padding: '0' },
  '.cm-wiki, .cm-wiki *': { color: 'var(--accent)', textDecoration: 'underline' },
  '.cm-tooltip': {
    border: '1px solid var(--line)',
    borderRadius: 'var(--radius)',
    background: 'var(--panel)',
    color: 'var(--fg)'
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-ui)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    background: 'var(--accent)',
    color: 'var(--bg)'
  },
  '.cm-completionDetail': { marginLeft: '1em', opacity: '0.75' }
});

export function createState(
  doc: string,
  label: () => string,
  onChange: (doc: string) => void
): EditorState {
  return EditorState.create({
    doc,
    extensions: [
      history(),
      Prec.high(
        keymap.of([
          { key: 'Mod-b', run: (view) => applyFormat(view, 'bold') },
          { key: 'Mod-i', run: (view) => applyFormat(view, 'italic') }
        ])
      ),
      // Tab is left to the browser: it moves the focus on.
      keymap.of([...defaultKeymap, ...historyKeymap]),
      markdown(),
      syntaxHighlighting(highlight),
      wikiHighlight,
      autocompletion({ override: [linkCompletions], icons: false }),
      theme,
      EditorView.lineWrapping,
      EditorView.contentAttributes.of(() => ({
        'aria-label': label(),
        spellcheck: 'true',
        autocapitalize: 'sentences'
      })),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) onChange(update.state.doc.toString());
      })
    ]
  });
}

/** What was open when the screen was left, so that undo and the cursor come back with it. */
export const kept: { id?: string; state?: EditorState } = {};
