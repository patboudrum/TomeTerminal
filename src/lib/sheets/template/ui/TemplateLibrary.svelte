<script lang="ts">
  import { onMount } from 'svelte';
  import { isTauri } from '$lib/app-info';
  import { t, type MessageKey } from '$lib/i18n';
  import type { PickedPdf } from '../../picked';
  import type { ViewerState } from '../../viewer.svelte';
  import { SheetFileError, type PdfSource } from '../library';
  import { pageSizesInPoints } from '../make';
  import {
    addTemplateVersion,
    createTemplate,
    deleteTemplate,
    editableTemplate,
    getTemplates,
    readTemplatePdf,
    refreshTemplates,
    renameTemplate,
    templatesFailed
  } from '../service.svelte';
  import {
    latestVersion,
    TEMPLATE_LIMITS,
    type StoredTemplate,
    type TemplateVersion
  } from '../types';

  type Ready = Extract<ViewerState, { status: 'ready' }>;

  let {
    ready,
    show,
    onedit
  }: {
    /** The PDF on screen, which can become a template or a version. */
    ready: Ready | undefined;
    /** Puts a PDF on screen in place of the one shown. */
    show: (file: PickedPdf) => Promise<void>;
    /** Called once the PDF of a template's latest version is on screen, to edit its zones. */
    onedit: (template: StoredTemplate) => void;
  } = $props();

  const templates = $derived(getTemplates());
  const sorted = $derived(
    templates
      ? [...templates].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      : []
  );

  let message = $state<{ key: MessageKey; values?: Record<string, string | number> }>();
  let renaming = $state<{ id: string; name: string }>();
  let busy = $state(false);
  // Open while there is no PDF to look at; the player decides after that.
  let expanded = $state(false);

  onMount(() => {
    expanded = ready === undefined;
    void refreshTemplates();
  });

  // The name of the PDF on screen, minus its extension, is the name to propose.
  let name = $derived(
    ready ? ready.name.replace(/\.pdf$/i, '').slice(0, TEMPLATE_LIMITS.name) : ''
  );

  const sourceOf = (open: Ready): PdfSource => ({
    name: open.name,
    hash: open.hash,
    size: open.size,
    bytes: open.bytes,
    pages: pageSizesInPoints(open.doc.sizes)
  });

  /** Runs one change at a time, and says what happened. */
  async function work(action: () => Promise<typeof message>) {
    if (busy) return;
    busy = true;
    message = undefined;
    try {
      message = await action();
    } finally {
      busy = false;
    }
  }

  const failure = (): typeof message => ({ key: 'sheets.library.failed' });

  function save(event: SubmitEvent) {
    event.preventDefault();
    const open = ready;
    if (!open || !name.trim()) return;
    void work(async () => {
      const made = await createTemplate(name, sourceOf(open));
      return made ? { key: 'sheets.library.created', values: { name: made.name } } : failure();
    });
  }

  function addVersion(template: StoredTemplate) {
    const open = ready;
    if (!open) return;
    void work(async () => {
      const dropped = await addTemplateVersion(template.id, sourceOf(open));
      if (dropped === undefined) return failure();
      const number = template.versions.length + 1;
      return {
        key: dropped ? 'sheets.library.versionAddedDropped' : 'sheets.library.versionAdded',
        values: { name: template.name, number, count: dropped }
      };
    });
  }

  /**
   * Shows the PDF of a version, and to edit its zones, of the latest: a version a sheet was made
   * on is not changed (ADR-048), so a new one, on the same PDF, is made to be edited instead.
   */
  function open(template: StoredTemplate, version: TemplateVersion, edit = false) {
    void work(async () => {
      try {
        let target = { template, version, note: undefined as typeof message };
        if (edit) {
          const made = await editableTemplate(template.id);
          if (!made) return failure();
          const latest = latestVersion(made.template);
          target = {
            template: made.template,
            version: latest,
            note: made.added
              ? {
                  key: 'sheets.library.editNew',
                  values: { name: template.name, number: latest.number - 1, next: latest.number }
                }
              : undefined
          };
        }
        const bytes = await readTemplatePdf(target.version.pdf);
        await show({ name: target.version.pdf.name, bytes });
        if (edit) onedit(target.template);
        return target.note;
      } catch (error) {
        console.error(error);
        if (error instanceof SheetFileError) {
          return { key: `sheets.library.error.${error.reason}`, values: { name: template.name } };
        }
        return { key: 'sheets.error.unreadable' };
      }
    });
  }

  function rename(event: SubmitEvent) {
    event.preventDefault();
    const target = renaming;
    if (!target?.name.trim()) return;
    renaming = undefined;
    void work(async () => ((await renameTemplate(target.id, target.name)) ? undefined : failure()));
  }

  function remove(template: StoredTemplate) {
    void work(async () => {
      await deleteTemplate(template.id);
      return templatesFailed()
        ? failure()
        : { key: 'sheets.library.deleted', values: { name: template.name } };
    });
  }

  const focus = (node: HTMLElement) => node.focus();
