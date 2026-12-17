<script lang="ts">
  import { tick } from 'svelte';
  import { resolve } from '$app/paths';
  import { getCampaigns, getCurrentCampaign } from '$lib/campaigns/service.svelte';
  import { currentScene } from '$lib/campaigns/story';
  import { formatDate, getLocale, t } from '$lib/i18n';
  import { choose, getChoices } from '$lib/settings/preferences.svelte';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import { getModule } from '$lib/shell/modules';
  import { filterByTags, isChecked, tagNames, toggleTag, UNTAGGED } from '$lib/tags';
  import { entryName } from '../name';
  import { GONE, placeName, storyPlaces, timeline } from '../place';
  import { excerptParts, matchExpression } from '../search';
  import { findEntries, getJournalRevision } from '../service.svelte';
  import {
    flushJournal,
    followFilter,
    getEntries,
    getOpenEntry,
    journalFailed,
    journalView,
    newEntry,
    openEntry,
    showJournal
  } from '../session.svelte';
  import type { EntrySummary } from '../types';
  import EntryEditor from './EntryEditor.svelte';
  import ExportPanel from './ExportPanel.svelte';
  import TemplatePicker from './TemplatePicker.svelte';

  const loaded = $derived(getCampaigns() !== null);
  const campaign = $derived(getCurrentCampaign());
  const campaignId = $derived(campaign?.id ?? '');
  const entries = $derived(getEntries());
  const open = $derived(getOpenEntry());
  // That of the text on screen, which may not be the current one while it cannot be saved.
  const shown = $derived(
    open ? getCampaigns()?.find((item) => item.id === open.campaignId) : campaign
  );

  const tags = $derived(tagNames(entries ?? [], getLocale()));
  const checked = $derived(getChoices().journalTags ?? []);
  const inOrder = $derived(getChoices().journalTimeline ?? false);
  const searched = $derived(shown?.id ?? '');
  const searching = $derived(matchExpression(journalView.query) !== '');
  let results = $state.raw<{ campaignId: string; found: ReadonlyMap<string, string> } | null>(null);
  let searchFailed = $state(false);
  // Until the first answer, the list stays whole.
  const matches = $derived(searching && results?.campaignId === searched ? results.found : null);

  // Asked again when entries appear or go, not while one is being written.
  $effect(() => {
    getJournalRevision();
    const query = journalView.query;
    const id = searched;
    searchFailed = false;
    if (!id || !matchExpression(query)) {
      results = null;
      return;
    }
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        await flushJournal();
        const found = await findEntries(id, query);
        if (!stale) results = { campaignId: id, found };
      } catch (error) {
        console.error(error);
        if (!stale) searchFailed = true;
      }
    }, 150);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  });

  // Without a search, the entry being written stays listed, whatever is done to its tags.
  const listed = $derived.by(() => {
    const tagged = new Set(filterByTags(entries ?? [], checked));
    return (entries ?? []).filter((entry) =>
      matches
        ? tagged.has(entry) && matches.has(entry.id)
        : tagged.has(entry) || entry.id === open?.id
    );
  });
  const places = $derived(storyPlaces(shown?.scenarios ?? []));
  const chapters = $derived(inOrder ? timeline(listed, places) : []);
  const orders = $derived(
    (['recent', 'timeline'] as const).map((value) => ({
      value,
      label: t(`journal.order.${value}` as const)
    }))
  );

  /** Empty for the campaign itself. */
  function where(storyId: string): string {
    if (!storyId) return '';
    const place = places.find((item) => item.id === storyId);
    return place ? placeName(place) : t('journal.place.gone');
  }

  async function filter(tag: string) {
    await choose({ journalTags: toggleTag(checked, tag) });
    await followFilter();
  }

  // Inside the list only: the page stays where it is. One per state of the entry, to follow
  // it again when what it shows grows.
  const reveal = (shown: EntrySummary) => (node: HTMLElement) => {
    void shown;
    const box = node.closest('.entries')!;
    const item = node.getBoundingClientRect();
    const view = box.getBoundingClientRect();
    if (item.bottom > view.bottom) box.scrollTop += item.bottom - view.bottom;
    else if (item.top < view.top) box.scrollTop -= view.top - item.top;
  };

  let create: HTMLButtonElement | undefined = $state();

  $effect(() => {
    getJournalRevision();
    if (loaded) void showJournal(campaignId);
  });

  const date = (iso: string) =>
    formatDate(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const untitled = (createdAt: string) => t('journal.untitled', { date: date(createdAt) });

  // The button used is gone with the entry.
  async function onremoved() {
    await tick();
    create?.focus();
  }
</script>

{#snippet item(entry: EntrySummary, place: string)}
  {@const found = excerptParts(matches?.get(entry.id) ?? '')}
  <li>
    <button
      type="button"
      class="item"
      aria-current={entry.id === open?.id ? 'true' : undefined}
      {@attach entry.id === open?.id ? reveal(entry) : undefined}
      onclick={() => openEntry(entry.id)}
    >
      <strong>{entryName(entry, untitled)}</strong>
      {#if entry.title.trim()}<span>{date(entry.createdAt)}</span>{/if}
      {#if place}<span>{place}</span>{/if}
      {#if entry.tags.length}<span>{entry.tags.join(' · ')}</span>{/if}
      {#if found.length}
        <span class="excerpt">
          {#each found as part, index (index)}
            {#if part.hit}<mark>{part.text}</mark>{:else}{part.text}{/if}
          {/each}
        </span>
      {/if}
    </button>
  </li>
{/snippet}

<div class="page">
  <h1 class="ornate">{t('journal.heading')}</h1>
  {#if journalFailed()}
    <p class="alert" role="alert">{t('journal.failed')}</p>
  {/if}

  <!-- An entry that could not be saved stays on screen, whatever the current campaign. -->
  {#if !campaign && !open}
    {#if loaded}
      <p class="empty">{t('journal.noCampaign')}</p>
      <p><a href={resolve(getModule('campaigns').path)}>{t('journal.toCampaigns')}</a></p>
    {:else}
      <p class="empty">{t('campaigns.unavailable')}</p>
    {/if}
  {:else}
    {#if shown}<p class="campaign">{shown.name}</p>{/if}
    <div class="panes">
      <div class="list">
        <button
          type="button"
          class="button"
          bind:this={create}
          disabled={!campaignId}
          onclick={() => newEntry(campaignId)}
        >
          {t('journal.new')}
        </button>
        <TemplatePicker
          disabled={!campaignId}
          scene={currentScene(campaign)?.scene.name ?? ''}
          onpick={(start) => newEntry(campaignId, start)}
        />
        {#if shown && entries?.length}
          <ExportPanel
            campaign={shown}
            {listed}
            entry={open && { id: open.id, name: entryName(open, untitled) }}
          />
        {/if}
        {#if entries?.length === 0}
          <p class="empty">{t('journal.none')}</p>
        {:else if entries}
          <label class="search">
            <span>{t('journal.search')}</span>
            <input
              type="search"
              maxlength="100"
              autocomplete="off"
              value={journalView.query}
              oninput={(event) => (journalView.query = event.currentTarget.value)}
              onkeydown={(event) => {
                if (event.key === 'Escape') journalView.query = '';
              }}
            />
          </label>
          <!-- Always there while searching, so that what it says is announced. -->
          <p class="count" role="status">
            {#if matches}{t('journal.search.found', { count: listed.length })}{/if}
          </p>
          {#if searchFailed}
            <p class="alert" role="alert">{t('journal.search.failed')}</p>
          {/if}
          <div class="order">
            <ChoiceGroup
              label={t('journal.order')}
              name="journal-order"
              value={inOrder ? 'timeline' : 'recent'}
              options={orders}
              onchange={(value) => choose({ journalTimeline: value === 'timeline' })}
            />
          </div>
          <!-- With no tag at all, there is nothing to choose between. -->
          {#if tags.some((tag) => tag !== UNTAGGED)}
            <fieldset aria-describedby="journal-filter-help">
              <legend>{t('journal.tagFilter')}</legend>
              {#each tags as tag (tag)}
                <label>
                  <input
                    type="checkbox"
                    checked={isChecked(checked, tag)}
                    onchange={() => filter(tag)}
                  />
                  {tag === UNTAGGED ? t('journal.untagged') : tag}
                </label>
              {/each}
              <small id="journal-filter-help">{t('journal.tagFilter.help')}</small>
            </fieldset>
          {/if}
          {#if listed.length === 0 && !matches}
            <p class="empty">{t('journal.noMatch')}</p>
          {/if}
          <div class="entries" role="group" aria-label={t('journal.entries')}>
            {#if inOrder}
              {#each chapters as chapter (chapter.entries[0]!.id)}
                <h2>
                  {chapter.storyId === GONE
                    ? t('journal.place.gone')
                    : where(chapter.storyId) || t('journal.place.campaign')}
                </h2>
                <ul>
                  {#each chapter.entries as entry (entry.id)}
                    {@render item(entry, '')}
                  {/each}
                </ul>
              {/each}
            {:else}
              <ul>
                {#each listed as entry (entry.id)}
                  {@render item(entry, where(entry.storyId))}
                {/each}
              </ul>
            {/if}
          </div>
        {/if}
      </div>
      {#if open}
        <div class="detail"><EntryEditor entry={open} {onremoved} /></div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .page {
    max-width: 80rem;
    margin: 0 auto;
    padding: 1.5rem min(2rem, 4vw) 3rem;
  }

  h1 {
    margin: 0 0 0.25rem;
    color: var(--accent);
    font-family: var(--font-head);
    text-align: center;
    font-size: min(2em, 7vw);
    overflow-wrap: anywhere;
  }

  .campaign {
    margin: 0 0 1rem;
    color: var(--muted);
    text-align: center;
    overflow-wrap: anywhere;
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  .empty {
    color: var(--muted);
  }

  a {
    color: var(--accent);
  }

  .panes {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 1.5rem;
  }

  .list {
    flex: 1 1 13rem;
    min-width: 0;
  }

  .detail {
    flex: 4 1 20rem;
    min-width: 0;
  }

  .search {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin-top: 0.75rem;
  }

  .search input {
    width: 100%;
    min-width: 0;
    padding: 0.375rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  .count {
    margin: 0.25rem 0 0;
    color: var(--muted);
  }

  .order {
    margin-top: 0.75rem;
  }

  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
    margin: 0.75rem 0 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow-wrap: anywhere;
  }

  small {
    flex-basis: 100%;
    color: var(--muted);
  }

  /* Many entries scroll on their own, the editor stays in place. */
  .entries {
    max-height: max(12rem, calc(100vh - 22rem));
    margin-top: 0.75rem;
    overflow: auto;
  }

  h2 {
    margin: 0.75rem 0 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1em;
    overflow-wrap: anywhere;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .item {
    display: flex;
    flex-direction: column;
    width: 100%;
    padding: 0.5rem 0.75rem;
    border: 0;
    border-bottom: 1px solid var(--line);
    background: none;
    color: var(--fg);
    font: inherit;
    text-align: left;
    overflow-wrap: anywhere;
    cursor: pointer;
  }

  .item:hover {
    background: var(--raised);
  }

  .item[aria-current='true'] {
    background: var(--raised);
    box-shadow: inset 3px 0 0 var(--accent);
  }

  .item span {
    color: var(--muted);
  }

  mark {
    background: none;
    color: var(--fg);
    font-weight: bold;
    text-decoration: underline var(--accent) 2px;
  }
</style>
