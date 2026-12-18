<script lang="ts">
  import RollDetail from '$lib/dice/ui/RollDetail.svelte';
  import { errorKey } from '$lib/dice/ui/present';
  import { formatNumber, t, type MessageKey } from '$lib/i18n';
  import SendToJournal from '$lib/journal/ui/SendToJournal.svelte';
  import type { Play } from '../play.svelte';
  import { sheetRollBlock } from '../roll';

  let {
    play,
    name,
    template,
    version,
    onexport,
    onsnapshot,
    onclose
  }: {
    play: Play;
    /** The sheet, and the template and version it stands on. */
    name: string;
    template: string;
    version: number;
    /** What the buttons do, once what was typed is saved; each says what to tell the player. */
    onexport: () => Promise<Message>;
    onsnapshot: () => Promise<Message>;
    /** Called once what was typed is saved, or given up on. */
    onclose: () => void;
  } = $props();

  type Message = { key: MessageKey; values?: Record<string, string | number> } | undefined;

  const rolled = $derived(play.rolled);
  let working = $state(false);
  let message = $state<Message>();

  async function run(action: () => Promise<Message>) {
    if (working) return;
    working = true;
    message = undefined;
    try {
      message = await action();
    } finally {
      working = false;
    }
  }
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
    <button type="button" class="button" disabled={working} onclick={() => void run(onsnapshot)}>
      {t('sheets.play.snapshot')}
    </button>
    <button type="button" class="button" disabled={working} onclick={() => void run(onexport)}>
      {t('sheets.play.export')}
    </button>
    <button type="button" class="button" disabled={closing} onclick={() => void close()}>
      {t('sheets.play.close')}
    </button>
  </div>
  {#if message}<p role="status" class="note">{t(message.key, message.values)}</p>{/if}
  <p class="note">{t('sheets.play.help')}</p>
  {#if rolled && 'roll' in rolled}
    {@const { roll, name } = rolled}
    <section class="rolled" aria-label={t('sheets.play.roll.title')}>
      <p role="status" aria-atomic="true">
        <strong>{name}</strong>
        <span class="note">{roll.result.notation} =</span>
        <strong class="total">{formatNumber(roll.result.total)}</strong>
      </p>
      <details>
        <summary>{t('dice.detail')}</summary>
        <RollDetail {roll} />
      </details>
      <SendToJournal id={roll.id} block={(say) => sheetRollBlock(name, roll, say)} />
    </section>
  {:else if rolled}
    <p class="alert" role="alert">
      {rolled.failure === 'noValue'
        ? t('sheets.play.roll.noValue', { name: rolled.name })
        : t('sheets.play.roll.invalid', {
            name: rolled.name,
            reason: t(errorKey(rolled.failure.code), { position: rolled.failure.position + 1 })
          })}
    </p>
  {/if}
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

  .rolled {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 1rem;
  }

  .total {
    color: var(--accent);
    font-size: 1.5rem;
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
