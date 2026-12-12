<script lang="ts">
  import { tick } from 'svelte';
  import { getLocale, t } from '$lib/i18n';
  import type { StoredTable } from '../library/draft';
  import { getTables } from '../library/service.svelte';
  import { sortTables } from '../library/view';
  import { TABLE_LIMITS } from '../types';
  import { screen } from './screen.svelte';

  /** The links of one entry of the draft being edited. */
  let { index, invalid }: { index: number; invalid: boolean } = $props();

  const draft = screen.draft!;
  const entry = $derived(draft.entries[index]!);
  const others = $derived(
    sortTables(getTables() ?? [], getLocale()).filter((stored) => stored.table.id !== draft.id)
  );
  const known = $derived(new Set([draft.id, ...others.map((stored) => stored.table.id)]));

  let list: HTMLElement | undefined = $state();

  /** Folder and tags tell apart tables of the same name. */
  function label({ table, folder, tags }: StoredTable): string {
    const context = [folder, ...tags].filter(Boolean).join(', ');
    return context ? `${table.name} (${context})` : table.name;
  }

  async function remove(position: number) {
    entry.links.splice(position, 1);
    await tick();
    // To the link now at that place, else back to the text of the entry.
    const selects = list?.querySelectorAll('select');
    const next = selects?.[Math.min(position, selects.length - 1)];
    (next ?? document.querySelector<HTMLElement>(`[data-field="text-${index}"]`))?.focus();
  }
</script>

{#if entry.links.length}
  <ul bind:this={list}>
    {#each entry.links as link, position (link.key)}
      {@const about = { link: position + 1, entry: index + 1 }}
      <li>
        <span aria-hidden="true">↳ {t('tables.link.then')}</span>
        <span class="select">
          <select
            bind:value={link.table}
            aria-label={t('tables.link.table', about)}
            aria-invalid={invalid ? 'true' : undefined}
            data-field={position === 0 ? `links-${index}` : undefined}
            data-link="{index}-{position}"
          >
            <option value="">{t('tables.link.choose')}</option>
            <option value={draft.id}>{t('tables.link.self')}</option>
            {#each others as stored (stored.table.id)}
              <option value={stored.table.id}>{label(stored)}</option>
            {/each}
            {#if link.table && !known.has(link.table)}
              <option value={link.table}>{t('tables.link.missing')}</option>
            {/if}
          </select>
        </span>
        <input
          type="text"
          inputmode="numeric"
          bind:value={link.times}
          maxlength={String(TABLE_LIMITS.times).length}
          aria-label={t('tables.link.count', about)}
        />
        <span aria-hidden="true">{t('tables.link.unit')}</span>
        <button
          type="button"
          class="button"
          aria-label={t('tables.link.remove', about)}
          title={t('tables.link.remove', about)}
          onclick={() => remove(position)}
        >
          ×
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    flex-basis: 100%;
    margin: 0;
    padding: 0 0 0 1.5rem;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.125rem 0;
    color: var(--muted);
  }

  .select {
    position: relative;
    flex: 0 1 18rem;
    min-width: 0;
  }

  .select::after {
    content: '▾' / '';
    position: absolute;
    top: 50%;
    right: 0.5rem;
    transform: translateY(-50%);
    pointer-events: none;
  }

  /* Drawn like the other fields: the native look ignores the skin. */
  select,
  input {
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  select {
    width: 100%;
    padding-right: 1.5rem;
    appearance: none;
  }

  input {
    width: 3.5rem;
  }

  [aria-invalid='true'] {
    border-color: var(--accent);
    border-style: dashed;
  }

  select,
  input,
  button {
    scroll-margin-bottom: 8rem;
  }
</style>
