<script lang="ts">
  import { tick } from 'svelte';
  import { getHistory } from '$lib/dice/history/service.svelte';
  import { formatDate, formatNumber, t } from '$lib/i18n';
  import { getOracleHistory } from '$lib/oracles/history/service.svelte';
  import type { OracleEntry } from '$lib/oracles/types';
  import { getLastDraw } from '$lib/tables/ui/drawer.svelte';
  import { drawBlock, oracleBlock, rollBlock } from '../results';
  import { say } from '../send';

  let { oninsert }: { oninsert: (block: string) => void } = $props();

  /** The latest of each kind, then all together. */
  const PER_KIND = 8;

  let open = $state(false);
  let opener: HTMLButtonElement;
  let list: HTMLElement | undefined = $state();

  /** One line to tell a consultation apart. */
  function asked({ question, answer, meaning, focus, generated }: OracleEntry): string {
    const outcome = answer
      ? t(`oracle.answer.${answer.answer}`)
      : (generated?.parts.map((part) => part.text).join(' · ') ??
        focus?.name ??
        meaning?.draws.map((draw) => draw.word).join(' · ') ??
        '');
    return question ? `${question} — ${outcome}` : outcome;
  }

  const results = $derived.by(() => {
    if (!open) return [];
    const rolls = (getHistory()?.rolls ?? []).slice(0, PER_KIND).map((roll) => ({
      key: roll.id,
      at: roll.rolledAt,
      kind: t('journal.insert.roll'),
      text: `${roll.result.notation} = ${formatNumber(roll.result.total)}`,
      block: () => rollBlock(roll, say)
    }));
    const oracles = (getOracleHistory()?.entries ?? []).slice(0, PER_KIND).map((entry) => ({
      key: entry.id,
      at: entry.askedAt,
      kind: t('journal.insert.oracle'),
      text: asked(entry),
      block: () => oracleBlock(entry, say)
    }));
    // Draws are not kept: only the latest one is there to insert.
    const draw = getLastDraw();
    const draws = draw
      ? [
          {
            key: draw.id,
            at: draw.drawnAt,
            kind: t('journal.insert.draw'),
            text: `${draw.results[0]?.tableName} — ${draw.results[0]?.text}`,
            block: () => drawBlock(draw, say)
          }
        ]
      : [];
    return [...rolls, ...oracles, ...draws].sort((a, b) => b.at.localeCompare(a.at));
  });

  const time = (iso: string) =>
    formatDate(new Date(iso), { dateStyle: 'short', timeStyle: 'short' });

  async function toggle() {
    open = !open;
    await tick();
    list?.querySelector('button')?.focus();
  }

  function insert(block: () => string) {
    open = false;
    oninsert(block());
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    open = false;
    opener.focus();
  }
</script>

<!-- Escape closes the list from anywhere in it. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="picker" {onkeydown}>
  <button
    type="button"
    class="button"
    bind:this={opener}
    aria-expanded={open}
    aria-controls="journal-results"
    onclick={toggle}
  >
    {t('journal.insert')}
  </button>
  <div id="journal-results" bind:this={list}>
    {#if open}
      {#if results.length === 0}
        <p>{t('journal.insert.none')}</p>
      {:else}
        <ul aria-label={t('journal.insert.list')}>
          {#each results as result (result.key)}
            <li>
              <button type="button" onclick={() => insert(result.block)}>
                <strong>{result.kind}</strong>
                <span class="text">{result.text}</span>
                <time datetime={result.at}>{time(result.at)}</time>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </div>
</div>

<style>
  ul {
    max-height: 14rem;
    margin: 0.5rem 0 0;
    padding: 0;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    list-style: none;
  }

  li button {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.75rem;
    width: 100%;
    padding: 0.375rem 0.75rem;
    border: 0;
    border-bottom: 1px solid var(--line);
    background: none;
    color: var(--fg);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  li button:hover {
    background: var(--raised);
  }

  .text {
    flex: 1 1 10rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  time,
  p {
    color: var(--muted);
  }

  p {
    margin: 0.5rem 0 0;
  }
</style>
