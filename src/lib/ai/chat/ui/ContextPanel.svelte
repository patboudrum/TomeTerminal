<script lang="ts">
  import { formatNumber, t } from '$lib/i18n';
  import { messagesTokens } from '../../context/prompt';
  import { gauge } from '../../context/tokens';
  import { isOn, type Ticks } from '../../context/selection';
  import type { Piece } from '../../context/pieces';
  import type { ChatMessage } from '../../types';

  let {
    pieces,
    ticks,
    contextWindow,
    messages,
    target,
    ontick
  }: {
    pieces: readonly Piece[];
    ticks: Ticks;
    /** What the model accepts, in tokens, when it says. */
    contextWindow: number | undefined;
    /** Exactly what a click on "Send" would send now, the question included. */
    messages: readonly ChatMessage[];
    /** Who receives it. */
    target: string;
    ontick: (id: string, on: boolean) => void;
  } = $props();

  const used = $derived(messagesTokens(messages));
  const level = $derived(gauge(used, contextWindow));
</script>

<section class="context" aria-labelledby="context-title">
  <h2 id="context-title">{t('ai.chat.context')}</h2>
  <p class="help">{t('ai.chat.context.help')}</p>
  <p class="target">{t('ai.chat.target', { target })}</p>

  {#if pieces.length === 0}
    <p class="none">{t('ai.chat.context.none')}</p>
  {:else}
    <ul>
      {#each pieces as piece (piece.id)}
        <li>
          <label>
            <input
              type="checkbox"
              checked={isOn(piece, ticks)}
              onchange={(event) => ontick(piece.id, event.currentTarget.checked)}
            />
            <span class="title">{piece.title}</span>
            <span class="count">
              {t('ai.chat.tokens', { count: formatNumber(piece.tokens) })}{#if piece.truncated}
                · {t('ai.chat.truncated')}{/if}
            </span>
          </label>
        </li>
      {/each}
    </ul>
  {/if}

  <p class="gauge" class:warn={level.status === 'over' || level.status === 'near'} role="status">
    {#if level.status === 'unknown'}
      {t('ai.chat.window.unknown', { used: formatNumber(used) })}
    {:else}
      {t(`ai.chat.window.${level.status}`, {
        used: formatNumber(used),
        window: formatNumber(level.window)
      })}
    {/if}
  </p>

  <details>
    <summary>{t('ai.chat.preview')}</summary>
    <ol class="preview">
      {#each messages as message, index (index)}
        <li>
          <strong>{t(`ai.chat.role.${message.role}`)}</strong>
          <pre>{message.content}</pre>
        </li>
      {/each}
    </ol>
  </details>
</section>

<style>
  .context {
    padding: 0.75rem 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }

  h2 {
    margin: 0 0 0.25rem;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.0625rem;
  }

  p {
    margin: 0.25rem 0;
  }

  .help,
  .none,
  .count {
    color: var(--muted);
  }

  .target {
    overflow-wrap: anywhere;
  }

  ul {
    margin: 0.5rem 0;
    padding: 0;
    list-style: none;
  }

  label {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 0.5rem;
    padding: 0.25rem 0;
    cursor: pointer;
  }

  input[type='checkbox'] {
    width: 1.125rem;
    height: 1.125rem;
    margin: 0;
    accent-color: var(--accent);
  }

  .title {
    overflow-wrap: anywhere;
  }

  .gauge.warn {
    padding: 0.375rem 0.625rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  summary {
    cursor: pointer;
  }

  .preview {
    margin: 0.5rem 0 0;
    padding-left: 1.25rem;
  }

  pre {
    max-height: 20rem;
    margin: 0.25rem 0 0.75rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: auto;
    font: inherit;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
