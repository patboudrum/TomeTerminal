<script lang="ts">
  import { t, type MessageKey } from '$lib/i18n';
  import { checkFormula } from '../../formula/compile';
  import { FORMULA_LIMITS } from '../../formula/parse';
  import {
    ALIGNS,
    TEMPLATE_LIMITS,
    ZONE_KINDS,
    isWidget,
    type Align,
    type ZoneKind
  } from '../../template/types';
  import type { Editor } from '../editor.svelte';
  import { editorKey } from '../keys';
  import { checkZoneRoll, readBy, rolledBy, slug, suits, usesOf } from '../doc';
  import { ROLL_LIMITS } from '../../roll/template';

  let {
    editor,
    name,
    version,
    page,
    onclose
  }: {
    editor: Editor;
    /** Of the template. */
    name: string;
    /** Number of the version being edited. */
    version: number;
    /** The page being read, from 0: where Paste puts the copies. */
    page: number;
    /** Leaves the editor. Asked only once nothing is left to save, or the player gave it up. */
    onclose: () => void;
  } = $props();

  const IMPORT_LEFT = ['existing', 'unsupported', 'hidden', 'unusable', 'overLimit'] as const;

  const doc = $derived(editor.doc);
  const chosen = $derived(doc.zones.filter((zone) => editor.selection.has(zone.id)));
  const zone = $derived(chosen.length === 1 ? chosen[0] : undefined);
  const compatible = $derived(
    zone ? doc.variables.filter((variable) => suits(variable, zone.kind)) : []
  );
  /** What a gauge can be held by: the numbers, other than the one it shows. */
  const maxima = $derived(
    zone
      ? doc.variables.filter(
          (variable) => variable.type === 'number' && variable.id !== zone.variable
        )
      : []
  );
  const outcome = $derived(editor.outcome);
  /** What the import left out, each with its reason; nothing for what was not met. */
  const left = $derived(
    outcome?.status === 'done'
      ? IMPORT_LEFT.flatMap((key) =>
          outcome.report[key] > 0
            ? [t(`sheets.editor.import.${key}` as MessageKey, { count: outcome.report[key] })]
            : []
        )
      : []
  );
  const allLocked = $derived(chosen.length > 0 && chosen.every((one) => one.locked));

  /** The choice of the variable list that makes a variable instead of picking one. */
  const NEW_VARIABLE = '_new';

  let asking = $state(false);

  /** Shown in the field of a roll, to say how a notation is written; not a message. */
  const ROLL_EXAMPLE = '1d20 + {mod_force}';
  /** The problems of a roll that have a message of their own; the others are the formulas'. */
  const ROLL_OWN = ['empty', 'tooLong', 'emptyBraces', 'unclosedBrace', 'tooMany', 'dice'];

  /** What was typed in a roll field and is not (yet) one that can be kept, by zone. */
  let rollDrafts = $state<Record<string, { source: string; message: string }>>({});

  function rollProblem(source: string): string {
    const problem = checkZoneRoll(doc, source);
    if (!problem) return '';
    const own = ROLL_OWN.includes(problem.code);
    return t(`sheets.editor.${own ? 'roll' : 'formula'}.error.${problem.code}` as MessageKey, {
      at: (problem.at ?? 0) + 1,
      name: problem.name ?? '',
      reason: problem.dice
        ? t(`dice.error.${problem.dice}` as MessageKey, { position: (problem.at ?? 0) + 1 })
        : ''
    });
  }

  /** Sets what a roll zone rolls if it is fit; if not, says what is wrong and keeps the text. */
  function roll(id: string, event: Event & { currentTarget: HTMLInputElement }) {
    const source = event.currentTarget.value.trim();
    const message = rollProblem(source);
    if (message) {
      rollDrafts[id] = { source, message };
      return;
    }
    delete rollDrafts[id];
    editor.setRoll(id, source);
    event.currentTarget.value = source;
  }

  /** What was typed in a formula field and is not (yet) one that can be kept, by variable. */
  let drafts = $state<Record<string, { source: string; message: string }>>({});

  function problemOf(id: string, source: string): string {
    const issue = checkFormula(doc.variables, id, source);
    if (!issue) return '';
    return t(`sheets.editor.formula.error.${issue.code}` as MessageKey, {
      at: (issue.at ?? 0) + 1,
      name: issue.name ?? ''
    });
  }

  /** Sets the formula of a variable if it is fit; if not, says what is wrong and keeps the text. */
  function formula(id: string, event: Event & { currentTarget: HTMLInputElement }) {
    const source = event.currentTarget.value.trim();
    if (source === '') {
      delete drafts[id];
      editor.setFormula(id, null);
      return;
    }
    const message = problemOf(id, source);
    if (message) {
      drafts[id] = { source, message };
      return;
    }
    delete drafts[id];
    editor.setFormula(id, source);
    event.currentTarget.value = source;
  }

  function step(event: Event & { currentTarget: HTMLInputElement }) {
    if (!zone) return;
    const value = number(event);
    editor.setStep(
      zone.id,
      value === undefined || value <= 0 ? null : Math.min(TEMPLATE_LIMITS.step, value)
    );
    event.currentTarget.value = String(
      editor.doc.zones.find((one) => one.id === zone.id)!.step ?? ''
    );
  }

  async function save(then?: () => void) {
    if ((await editor.save()) && then) then();
  }

  function close() {
    if (editor.dirty) asking = true;
    else onclose();
  }

  function number(event: Event & { currentTarget: HTMLInputElement }): number | undefined {
    const value = event.currentTarget.valueAsNumber;
    return Number.isFinite(value) ? value : undefined;
  }

  function placeAt(
    field: 'x' | 'y' | 'width' | 'height',
    event: Event & { currentTarget: HTMLInputElement }
  ) {
    const value = number(event);
    if (!zone || value === undefined) {
      if (zone) event.currentTarget.value = String(zone.rect[field]);
      return;
    }
    editor.place(zone.id, { ...zone.rect, [field]: value });
    // What the page allowed, which may not be what was typed.
    event.currentTarget.value = String(
      editor.doc.zones.find((one) => one.id === zone.id)!.rect[field]
    );
  }

  function fontSize(event: Event & { currentTarget: HTMLInputElement }) {
    if (!zone) return;
    const value = number(event);
    editor.patch(zone.id, {
      fontSize: value === undefined ? null : Math.min(TEMPLATE_LIMITS.fontSize, Math.max(1, value))
    });
    event.currentTarget.value = String(
      editor.doc.zones.find((one) => one.id === zone.id)!.fontSize ?? ''
    );
  }

  function rename(id: string, event: Event & { currentTarget: HTMLInputElement }) {
    const before = doc.variables.find((variable) => variable.id === id)!.name;
    editor.patchVariable(id, { name: slug(event.currentTarget.value, before) });
    // A name already taken, or one that had to be cleaned, comes back as it stands.
    event.currentTarget.value = editor.doc.variables.find((variable) => variable.id === id)!.name;
  }

  function onkeydown(event: KeyboardEvent) {
    // Typing in a field keeps its own undo and shortcuts.
    const target = event.target as HTMLElement;
    if (target.closest('input, select, textarea')) return;
    if (editorKey(event, editor, page)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section class="panel" aria-label={t('sheets.editor')} {onkeydown}>
  <header>
    <h2>{t('sheets.editor.heading', { name, number: version })}</h2>
    <div class="row">
      <button
        type="button"
        class="button"
        disabled={!editor.dirty || editor.status === 'saving'}
        onclick={() => void save()}
      >
        {t(editor.status === 'saving' ? 'sheets.editor.saving' : 'sheets.editor.save')}
      </button>
      <button type="button" class="button" onclick={close}>{t('sheets.editor.close')}</button>
    </div>
    <p role="status" class="note">
      {#if editor.status === 'failed'}
        {t('sheets.editor.saveFailed')}
      {:else if editor.dirty}
        {t('sheets.editor.unsaved')}
      {:else}
        {t('sheets.editor.saved')}
      {/if}
    </p>
  </header>

  {#if asking}
    <div class="ask" role="alertdialog" aria-label={t('sheets.editor.closeAsk')}>
      <p>{t('sheets.editor.closeAsk')}</p>
      <div class="row">
        <button type="button" class="button" onclick={() => void save(onclose)}>
          {t('sheets.editor.saveAndClose')}
        </button>
        <button type="button" class="button" onclick={onclose}>{t('sheets.editor.discard')}</button>
        <button type="button" class="button" onclick={() => (asking = false)}>
          {t('sheets.editor.keep')}
        </button>
      </div>
    </div>
  {/if}

  <details>
    <summary>{t('sheets.editor')}</summary>
    <p class="note">{t('sheets.editor.help')}</p>
  </details>

  <div class="tools">
    <label>
      <span>{t('sheets.editor.kind')}</span>
      <select bind:value={editor.kind}>
        {#each ZONE_KINDS as kind (kind)}
          <option value={kind}>{t(`sheets.editor.kind.${kind}` as MessageKey)}</option>
        {/each}
      </select>
    </label>
    <label class="check">
      <input type="checkbox" bind:checked={editor.magnet} />
      <span>{t('sheets.editor.magnet')}</span>
    </label>
  </div>

  <div class="row">
    <button type="button" class="button" disabled={!editor.canUndo} onclick={() => editor.undo()}>
      {t('sheets.editor.undo')}
    </button>
    <button type="button" class="button" disabled={!editor.canRedo} onclick={() => editor.redo()}>
      {t('sheets.editor.redo')}
    </button>
    <button
      type="button"
      class="button"
      disabled={chosen.length === 0}
      onclick={() => editor.copy()}
    >
      {t('sheets.editor.copy')}
    </button>
    <button
      type="button"
      class="button"
      disabled={!editor.canPaste}
      onclick={() => editor.paste(page)}
    >
      {t('sheets.editor.paste', { page: page + 1 })}
    </button>
    <button
      type="button"
      class="button"
      disabled={chosen.length === 0}
      onclick={() => editor.toggleLock()}
    >
      {t(allLocked ? 'sheets.editor.unlock' : 'sheets.editor.lock')}
    </button>
    <button
      type="button"
      class="button"
      disabled={chosen.length === 0 || allLocked}
      onclick={() => editor.remove()}
    >
      {t('sheets.editor.delete')}
    </button>
  </div>

  <p class="note">{t('sheets.editor.count', { zones: doc.zones.length })}</p>

  <div class="import">
    <button
      type="button"
      class="button"
      disabled={editor.importing}
      onclick={() => void editor.importFields()}
    >
      {t(editor.importing ? 'sheets.editor.import.reading' : 'sheets.editor.import')}
    </button>
    <p class="note">{t('sheets.editor.import.help')}</p>
    <p role="status" class="note">
      {#if outcome?.status === 'none'}
        {t('sheets.editor.import.none')}
      {:else if outcome?.status === 'failed'}
        {t('sheets.editor.import.failed')}
      {:else if outcome?.status === 'done'}
        {outcome.report.imported > 0
          ? t('sheets.editor.import.done', {
              imported: outcome.report.imported,
              variables: outcome.report.variables
            })
          : t('sheets.editor.import.nothing')}
        {left.join(' · ')}
      {/if}
    </p>
  </div>

  <fieldset disabled={zone === undefined}>
    <legend>{t('sheets.editor.zone')}</legend>
    {#if chosen.length === 0}
      <p class="note">{t('sheets.editor.none')}</p>
    {:else if !zone}
      <p class="note">{t('sheets.editor.many', { count: chosen.length })}</p>
    {:else}
      <label>
        <span>{t('sheets.editor.zone.label')}</span>
        <input
          type="text"
          value={zone.label}
          maxlength={TEMPLATE_LIMITS.label}
          autocomplete="off"
          onchange={(event) => editor.patch(zone.id, { label: event.currentTarget.value.trim() })}
        />
      </label>
      <label>
        <span>{t('sheets.editor.zone.kind')}</span>
        <select
          value={zone.kind}
          onchange={(event) => editor.setKind(zone.id, event.currentTarget.value as ZoneKind)}
        >
          {#each ZONE_KINDS as kind (kind)}
            <option value={kind}>{t(`sheets.editor.kind.${kind}` as MessageKey)}</option>
          {/each}
        </select>
      </label>
      {#if zone.kind === 'roll'}
        {@const draft = rollDrafts[zone.id]}
        <label>
          <span>{t('sheets.editor.zone.roll')}</span>
          <input
            type="text"
            value={draft?.source ?? zone.roll ?? ''}
            maxlength={ROLL_LIMITS.length}
            placeholder={ROLL_EXAMPLE}
            autocomplete="off"
            spellcheck="false"
            aria-invalid={draft !== undefined}
            aria-describedby={draft ? `roll-${zone.id}` : undefined}
            onchange={(event) => roll(zone.id, event)}
          />
        </label>
        {#if draft}
          <p id="roll-{zone.id}" class="problem" role="alert">{draft.message}</p>
        {/if}
        <p class="note">{t('sheets.editor.zone.rollHelp')}</p>
      {:else}
        <label>
          <span>{t('sheets.editor.zone.variable')}</span>
          <select
            value={zone.variable ?? ''}
            onchange={(event) => {
              const value = event.currentTarget.value;
              if (value === NEW_VARIABLE) editor.newVariable(zone.id);
              else editor.link(zone.id, value || null);
            }}
          >
            <option value="">{t('sheets.editor.zone.variable.none')}</option>
            {#each compatible as variable (variable.id)}
              <option value={variable.id}>{variable.label || variable.name}</option>
            {/each}
            <option value={NEW_VARIABLE}>{t('sheets.editor.zone.variable.new')}</option>
          </select>
        </label>
      {/if}
      <label>
        <span>{t('sheets.editor.zone.align')}</span>
        <select
          value={zone.align}
          onchange={(event) => editor.patch(zone.id, { align: event.currentTarget.value as Align })}
        >
          {#each ALIGNS as align (align)}
            <option value={align}>{t(`sheets.editor.align.${align}` as MessageKey)}</option>
          {/each}
        </select>
      </label>
      {#if isWidget(zone.kind)}
        <label>
          <span>{t('sheets.editor.zone.step')}</span>
          <input
            type="number"
            min="0"
            max={TEMPLATE_LIMITS.step}
            step="any"
            value={zone.step ?? ''}
            placeholder="1"
            onchange={step}
          />
        </label>
        {#if zone.kind === 'gauge'}
          <label>
            <span>{t('sheets.editor.zone.max')}</span>
            <select
              value={zone.max ?? ''}
              onchange={(event) => editor.setMax(zone.id, event.currentTarget.value || null)}
            >
              <option value="">{t('sheets.editor.zone.max.none')}</option>
              {#each maxima as variable (variable.id)}
                <option value={variable.id}>{variable.label || variable.name}</option>
              {/each}
            </select>
          </label>
        {/if}
        <p class="note">{t('sheets.editor.zone.widgetHelp')}</p>
      {/if}
      <label>
        <span>{t('sheets.editor.zone.fontSize')}</span>
        <input
          type="number"
          min="1"
          max={TEMPLATE_LIMITS.fontSize}
          step="0.5"
          value={zone.fontSize ?? ''}
          placeholder={t('sheets.editor.zone.fontSize.auto')}
          onchange={fontSize}
        />
      </label>
      <div class="grid">
        {#each ['x', 'y', 'width', 'height'] as const as field (field)}
          <label>
            <span>{t(`sheets.editor.zone.${field}` as MessageKey)}</span>
            <input
              type="number"
              min="0"
              step="0.5"
              value={zone.rect[field]}
              disabled={zone.locked}
              onchange={(event) => placeAt(field, event)}
            />
          </label>
        {/each}
      </div>
      <p class="note">{t('sheets.editor.zone.lockedHelp')}</p>
    {/if}
  </fieldset>

  <section aria-label={t('sheets.editor.variables')}>
    <h3>{t('sheets.editor.variables')}</h3>
    <p class="note">{t('sheets.editor.variable.formula.help')}</p>
    <button
      type="button"
      class="button"
      onclick={() => editor.newCalculation(t('sheets.editor.variables.calcLabel'))}
    >
      {t('sheets.editor.variables.newCalc')}
    </button>
    {#if doc.variables.length === 0}
      <p class="note">{t('sheets.editor.variables.empty')}</p>
    {:else}
      <ul>
        {#each doc.variables as variable (variable.id)}
          {@const readers = [...readBy(doc, variable.id), ...rolledBy(doc, variable.id)]}
          <li>
            <label>
              <span>{t('sheets.editor.variable.name')}</span>
              <input
                type="text"
                value={variable.name}
                maxlength="40"
                autocomplete="off"
                spellcheck="false"
                onchange={(event) => rename(variable.id, event)}
              />
            </label>
            <label>
              <span>{t('sheets.editor.variable.label')}</span>
              <input
                type="text"
                value={variable.label}
                maxlength={TEMPLATE_LIMITS.label}
                autocomplete="off"
                onchange={(event) =>
                  editor.patchVariable(variable.id, { label: event.currentTarget.value.trim() })}
              />
            </label>
            {#if variable.type === 'number'}
              {@const draft = drafts[variable.id]}
              <label>
                <span>{t('sheets.editor.variable.formula')}</span>
                <input
                  type="text"
                  value={draft?.source ?? variable.formula ?? ''}
                  maxlength={FORMULA_LIMITS.length}
                  placeholder={t('sheets.editor.variable.formula.placeholder')}
                  autocomplete="off"
                  spellcheck="false"
                  aria-invalid={draft !== undefined}
                  aria-describedby={draft ? `formula-${variable.id}` : undefined}
                  onchange={(event) => formula(variable.id, event)}
                />
              </label>
              {#if draft}
                <p id="formula-{variable.id}" class="problem" role="alert">{draft.message}</p>
              {/if}
            {/if}
            <span class="note">
              {t(`sheets.editor.variable.type.${variable.type}` as MessageKey)} ·
              {#if variable.formula !== undefined}
                {t('sheets.editor.variable.calculated')} ·
              {/if}
              {t('sheets.editor.variable.uses', { count: usesOf(doc, variable.id) })}
            </span>
            {#if readers.length > 0}
              <span class="note">
                {t('sheets.editor.variable.readBy', {
                  names: readers
                    .map((reader) =>
                      'name' in reader ? reader.name : reader.label || t('sheets.editor.kind.roll')
                    )
                    .join(', ')
                })}
              </span>
            {/if}
            <button
              type="button"
              class="button"
              disabled={readers.length > 0}
              aria-label={t('sheets.editor.variable.delete', { name: variable.name })}
              onclick={() => editor.removeVariable(variable.id)}
            >
              {t('sheets.editor.delete')}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</section>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-width: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    overflow-y: auto;
  }

  header {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  h2,
  h3,
  p {
    margin: 0;
  }

  h2 {
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1rem;
    overflow-wrap: anywhere;
  }

  h3 {
    font-size: 0.9rem;
  }

  .note {
    color: var(--muted);
    font-size: 0.85rem;
  }

  .row,
  .tools,
  .grid {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 0.4rem 0.6rem;
  }

  .import {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: 0.3rem;
  }

  .import p {
    margin: 0;
  }

  .grid label {
    flex: 1 1 5rem;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-width: 0;
    font-size: 0.85rem;
  }

  label.check {
    flex-direction: row;
    align-items: center;
    gap: 0.4rem;
  }

  input[type='text'],
  input[type='number'],
  select {
    min-width: 0;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--fg);
    font: inherit;
  }

  fieldset {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
    margin: 0;
    padding: 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }

  legend {
    padding: 0 0.3rem;
    font-size: 0.85rem;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.4rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }

  .problem {
    color: var(--fg);
    font-size: 0.85rem;
    font-weight: bold;
  }

  input[aria-invalid='true'] {
    border-color: var(--accent);
    border-style: dashed;
  }

  .ask {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  summary {
    cursor: pointer;
  }

  button:disabled {
    cursor: default;
    opacity: 0.5;
  }
</style>
