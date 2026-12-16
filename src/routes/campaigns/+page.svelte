<script lang="ts">
  import { tick } from 'svelte';
  import { newCampaignDraft } from '$lib/campaigns/draft';
  import {
    campaignsFailed,
    getCampaigns,
    getUnreadableCampaigns
  } from '$lib/campaigns/service.svelte';
  import CampaignForm from '$lib/campaigns/ui/CampaignForm.svelte';
  import CampaignView from '$lib/campaigns/ui/CampaignView.svelte';
  import { screen } from '$lib/campaigns/ui/screen.svelte';
  import { getLocale, t } from '$lib/i18n';
  import { getChoices } from '$lib/settings/preferences.svelte';

  const campaigns = $derived(getCampaigns());
  const current = $derived(getChoices().campaignId);
  const shown = $derived(screen.selected ?? current);
  const selected = $derived(campaigns?.find((campaign) => campaign.id === shown));
  const unreadable = $derived(getUnreadableCampaigns());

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

  async function onDeleted() {
    screen.selected = null;
    await tick();
    create?.focus();
  }
</script>

<div class="page">
  <h1 class="ornate">{t('module.campaigns')}</h1>
  {#if campaignsFailed()}
    <p class="alert" role="alert">{t('campaigns.failed')}</p>
  {/if}
  {#if unreadable > 0}
    <p class="alert" role="alert">{t('campaigns.unreadable', { count: unreadable })}</p>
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
        <button
          type="button"
          class="button"
          bind:this={create}
          onclick={() => (screen.draft = newCampaignDraft(getLocale()))}
        >
          {t('campaigns.new')}
        </button>
        {#if campaigns.length === 0}
          <p class="empty">{t('campaigns.none')}</p>
        {:else}
          <ul aria-label={t('module.campaigns')}>
            {#each campaigns as campaign (campaign.id)}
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
            {/each}
          </ul>
        {/if}
      </div>
      <div class="detail" bind:this={detail}>
        {#if selected}
          {#key selected.id}
            <CampaignView campaign={selected} current={selected.id === current} {onDeleted} />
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
