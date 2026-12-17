<script lang="ts">
  import { drawBlock } from '$lib/journal/results';
  import SendToJournal from '$lib/journal/ui/SendToJournal.svelte';
  import { getLastDraw } from '$lib/tables/ui/drawer.svelte';
  import { tick } from 'svelte';
  import { getLocale, t } from '$lib/i18n';
  import { getChoices } from '$lib/settings/preferences.svelte';
  import { getTables, tablesFailed } from '$lib/tables/library/service.svelte';
  import { groupTables } from '$lib/tables/library/view';
  import DrawOutcome from '$lib/tables/ui/DrawOutcome.svelte';
  import ExportPanel from '$lib/tables/ui/ExportPanel.svelte';
  import ImportPanel from '$lib/tables/ui/ImportPanel.svelte';
  import { screen } from '$lib/tables/ui/screen.svelte';
  import TableForm from '$lib/tables/ui/TableForm.svelte';
  import TableList from '$lib/tables/ui/TableList.svelte';
  import TableView from '$lib/tables/ui/TableView.svelte';

  const tables = $derived(getTables());
  const checkedTags = $derived(getChoices().tableTags ?? []);
  const groups = $derived(
    groupTables(
      tables ?? [],
      { query: screen.query, favoritesOnly: screen.favoritesOnly, tags: checkedTags },
      getLocale()
    )
  );
  const selected = $derived(tables?.find((stored) => stored.table.id === screen.selected));
  // A table the filters leave out of the list is not shown beside it either.
  const listed = $derived(
    groups.some((group) => group.tables.some((stored) => stored.table.id === screen.selected))
  );

  let list: TableList | undefined = $state();
  let detail: HTMLElement | undefined = $state();

  async function select(id: string) {
    screen.selected = id;
    screen.status = null;
    await tick();
    // Below the list on a narrow window.
    detail?.scrollIntoView({ block: 'nearest' });
  }

  // Keyboard users end up on the table they were working on, or back at the list.
  async function closePanel() {
    screen.draft = null;
    screen.transfer = null;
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
  {#if getLastDraw()}
    {@const last = getLastDraw()!}
    <SendToJournal id={last.id} block={(say) => drawBlock(last, say)} />
  {/if}
  <!-- Always there, so that what appears in it is announced. -->
  <p class="status" role="status">
    {screen.status ? t(screen.status.key, screen.status.values) : ''}
  </p>

  {#if screen.draft}
    {#key screen.draft.id}
      <TableForm onclose={closePanel} />
    {/key}
  {:else if tables === null}
    <p class="empty">{t('tables.unavailable')}</p>
  {:else if screen.transfer?.kind === 'import'}
    <ImportPanel transfer={screen.transfer} {tables} onclose={closePanel} />
  {:else if screen.transfer}
    <ExportPanel ids={screen.transfer.ids} {tables} onclose={closePanel} />
  {:else}
    <div class="panes">
      <div class="list">
        <TableList bind:this={list} {tables} {groups} {checkedTags} onselect={select} />
      </div>
      <div class="detail" bind:this={detail}>
        {#if selected && listed}
          <!-- Made anew for each table: what was typed beside "draw" is not for the next one. -->
          {#key selected.table.id}
            <TableView stored={selected} ondeleted={onDeleted} />
          {/key}
        {:else if selected}
          <p class="empty">{t('tables.hidden', { name: selected.table.name })}</p>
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

  .status {
    margin: 0.5rem 0 0;
    text-align: center;
  }

  .status:empty {
    margin: 0;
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
