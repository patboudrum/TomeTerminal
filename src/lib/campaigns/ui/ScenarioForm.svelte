<script lang="ts">
  import { t } from '$lib/i18n';
  import { saveScenario } from '../service.svelte';
  import { SCENARIO_LIMITS } from '../types';
  import { screen } from './screen.svelte';

  let { onclose }: { onclose: () => void } = $props();

  const draft = screen.scenario!;

  let missing = $state(false);
  let saving = $state(false);
  let name: HTMLInputElement;

  const focus = (node: HTMLInputElement) => node.focus();

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    missing = !draft.name.trim();
    if (missing) return name.focus();
    saving = true;
    const saved = await saveScenario($state.snapshot(draft));
    saving = false;
    if (saved) onclose();
  }
</script>

<form {onsubmit} novalidate>
  <label>
    <span>{t('scenarios.name')}</span>
    <input
      type="text"
      bind:this={name}
      bind:value={draft.name}
      maxlength={SCENARIO_LIMITS.name}
      autocomplete="off"
      aria-invalid={missing ? 'true' : undefined}
      {@attach focus}
    />
  </label>
  <label>
    <span>{t('scenarios.summary')}</span>
    <textarea rows="3" bind:value={draft.summary} maxlength={SCENARIO_LIMITS.summary}></textarea>
  </label>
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
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    color: var(--muted);
  }

  input,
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

  p {
    margin: 0;
  }

  .actions {
    display: flex;
    gap: 0.5rem;
  }
</style>
