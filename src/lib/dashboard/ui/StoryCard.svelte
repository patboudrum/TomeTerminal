<script lang="ts">
  import { t } from '$lib/i18n';
  import type { WhereWeAre } from '../summary';
  import Card from './Card.svelte';

  let { where }: { where: WhereWeAre } = $props();
</script>

<Card id="dashboard-where" title={t('dashboard.where')}>
  {#if where.session}
    <p class="muted">{where.scenario?.name} · {where.session.name}</p>
    {#if where.session.summary}<p class="summary">{where.session.summary}</p>{/if}
    {#if where.scene}
      <h4>{t('dashboard.where.scene', { name: where.scene.name })}</h4>
      {#if where.scene.summary}<p class="summary">{where.scene.summary}</p>{/if}
    {:else}
      <p class="muted">{t('dashboard.where.noScene')}</p>
    {/if}
  {:else}
    <p class="muted">{t('dashboard.where.none')}</p>
  {/if}
</Card>

<style>
  h4 {
    margin: 0.75rem 0 0.25rem;
    font-size: 1rem;
  }

  .summary {
    white-space: pre-wrap;
  }
</style>
