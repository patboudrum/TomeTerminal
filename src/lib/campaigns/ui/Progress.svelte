<script lang="ts">
  import { t } from '$lib/i18n';
  import { stepElement } from '../element-service.svelte';
  import { clampValue, clockSegments } from '../progress';
  import type { CampaignElement } from '../types';

  let { campaignId, element }: { campaignId: string; element: CampaignElement } = $props();

  const name = $derived(element.name);
  const size = $derived(element.size);
  const value = $derived(clampValue(element.value, size));

  const step = (by: 1 | -1) => stepElement(campaignId, element.id, by);
</script>

<div class="progress">
  <!-- The drawing says nothing the count beside it does not. -->
  {#if element.kind === 'clock'}
    <svg class="clock" viewBox="0 0 100 100" aria-hidden="true">
      {#each clockSegments(size, 47) as segment, rank (rank)}
        <path d={segment} class:filled={rank < value} />
      {/each}
    </svg>
  {:else}
    <svg class="gauge" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
      <rect class="track" width="100" height="10" />
      <rect class="filled" width={size > 0 ? (value / size) * 100 : 0} height="10" />
    </svg>
  {/if}
  <!-- Kept on one line. At its bounds a button stays focusable: it only says it does nothing. -->
  <div class="controls">
    <button
      type="button"
      class="button step"
      aria-label={t('elements.progress.less', { name })}
      aria-disabled={value <= 0}
      onclick={() => step(-1)}
    >
      −
    </button>
    <span class="count" role="status" aria-atomic="true">
      <span class="visually-hidden">{name}</span>
      {t('elements.progress', { value, size })}
      {#if value >= size}<em>{t('elements.progress.full')}</em>{/if}
    </span>
    <button
      type="button"
      class="button step"
      aria-label={t('elements.progress.more', { name })}
      aria-disabled={value >= size}
      onclick={() => step(1)}
    >
      +
    </button>
  </div>
</div>

<style>
  .progress {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.375rem;
  }

  .clock {
    width: 4rem;
    height: 4rem;
  }

  path {
    fill: var(--panel);
    stroke: var(--muted);
    stroke-width: 3;
    stroke-linejoin: round;
  }

  .gauge {
    flex: 1 1 8rem;
    max-width: 16rem;
    height: 0.75rem;
    border: 1px solid var(--muted);
    border-radius: var(--radius);
  }

  .track {
    fill: var(--panel);
  }

  path.filled,
  rect.filled {
    fill: var(--accent);
  }

  .controls {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .step {
    min-width: 2.5rem;
  }

  .step[aria-disabled='true'] {
    opacity: 0.5;
    cursor: default;
  }

  .count {
    /* Wide enough for the buttons not to move as the count changes. */
    min-width: 5ch;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  em {
    display: block;
    color: var(--accent);
    font-style: normal;
    font-weight: 600;
  }
</style>
