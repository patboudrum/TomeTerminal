<script lang="ts">
  import { onMount } from 'svelte';
  import { getCurrentCampaign } from '$lib/campaigns/service.svelte';
  import { t, type MessageKey } from '$lib/i18n';
  import { getTemplates, refreshTemplates } from '../../template/service.svelte';
  import { latestVersion, type StoredTemplate } from '../../template/types';
  import {
    deleteSheet,
    createSheet,
    getSheets,
    planSheetUpgrade,
    refreshSheets,
    renameSheet,
    upgradeSheet
  } from '../service.svelte';
  import { exportMessage, exportSheetPdf } from '../../export/run';
  import {
    deleteSnapshot,
    listHistory,
    restoreSnapshot,
    takeSnapshot
  } from '../../history/service.svelte';
  import type { SheetSnapshot } from '../../history/types';
  import HistoryPanel from '../../history/ui/HistoryPanel.svelte';
  import { losesValues, type UpgradePlan } from '../../upgrade/plan';
  import UpgradePanel from '../../upgrade/ui/UpgradePanel.svelte';
  import { cleanSheetName } from '../library';
  import { SHEET_LIMITS, type CharacterSheet } from '../types';

  type Message = { key: MessageKey; values?: Record<string, string | number> } | undefined;

  let {
    onopen,
    disabled = false
  }: {
    /** Shows the sheet and starts playing it; says why it could not, if so. */
    onopen: (sheet: CharacterSheet) => Promise<Message>;
    /** Another PDF is being opened, or another sheet. */
    disabled?: boolean;
  } = $props();

  const campaign = $derived(getCurrentCampaign());
  const shown = $derived(getSheets());
  const sheets = $derived(shown && shown.campaignId === campaign?.id ? shown.sheets : null);
  const templates = $derived(getTemplates() ?? []);
  const sortedTemplates = $derived(
    [...templates].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  );

  let message = $state<Message>();
  let renaming = $state<{ id: string; name: string }>();
  let upgrading = $state<{ id: string; plan: UpgradePlan }>();
  let history = $state<{ id: string; snapshots: readonly SheetSnapshot[] | null }>();
  let busy = $state(false);
  let name = $state('');
  let chosen = $state('');
  let expanded = $state(true);

  // The sheets of the campaign being played; they are read again when it changes.
  $effect(() => {
    void refreshSheets(campaign?.id);
  });

  onMount(() => {
    void refreshTemplates();
  });

  const templateOf = (id: string): StoredTemplate | undefined =>
    templates.find((template) => template.id === id);

  // The template to make a sheet on: the one chosen, else the first.
  const selected = $derived(
    sortedTemplates.find((template) => template.id === chosen) ?? sortedTemplates[0]
  );

  async function work(action: () => Promise<Message>) {
    if (busy) return;
    busy = true;
    message = undefined;
    try {
      message = await action();
    } finally {
      busy = false;
    }
  }

  const failure = (): Message => ({ key: 'sheets.sheet.failed' });

  function create(event: SubmitEvent) {
    event.preventDefault();
    const id = campaign?.id;
    const template = selected;
    if (!id || !template || !cleanSheetName(name)) return;
    void work(async () => {
      const made = await createSheet(id, name, {
        templateId: template.id,
        version: latestVersion(template).number
      });
      if (!made) return failure();
      name = '';
      return (await onopen(made)) ?? { key: 'sheets.sheet.created', values: { name: made.name } };
    });
  }

  function rename(event: SubmitEvent) {
    event.preventDefault();
    const target = renaming;
    const id = campaign?.id;
    if (!id || !target || !cleanSheetName(target.name)) return;
    renaming = undefined;
    void work(async () =>
      (await renameSheet(id, target.id, target.name)) ? undefined : failure()
    );
  }

  function remove(sheet: CharacterSheet) {
    const id = campaign?.id;
    if (!id) return;
    void work(async () =>
      (await deleteSheet(id, sheet.id))
        ? { key: 'sheets.sheet.deleted', values: { name: sheet.name } }
        : failure()
    );
  }

  /** Works out what the sheet becomes on the latest version, to show it before it is done. */
  function review(sheet: CharacterSheet, template: StoredTemplate) {
    const id = campaign?.id;
    if (!id) return;
    void work(async () => {
      const plan = await planSheetUpgrade(id, sheet.id, template, latestVersion(template).number);
      if (!plan) return failure();
      history = undefined;
      upgrading = { id: sheet.id, plan };
      return undefined;
    });
  }

  function upgrade(sheet: CharacterSheet, template: StoredTemplate) {
    const id = campaign?.id;
    const target = upgrading;
    if (!id || !target) return;
    void work(async () => {
      const done = await upgradeSheet(id, sheet.id, template, target.plan.to);
      upgrading = undefined;
      if (!done) return { key: 'sheets.upgrade.failed' };
      const count =
        done.dropped.length + done.removed.filter((item) => item.value !== undefined).length;
      const values = { name: sheet.name, number: done.to, count };
      return { key: losesValues(done) ? 'sheets.upgrade.doneLoss' : 'sheets.upgrade.done', values };
    });
  }

  /** Writes the sheet on its PDF, to be printed. */
  function exportPdf(sheet: CharacterSheet, template: StoredTemplate) {
    const id = campaign?.id;
    if (!id) return;
    void work(async () => exportMessage(await exportSheetPdf(id, sheet.id, template), sheet.name));
  }

  async function readHistory(campaignId: string, sheetId: string) {
    history = { id: sheetId, snapshots: (await listHistory(campaignId, sheetId)) ?? null };
  }

  function showHistory(sheet: CharacterSheet) {
    const id = campaign?.id;
    if (!id) return;
    upgrading = undefined;
    void work(async () => {
      await readHistory(id, sheet.id);
      return undefined;
    });
  }

  function takePoint(sheet: CharacterSheet, label: string) {
    const id = campaign?.id;
    if (!id) return;
    void work(async () => {
      const made = await takeSnapshot(id, sheet.id, label);
      await readHistory(id, sheet.id);
      return { key: made ? 'sheets.history.taken' : 'sheets.history.failed' };
    });
  }

  function restorePoint(sheet: CharacterSheet, template: StoredTemplate, point: SheetSnapshot) {
    const id = campaign?.id;
    if (!id) return;
    void work(async () => {
      const done = await restoreSnapshot(id, sheet.id, template, point.id);
      await readHistory(id, sheet.id);
      if (!done) return { key: 'sheets.history.failed' };
      return done.lost > 0
        ? { key: 'sheets.history.restoredLoss', values: { count: done.lost } }
        : { key: 'sheets.history.restored' };
    });
  }

  function deletePoint(sheet: CharacterSheet, point: SheetSnapshot) {
    const id = campaign?.id;
    if (!id) return;
    void work(async () => {
      const done = await deleteSnapshot(id, point.id);
      await readHistory(id, sheet.id);
      return { key: done ? 'sheets.history.deleted' : 'sheets.history.failed' };
    });
  }

  function open(sheet: CharacterSheet) {
    void work(() => onopen(sheet));
  }

  const focus = (node: HTMLElement) => node.focus();
