<script lang="ts">
  import { t } from '$lib/i18n';
  import { checkDraft, NAME_MAX, type DraftProblems, type MacroDraft } from '../macros/store';
  import { errorKey } from './present';

  let {
    draft,
    onsave,
    oncancel
  }: {
    draft: MacroDraft;
    onsave: (draft: MacroDraft) => void;
    oncancel: () => void;
  } = $props();

  // Writable deriveds: they start from the draft, then hold what is typed.
  let name = $derived(draft.name);
  let notation = $derived(draft.notation);
  let problems = $state.raw<DraftProblems>({});
  let nameField: HTMLInputElement;
  let notationField: HTMLInputElement;

  const focus = (node: HTMLInputElement) => node.focus();

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    const typed = { id: draft.id, name, notation };
    problems = checkDraft(typed);
    if (problems.name) nameField.focus();
    else if (problems.notation) notationField.focus();
    else onsave(typed);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') oncancel();
  }
</script>

<!-- Escape cancels from any field or button of the form. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form {onsubmit} {onkeydown}>
  <label>
    <span>{t('dice.macro.name')}</span>
    <input
      bind:this={nameField}
      bind:value={name}
      type="text"
      maxlength={NAME_MAX}
      autocomplete="off"
      aria-invalid={problems.name ? 'true' : undefined}
      {@attach focus}
    />
  </label>
  <label>
    <span>{t('dice.notation')}</span>
    <input
      bind:this={notationField}
      bind:value={notation}
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      aria-invalid={problems.notation ? 'true' : undefined}
    />
  </label>
  <div class="actions">
    <button type="submit" class="button">{t('dice.macro.save')}</button>
    <button type="button" class="button" onclick={oncancel}>{t('dice.macro.cancel')}</button>
  </div>

  {#if problems.name}
    <p role="alert">
      {t(problems.name === 'required' ? 'dice.macro.nameRequired' : 'dice.macro.nameTooLong')}
    </p>
  {/if}
  {#if problems.notation}
    <p role="alert">
      {t(errorKey(problems.notation.code), { position: problems.notation.position + 1 })}
    </p>
  {/if}
</form>

<style>
  form {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 0.5rem;
    padding: 0.75rem 0;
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

  input[aria-invalid='true'] {
    border-color: var(--accent);
    border-style: dashed;
  }

  .actions {
    display: flex;
    gap: 0.5rem;
  }

  p {
    flex-basis: 100%;
    margin: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
</style>
