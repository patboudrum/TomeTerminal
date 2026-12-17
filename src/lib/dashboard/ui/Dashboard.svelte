<script lang="ts">
  import { tick } from 'svelte';
  import {
    campaignsFailed,
    campaignsLoaded,
    getCampaigns,
    getCurrentCampaign,
    setCurrentCampaign
  } from '$lib/campaigns/service.svelte';
  import { showInCampaigns } from '$lib/campaigns/ui/navigate';
  import { getLocale, t } from '$lib/i18n';
  import CurrentCampaign from './CurrentCampaign.svelte';
  import QuickAccess from './QuickAccess.svelte';

  let page: HTMLElement;
  const campaigns = $derived(getCampaigns());
  const current = $derived(getCurrentCampaign());
  const playable = $derived(campaigns?.filter((campaign) => !campaign.archived));

  // The button used goes away: keyboard users land on the campaign it chose.
  async function play(id: string) {
    await setCurrentCampaign(id);
    await tick();
    page.querySelector<HTMLElement>('h2')?.focus();
  }
</script>

<div class="page" bind:this={page}>
  <h1 class="ornate">{t('module.dashboard')}</h1>
  {#if campaignsFailed()}
    <p class="alert" role="alert">{t('campaigns.failed')}</p>
  {/if}

  {#if current}
    {#key current.id}
      <CurrentCampaign campaign={current} />
    {/key}
  {:else}
    <!-- Nothing is said of the campaigns before they are read. -->
    {#if campaigns}
      <section aria-labelledby="dashboard-none">
        <h2 id="dashboard-none">{t('dashboard.none')}</h2>
        <div class="actions">
          {#each playable ?? [] as campaign (campaign.id)}
            <button type="button" class="button" onclick={() => play(campaign.id)}>
              {t('dashboard.play', { name: campaign.name })}
            </button>
          {/each}
          <button
            type="button"
            class="button"
            onclick={() => showInCampaigns({ view: 'new', language: getLocale() })}
          >
            {t('campaigns.new')}
          </button>
        </div>
      </section>
    {:else if campaignsLoaded()}
      <p class="alert" role="alert">{t('campaigns.unavailable')}</p>
    {/if}
    <QuickAccess />
  {/if}
</div>

<style>
  .page {
    max-width: 72rem;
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

  h2 {
    margin: 0 0 0.75rem;
    font-family: var(--font-head);
    font-size: 1.25rem;
  }

  section {
    margin-bottom: 1.5rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .actions button {
    overflow-wrap: anywhere;
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
</style>
