<script lang="ts">
  import { onDestroy } from 'svelte';
  import { formatNumber, t } from '$lib/i18n';
  import { getChoices } from '$lib/settings/preferences.svelte';
  import SettingRow from '$lib/settings/ui/SettingRow.svelte';
  import { chosenModel } from '../check';
  import { collectChat, type ChatOutcome } from '../chat';
  import { providerOf } from '../providers';
  import { currentProvider } from '../service.svelte';
  import type { ModelInfo } from '../types';
  import { estimateCost } from '../usage';
  import { dollars, errorText } from './messages';

  let { models }: { models: readonly ModelInfo[] } = $props();

  const kind = $derived(providerOf(getChoices().aiProvider));
  const choice = $derived(chosenModel(models, getChoices().aiModel));

  let controller = $state<AbortController | null>(null);
  let text = $state('');
  let outcome = $state.raw<ChatOutcome | null>(null);
  const running = $derived(controller !== null);

  async function run() {
    const provider = currentProvider();
    if (!provider || choice.kind !== 'chosen' || running) return;
    const own = new AbortController();
    controller = own;
    text = '';
    outcome = null;
    const result = await collectChat(
      provider,
      {
        model: choice.model.id,
        messages: [{ role: 'user', content: t('ai.try.prompt') }],
        maxTokens: 200
      },
      own.signal,
      (so_far) => (text = so_far)
    );
    // Another run may have begun, or the screen left, while this one waited.
    if (controller !== own) return;
    controller = null;
    text = result.text;
    outcome = result;
  }

  const cost = $derived(
    outcome?.status === 'done' && choice.kind === 'chosen'
      ? estimateCost(outcome.usage, choice.model.pricing)
      : undefined
  );

  onDestroy(() => controller?.abort());
</script>

<SettingRow title={t('ai.try')} help={t('ai.try.help')}>
  <div class="actions">
    <button
      type="button"
      class="button"
      disabled={choice.kind !== 'chosen' || running}
      onclick={run}
    >
      {t('ai.try.run')}
    </button>
    {#if running}
      <button type="button" class="button" onclick={() => controller?.abort()}>
        {t('ai.try.cancel')}
      </button>
    {/if}
  </div>
  {#if choice.kind !== 'chosen'}
    <p class="hint">{t('ai.try.choose')}</p>
  {/if}
  {#if running || outcome}
    <!-- The words arrive one by one: announcing each would drown the screen reader. -->
    <div class="answer" role="log" aria-live="off" aria-label={t('ai.try.answer')}>
      {text || (outcome?.status === 'done' ? t('ai.try.empty') : '')}
    </div>
    <p class="status" role="status">
      {#if running}
        <span aria-hidden="true">◌</span> {t('ai.try.running')}
      {:else if outcome?.status === 'done'}
        <span aria-hidden="true">●</span>
        {t('ai.try.done')}
        {#if outcome.usage}
          {t('ai.try.usage', {
            prompt: formatNumber(outcome.usage.promptTokens ?? 0),
            completion: formatNumber(outcome.usage.completionTokens ?? 0)
          })}
        {/if}
        {#if cost !== undefined}{t('ai.try.cost', { cost: dollars(cost) })}{/if}
      {:else if outcome?.status === 'cancelled'}
        <span aria-hidden="true">○</span> {t('ai.try.cancelled')}
      {:else if outcome?.status === 'error'}
        <span aria-hidden="true">○</span> {errorText(outcome.error, kind)}
      {/if}
    </p>
  {/if}
</SettingRow>

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  p {
    margin: 0.5rem 0 0;
  }

  .hint {
    color: var(--muted);
  }

  .answer {
    min-height: 3rem;
    margin-top: 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
</style>
