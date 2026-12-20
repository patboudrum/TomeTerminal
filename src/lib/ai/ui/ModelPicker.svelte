<script lang="ts">
  import { formatNumber, t } from '$lib/i18n';
  import { choose, getChoices } from '$lib/settings/preferences.svelte';
  import SettingRow from '$lib/settings/ui/SettingRow.svelte';
  import { chosenModel } from '../check';
  import { readableSize } from '../size';
  import type { ModelInfo } from '../types';
  import { pricingText } from './messages';

  let { models }: { models: readonly ModelInfo[] } = $props();

  // A short list is read whole; a long one (OpenRouter has hundreds) is filtered, then chosen.
  const SHORT = 12;
  let filter = $state('');

  const id = $derived(getChoices().aiModel);
  const choice = $derived(chosenModel(models, id));
  const shown = $derived.by(() => {
    const words = filter.trim().toLowerCase();
    if (words === '') return models;
    return models.filter((model) =>
      `${model.id} ${model.name ?? ''}`.toLowerCase().includes(words)
    );
  });
  const picked = $derived(
    choice.kind === 'chosen' || choice.kind === 'cannotChat' ? choice.model : null
  );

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
</script>

<SettingRow
  title={t('ai.models')}
  help={models.length > SHORT ? t('ai.models.count', { count: models.length }) : undefined}
>
  {#if models.length === 0}
    <p class="none">{t('ai.models.none')}</p>
  {:else}
    {#if models.length <= SHORT}
      <ul class="models">
        {#each models as model (model.id)}
          <li>
            <span class="id">{model.id}</span>
            <span class="details">{details(model)}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <label class="field">
        <span class="visually-hidden">{t('ai.models.filter')}</span>
        <input type="search" placeholder={t('ai.models.filter')} bind:value={filter} />
      </label>
    {/if}
    <label class="field">
      {t('ai.model')}
      <select
        value={id ?? ''}
        onchange={(event) => choose({ aiModel: event.currentTarget.value || undefined })}
      >
        <option value="">{t('ai.model.unset')}</option>
        {#if choice.kind === 'missing'}
          <option value={choice.id}>{choice.id}</option>
        {/if}
        {#each shown as model (model.id)}
          <option value={model.id}>
            {model.canChat ? model.id : t('ai.model.noText', { id: model.id })}
          </option>
        {/each}
      </select>
    </label>
    {#if shown.length === 0}
      <p class="none">{t('ai.models.noMatch')}</p>
    {/if}
    {#if choice.kind === 'missing'}
      <p class="problem" role="alert">{t('ai.model.missing', { id: choice.id })}</p>
    {:else if choice.kind === 'cannotChat'}
      <p class="problem" role="alert">{t('ai.model.cannotChat', { id: choice.model.id })}</p>
    {/if}
    {#if picked}
      {#if pricingText(picked)}<p class="details">{pricingText(picked)}</p>{/if}
      {#if picked.contextLength !== undefined}
        <p class="details">
          {t('ai.model.context', { tokens: formatNumber(picked.contextLength) })}
        </p>
      {/if}
    {/if}
  {/if}
</SettingRow>

<style>
  input[type='search'],
  select {
    width: 100%;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  p {
    margin: 0.5rem 0 0;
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

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin-top: 0.5rem;
  }
</style>
