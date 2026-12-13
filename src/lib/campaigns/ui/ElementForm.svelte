<script lang="ts">
  import { t } from '$lib/i18n';
  import { saveElement } from '../element-service.svelte';
  import { isProgressKind, isValidProgress, PROGRESS_SIZES } from '../progress';
  import { ELEMENT_LIMITS } from '../types';
  import { screen } from './screen.svelte';

  let { onclose }: { onclose: () => void } = $props();

  const draft = screen.element!;
  // A note has a title and a text.
  const note = draft.kind === 'note';
  const progress = isProgressKind(draft.kind) ? draft.kind : undefined;

  let missing = $state(false);
  let invalid = $state(false);
  let saving = $state(false);
  let name: HTMLInputElement;

  const focus = (node: HTMLInputElement) => node.focus();

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    missing = !draft.name.trim();
    if (missing) return name.focus();
    invalid = progress !== undefined && !isValidProgress(progress, draft.value, draft.size);
    if (invalid) return;
    saving = true;
    const saved = await saveElement($state.snapshot(draft));
    saving = false;
    if (saved) onclose();
  }
</script>

<form {onsubmit} novalidate>
  <label>
    <span>{t(note ? 'story.name' : 'campaigns.name')}</span>
    <input
      type="text"
      bind:this={name}
      bind:value={draft.name}
      maxlength={ELEMENT_LIMITS.name}
      autocomplete="off"
      aria-invalid={missing ? 'true' : undefined}
      {@attach focus}
    />
  </label>
  <label>
    <span>{t(note ? 'elements.text' : 'elements.description')}</span>
    <textarea
      rows={note ? 6 : 3}
      bind:value={draft.description}
      maxlength={ELEMENT_LIMITS.description}></textarea>
  </label>
  {#if progress}
    <div class="numbers">
      <label>
        <span>{t(`elements.${progress}.size`, PROGRESS_SIZES[progress])}</span>
        <input
          type="number"
          bind:value={draft.size}
          min={PROGRESS_SIZES[progress].min}
          max={PROGRESS_SIZES[progress].max}
          aria-invalid={invalid ? 'true' : undefined}
        />
      </label>
      <label>
        <span>{t(`elements.${progress}.value`)}</span>
        <input
          type="number"
          bind:value={draft.value}
          min="0"
          max={draft.size}
          aria-invalid={invalid ? 'true' : undefined}
        />
      </label>
    </div>
    {#if invalid}
      <p role="alert">{t('elements.progress.invalid', PROGRESS_SIZES[progress])}</p>
    {/if}
  {/if}
  {#if draft.kind === 'character'}
    <label class="check">
      <input type="checkbox" bind:checked={draft.player} aria-describedby="player-help" />
      {t('elements.player')}
    </label>
    <small id="player-help">{t('elements.player.help')}</small>
  {/if}
  {#if missing}
    <p role="alert">{t('campaigns.error.name')}</p>
  {/if}
  <div class="actions">
    <button type="submit" class="button" disabled={saving}>{t('campaigns.save')}</button>
    <button type="button" class="button" onclick={onclose}>{t('campaigns.cancel')}</button>
  </div>
</form>

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.25rem 0;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    color: var(--muted);
  }

  .numbers {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
  }

  .check {
    flex-direction: row;
    align-items: center;
    gap: 0.5rem;
    color: var(--fg);
  }

  input:not([type='checkbox']),
  textarea {
    min-width: 0;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  textarea {
    resize: vertical;
  }

  [aria-invalid='true'] {
    border-color: var(--accent);
    border-style: dashed;
  }

  small {
    color: var(--muted);
  }

  p {
    margin: 0;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
