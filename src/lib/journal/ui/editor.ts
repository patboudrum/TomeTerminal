/** The CodeMirror side of the journal: Markdown, its shortcuts and the colours of the skin. */
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { formatText, type Format } from '../format';

export function applyFormat(view: EditorView, format: Format): boolean {
  const { from, to } = view.state.selection.main;
  const { changes, selection } = formatText(view.state.doc.toString(), { from, to }, format);
  view.dispatch({
    changes: [...changes],
    selection: { anchor: selection.from, head: selection.to },
    scrollIntoView: true,
    userEvent: 'input.format'
  });
  return true;
}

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
  '.cm-line': { padding: '0' }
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