</script>

<details class="library" bind:open={expanded}>
  <summary>
    <h2>{t('sheets.library')}</h2>
    {#if templates}<span class="note">({templates.length})</span>{/if}
  </summary>

  {#if ready}
    <form class="save" onsubmit={save}>
      <label>
        <span>{t('sheets.library.name')}</span>
        <input type="text" bind:value={name} maxlength={TEMPLATE_LIMITS.name} autocomplete="off" />
      </label>
      <button type="submit" class="button" disabled={busy || !name.trim()}>
        {t('sheets.library.save')}
      </button>
    </form>
  {/if}

  {#if message}
    <p role="status" class="note">{t(message.key, message.values)}</p>
  {/if}

  {#if !isTauri()}
    <p class="note">{t('sheets.error.unavailable')}</p>
  {:else if templates === null}
    <p class="alert" role="alert">{t('sheets.library.unreadable')}</p>
  {:else if sorted.length === 0}
    <p class="note">{t('sheets.library.empty')}</p>
  {:else}
    <ul>
      {#each sorted as template (template.id)}
        {@const latest = latestVersion(template)}
        <li>
          <div class="head">
            {#if renaming?.id === template.id}
              <form class="rename" onsubmit={rename}>
                <label>
                  <span>{t('sheets.library.newName')}</span>
                  <input
                    type="text"
                    bind:value={renaming.name}
                    maxlength={TEMPLATE_LIMITS.name}
                    autocomplete="off"
                    {@attach focus}
                  />
                </label>
                <button type="submit" class="button" disabled={!renaming.name.trim()}>
                  {t('sheets.library.save')}
                </button>
                <button type="button" class="button" onclick={() => (renaming = undefined)}>
                  {t('sheets.library.cancel')}
                </button>
              </form>
            {:else}
              <strong class="name">{template.name}</strong>
              <span class="note">
                {t('sheets.library.versions', { count: template.versions.length })}
              </span>
            {/if}
          </div>
          <p class="note detail">
            {latest.pdf.name} · {t('sheets.pages', { count: latest.pdf.pages.length })} ·
            {t('sheets.library.content', {
              zones: latest.zones.length,
              variables: latest.variables.length
            })}
          </p>
          <div class="actions">
            {#each template.versions as version (version.number)}
              <button
                type="button"
                class="button"
                disabled={busy}
                title={version.note || undefined}
                aria-label={t('sheets.library.openVersion', {
                  name: template.name,
                  number: version.number
                })}
                onclick={() => open(template, version)}
              >
                {t('sheets.library.version', { number: version.number })}
              </button>
            {/each}
            <button
              type="button"
              class="button"
              disabled={busy}
              aria-label={t('sheets.library.edit.named', { name: template.name })}
              onclick={() => open(template, latest, true)}
            >
              {t('sheets.library.edit')}
            </button>
            <button
              type="button"
              class="button"
              disabled={busy || !ready}
              aria-label={t('sheets.library.addVersion.named', { name: template.name })}
              onclick={() => addVersion(template)}
            >
              {t('sheets.library.addVersion')}
            </button>
            <button
              type="button"
              class="button"
              disabled={busy}
              aria-label={t('sheets.library.rename.named', { name: template.name })}
              onclick={() => (renaming = { id: template.id, name: template.name })}
            >
              {t('sheets.library.rename')}
            </button>
            <button
              type="button"
              class="button"
              disabled={busy}
              aria-label={t('sheets.library.delete.named', { name: template.name })}
              onclick={() => remove(template)}
            >
              {t('sheets.library.delete')}
            </button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</details>

<style>
  .library {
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

  input {
    min-width: 16rem;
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

  .detail {
    overflow-wrap: anywhere;
  }

  button:disabled {
    cursor: default;
    opacity: 0.5;
  }
</style>
