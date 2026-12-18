<script lang="ts">
  import { t } from '$lib/i18n';
  import type { Play } from '../play.svelte';

  let {
    play,
    name,
    template,
    version,
    onclose
  }: {
    play: Play;
    /** The sheet, and the template and version it stands on. */
    name: string;
    template: string;
    version: number;
    /** Called once what was typed is saved, or given up on. */
    onclose: () => void;
  } = $props();

  let closing = $state(false);
  let failed = $state(false);

  async function close() {
    if (closing) return;
    closing = true;
    failed = false;
    try {
      if (await play.flush()) onclose();
      else failed = true;
    } finally {
      closing = false;
    }
  }
</script>

<div class="bar">
  <div class="head">
    <strong class="name">{t('sheets.play.title', { name })}</strong>
    <span class="note">{t('sheets.play.on', { template, number: version })}</span>
    <span class="note" role="status" data-status={play.status}>
      {t(`sheets.play.status.${play.status}`)}
    </span>
    <button type="button" class="button" disabled={closing} onclick={() => void close()}>
      {t('sheets.play.close')}
    </button>
  </div>
  <p class="note">{t('sheets.play.help')}</p>
  {#if failed}
    <div class="alert" role="alert">
      <p>{t('sheets.play.failed')}</p>
      <span class="actions">
        <button type="button" class="button" disabled={closing} onclick={() => void close()}>
          {t('sheets.play.retry')}
        </button>
        <button type="button" class="button" onclick={onclose}>
          {t('sheets.play.discard')}
        </button>
      </span>
    </div>
  {/if}
</div>

<style>
  .bar {
    display: grid;
    gap: 0.25rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }

  .head,
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.5rem 1rem;
  }

  p {
    margin: 0;
  }

  .name {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .note {
    color: var(--muted);
  }

  [data-status='failed'] {
    color: var(--fg);
    font-weight: bold;
  }

  .alert {
    display: grid;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  button:disabled {
    cursor: default;
    opacity: 0.5;
  }
</style>
