<script lang="ts">
  import { tick } from 'svelte';
  import { getLocale, t } from '$lib/i18n';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import {
    checkDraft,
    FILING_LIMITS,
    newLink,
    nextEntry,
    type DraftProblem
  } from '../library/draft';
  import { getTables, saveTable } from '../library/service.svelte';
  import { folderNames } from '../library/view';
  import { TABLE_LIMITS } from '../types';
  import LinkEditor from './LinkEditor.svelte';
  import { problemField, problemMessage } from './present';
  import { isDraftChanged, screen } from './screen.svelte';

  let { onclose }: { onclose: () => void } = $props();

  // The form exists only while a draft is open, and is made anew for another one.
  const draft = screen.draft!;

  let problem = $state.raw<DraftProblem | null>(null);
  let saving = $state(false);
  let confirming = $state(false);
  let form: HTMLFormElement;

  const folders = $derived(folderNames(getTables() ?? [], getLocale()));
  const message = $derived(problem && problemMessage(problem));
  const invalid = $derived(problem && problemField(problem));

  const focus = (node: HTMLInputElement) => node.focus();
  const bad = (field: string) => (invalid === field ? 'true' : undefined);
  const field = (name: string) => form.querySelector<HTMLElement>(`[data-field="${name}"]`);

  /** Named by column and row, for those who do not see the layout. */
  const label = (column: 'weight' | 'from' | 'to' | 'result', index: number) =>
    t('tables.entry.field', { label: t(`tables.${column}`), number: index + 1 });

  function setMode(mode: string) {
    draft.mode = mode === 'range' ? 'range' : 'weighted';
    problem = null;
  }

  async function addEntry() {
    draft.entries.push(nextEntry(draft));
    await tick();
    field(`text-${draft.entries.length - 1}`)?.focus();
  }

  async function addLink(index: number) {
    const { links } = draft.entries[index]!;
    links.push(newLink());
    await tick();
    form.querySelector<HTMLElement>(`[data-link="${index}-${links.length - 1}"]`)?.focus();
  }

  async function removeEntry(index: number) {
    draft.entries.splice(index, 1);
    // The problem pointed at a row by its place.
    problem = null;
    await tick();
    const next = Math.min(index, draft.entries.length - 1);
    (field(`text-${next}`) ?? field('add'))?.focus();
  }

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    const others = getTables()?.map((stored) => stored.table);
    problem = checkDraft(draft, others);
    if (problem) {
      await tick();
      field(problemField(problem) ?? 'add')?.focus();
      return;
    }
    saving = true;
    const saved = await saveTable($state.snapshot(draft));
    saving = false;
    // On failure the form stays, with what was typed.
    if (!saved) return;
    screen.selected = draft.id;
    onclose();
  }

  // No Escape shortcut: a table takes too long to type to be lost by one key.
  function cancel() {
    if (isDraftChanged() && !confirming) confirming = true;
    else onclose();
  }
</script>

