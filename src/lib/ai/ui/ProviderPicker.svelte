<script lang="ts">
  import { t } from '$lib/i18n';
  import { choose, getChoices } from '$lib/settings/preferences.svelte';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import SettingRow from '$lib/settings/ui/SettingRow.svelte';
  import { addressOf, defaultUrl, hasOwnAddress, providerOf } from '../providers';
  import { getReport, refreshAi } from '../service.svelte';
  import { PROVIDER_KINDS } from '../types';
  import { normalizeBaseUrl } from '../url';
  import { errorText, providerName } from './messages';

  const kind = $derived(providerOf(getChoices().aiProvider));
  const report = $derived(getReport());
  const own = $derived(hasOwnAddress(kind));
  const saved = $derived(
    kind === 'ollama'
      ? getChoices().aiUrl
      : kind === 'openai'
        ? getChoices().aiOpenAiUrl
        : undefined
  );
  const usual = $derived(defaultUrl(kind));

  // What is typed is applied on "Apply" or Enter, not on each key: no request per letter.
  let typed = $state<string | null>(null);
  const shown = $derived(typed ?? saved ?? usual);
  const typedAddress = $derived(normalizeBaseUrl(shown));

  async function pick(value: string) {
    typed = null;
    // A model of one provider means nothing to another.
    await choose({ aiProvider: value === 'ollama' ? undefined : value, aiModel: undefined });
  }

  async function apply(event: SubmitEvent) {
    event.preventDefault();
    const address = normalizeBaseUrl(shown);
    if (address === null) return;
    typed = null;
    const value = address === usual ? undefined : address;
    await choose(kind === 'ollama' ? { aiUrl: value } : { aiOpenAiUrl: value });
  }

  async function reset() {
    typed = null;
    await choose(kind === 'ollama' ? { aiUrl: undefined } : { aiOpenAiUrl: undefined });
  }
</script>

<SettingRow title={t('ai.provider')} help={t('ai.provider.help')}>
  <ChoiceGroup
    label={t('ai.provider')}
    name="ai-provider"
    value={kind}
    options={PROVIDER_KINDS.map((value) => ({ value, label: providerName(value) }))}
    onchange={pick}
  />
</SettingRow>

<SettingRow title={t('ai.url')} help={kind === 'openrouter' ? undefined : t(`ai.url.help.${kind}`)}>
  {#if own}
    <form class="address" onsubmit={apply}>
      <label>
        <span class="visually-hidden">{t('ai.url')}</span>
        <input
          type="text"
          inputmode="url"
          autocomplete="off"
          spellcheck="false"
          placeholder={usual}
          value={shown}
          aria-invalid={typedAddress === null}
          aria-describedby="ai-status"
          oninput={(event) => (typed = event.currentTarget.value)}
        />
      </label>
      <button type="submit" class="button" disabled={typedAddress === null}>
        {t('ai.url.apply')}
      </button>
      {#if saved !== undefined}
        <button type="button" class="button" onclick={reset}>{t('ai.url.reset')}</button>
      {/if}
      <button type="button" class="button" onclick={() => refreshAi()}>{t('ai.check')}</button>
    </form>
    {#if typedAddress === null}
      <p class="problem" role="alert">{t('ai.error.invalidUrl')}</p>
    {/if}
  {:else}
    <div class="address">
      <code>{t('ai.address.fixed', { url: addressOf(kind, {}) ?? '' })}</code>
      <button type="button" class="button" onclick={() => refreshAi()}>{t('ai.check')}</button>
    </div>
  {/if}
  <p id="ai-status" class="status" role="status">
    {#if report.status === 'checking'}
      <span aria-hidden="true">◌</span> {t('ai.status.checking')}
    {:else if report.status === 'online'}
      <span aria-hidden="true">●</span>
      {report.inspected.version === undefined
        ? t('ai.status.online', {
            provider: providerName(kind),
            count: report.inspected.models.length
          })
        : t('ai.status.online.version', {
            provider: providerName(kind),
            version: report.inspected.version,
            count: report.inspected.models.length
          })}
    {:else if report.status === 'error'}
      <span aria-hidden="true">○</span> {errorText(report.error, kind)}
    {/if}
  </p>
</SettingRow>

<style>
  .address {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .address label {
    flex: 1 1 14rem;
    min-width: 0;
  }

  input[type='text'] {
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

  code {
    overflow-wrap: anywhere;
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
</style>
