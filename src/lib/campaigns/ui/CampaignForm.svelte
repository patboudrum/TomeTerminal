<script lang="ts">
  import { getLocale, languageName, LOCALES, t } from '$lib/i18n';
  import { skinName, SKINS } from '$lib/skins';
  import { saveCampaign } from '../service.svelte';
  import { CAMPAIGN_LIMITS, GENRES } from '../types';
  import { screen } from './screen.svelte';

  let { onclose }: { onclose: () => void } = $props();

  // The form exists only while a draft is open, and is made anew for another one.
  const draft = screen.draft!;
  const initial = JSON.stringify(draft);

  let missing = $state(false);
  let saving = $state(false);
  let confirming = $state(false);
  let name: HTMLInputElement;

  const focus = (node: HTMLInputElement) => node.focus();

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    missing = !draft.name.trim();
    if (missing) return name.focus();
    saving = true;
    const saved = await saveCampaign($state.snapshot(draft));
    saving = false;
    // On failure the form stays, with what was typed.
    if (!saved) return;
    screen.selected = draft.id;
    onclose();
  }

  // No Escape shortcut: what was typed is too easily lost by one key.
  function cancel() {
    if (JSON.stringify(draft) !== initial && !confirming) confirming = true;
    else onclose();
  }
</script>

<form {onsubmit} novalidate>
  <h2>{t(draft.isNew ? 'campaigns.new' : 'campaigns.edit.title')}</h2>

  <div class="fields">
    <label class="wide">
      <span>{t('campaigns.name')}</span>
      <input
        type="text"
        bind:this={name}
        bind:value={draft.name}
        maxlength={CAMPAIGN_LIMITS.name}
        autocomplete="off"
        aria-invalid={missing ? 'true' : undefined}
        {@attach focus}
      />
    </label>
    <label>
      <span>{t('campaigns.genre')}</span>
      <input
        type="text"
        bind:value={draft.genre}
        maxlength={CAMPAIGN_LIMITS.genre}
        list="campaign-genres"
        autocomplete="off"
      />
      <datalist id="campaign-genres">
        {#each GENRES as genre (genre)}<option value={t(`campaigns.genre.${genre}`)}
          ></option>{/each}
      </datalist>
    </label>
    <label>
      <span>{t('campaigns.system')}</span>
      <input
        type="text"
        bind:value={draft.system}
        maxlength={CAMPAIGN_LIMITS.system}
        autocomplete="off"
        aria-describedby="system-help"
      />
      <small id="system-help">{t('campaigns.system.help')}</small>
    </label>
    <label>
      <span>{t('campaigns.language')}</span>
      <select bind:value={draft.language}>
        {#each LOCALES as locale (locale)}
          <option value={locale} lang={locale}>{languageName(locale)}</option>
        {/each}
      </select>
    </label>
    <label>
      <span>{t('campaigns.skin')}</span>
      <select bind:value={draft.skin} aria-describedby="skin-help">
        <option value="">{t('campaigns.skin.none')}</option>
        {#each SKINS as skin (skin.id)}
          <option value={skin.id}>{skinName(skin, getLocale())}</option>
        {/each}
      </select>
      <small id="skin-help">{t('campaigns.skin.help')}</small>
    </label>
    <label class="wide">
      <span>{t('campaigns.aiPrompt')}</span>
      <textarea
        rows="4"
        bind:value={draft.aiPrompt}
        maxlength={CAMPAIGN_LIMITS.aiPrompt}
        aria-describedby="prompt-help"></textarea>
      <small id="prompt-help">{t('campaigns.aiPrompt.help')}</small>
    </label>
  </div>

  <div class="footer">
    {#if missing}
      <p role="alert">{t('campaigns.error.name')}</p>
    {/if}
    <button type="submit" class="button" disabled={saving}>{t('campaigns.save')}</button>
    <button type="button" class="button" onclick={cancel}>
      {t(confirming ? 'campaigns.discard' : 'campaigns.cancel')}
    </button>
    {#if confirming}
      <button type="button" class="button" onclick={() => (confirming = false)}>
        {t('campaigns.keepEditing')}
      </button>
    {/if}
  </div>
</form>

<style>
  h2 {
    margin: 0 0 0.75rem;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.25rem;
  }

  .fields {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: 0.75rem;
  }

  label {
    display: flex;
    flex: 1 1 14rem;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
    color: var(--muted);
  }

  .wide {
    flex-basis: 100%;
  }

  input,
  select,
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

  .footer {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1rem;
    border-top: 1px solid var(--line);
    padding-top: 0.75rem;
  }

  .footer p {
    flex-basis: 100%;
    margin: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
</style>
