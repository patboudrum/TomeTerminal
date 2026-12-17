<script lang="ts">
  import { tick } from 'svelte';
  import { refusalOf, type Refusal } from '$lib/campaigns/archive';
  import { importCampaign } from '$lib/campaigns/archive-service.svelte';
  import { newCampaignDraft } from '$lib/campaigns/draft';
  import {
    campaignsFailed,
    getCampaigns,
    getCurrentCampaign,
    getUnreadableCampaigns
  } from '$lib/campaigns/service.svelte';
  import CampaignForm from '$lib/campaigns/ui/CampaignForm.svelte';
  import CampaignView from '$lib/campaigns/ui/CampaignView.svelte';
  import { screen } from '$lib/campaigns/ui/screen.svelte';
  import type { LoadedCampaign } from '$lib/campaigns/types';
  import { getLocale, t, type MessageKey } from '$lib/i18n';

  const campaigns = $derived(getCampaigns());
  // Never an archived one, even if the settings still name it.
  const current = $derived(getCurrentCampaign()?.id);
  const shown = $derived(screen.selected ?? current);
  const selected = $derived(campaigns?.find((campaign) => campaign.id === shown));
  const unreadable = $derived(getUnreadableCampaigns());
  const active = $derived(campaigns?.filter((campaign) => !campaign.archived) ?? []);
  const archived = $derived(campaigns?.filter((campaign) => campaign.archived) ?? []);

  const REFUSALS: Readonly<Record<Refusal, MessageKey>> = {
    notArchive: 'campaigns.import.notArchive',
    tooNew: 'campaigns.import.tooNew',
    tooLarge: 'campaigns.import.tooLarge',
    failed: 'campaigns.failed'
  };
  let importing = $state(false);
  let refusal: Refusal | null = $state(null);

  let detail: HTMLElement | undefined = $state();
  let create: HTMLButtonElement | undefined = $state();

  async function select(id: string) {
    screen.selected = id;
    screen.story = null;
    screen.element = null;
    screen.media = null;
    await tick();
    // Below the list on a narrow window.
    detail?.scrollIntoView({ block: 'nearest' });
  }

  // Keyboard users end up on the campaign they were working on, or back at the list.
  async function closeForm() {
    screen.draft = null;
    await tick();
    const title = detail?.querySelector<HTMLElement>('h2');
    if (title) title.focus();
    else create?.focus();
  }

  // The button used may be gone with the campaign it was on: go to the new one.
  async function show(id: string) {
    await select(id);
    detail?.querySelector<HTMLElement>('h2')?.focus();
  }

  async function importArchive() {
    importing = true;
    refusal = null;
    try {
      const id = await importCampaign(t('campaigns.import.title'), [
        { name: t('campaigns.archive.files'), extensions: ['zip'] }
      ]);
      if (id) await show(id);
    } catch (error) {
      console.error(error);
      refusal = refusalOf(error);
    }
    importing = false;
  }

  async function onDeleted() {
    screen.selected = null;
    await tick();
    create?.focus();
  }
</script>

{#snippet item(campaign: LoadedCampaign)}
  <li>
    <button
      type="button"
      class="item"
      aria-current={campaign.id === shown ? 'true' : undefined}
      onclick={() => select(campaign.id)}
    >
      <strong>{campaign.name}</strong>
      {#if campaign.genre}<span>{campaign.genre}</span>{/if}
      {#if campaign.id === current}<em>{t('campaigns.current')}</em>{/if}
    </button>
  </li>
{/snippet}

<div class="page">
  <h1 class="ornate">{t('module.campaigns')}</h1>
  {#if campaignsFailed()}
    <p class="alert" role="alert">{t('campaigns.failed')}</p>
  {/if}
  {#if unreadable > 0}
    <p class="alert" role="alert">{t('campaigns.unreadable', { count: unreadable })}</p>
  {/if}
  {#if refusal}
    <p class="alert" role="alert">{t(REFUSALS[refusal])}</p>
  {/if}

  {#if screen.draft}
    {#key screen.draft.id}
      <CampaignForm onclose={closeForm} />
    {/key}
  {:else if campaigns === null}
    <p class="empty">{t('campaigns.unavailable')}</p>
  {:else}
    <div class="panes">
      <div class="list">
        <div class="list-actions">
          <button
            type="button"
            class="button"
            bind:this={create}
            onclick={() => (screen.draft = newCampaignDraft(getLocale()))}
          >
            {t('campaigns.new')}
          </button>
          <button type="button" class="button" disabled={importing} onclick={importArchive}>
            {t('campaigns.import')}
          </button>
        </div>
        {#if active.length === 0}
          <p class="empty">{t('campaigns.none')}</p>
        {:else}
          <ul aria-label={t('module.campaigns')}>
            {#each active as campaign (campaign.id)}
              {@render item(campaign)}
            {/each}
          </ul>
        {/if}
        {#if archived.length > 0}
          <details bind:open={screen.showArchived}>
            <summary>{t('campaigns.archived', { count: archived.length })}</summary>
            <ul aria-label={t('campaigns.archived', { count: archived.length })}>
              {#each archived as campaign (campaign.id)}
                {@render item(campaign)}
              {/each}
            </ul>
          </details>
        {/if}
      </div>
      <div class="detail" bind:this={detail}>
        {#if selected}
          {#key selected.id}
            <CampaignView
              campaign={selected}
              current={selected.id === current}
              {onDeleted}
              onCopied={show}
            />
          {/key}
        {:else if campaigns.length > 0}
          <p class="empty">{t('campaigns.select')}</p>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .page {
    max-width: 64rem;
    margin: 0 auto;
    padding: 1.5rem min(2rem, 4vw) 3rem;
  }

  h1 {
    margin: 0 0 1rem;
    color: var(--accent);
    font-family: var(--font-head);
    text-align: center;
    /* A long title must not widen a narrow window with large text. */
    font-size: min(2em, 7vw);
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

  .panes {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 1.5rem;
  }

  .list {
    flex: 1 1 14rem;
    min-width: 0;
  }

  .detail {
    flex: 3 1 22rem;
    min-width: 0;
  }

  .list-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  details {
    margin-top: 1rem;
  }

  summary {
    color: var(--muted);
    cursor: pointer;
  }

  ul {
    margin: 0.75rem 0 0;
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

  .item em {
    color: var(--accent);
    font-style: normal;
    font-weight: 600;
  }
</style>
