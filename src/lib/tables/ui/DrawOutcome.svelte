<script lang="ts">
  import RollDetail from '$lib/dice/ui/RollDetail.svelte';
  import { isFresh } from '$lib/dice/ui/present';
  import { formatNumber, t } from '$lib/i18n';
  import { getLastDraw } from './drawer.svelte';

  const last = $derived(getLastDraw());
  const fresh = $derived(last !== null && isFresh(last.drawnAt, Date.now()));
  const how = $derived(last?.result.draw);
</script>

<!-- Always there, so that screen readers announce each new result. -->
<div class="summary" role="status" aria-atomic="true">
  {#if last && how}
    {#key last.id}
      <p class={['text', { fresh }]}>{last.result.text}</p>
      <p class="from">
        {last.result.tableName} ·
        {how.kind === 'weighted'
          ? t('tables.draw.weighted', { value: how.value, total: how.outOf })
          : `${how.roll.notation} → ${formatNumber(how.roll.total)}`}
      </p>
    {/key}
  {:else}
    <p class="from">{t('tables.draw.none')}</p>
  {/if}
</div>

{#if last && how?.kind === 'dice'}
  <details>
    <summary>{t('dice.detail')}</summary>
    <RollDetail
      roll={{ id: last.id, rolledAt: last.drawnAt, input: how.roll.notation, result: how.roll }}
    />
  </details>
{/if}

<style>
  .summary {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 4.5rem;
    margin-bottom: 0.5rem;
    text-align: center;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0;
  }

  .text {
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.5rem;
    white-space: pre-wrap;
  }

  .fresh {
    animation: appear 0.25s ease-out;
  }

  @keyframes appear {
    from {
      opacity: 0.2;
      transform: scale(0.95);
    }
  }

  .from {
    color: var(--muted);
  }

  details {
    color: var(--muted);
    text-align: center;
  }

  summary {
    cursor: pointer;
  }

  details > :global(ol) {
    color: var(--fg);
    text-align: left;
  }
</style>
