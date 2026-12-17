<script lang="ts">
  import { tick } from 'svelte';
  import { suggestLinks } from '$lib/campaigns/links';
  import { getCampaigns } from '$lib/campaigns/service.svelte';
  import { showInCampaigns } from '$lib/campaigns/ui/navigate';
  import { getLocale, t } from '$lib/i18n';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import { LINE_FORMATS, type Format } from '../format';
  import { placeName, storyPlaces } from '../place';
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
  import ResultPicker from './ResultPicker.svelte';

  let { entry, onremoved }: { entry: OpenEntry; onremoved: () => void } = $props();

  const FORMATS: readonly Format[] = ['bold', 'italic', 'code', 'link', ...LINE_FORMATS];
  const MODES: readonly ViewMode[] = ['write', 'split', 'preview'];

  let editor: MarkdownEditor | undefined = $state();
  let confirming = $state(false);
  let keep: HTMLButtonElement | undefined = $state();

  const campaign = $derived(getCampaigns()?.find((item) => item.id === entry.campaignId));
  const scenarios = $derived(campaign?.scenarios ?? []);
  const elements = $derived(campaign?.elements ?? []);
  const places = $derived(storyPlaces(scenarios));
  // Kept as it is, so that restoring what was deleted brings the link back.
  const gone = $derived(
    entry.storyId !== '' && !places.some((place) => place.id === entry.storyId)
  );
  const status = $derived(getSaveStatus());
  const unsaved = $derived(isUnsaved());
  const modes = $derived(
    MODES.map((value) => ({ value, label: t(`journal.mode.${value}` as const) }))
  );

  const offer = (typed: string) =>
    suggestLinks(elements, typed, getLocale()).map(({ name, kind }) => ({
      name,
      kind: t(`trash.kind.${kind}` as const)
    }));

  function follow(elementId: string) {
    const element = elements.find((item) => item.id === elementId);
    if (!element) return;
    const { campaignId } = entry;
    void showInCampaigns({ view: 'elements', campaignId, kind: element.kind, elementId });
  }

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

  <div class="filing">
    <label class="place">
      <span>{t('journal.place')}</span>
      <select
        value={entry.storyId}
        onchange={(event) => {
          editEntry({ storyId: event.currentTarget.value });
          void flushJournal();
        }}
      >
        <option value="">{t('journal.place.campaign')}</option>
        <!-- Grouped by scenario: the closed list keeps the end of the path, which tells most. -->
        {#each scenarios as scenario (scenario.id)}
          <optgroup label={scenario.name}>
            <option value={scenario.id}>{scenario.name}</option>
            {#each storyPlaces(scenario.children) as place (place.id)}
              <option value={place.id}>{placeName(place)}</option>
            {/each}
          </optgroup>
        {/each}
        {#if gone}<option value={entry.storyId}>{t('journal.place.gone')}</option>{/if}
      </select>
    </label>
    <label class="tags">
      <span>{t('journal.tags')}</span>
      <input
        type="text"
        maxlength={JOURNAL_LIMITS.tags}
        autocomplete="off"
        aria-describedby="journal-tags-help"
        value={entry.tags}
        oninput={(event) => editEntry({ tags: event.currentTarget.value })}
        onblur={() => void flushJournal()}
      />
      <small id="journal-tags-help">{t('journal.tags.help')}</small>
    </label>
  </div>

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

  {#if journalView.mode !== 'preview'}
    <ResultPicker oninsert={(block) => editor?.insert(block)} />
  {/if}

  <div class="panes">
    {#if journalView.mode !== 'preview'}
      <div class="pane">
        <MarkdownEditor bind:this={editor} id={entry.id} body={entry.body} {offer} />
      </div>
    {/if}
    {#if journalView.mode !== 'write'}
      <div class="pane"><Preview body={entry.body} {elements} onfollow={follow} /></div>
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

  .filing {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.75rem;
  }

  .filing label {
    display: flex;
    flex: 1 1 14rem;
    flex-direction: column;
    min-width: 0;
    gap: 0.25rem;
  }

  .filing select,
  .filing input {
    width: 100%;
    min-width: 0;
    padding: 0.375rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  small {
    color: var(--muted);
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
    height: max(14rem, calc(100vh - 31rem));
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
