<script lang="ts">
  import RollDetail from '$lib/dice/ui/RollDetail.svelte';
  import { isFresh } from '$lib/dice/ui/present';
  import { formatNumber, t } from '$lib/i18n';
  import type { DrawResult, Followed } from '../types';
  import { getLastDraw } from './drawer.svelte';

  const last = $derived(getLastDraw());
  const fresh = $derived(last !== null && isFresh(last.drawnAt, Date.now()));
  // The dice are detailed for a single draw only: several lines say enough for more.
  const single = $derived(last?.results.length === 1 ? last.results[0]! : null);

  function how({ tableName, draw }: DrawResult): string {
    const detail =
      draw.kind === 'weighted'
        ? t('tables.draw.weighted', { value: draw.value, total: draw.outOf })
        : `${draw.roll.notation} → ${formatNumber(draw.roll.total)}`;
    return `${tableName} · ${detail}`;
  }
</script>

{#snippet outcome(result: DrawResult)}
  {#if result.text}<p class="text">{result.text}</p>{/if}
  <p class="from">{how(result)}</p>
  {#if result.followed.length}
    <ul class="followed">
      {#each result.followed as item, index (index)}
        <li>{@render linked(item)}</li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#snippet linked(item: Followed)}
  {#if item.kind === 'drawn'}
    {@render outcome(item.result)}
  {:else if item.kind === 'missing'}
    <p class="from">{t('tables.link.missing')}</p>
  {:else}
    <p class="from">{t(`tables.link.${item.kind}`, { name: item.tableName })}</p>
  {/if}
{/snippet}

<!-- Always there, so that screen readers announce each new result. -->
<div class="summary" role="status" aria-atomic="true">
  {#if last}
    {#key last.id}
      <ol class={['results', { fresh, several: !single }]}>
        {#each last.results as result, index (index)}
          <li>{@render outcome(result)}</li>
        {/each}
      </ol>
    {/key}
  {:else}
    <p class="from">{t('tables.draw.none')}</p>
  {/if}
</div>

{#if last && single?.draw.kind === 'dice'}
  <details>
    <summary>{t('dice.detail')}</summary>
    <RollDetail
      roll={{
        id: last.id,
        rolledAt: last.drawnAt,
        input: single.draw.roll.notation,
        result: single.draw.roll
      }}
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

  ol,
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .several {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .several > li + li {
    border-top: 1px solid var(--line);
    padding-top: 0.5rem;
  }

  .text {
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.5rem;
    white-space: pre-wrap;
  }

  .several .text,
  .followed .text {
    font-size: 1.15rem;
  }

  /* One level of indentation per link, the block itself staying centred. */
  .followed {
    display: inline-block;
    max-width: 100%;
    margin-top: 0.375rem;
    text-align: left;
  }

  .followed > li {
    margin-top: 0.25rem;
    border-left: 2px solid var(--line);
    padding-left: 0.75rem;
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