<form bind:this={form} {onsubmit} novalidate>
  <h2>{t(draft.isNew ? 'tables.new' : 'tables.edit.title')}</h2>

  <div class="fields">
    <label class="wide">
      <span>{t('tables.name')}</span>
      <input
        type="text"
        bind:value={draft.name}
        maxlength={TABLE_LIMITS.name}
        autocomplete="off"
        data-field="name"
        aria-invalid={bad('name')}
        {@attach focus}
      />
    </label>
    <label>
      <span>{t('tables.folder')}</span>
      <input
        type="text"
        bind:value={draft.folder}
        maxlength={FILING_LIMITS.folder}
        list="table-folders"
        autocomplete="off"
        data-field="folder"
        aria-invalid={bad('folder')}
      />
      <datalist id="table-folders">
        {#each folders as folder (folder)}<option value={folder}></option>{/each}
      </datalist>
    </label>
    <label>
      <span>{t('tables.tags')}</span>
      <input
        type="text"
        bind:value={draft.tags}
        autocomplete="off"
        data-field="tags"
        aria-invalid={bad('tags')}
        aria-describedby="tags-help"
      />
      <small id="tags-help">{t('tables.tags.help')}</small>
    </label>
    <div class="mode">
      <span aria-hidden="true">{t('tables.mode')}</span>
      <ChoiceGroup
        label={t('tables.mode')}
        name="table-mode"
        value={draft.mode}
        options={[
          { value: 'weighted', label: t('tables.weighted') },
          { value: 'range', label: t('tables.range') }
        ]}
        onchange={setMode}
      />
    </div>
    {#if draft.mode === 'range'}
      <label>
        <span>{t('tables.dice')}</span>
        <input
          type="text"
          bind:value={draft.dice}
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          data-field="dice"
          aria-invalid={bad('dice')}
          aria-describedby="dice-help"
        />
        <small id="dice-help">{t('tables.dice.help')}</small>
      </label>
    {/if}
  </div>

  <h3>{t('tables.entries')}</h3>
  <ol>
    {#each draft.entries as entry, index (entry.key)}
      <li>
        {#if draft.mode === 'range'}
          <input
            class="number"
            type="text"
            bind:value={entry.from}
            placeholder={t('tables.from')}
            aria-label={label('from', index)}
            data-field="from-{index}"
            aria-invalid={bad(`from-${index}`)}
          />
          <input
            class="number"
            type="text"
            bind:value={entry.to}
            placeholder={t('tables.to')}
            aria-label={label('to', index)}
            data-field="to-{index}"
            aria-invalid={bad(`to-${index}`)}
          />
        {:else}
          <input
            class="number"
            type="text"
            inputmode="numeric"
            bind:value={entry.weight}
            placeholder={t('tables.weight')}
            aria-label={label('weight', index)}
            data-field="weight-{index}"
            aria-invalid={bad(`weight-${index}`)}
          />
        {/if}
        <textarea
          rows="1"
          bind:value={entry.text}
          maxlength={TABLE_LIMITS.text}
          placeholder={t('tables.result')}
          aria-label={label('result', index)}
          data-field="text-{index}"
          aria-invalid={bad(`text-${index}`)}></textarea>
        <!-- Together, so that a narrow window does not separate them. -->
        <span class="row-actions">
          <button
            type="button"
            class="button"
            aria-label={t('tables.link.add.named', { number: index + 1 })}
            title={t('tables.link.add.named', { number: index + 1 })}
            disabled={entry.links.length >= TABLE_LIMITS.links}
            onclick={() => addLink(index)}
          >
            {t('tables.link.add')}
          </button>
          <button
            type="button"
            class="button"
            aria-label={t('tables.entry.remove', { number: index + 1 })}
            title={t('tables.entry.remove', { number: index + 1 })}
            onclick={() => removeEntry(index)}
          >
            ×
          </button>
        </span>
        <LinkEditor {index} invalid={invalid === `links-${index}`} />
      </li>
    {/each}
  </ol>
  <button type="button" class="button" data-field="add" onclick={addEntry}>
    {t('tables.entry.add')}
  </button>

  <div class="footer">
    {#if message}
      <p role="alert">{t(message.key, message.values)}</p>
    {/if}
    <button type="submit" class="button" disabled={saving}>{t('tables.save')}</button>
    <button type="button" class="button" onclick={cancel}>
      {t(confirming ? 'tables.discard' : 'tables.cancel')}
    </button>
    {#if confirming}
      <button type="button" class="button" onclick={() => (confirming = false)}>
        {t('tables.keepEditing')}
      </button>
    {/if}
  </div>
</form>

<style>
  h2,
  h3 {
    color: var(--accent);
    font-family: var(--font-head);
  }

  h2 {
    margin: 0 0 0.75rem;
    font-size: 1.25rem;
  }

  h3 {
    margin: 1.25rem 0 0.5rem;
    font-size: 1rem;
  }

  .fields {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: 0.75rem;
  }

  .fields > label,
  .mode {
    display: flex;
    flex: 1 1 12rem;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
    color: var(--muted);
  }

  .fields > .wide {
    flex-basis: 100%;
  }

  .fields > label input,
  li input,
  textarea {
    min-width: 0;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  [aria-invalid='true'] {
    border-color: var(--accent);
    border-style: dashed;
  }

  ol {
    margin: 0 0 0.5rem;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: 0.5rem;
    padding: 0.25rem 0;
  }

  .number {
    width: 4.5rem;
  }

  .row-actions {
    display: flex;
    gap: 0.5rem;
  }

  /* In a narrow window the text goes under its numbers. */
  textarea {
    flex: 1 1 10rem;
    resize: vertical;
  }

  /* A field reached by keyboard must not end up behind the footer. */
  .fields :global(input),
  li :global(input),
  textarea,
  li button,
  [data-field='add'] {
    scroll-margin-bottom: 8rem;
  }

  /* Stays in view below a long list of entries. */
  .footer {
    position: sticky;
    bottom: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1rem;
    border-top: 1px solid var(--line);
    padding: 0.75rem 0;
    background: var(--bg);
  }

  /* In a low window it would cover what is being typed. */
  @media (max-height: 36rem) {
    .footer {
      position: static;
    }
  }

  .footer p {
    flex-basis: 100%;
    margin: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
</style>
