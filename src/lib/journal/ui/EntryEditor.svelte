<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '$lib/i18n';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import { LINE_FORMATS, type Format } from '../format';
  import {
    abandonChanges,
    editEntry,
    flushJournal,
    getSaveStatus,
    isUnsaved,
    journalView,
    removeEntry,
    type OpenEntry,
    type ViewMode
  } from '../session.svelte';
  import { JOURNAL_LIMITS } from '../types';
  import MarkdownEditor from './MarkdownEditor.svelte';
  import Preview from './Preview.svelte';

  let { entry, onremoved }: { entry: OpenEntry; onremoved: () => void } = $props();

  const FORMATS: readonly Format[] = ['bold', 'italic', 'code', ...LINE_FORMATS];
  const MODES: readonly ViewMode[] = ['write', 'split', 'preview'];

  let editor: MarkdownEditor | undefined = $state();
  let confirming = $state(false);
  let keep: HTMLButtonElement | undefined = $state();

  const status = $derived(getSaveStatus());
  const unsaved = $derived(isUnsaved());
  const modes = $derived(
    MODES.map((value) => ({ value, label: t(`journal.mode.${value}` as const) }))
  );

  async function askAbandon() {
    confirming = true;
    await tick();
    keep?.focus();
  }

  async function remove() {
    await removeEntry();
    onremoved();
  }
</script>

<div class="entry">
  <input
    type="text"
    class="title"
    aria-label={t('journal.title')}
    placeholder={t('journal.title')}
    maxlength={JOURNAL_LIMITS.title}
    value={entry.title}
    oninput={(event) => editEntry({ title: event.currentTarget.value })}
    onblur={() => void flushJournal()}
  />

  {#if unsaved}
    <div class="alert" role="alert">
      <p>{t('journal.save.failed')}</p>
      <button type="button" class="button" onclick={() => void flushJournal()}>
        {t('journal.save.retry')}
      </button>
      {#if confirming}
        <button type="button" class="button" bind:this={keep} onclick={() => (confirming = false)}>
          {t('journal.abandon.keep')}
        </button>
        <button type="button" class="button" onclick={() => void abandonChanges()}>
          {t('journal.abandon.confirm')}
        </button>
      {:else}
        <button type="button" class="button" onclick={askAbandon}>{t('journal.abandon')}</button>
      {/if}
    </div>
  {/if}

  <div class="bar">
    <ChoiceGroup
      label={t('journal.mode')}
      name="journal-mode"
      value={journalView.mode}
      options={modes}
      onchange={(value) => (journalView.mode = value as ViewMode)}
    />
    {#if journalView.mode !== 'preview'}
      <div class="formats" role="toolbar" aria-label={t('journal.formats')}>
        {#each FORMATS as format (format)}
          <!-- The selection stays where it is. -->
          <button
            type="button"
            class="button"
            onmousedown={(event) => event.preventDefault()}
            onclick={() => editor?.format(format)}
          >
            {t(`journal.format.${format}` as const)}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  <div class="panes">
    {#if journalView.mode !== 'preview'}
      <div class="pane">
        <MarkdownEditor bind:this={editor} id={entry.id} body={entry.body} />
      </div>
    {/if}
    {#if journalView.mode !== 'write'}
      <div class="pane"><Preview body={entry.body} /></div>
    {/if}
  </div>

  <div class="bar">
    <span class="status">
      {#if !unsaved}{t(status === 'saved' ? 'journal.save.saved' : 'journal.save.pending')}{/if}
    </span>
    <button type="button" class="button" onclick={remove}>{t('journal.delete')}</button>
  </div>
</div>

<style>
  .entry {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
  }

  .title {
    width: 100%;
    padding: 0.375rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
    font-family: var(--font-head);
    font-size: 1.15rem;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  .formats {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

  .panes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  /* A fixed height: a long entry scrolls inside its pane, and the buttons stay near. */
  .pane {
    flex: 1 1 18rem;
    min-width: 0;
    height: max(14rem, calc(100vh - 25rem));
  }

  .status {
    color: var(--muted);
  }

  /* Stays in view while the entry is scrolled. */
  .alert {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--bg);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  .alert p {
    flex-basis: 100%;
    margin: 0;
  }
</style>
