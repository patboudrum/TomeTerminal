<script lang="ts">
  import { EditorView } from '@codemirror/view';
  import { onMount } from 'svelte';
  import { getLocale, t } from '$lib/i18n';
  import type { Format } from '../format';
  import { insertBlock } from '../insert';
  import { applyFormat, createState, kept, linking, type OfferLinks } from './editor';
  import { editEntry, flushJournal, journalView } from '../session.svelte';

  let { id, body, offer }: { id: string; body: string; offer: OfferLinks } = $props();

  let parent: HTMLElement;
  let view: EditorView | undefined = $state.raw();
  /** The entry the editor holds. */
  let shown = '';

  const fresh = () =>
    createState(
      body,
      () => t('journal.body'),
      (doc) => editEntry({ body: doc })
    );

  export function format(kind: Format) {
    if (!view) return;
    applyFormat(view, kind);
    view.focus();
  }

  export function insert(block: string) {
    if (!view) return;
    const { from, to } = view.state.selection.main;
    const { change, cursor } = insertBlock(view.state.doc.toString(), from, to, block);
    view.dispatch({
      changes: change,
      selection: { anchor: cursor },
      scrollIntoView: true,
      userEvent: 'input.result'
    });
    view.focus();
  }

  // Once: what is typed must not rebuild the editor.
  onMount(() => {
    linking.offer = (typed) => offer(typed);
    // What was added while it was away is applied below.
    const state = kept.id === id ? kept.state : undefined;
    const editor = new EditorView({ parent, state: state ?? fresh() });
    editor.contentDOM.addEventListener('blur', () => void flushJournal());
    view = editor;
    shown = id;
    return () => {
      kept.id = shown;
      kept.state = editor.state;
      // Removing a focused element does not always blur it.
      void flushJournal();
      editor.destroy();
    };
  });

  // Another entry, or the same one changed on disk: a new history, as none applies to it. A
  // result added at the end is a change like another, which can be undone.
  $effect(() => {
    if (!view) return;
    const doc = view.state.doc.toString();
    if (shown === id && doc === body) return;
    if (shown === id && body.startsWith(doc)) {
      view.dispatch({ changes: { from: doc.length, insert: body.slice(doc.length) } });
    } else {
      shown = id;
      view.setState(fresh());
    }
  });

  $effect(() => {
    if (journalView.focus && view) {
      const { cursor } = journalView;
      journalView.focus = false;
      journalView.cursor = undefined;
      if (cursor !== undefined && cursor <= view.state.doc.length) {
        view.dispatch({ selection: { anchor: cursor } });
      }
      view.focus();
    }
  });

  // The name of the field follows the language.
  $effect(() => {
    getLocale();
    view?.dispatch({});
  });
</script>

<div class="editor" bind:this={parent}></div>

<style>
  .editor {
    height: 100%;
    min-height: 12rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    overflow: hidden;
  }
</style>
