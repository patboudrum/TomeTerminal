<script lang="ts">
  import { onMount } from 'svelte';
  import SettingRow from '$lib/settings/ui/SettingRow.svelte';
  import { formatNumber, t } from '$lib/i18n';
  import { choose, getChoices } from '$lib/settings/preferences.svelte';
  import { chosenModel } from '../check';
  import { getReport, refreshAi } from '../service.svelte';
  import { readableSize } from '../size';
  import type { AiError, ModelInfo } from '../types';
  import { DEFAULT_OLLAMA_URL, normalizeBaseUrl } from '../url';

  const report = $derived(getReport());
  const enabled = $derived(getChoices().aiEnabled === true);
  const saved = $derived(getChoices().aiUrl ?? DEFAULT_OLLAMA_URL);
  const models = $derived(report.status === 'online' ? report.models : []);
  const choice = $derived(chosenModel(models, getChoices().aiModel));

  // What is typed is applied on "Apply" or Enter, not on each key: no request per letter.
  let typed = $state<string | null>(null);
  const shown = $derived(typed ?? saved);
  const typedAddress = $derived(normalizeBaseUrl(shown));

  async function toggle(on: boolean) {
    // The layout looks again, in this window and the main one.
    await choose({ aiEnabled: on ? true : undefined });
  }

  async function apply(event: SubmitEvent) {
    event.preventDefault();
    const address = normalizeBaseUrl(shown);
    if (address === null) return;
    typed = null;
    await choose({ aiUrl: address === DEFAULT_OLLAMA_URL ? undefined : address });
  }

  async function reset() {
    typed = null;
    await choose({ aiUrl: undefined });
  }

  function errorText(error: AiError): string {
    return t(`ai.error.${error.code}`, { status: error.status ?? 0 });
  }

  const sizeText = (bytes: number) => {
    const { value, unit } = readableSize(bytes);
    return formatNumber(value, {
      style: 'unit',
      unit,
      unitDisplay: 'short',
      maximumFractionDigits: value >= 10 ? 0 : 1
    });
  };

  const details = (model: ModelInfo) =>
    [
      model.parameterSize,
      model.quantization,
      model.sizeBytes === undefined ? undefined : sizeText(model.sizeBytes)
    ]
      .filter((part) => part !== undefined)
      .join(' · ');

  onMount(() => {
    // Looking at the settings is a good time to look again.
    if (enabled) void refreshAi();
  });
</script>

<SettingRow title={t('ai.enabled')} help={t('ai.enabled.help')}>
  <label class="check">
    <input
      type="checkbox"
      checked={enabled}
      onchange={(event) => toggle(event.currentTarget.checked)}
    />
    {t('ai.enabled.label')}
  </label>
</SettingRow>

{#if enabled}
  <SettingRow title={t('ai.ollama')} help={t('ai.ollama.help')}>
    <form class="address" onsubmit={apply}>
      <label>
        <span class="visually-hidden">{t('ai.url')}</span>
        <input
          type="text"
          inputmode="url"
          autocomplete="off"
          spellcheck="false"
          placeholder={t('ai.url.placeholder')}
          value={shown}
          aria-invalid={typedAddress === null}
          aria-describedby="ai-status"
          oninput={(event) => (typed = event.currentTarget.value)}
        />
      </label>
      <button type="submit" class="button" disabled={typedAddress === null}>
        {t('ai.url.apply')}
      </button>
      {#if getChoices().aiUrl !== undefined}
        <button type="button" class="button" onclick={reset}>{t('ai.url.reset')}</button>
      {/if}
      <button type="button" class="button" onclick={() => refreshAi()}>{t('ai.check')}</button>
    </form>
    {#if typedAddress === null}
      <p class="problem" role="alert">{t('ai.error.invalidUrl')}</p>
    {/if}
    <p id="ai-status" class="status" role="status">
      {#if report.status === 'checking'}
        <span aria-hidden="true">◌</span> {t('ai.status.checking')}
      {:else if report.status === 'online'}
        <span aria-hidden="true">●</span>
        {t('ai.status.online', { version: report.version, count: report.models.length })}
      {:else if report.status === 'error'}
        <span aria-hidden="true">○</span> {errorText(report.error)}
      {/if}
    </p>
  </SettingRow>

  {#if report.status === 'online'}
    <SettingRow title={t('ai.models')}>
      {#if models.length === 0}
        <p class="none">{t('ai.models.none')}</p>
      {:else}
        <ul class="models">
          {#each models as model (model.id)}
            <li>
              <span class="id">{model.id}</span>
              <span class="details">{details(model)}</span>
            </li>
          {/each}
        </ul>
        <label class="pick">
          {t('ai.model')}
          <select
            value={getChoices().aiModel ?? ''}
            onchange={(event) => choose({ aiModel: event.currentTarget.value || undefined })}
          >
            <option value="">{t('ai.model.unset')}</option>
            {#if choice.kind === 'missing'}
              <option value={choice.id}>{choice.id}</option>
            {/if}
            {#each models as model (model.id)}
              <option value={model.id}>
                {model.canChat ? model.id : t('ai.model.noText', { id: model.id })}
              </option>
            {/each}
          </select>
        </label>
        {#if choice.kind === 'missing'}
          <p class="problem" role="alert">{t('ai.model.missing', { id: choice.id })}</p>
        {:else if choice.kind === 'cannotChat'}
          <p class="problem" role="alert">{t('ai.model.cannotChat', { id: choice.model.id })}</p>
        {/if}
      {/if}
    </SettingRow>
  {/if}
{/if}

<style>
  .check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
  }

  input[type='checkbox'] {
    width: 1.125rem;
    height: 1.125rem;
    margin: 0;
    accent-color: var(--accent);
  }

  .address {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .address label {
    flex: 1 1 14rem;
    min-width: 0;
  }

  input[type='text'],
  select {
    width: 100%;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  input[aria-invalid='true'] {
    border-color: var(--accent);
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  p {
    margin: 0.5rem 0 0;
  }

  .status {
    overflow-wrap: anywhere;
  }

  .problem {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  .models {
    margin: 0 0 0.75rem;
    padding: 0;
    list-style: none;
  }

  .models li {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
    padding: 0.25rem 0;
  }

  .id {
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .details {
    color: var(--muted);
  }

  .pick {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
</style>
