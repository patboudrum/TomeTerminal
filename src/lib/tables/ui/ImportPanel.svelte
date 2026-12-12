<script lang="ts">
  import { languageName, t } from '$lib/i18n';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import { planImport } from '../exchange/plan';
  import { FILING_LIMITS, type StoredTable } from '../library/draft';
  import { importTables } from '../library/service.svelte';
  import { importMessage } from './present';
  import { screen, type Transfer } from './screen.svelte';

  let {
    transfer,
    tables,
    onclose
  }: {
    transfer: Extract<Transfer, { kind: 'import' }>;
    tables: readonly StoredTable[];
    onclose: () => void;
  } = $props();

  // What importing would do, as the choices stand. The main window plans it again to write.
  const plan = $derived(
    planImport(
      transfer.read,
      tables,
      { folder: transfer.folder, tags: transfer.tags, conflict: transfer.conflict },
      (name) => t('tables.copyName', { name })
    )
  );
  const count = $derived(plan.added.length + plan.replaced.length);
  const changes = $derived([
    ...plan.added.map(({ table }) => ({ name: table.name, how: t('tables.import.new') })),
    ...plan.replaced.map(({ after }) => ({
      name: after.table.name,
      how: t('tables.import.replaces')
    }))
  ]);

  let importing = $state(false);
  let failed = $state(false);

  const focus = (node: HTMLElement) => node.focus();

  function setConflict(value: string) {
    if (screen.transfer?.kind === 'import') {
      screen.transfer.conflict = value === 'replace' ? 'replace' : 'copy';
    }
  }

  async function confirm(event: SubmitEvent) {
    event.preventDefault();
    if (importing || count === 0 || plan.loop) return;
    importing = true;
    // Taken now: once written, the plan has nothing left to do.
    const written = count;
    const imported = await importTables(
      $state.snapshot({
        candidates: transfer.read.candidates,
        options: { folder: transfer.folder, tags: transfer.tags, conflict: transfer.conflict }
      })
    );
    importing = false;
    failed = !imported;
    if (!imported) return;
    screen.status = { key: 'tables.import.done', values: { count: written } };
    onclose();
  }
</script>

<form onsubmit={confirm} novalidate aria-labelledby="import-title">
  <h2 id="import-title" tabindex="-1" {@attach focus}>{t('tables.import.title')}</h2>
  <p class="about">
    {transfer.fileName}
    {#if transfer.read.locale}
      · {t('tables.import.locale', { language: languageName(transfer.read.locale) })}
    {/if}
  </p>

  {#if plan.existing > 0}
    <div class="conflict">
      <span>{t('tables.import.conflict', { count: plan.existing })}</span>
      <ChoiceGroup
        label={t('tables.import.conflict', { count: plan.existing })}
        name="import-conflict"
        value={transfer.conflict}
        options={[
          { value: 'copy', label: t('tables.import.conflict.copy') },
          { value: 'replace', label: t('tables.import.conflict.replace') }
        ]}
        onchange={setConflict}
      />
    </div>
  {/if}

  <div class="fields">
    <label>
      <span>{t('tables.import.folder')}</span>
      <input
        type="text"
        bind:value={transfer.folder}
        maxlength={FILING_LIMITS.folder}
        autocomplete="off"
        aria-describedby="import-folder-help"
      />
      <small id="import-folder-help">{t('tables.import.folder.help')}</small>
    </label>
    <label>
      <span>{t('tables.import.tags')}</span>
      <input
        type="text"
        bind:value={transfer.tags}
        autocomplete="off"
        aria-describedby="import-tags-help"
      />
      <small id="import-tags-help">{t('tables.tags.help')}</small>
    </label>
  </div>

  <ul class="summary">
    <li>{t('tables.import.added', { count: plan.added.length })}</li>
    {#if plan.replaced.length}
      <li>{t('tables.import.replaced', { count: plan.replaced.length })}</li>
    {/if}
    {#if plan.unchanged.length}
      <li>{t('tables.import.unchanged', { count: plan.unchanged.length })}</li>
    {/if}
  </ul>
  {#if changes.length}
    <ul class="names">
      {#each changes as { name, how }, index (index)}
        <li>{name} <small>{how}</small></li>
      {/each}
    </ul>
  {/if}

  {#if plan.failures.length}
    <h3>{t('tables.import.failures')}</h3>
    <ul>
      {#each plan.failures as { name, error }, index (index)}
        {@const { key, values } = importMessage(error)}
        <li><strong>{name || t('tables.import.unnamed')}</strong> : {t(key, values)}</li>
      {/each}
    </ul>
  {/if}
  {#if plan.unresolved.length}
    <p>{t('tables.import.unresolved', { names: plan.unresolved.join(', ') })}</p>
  {/if}
  {#if plan.missing}
    <p>{t('tables.import.missing', { count: plan.missing })}</p>
  {/if}
  {#if plan.loop}
    <p class="alert" role="alert">{t('tables.error.loop', { path: plan.loop.join(' → ') })}</p>
  {/if}
  {#if failed}
    <p class="alert" role="alert">{t('tables.import.failed')}</p>
  {/if}

  <div class="actions">
    <button type="submit" class="button" disabled={importing || count === 0 || plan.loop !== null}>
      {t('tables.import.confirm')}
    </button>
    <button type="button" class="button" onclick={onclose}>{t('tables.cancel')}</button>
  </div>
</form>

<style>
  h2,
  h3 {
    color: var(--accent);
    font-family: var(--font-head);
  }

  h2 {
    margin: 0;
    font-size: 1.25rem;
  }

  h3 {
    margin: 1rem 0 0.25rem;
    font-size: 1rem;
  }

  .about,
  small {
    color: var(--muted);
  }

  .about,
  li,
  p {
    overflow-wrap: anywhere;
  }

  .conflict {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }

  .fields {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: 0.75rem;
  }

  label {
    display: flex;
    flex: 1 1 12rem;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
    color: var(--muted);
  }

  input {
    min-width: 0;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  .summary {
    margin: 1rem 0 0.25rem;
    padding: 0;
    list-style: none;
    font-weight: 600;
  }

  .names {
    max-height: 16rem;
    overflow-y: auto;
    margin: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 0.5rem 0.5rem 0.5rem 1.75rem;
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1rem;
  }

  button:disabled {
    opacity: 0.6;
    cursor: default;
  }
</style>
