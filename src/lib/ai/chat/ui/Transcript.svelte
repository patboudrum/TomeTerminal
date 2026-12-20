<script lang="ts">
  import { formatNumber, t } from '$lib/i18n';
  import { aiBlock } from '$lib/journal/ai-block';
  import SendToJournal from '$lib/journal/ui/SendToJournal.svelte';
  import { dollars, errorText } from '../../ui/messages';
  import type { ModelInfo, ProviderKind } from '../../types';
  import { estimateCost } from '../../usage';
  import type { Turn } from '../conversation';

  let {
    turns,
    kind,
    model
  }: { turns: readonly Turn[]; kind: ProviderKind; model: ModelInfo | undefined } = $props();

  function costOf(turn: Turn): number | undefined {
    return turn.end === 'done' ? estimateCost(turn.usage, model?.pricing) : undefined;
  }
</script>

{#if turns.length === 0}
  <p class="none">{t('ai.chat.empty')}</p>
{:else}
  <!-- The words arrive one by one: announcing each would drown the screen reader. -->
  <ol aria-live="off">
    {#each turns as turn (turn.id)}
      <li class={turn.role}>
        <p class="who">
          {turn.model
            ? `${t(`ai.chat.role.${turn.role}`)} · ${turn.model}`
            : t(`ai.chat.role.${turn.role}`)}
        </p>
        <div class="text">{turn.text}</div>
        {#if turn.role === 'assistant'}
          <p class="note">
            {#if turn.end === 'done'}
              {#if turn.usage}
                {t('ai.try.usage', {
                  prompt: formatNumber(turn.usage.promptTokens ?? 0),
                  completion: formatNumber(turn.usage.completionTokens ?? 0)
                })}
              {/if}
              {#if costOf(turn) !== undefined}{t('ai.try.cost', {
                  cost: dollars(costOf(turn)!)
                })}{/if}
            {:else if turn.end === 'cancelled'}
              <span aria-hidden="true">○</span> {t('ai.chat.stopped')}
            {:else if turn.error}
              <span aria-hidden="true">○</span> {errorText(turn.error, kind)}
            {/if}
          </p>
          <!-- What the model wrote enters the journal as a block that says so (ADR-059). -->
          {#if turn.end !== undefined && turn.text.trim() !== ''}
            <SendToJournal id={turn.id} block={(say) => aiBlock(turn.text, turn.model, say)} />
          {/if}
        {/if}
      </li>
    {/each}
  </ol>
{/if}

<style>
  ol {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }

  li.user {
    border-color: var(--accent);
  }

  p {
    margin: 0;
  }

  .who {
    color: var(--muted);
    font-size: 0.875rem;
  }

  .text {
    margin: 0.25rem 0;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .note,
  .none {
    color: var(--muted);
  }
</style>
