<script lang="ts">
  import { t } from '$lib/i18n';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import { saveMedia } from '../media-service.svelte';
  import { MEDIA_KINDS, MEDIA_LIMITS, type MediaKind } from '../types';
  import { screen } from './screen.svelte';

  let { onclose }: { onclose: () => void } = $props();

  const draft = screen.media!;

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
    const saved = await saveMedia($state.snapshot(draft));
    saving = false;
    if (!saved) return;
    // Follow it, should it have become a map or an image.
    screen.mediaKind = draft.kind;
    onclose();
  }
</script>

<form {onsubmit} novalidate>
  <label>
    <span>{t('campaigns.name')}</span>
    <input
      type="text"
      bind:this={name}
      bind:value={draft.name}
      maxlength={MEDIA_LIMITS.name}
      autocomplete="off"
      aria-invalid={missing ? 'true' : undefined}
      {@attach focus}
    />
  </label>
  <label>
    <span>{t('elements.description')}</span>
    <textarea rows="3" bind:value={draft.description} maxlength={MEDIA_LIMITS.description}
    ></textarea>
  </label>
  <ChoiceGroup
    label={t('media.kind')}
    name="media-draft-kind"
    value={draft.kind}
    options={MEDIA_KINDS.map((value) => ({ value, label: t(`media.${value}.one`) }))}
    onchange={(value) => (draft.kind = value as MediaKind)}
  />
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
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
