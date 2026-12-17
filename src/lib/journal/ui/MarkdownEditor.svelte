<script lang="ts">
  import { EditorView } from '@codemirror/view';
  import { onMount } from 'svelte';
  import { getLocale, t } from '$lib/i18n';
  import type { Format } from '../format';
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

  // Once: what is typed must not rebuild the editor.
  onMount(() => {
    linking.offer = (typed) => offer(typed);
    const state = kept.id === id && kept.state?.doc.toString() === body ? kept.state : undefined;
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

  // Another entry, or the same one changed on disk: a new history, as none applies to it.
  $effect(() => {
    if (view && (shown !== id || view.state.doc.toString() !== body)) {
      shown = id;
      view.setState(fresh());
    }
  });

  $effect(() => {
    if (journalView.focus && view) {
      journalView.focus = false;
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
