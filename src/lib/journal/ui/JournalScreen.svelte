<script lang="ts">
  import { tick } from 'svelte';
  import { resolve } from '$app/paths';
  import { getCampaigns, getCurrentCampaign } from '$lib/campaigns/service.svelte';
  import { formatDate, t } from '$lib/i18n';
  import { getModule } from '$lib/shell/modules';
  import { entryName } from '../name';
  import { getJournalRevision } from '../service.svelte';
  import {
    getEntries,
    getOpenEntry,
    journalFailed,
    newEntry,
    openEntry,
    showJournal
  } from '../session.svelte';
  import EntryEditor from './EntryEditor.svelte';

  const loaded = $derived(getCampaigns() !== null);
  const campaign = $derived(getCurrentCampaign());
  const campaignId = $derived(campaign?.id ?? '');
  const entries = $derived(getEntries());
  const open = $derived(getOpenEntry());
  // That of the text on screen, which may not be the current one while it cannot be saved.
  const shown = $derived(
    open ? getCampaigns()?.find((item) => item.id === open.campaignId) : campaign
  );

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
        {#if entries?.length === 0}
          <p class="empty">{t('journal.none')}</p>
        {:else if entries}
          <ul aria-label={t('journal.entries')}>
            {#each entries as entry (entry.id)}
              <li>
                <button
                  type="button"
                  class="item"
                  aria-current={entry.id === open?.id ? 'true' : undefined}
                  onclick={() => openEntry(entry.id)}
                >
                  <strong>{entryName(entry, untitled)}</strong>
                  {#if entry.title.trim()}<span>{date(entry.createdAt)}</span>{/if}
                </button>
              </li>
            {/each}
          </ul>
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

  /* Many entries scroll on their own, the editor stays in place. */
  ul {
    max-height: max(12rem, calc(100vh - 16rem));
    margin: 0.75rem 0 0;
    padding: 0;
    overflow: auto;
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
</style>
