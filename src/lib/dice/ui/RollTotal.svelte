<script lang="ts">
  import { formatNumber, t } from '$lib/i18n';
  import type { Roll } from '../history/store';
  import { isFresh } from './present';

  let { roll }: { roll: Roll | null } = $props();

  const fresh = $derived(roll !== null && isFresh(roll.rolledAt, Date.now()));
</script>

<!-- Always there, so that screen readers announce each new total. -->
<div class="summary" role="status" aria-atomic="true">
  {#if roll}
    {@const { result } = roll}
    {#key roll.id}
      <p class={['total', { fresh }]}>
        <strong>{formatNumber(result.total)}</strong>
        {#if result.mode === 'successes'}
          <span>{t('dice.successes', { count: result.total })}</span>
        {/if}
      </p>
      <p class="rolled">{result.notation}</p>
    {/key}
  {:else}
    <p class="rolled">{t('dice.none')}</p>
  {/if}
</div>

<style>
  /* A fixed height: what follows does not move from one roll to the next. */
  .summary {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 6rem;
    margin: 0.5rem 0;
    text-align: center;
  }

  p {
    margin: 0;
  }

  .total {
    color: var(--accent);
    font-family: var(--font-head);
  }

  .fresh {
    animation: appear 0.25s ease-out;
  }

  @keyframes appear {
    from {
      opacity: 0.2;
      transform: scale(0.85);
    }
  }

  .total strong {
    font-size: 3.5rem;
    line-height: 1.2;
  }

  .total span {
    font-size: 1.25rem;
  }

  .rolled {
    color: var(--muted);
    overflow-wrap: anywhere;
  }
</style>
