<script lang="ts">
  import { t } from '$lib/i18n';
  import { draftFrom, type StoredTable } from '../library/draft';
  import { deleteTable, duplicateTable, getTables } from '../library/service.svelte';
  import { TABLE_LIMITS, type TableLink } from '../types';
  import { draw, getLastDraw } from './drawer.svelte';
  import { drawnEntries, rangeLabel } from './present';
  import { openEditor, openTransfer, screen } from './screen.svelte';

  let { stored, ondeleted }: { stored: StoredTable; ondeleted: () => void } = $props();

  const table = $derived(stored.table);
  const rows = $derived(
    table.mode === 'range'
      ? table.entries.map((entry) => ({ ...entry, key: rangeLabel(entry) }))
      : table.entries.map((entry) => ({ ...entry, key: String(entry.weight) }))
  );
  const drawn = $derived(
    drawnEntries(
      getLastDraw()?.results ?? [],
      table.id,
      rows.map((row) => row.text)
    )
  );
  const names = $derived(new Map(getTables()?.map((other) => [other.table.id, other.table.name])));

  function linkLabel({ table: id, times }: TableLink): string {
    const name =
      id === table.id ? t('tables.link.self') : (names.get(id) ?? t('tables.link.missing'));
    return times > 1 ? `${name} × ${times}` : name;
  }

  let times = $state(1);

  function drawSeveral() {
    // An emptied or out of range field still draws.
    times = Math.min(TABLE_LIMITS.times, Math.max(1, Math.trunc(times || 1)));
    draw(table, times);
  }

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
    <button type="button" class="button" onclick={drawSeveral}>{t('tables.draw')}</button>
    <label>
      <input type="number" min="1" max={TABLE_LIMITS.times} bind:value={times} />
      {t('tables.times')}
    </label>
    <button type="button" class="button" onclick={() => openEditor(draftFrom(stored))}>
      {t('tables.edit')}
    </button>
    <button type="button" class="button" onclick={duplicate}>{t('tables.duplicate')}</button>
    <button
      type="button"
      class="button"
      onclick={() => openTransfer({ kind: 'export', ids: [table.id] })}
    >
      {t('tables.export')}
    </button>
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
      {#each rows as { key, text, links }, index (index)}
        <!-- A marker and a heavier line, not only a colour. -->
        <tr aria-current={drawn.has(index) ? 'true' : undefined}>
          <td class="key">
            {#if drawn.has(index)}
              <span aria-hidden="true">▶</span>
              <span class="visually-hidden">{t('tables.drawn')}</span>
            {/if}
            {key}
          </td>
          <td class="text">
            {#if text}<div class="result">{text}</div>{/if}
            {#each links ?? [] as link, position (position)}
              <div class="link">
                <span aria-hidden="true">↳</span>
                <span class="visually-hidden">{t('tables.link.then')}</span>
                {linkLabel(link)}
              </div>
            {/each}
          </td>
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
  }

  .result {
    white-space: pre-wrap;
  }

  .link {
    color: var(--muted);
  }

  label {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    color: var(--muted);
  }

  input {
    width: 4rem;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  tr[aria-current='true'] td {
    border-bottom: 2px solid var(--accent);
    background: var(--raised);
    font-weight: 600;
  }
</style>
