<script lang="ts">
  import { t } from '$lib/i18n';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import type { Format } from '../exchange/types';
  import { withLinked } from '../exchange/write';
  import type { StoredTable } from '../library/draft';
  import { FORMAT_NAMES, saveExport } from './transfer';

  let {
    ids,
    tables,
    onclose
  }: {
    ids: readonly string[];
    tables: readonly StoredTable[];
    onclose: () => void;
  } = $props();

  const asked = $derived(ids.flatMap((id) => tables.filter((stored) => stored.table.id === id)));
  const exported = $derived(withLinked(asked, tables));
  const single = $derived(asked.length === 1 ? asked[0]!.table.name : undefined);
  // A CSV file holds a single table.
  const formats = $derived<Format[]>(single === undefined ? ['json', 'md'] : ['json', 'md', 'csv']);

  let chosen = $state<Format>('json');
  const format = $derived(formats.includes(chosen) ? chosen : 'json');
  let outcome = $state<'saved' | 'failed' | null>(null);
  let saving = $state(false);

  const focus = (node: HTMLElement) => node.focus();

  async function save() {
    if (saving) return;
    saving = true;
    outcome = null;
    try {
      // CSV writes the first table only, but names all those it links to.
      if (await saveExport(format, exported, single)) outcome = 'saved';
    } catch (error) {
      console.error(error);
      outcome = 'failed';
    }
    saving = false;
  }
</script>

<section aria-labelledby="export-title">
  <h2 id="export-title" tabindex="-1" {@attach focus}>{t('tables.export.title')}</h2>
  <p>
    <strong>{single ?? t('tables.export.count', { count: exported.length })}</strong>
    {#if format !== 'csv' && exported.length > asked.length}
      · {#if single}{t('tables.export.count', { count: exported.length })},
      {/if}{t('tables.export.linked', { count: exported.length - asked.length })}
    {/if}
  </p>

  <div class="format">
    <span aria-hidden="true">{t('tables.export.format')}</span>
    <ChoiceGroup
      label={t('tables.export.format')}
      name="export-format"
      value={format}
      options={formats.map((value) => ({ value, label: FORMAT_NAMES[value] }))}
      onchange={(value) => {
        chosen = value as Format;
        outcome = null;
      }}
    />
  </div>
  <p class="help">{t(`tables.export.help.${format}`)}</p>

  <!-- Always there, so that what appears in it is announced. -->
  <p role="status">
    {outcome ? t(outcome === 'saved' ? 'tables.export.done' : 'tables.export.failed') : ''}
  </p>

  <div class="actions">
    <button type="button" class="button" disabled={saving || exported.length === 0} onclick={save}>
      {t('tables.export.save')}
    </button>
    <button type="button" class="button" onclick={onclose}>{t('tables.close')}</button>
  </div>
</section>

<style>
  h2 {
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.25rem;
  }

  p {
    overflow-wrap: anywhere;
  }

  .format {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }

  .help {
    color: var(--muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
