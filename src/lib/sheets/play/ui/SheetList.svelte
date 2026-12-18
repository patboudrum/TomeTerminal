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
    refreshSheets,
    renameSheet
  } from '../service.svelte';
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
