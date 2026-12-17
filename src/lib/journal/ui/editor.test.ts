import { undo } from '@codemirror/commands';
import type { TransactionSpec } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { addedAtEnd, createState } from './editor';

/** An editor without its view: enough for transactions and their history. */
function open(doc: string) {
  let state = createState(
    doc,
    () => '',
    () => {}
  );
  return {
    text: () => state.doc.toString(),
    apply: (spec: TransactionSpec) => {
      state = state.update(spec).state;
    },
    undo: () =>
      undo({
        state,
        dispatch: (transaction) => {
          state = transaction.state;
        }
      })
  };
}

describe('what is added from outside', () => {
  // All within the delay under which the history merges neighbouring changes.
  it('is undone alone, not with what was just removed', () => {
    const editor = open('kept, removed');
    editor.apply({ changes: { from: 4, to: 13 } });
    editor.apply(addedAtEnd('kept'.length, ' and added'));
    editor.undo();
    expect(editor.text()).toBe('kept');
  });

  it('is not undone by what is typed right after it', () => {
    const editor = open('kept');
    editor.apply(addedAtEnd('kept'.length, ' and added'));
    editor.apply({ changes: { from: 14, insert: '!' }, userEvent: 'input.type' });
    editor.undo();
    expect(editor.text()).toBe('kept and added');
  });
});
