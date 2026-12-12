<script lang="ts">
  import { t } from '$lib/i18n';
  import { draftFrom, type StoredTable } from '../library/draft';
  import { deleteTable, duplicateTable } from '../library/service.svelte';
  import { TABLE_LIMITS } from '../types';
  import { draw, getLastDraw } from './drawer.svelte';
  import { rangeLabel } from './present';
  import { openEditor, screen } from './screen.svelte';

  let { stored, ondeleted }: { stored: StoredTable; ondeleted: () => void } = $props();

  const table = $derived(stored.table);
  const rows = $derived(
    table.mode === 'range'
      ? table.entries.map((entry) => ({ key: rangeLabel(entry), text: entry.text }))
      : table.entries.map((entry) => ({ key: String(entry.weight), text: entry.text }))
  );
  // Marked only while the entry drawn is still the one at that place.
  const drawn = $derived.by(() => {
    const result = getLastDraw()?.result;
    if (result?.tableId !== table.id || rows[result.entry]?.text !== result.text) return -1;
    return result.entry;
  });

  /** Room left in the name for the mention of a copy. */
  const COPY_ROOM = 20;

  async function duplicate() {
    const copyId = crypto.randomUUID();
    const name = table.name.slice(0, TABLE_LIMITS.name - COPY_ROOM);
    await duplicateTable(table.id, copyId, t('tables.copyName', { name }));
    screen.selected = copyId;
  }

  async function remove() {
    await deleteTable(table.id);
    ondeleted();
  }
</script>

<article aria-labelledby="table-title">
  <h2 id="table-title" tabindex="-1">{table.name}</h2>
  <p class="about">
    {table.mode === 'range' ? `${t('tables.range')} · ${table.dice}` : t('tables.weighted')}
    · {t('tables.count', { count: table.entries.length })}
    {#if stored.folder}· {stored.folder}{/if}
    {#if stored.tags.length}· {stored.tags.join(', ')}{/if}
  </p>
  <div class="actions">
    <button type="button" class="button" onclick={() => draw(table)}>{t('tables.draw')}</button>
    <button type="button" class="button" onclick={() => openEditor(draftFrom(stored))}>
      {t('tables.edit')}
    </button>
    <button type="button" class="button" onclick={duplicate}>{t('tables.duplicate')}</button>
    <button type="button" class="button" onclick={remove}>{t('tables.delete')}</button>
  </div>

  <table>
    <thead>
      <tr>
        <th scope="col">{table.mode === 'range' ? table.dice : t('tables.weight')}</th>
        <th scope="col">{t('tables.result')}</th>
      </tr>
    </thead>
    <tbody>
      {#each rows as { key, text }, index (index)}
        <!-- A marker and a heavier line, not only a colour. -->
        <tr aria-current={index === drawn ? 'true' : undefined}>
          <td class="key">
            {#if index === drawn}
              <span aria-hidden="true">▶</span>
              <span class="visually-hidden">{t('tables.drawn')}</span>
            {/if}
            {key}
          </td>
          <td class="text">{text}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</article>

<style>
  h2 {
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.25rem;
    overflow-wrap: anywhere;
  }

  .about {
    margin: 0.25rem 0 0.75rem;
    color: var(--muted);
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 0.375rem 0.5rem;
    border-bottom: 1px solid var(--line);
    text-align: left;
    vertical-align: top;
  }

  th {
    color: var(--muted);
    font-weight: 600;
  }

  .key {
    width: 6rem;
    white-space: nowrap;
  }

  .text {
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  tr[aria-current='true'] td {
    border-bottom: 2px solid var(--accent);
    background: var(--raised);
    font-weight: 600;
  }
</style>
