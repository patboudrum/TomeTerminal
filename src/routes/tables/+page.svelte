<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '$lib/i18n';
  import { getTables, tablesFailed } from '$lib/tables/library/service.svelte';
  import DrawOutcome from '$lib/tables/ui/DrawOutcome.svelte';
  import { screen } from '$lib/tables/ui/screen.svelte';
  import TableForm from '$lib/tables/ui/TableForm.svelte';
  import TableList from '$lib/tables/ui/TableList.svelte';
  import TableView from '$lib/tables/ui/TableView.svelte';

  const tables = $derived(getTables());
  const selected = $derived(tables?.find((stored) => stored.table.id === screen.selected));

  let list: TableList | undefined = $state();
  let detail: HTMLElement | undefined = $state();

  async function select(id: string) {
    screen.selected = id;
    await tick();
    // Below the list on a narrow window.
    detail?.scrollIntoView({ block: 'nearest' });
  }

  // Keyboard users end up on the table they were working on, or back at the list.
  async function closeEditor() {
    screen.draft = null;
    await tick();
    const title = detail?.querySelector<HTMLElement>('h2');
    if (title) title.focus();
    else list?.focusList();
  }

  async function onDeleted() {
    await tick();
    list?.focusList();
  }
</script>

<div class="page">
  <h1 class="ornate">{t('module.tables')}</h1>
  {#if tablesFailed()}
    <p class="alert" role="alert">{t('tables.failed')}</p>
  {/if}
  <DrawOutcome />

  {#if screen.draft}
    {#key screen.draft.id}
      <TableForm onclose={closeEditor} />
    {/key}
  {:else if tables === null}
    <p class="empty">{t('tables.unavailable')}</p>
  {:else}
    <div class="panes">
      <div class="list">
        <TableList bind:this={list} {tables} onselect={select} />
      </div>
      <div class="detail" bind:this={detail}>
        {#if selected}
          <TableView stored={selected} ondeleted={onDeleted} />
        {:else if tables.length > 0}
          <p class="empty">{t('tables.select')}</p>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .page {
    max-width: 64rem;
    margin: 0 auto;
    padding: 1.5rem 2rem 3rem;
  }

  h1 {
    margin: 0 0 1rem;
    color: var(--accent);
    font-family: var(--font-head);
    text-align: center;
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  .empty {
    color: var(--muted);
  }

  .panes {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 1.5rem;
    margin-top: 1rem;
  }

  .list {
    flex: 1 1 16rem;
    min-width: 0;
  }

  .detail {
    flex: 3 1 22rem;
    min-width: 0;
  }
</style>
