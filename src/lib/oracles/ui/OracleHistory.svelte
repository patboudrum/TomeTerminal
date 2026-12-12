<script lang="ts">
  import { tick } from 'svelte';
  import { formatDate, t } from '$lib/i18n';
  import { clearOracleHistory, getOracleHistory, showMoreEntries } from '../history/service.svelte';
  import type { OracleEntry } from '../types';
  import OracleOutcome from './OracleOutcome.svelte';

  const history = $derived(getOracleHistory());

  let heading: HTMLHeadingElement;

  async function clear() {
    await clearOracleHistory();
    // The button is gone. Not a text field: Ctrl+Z must undo the clearing.
    await tick();
    heading.focus();
  }

  const when = (iso: string) =>
    formatDate(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  /** One line: the answer, or what was drawn. */
  const summary = ({ answer, meaning, focus, generated }: OracleEntry) => {
    if (answer) return t(`oracle.answer.${answer.answer}`);
    if (generated) {
      return t('scene.action.named', {
        action: generated.name,
        name: generated.parts[0]?.text ?? ''
      });
    }
    return focus?.name ?? meaning?.draws.map((draw) => draw.word).join(' · ') ?? '';
  };
</script>

<section aria-labelledby="oracle-history-title">
  <header>
    <h2 id="oracle-history-title" tabindex="-1" bind:this={heading}>{t('oracle.history')}</h2>
    {#if history?.total}
      <span class="muted">{t('oracle.history.count', { count: history.total })}</span>
      <button type="button" class="button" onclick={clear}>{t('oracle.history.clear')}</button>
    {/if}
  </header>

  {#if history === null}
    <p class="muted">{t('oracle.history.unavailable')}</p>
  {:else if history.total === 0}
    <p class="muted">{t('oracle.history.empty')}</p>
  {:else}
    <ul>
      {#each history.entries as entry (entry.id)}
        <li>
          <details>
            <summary>
              <time datetime={entry.askedAt}>{when(entry.askedAt)}</time>
              <span class="asked">{entry.question}</span>
              <strong>{summary(entry)}</strong>
            </summary>
            <div class="entry"><OracleOutcome {entry} /></div>
          </details>
        </li>
      {/each}
    </ul>
    {#if history.total > history.entries.length}
      <p class="more">
        <button type="button" class="button" onclick={() => showMoreEntries()}>
          {t('oracle.history.more')}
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

  .muted,
  time {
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

  .asked {
    flex: 1;
    min-width: 6rem;
    overflow-wrap: anywhere;
  }

  .entry {
    padding: 0 0 0.75rem 1.25rem;
    text-align: center;
  }

  .more {
    text-align: center;
  }
</style>
