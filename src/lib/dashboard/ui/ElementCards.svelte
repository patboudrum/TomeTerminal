<script lang="ts">
  import { showInCampaigns } from '$lib/campaigns/ui/navigate';
  import Progress from '$lib/campaigns/ui/Progress.svelte';
  import type { ElementKind, LoadedCampaign } from '$lib/campaigns/types';
  import { getLocale, t } from '$lib/i18n';
  import { castOf, openThreads, progressOf } from '../summary';
  import Card from './Card.svelte';

  let { campaign }: { campaign: LoadedCampaign } = $props();

  const threads = $derived(openThreads(campaign, getLocale()));
  const progress = $derived(progressOf(campaign, getLocale()));
  const cast = $derived(castOf(campaign, getLocale()));
</script>

{#snippet manage(kind: ElementKind, label: string)}
  <button
    type="button"
    class="button"
    onclick={() => showInCampaigns({ view: 'elements', campaignId: campaign.id, kind })}
  >
    {label}
  </button>
{/snippet}

<Card id="dashboard-threads" title={t('dashboard.threads')}>
  {#if threads.length === 0}
    <p class="muted">{t('dashboard.threads.none')}</p>
  {:else}
    <ul>
      {#each threads as thread (thread.id)}
        <li>
          <strong>{thread.name}</strong>
          {#if thread.description}<p class="muted clipped">{thread.description}</p>{/if}
        </li>
      {/each}
    </ul>
  {/if}
  {@render manage('thread', t('dashboard.manage.thread'))}
</Card>

<Card id="dashboard-progress" title={t('dashboard.progress')}>
  {#if progress.length === 0}
    <p class="muted">{t('dashboard.progress.none')}</p>
  {:else}
    <ul>
      {#each progress as element (element.id)}
        <li>
          <strong>{element.name}</strong>
          <Progress campaignId={campaign.id} {element} />
        </li>
      {/each}
    </ul>
  {/if}
  <span class="row">
    {@render manage('clock', t('dashboard.manage.clock'))}
    {@render manage('gauge', t('dashboard.manage.gauge'))}
  </span>
</Card>

<Card id="dashboard-cast" title={t('dashboard.cast')}>
  {#if cast.length === 0}
    <p class="muted">{t('dashboard.cast.none')}</p>
  {:else}
    <ul>
      {#each cast as character (character.id)}
        <li>
          {character.name}
          {#if character.player}<em>{t('elements.player.badge')}</em>{/if}
        </li>
      {/each}
    </ul>
  {/if}
  {@render manage('character', t('dashboard.manage.character'))}
</Card>

<style>
  /* A long description is read on the campaign screen. */
  .clipped {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  em {
    margin-left: 0.5rem;
    color: var(--accent);
    font-style: normal;
    font-weight: 600;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
