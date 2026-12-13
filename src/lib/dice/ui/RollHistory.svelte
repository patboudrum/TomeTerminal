<script lang="ts">
  import { tick } from 'svelte';
  import { formatDate, formatNumber, t } from '$lib/i18n';
  import { clearRolls, getHistory, showMoreRolls } from '../history/service.svelte';
  import RollDetail from './RollDetail.svelte';

  let {
    onreroll,
    onsavemacro
  }: { onreroll: (input: string) => void; onsavemacro: (input: string) => void } = $props();

  const history = $derived(getHistory());

  // Dice are only drawn for the entries opened: a single roll can hold a thousand.
  let open = $state<Record<string, boolean>>({});
  let heading: HTMLHeadingElement;

  async function clear() {
    await clearRolls();
    // The button is gone. Not a text field: Ctrl+Z must undo the clearing.
    await tick();
    heading.focus();
  }

  const when = (iso: string) =>
    formatDate(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
</script>

<section aria-labelledby="history-title">
  <header>
    <h2 id="history-title" tabindex="-1" bind:this={heading}>{t('dice.history')}</h2>
    {#if history?.total}
      <span class="count">{t('dice.history.count', { count: history.total })}</span>
      <button type="button" class="button" onclick={clear}>{t('dice.history.clear')}</button>
    {/if}
  </header>

  {#if history === null}
    <p class="empty">{t('dice.history.unavailable')}</p>
  {:else if history.total === 0}
    <p class="empty">{t('dice.history.empty')}</p>
  {:else}
    <ul>
      {#each history.rolls as roll (roll.id)}
        <li>
          <details bind:open={() => open[roll.id] ?? false, (value) => (open[roll.id] = value)}>
            <summary>
              <time datetime={roll.rolledAt}>{when(roll.rolledAt)}</time>
              <span class="notation">{roll.result.notation}</span>
              <strong>
                {formatNumber(roll.result.total)}
                {#if roll.result.mode === 'successes'}
                  {t('dice.successes', { count: roll.result.total })}
                {/if}
              </strong>
              {#if roll.context}
                <span class="context">
                  {[roll.context.campaign, roll.context.scene].filter(Boolean).join(' · ')}
                </span>
              {/if}
            </summary>
            {#if open[roll.id]}
              <div class="entry">
                <button type="button" class="button" onclick={() => onreroll(roll.input)}>
                  {t('dice.history.again')}
                </button>
                <button type="button" class="button" onclick={() => onsavemacro(roll.input)}>
                  {t('dice.history.save')}
                </button>
                <RollDetail {roll} />
              </div>
            {/if}
          </details>
        </li>
      {/each}
    </ul>
    {#if history.total > history.rolls.length}
      <p class="more">
        <button type="button" class="button" onclick={() => showMoreRolls()}>
          {t('dice.history.more')}
        </button>
      </p>
    {/if}
  {/if}
</section>

<style>
  section {
    margin-top: 2rem;
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    border-bottom: 1px solid var(--line);
    padding-bottom: 0.5rem;
  }

  h2 {
    flex: 1;
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.25rem;
  }

  .count,
  .empty {
    color: var(--muted);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    border-bottom: 1px solid var(--line);
  }

  summary {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 1rem;
    min-height: var(--close-target);
    padding: 0.375rem 0;
    cursor: pointer;
  }

  /* A flex summary loses its marker: draw it again. */
  summary::before {
    content: '▸' / '';
    color: var(--muted);
  }

  details[open] summary::before {
    content: '▾' / '';
  }

  time {
    color: var(--muted);
  }

  .notation {
    flex: 1;
    min-width: 6rem;
    overflow-wrap: anywhere;
  }

  /* On its own line, under the roll. */
  .context {
    flex-basis: 100%;
    color: var(--muted);
    font-size: 0.8125rem;
    overflow-wrap: anywhere;
  }

  .entry {
    padding: 0 0 0.75rem 1.25rem;
  }

  .more {
    text-align: center;
  }
</style>
