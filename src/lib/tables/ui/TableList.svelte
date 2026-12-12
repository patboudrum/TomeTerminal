<script lang="ts">
  import { tick } from 'svelte';
  import { getLocale, t } from '$lib/i18n';
  import { choose } from '$lib/settings/preferences.svelte';
  import { FILING_LIMITS, newDraft, type StoredTable } from '../library/draft';
  import { renameFolder, toggleTableFavorite } from '../library/service.svelte';
  import { isChecked, tagNames, toggleTag, UNTAGGED, type FolderGroup } from '../library/view';
  import { draw } from './drawer.svelte';
  import { openEditor, openTransfer, screen } from './screen.svelte';
  import { pickImport } from './transfer';

  let {
    tables,
    groups,
    checkedTags,
    onselect
  }: {
    tables: readonly StoredTable[];
    /** The tables the filters let through, as listed. */
    groups: readonly FolderGroup[];
    checkedTags: readonly string[];
    onselect: (id: string) => void;
  } = $props();

  const tags = $derived(tagNames(tables, getLocale()));

  let renaming = $state<string | null>(null);
  let newName = $state('');
  let section: HTMLElement;
  let creator: HTMLButtonElement;

  const focus = (node: HTMLInputElement) => node.focus();

  // A change of order moves rows, and a moved button loses the focus: give it back.
  $effect.pre(() => {
    void groups;
    const focused = document.activeElement as HTMLElement | null;
    if (!section?.contains(focused)) return;
    void tick().then(() => {
      if (focused?.isConnected && document.activeElement === document.body) focused.focus();
    });
  });

  export function focusList() {
    creator.focus();
  }

  /** What the filters let through, as listed. */
  function exportList() {
    const ids = groups.flatMap((group) => group.tables.map((stored) => stored.table.id));
    openTransfer({ kind: 'export', ids });
  }

  function startRenaming(folder: string) {
    renaming = folder;
    newName = folder;
  }

  async function rename(event: SubmitEvent) {
    event.preventDefault();
    const from = renaming;
    renaming = null;
    if (from !== null) await renameFolder(from, newName);
    await tick();
    creator.focus();
  }
</script>

<section aria-label={t('tables.list')} bind:this={section}>
  <div class="tools">
    <button type="button" class="button" bind:this={creator} onclick={() => openEditor(newDraft())}>
      {t('tables.new')}
    </button>
    <div class="files">
      <button type="button" class="button" onclick={pickImport}>{t('tables.import')}</button>
      {#if groups.length > 0}
        <button type="button" class="button" onclick={exportList}>{t('tables.export.list')}</button>
      {/if}
    </div>
    <label class="search">
      <span class="visually-hidden">{t('tables.search')}</span>
      <input type="search" bind:value={screen.query} placeholder={t('tables.search.placeholder')} />
    </label>
    <label class="only">
      <input type="checkbox" bind:checked={screen.favoritesOnly} />
      {t('tables.favoritesOnly')}
    </label>
    <!-- With no tag at all, there is nothing to choose between. -->
    {#if tags.some((tag) => tag !== UNTAGGED)}
      <fieldset aria-describedby="tag-filter-help">
        <legend>{t('tables.tagFilter')}</legend>
        {#each tags as tag (tag)}
          <label>
            <input
              type="checkbox"
              checked={isChecked(checkedTags, tag)}
              onchange={() => choose({ tableTags: toggleTag(checkedTags, tag) })}
            />
            {tag === UNTAGGED ? t('tables.untagged') : tag}
          </label>
        {/each}
        <small id="tag-filter-help">{t('tables.tagFilter.help')}</small>
      </fieldset>
    {/if}
  </div>

  {#if tables.length === 0}
    <p class="empty">{t('tables.empty')}</p>
  {:else if groups.length === 0}
    <p class="empty">{t('tables.noMatch')}</p>
  {/if}

  {#each groups as { folder, tables: inside } (folder)}
    {#if folder || groups.length > 1}
      <div class="folder">
        {#if folder && renaming === folder}
          <form onsubmit={rename}>
            <label>
              <span>{t('tables.folder.newName')}</span>
              <input
                type="text"
                bind:value={newName}
                maxlength={FILING_LIMITS.folder}
                autocomplete="off"
                {@attach focus}
              />
            </label>
            <button type="submit" class="button">{t('tables.save')}</button>
            <button type="button" class="button" onclick={() => (renaming = null)}>
              {t('tables.cancel')}
            </button>
          </form>
        {:else}
          <h3>{folder || t('tables.noFolder')}</h3>
          {#if folder}
            <button
              type="button"
              class="button small"
              aria-label={t('tables.folder.rename.named', { name: folder })}
              onclick={() => startRenaming(folder)}
            >
              {t('tables.folder.rename')}
            </button>
          {/if}
        {/if}
      </div>
    {/if}
    <ul>
      {#each inside as { table, tags, favorite } (table.id)}
        <li>
          <!-- The shape of the star says it, not its colour. -->
          <button
            type="button"
            class="button star"
            aria-pressed={favorite}
            aria-label={t('tables.favorite', { name: table.name })}
            title={t('tables.favorite', { name: table.name })}
            onclick={() => toggleTableFavorite(table.id)}
          >
            {favorite ? '★' : '☆'}
          </button>
          <button
            type="button"
            class="name"
            aria-current={screen.selected === table.id ? 'true' : undefined}
            onclick={() => onselect(table.id)}
          >
            <span>{table.name}</span>
            {#if tags.length}<small>{tags.join(' · ')}</small>{/if}
          </button>
          <button
            type="button"
            class="button"
            aria-label={t('tables.draw.named', { name: table.name })}
            onclick={() => draw(table)}
          >
            {t('tables.draw')}
          </button>
        </li>
      {/each}
    </ul>
  {/each}
</section>

<style>
  .tools {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.5rem;
  }

  .files {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .files button {
    flex: 1 1 auto;
  }

  input[type='search'],
  input[type='text'] {
    width: 100%;
    min-width: 0;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  .only {
    color: var(--muted);
  }

  input[type='checkbox'] {
    accent-color: var(--accent);
  }

  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow-wrap: anywhere;
  }

  legend {
    padding: 0 0.25rem;
    color: var(--muted);
  }

  fieldset small {
    flex-basis: 100%;
  }

  .empty {
    color: var(--muted);
  }

  .folder {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-top: 1rem;
    border-bottom: 1px solid var(--line);
    padding-bottom: 0.25rem;
  }

  h3 {
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1rem;
    overflow-wrap: anywhere;
  }

  form {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    align-items: end;
    gap: 0.5rem;
  }

  form label {
    flex: 1 1 8rem;
    color: var(--muted);
  }

  .small {
    font-size: 0.8125rem;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.375rem 0;
    border-bottom: 1px solid var(--line);
  }

  .star {
    min-width: var(--close-target);
    min-height: var(--close-target);
  }

  .star[aria-pressed='true'] {
    color: var(--accent);
  }

  .name {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
    padding: 0.25rem 0.5rem;
    border: 0;
    border-left: 3px solid transparent;
    background: transparent;
    color: var(--fg);
    font: inherit;
    text-align: left;
    overflow-wrap: anywhere;
    cursor: pointer;
  }

  .name[aria-current='true'] {
    border-left-color: var(--accent);
    background: var(--raised);
    font-weight: 600;
  }

  small {
    color: var(--muted);
    font-weight: 400;
  }
</style>