</script>

<details class="sheets" bind:open={expanded}>
  <summary>
    <h2>{t('sheets.sheet.title')}</h2>
    {#if campaign && sheets}<span class="note">({sheets.length})</span>{/if}
  </summary>

  {#if !campaign}
    <p class="note">{t('sheets.sheet.noCampaign')}</p>
  {:else}
    <p class="note">{t('sheets.sheet.campaign', { name: campaign.name })}</p>

    {#if sortedTemplates.length === 0}
      <p class="note">{t('sheets.sheet.noTemplates')}</p>
    {:else}
      <form class="create" onsubmit={create}>
        <label>
          <span>{t('sheets.sheet.name')}</span>
          <input type="text" bind:value={name} maxlength={SHEET_LIMITS.name} autocomplete="off" />
        </label>
        <label>
          <span>{t('sheets.sheet.template')}</span>
          <select value={selected?.id} onchange={(event) => (chosen = event.currentTarget.value)}>
            {#each sortedTemplates as template (template.id)}
              <option value={template.id}>
                {t('sheets.sheet.templateOption', {
                  name: template.name,
                  number: latestVersion(template).number
                })}
              </option>
            {/each}
          </select>
        </label>
        <button type="submit" class="button" disabled={busy || disabled || !cleanSheetName(name)}>
          {t('sheets.sheet.create')}
        </button>
      </form>
    {/if}

    {#if message}
      <p role="status" class="note">{t(message.key, message.values)}</p>
    {/if}

    {#if sheets === null}
      <p class="alert" role="alert">{t('sheets.sheet.unreadable')}</p>
    {:else if sheets.length === 0}
      <p class="note">{t('sheets.sheet.empty')}</p>
    {:else}
      <ul>
        {#each sheets as sheet (sheet.id)}
          {@const template = templateOf(sheet.templateId)}
          {@const found = template?.versions.some((v) => v.number === sheet.templateVersion)}
          {@const newer = template && found ? latestVersion(template).number : 0}
          <li>
            <div class="head">
              {#if renaming?.id === sheet.id}
                <form class="rename" onsubmit={rename}>
                  <label>
                    <span>{t('sheets.sheet.newName')}</span>
                    <input
                      type="text"
                      bind:value={renaming.name}
                      maxlength={SHEET_LIMITS.name}
                      autocomplete="off"
                      {@attach focus}
                    />
                  </label>
                  <button type="submit" class="button" disabled={!cleanSheetName(renaming.name)}>
                    {t('sheets.sheet.save')}
                  </button>
                  <button type="button" class="button" onclick={() => (renaming = undefined)}>
                    {t('sheets.sheet.cancel')}
                  </button>
                </form>
              {:else}
                <strong class="name">{sheet.name}</strong>
                <span class="note">
                  {#if template && found}
                    {t('sheets.sheet.on', {
                      template: template.name,
                      number: sheet.templateVersion
                    })}
                  {:else}
                    {t('sheets.sheet.noTemplate')}
                  {/if}
                </span>
              {/if}
              {#if template && newer > sheet.templateVersion}
                <span class="note">{t('sheets.sheet.newer', { number: newer })}</span>
              {/if}
            </div>
            <div class="actions">
              <button
                type="button"
                class="button"
                disabled={busy || disabled || !found}
                aria-label={t('sheets.sheet.open.named', { name: sheet.name })}
                onclick={() => open(sheet)}
              >
                {t('sheets.sheet.open')}
              </button>
              {#if template && newer > sheet.templateVersion}
                <button
                  type="button"
                  class="button"
                  disabled={busy || disabled}
                  aria-label={t('sheets.sheet.upgrade.named', { name: sheet.name, number: newer })}
                  onclick={() => review(sheet, template)}
                >
                  {t('sheets.sheet.upgrade')}
                </button>
              {/if}
              {#if template && found}
                <button
                  type="button"
                  class="button"
                  disabled={busy || disabled}
                  aria-label={t('sheets.export.named', { name: sheet.name })}
                  onclick={() => exportPdf(sheet, template)}
                >
                  {t('sheets.export.button')}
                </button>
              {/if}
              <button
                type="button"
                class="button"
                disabled={busy}
                aria-label={t('sheets.history.open.named', { name: sheet.name })}
                onclick={() => showHistory(sheet)}
              >
                {t('sheets.history.open')}
              </button>
              <button
                type="button"
                class="button"
                disabled={busy}
                aria-label={t('sheets.sheet.rename.named', { name: sheet.name })}
                onclick={() => (renaming = { id: sheet.id, name: sheet.name })}
              >
                {t('sheets.sheet.rename')}
              </button>
              <button
                type="button"
                class="button"
                disabled={busy}
                aria-label={t('sheets.sheet.delete.named', { name: sheet.name })}
                onclick={() => remove(sheet)}
              >
                {t('sheets.sheet.delete')}
              </button>
            </div>
            {#if template && history?.id === sheet.id}
              <HistoryPanel
                name={sheet.name}
                snapshots={history.snapshots}
                {busy}
                ontake={(label) => takePoint(sheet, label)}
                onrestore={(point) => restorePoint(sheet, template, point)}
                ondelete={(point) => deletePoint(sheet, point)}
                onclose={() => (history = undefined)}
              />
            {/if}
            {#if template && upgrading?.id === sheet.id}
              <UpgradePanel
                name={sheet.name}
                plan={upgrading.plan}
                note={template.versions.find((v) => v.number === upgrading?.plan.to)?.note ?? ''}
                {busy}
                onconfirm={() => upgrade(sheet, template)}
                oncancel={() => (upgrading = undefined)}
              />
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</details>

<style>
  .sheets {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }

  summary {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    cursor: pointer;
  }

  details[open] > summary {
    margin-bottom: 0.5rem;
  }

  h2 {
    display: inline;
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1rem;
  }

  p {
    margin: 0;
  }

  .note {
    color: var(--muted);
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  form,
  .head,
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 0.5rem 0.75rem;
  }

  .head {
    align-items: baseline;
  }

  label {
    display: grid;
    gap: 0.125rem;
  }

  input,
  select {
    min-width: 12rem;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--fg);
    font: inherit;
  }

  ul {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    gap: 0.25rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--line);
  }

  .name {
    overflow-wrap: anywhere;
  }

  button:disabled {
    cursor: default;
    opacity: 0.5;
  }
</style>
