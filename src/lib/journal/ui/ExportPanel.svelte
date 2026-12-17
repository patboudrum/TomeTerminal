<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import type { LoadedCampaign } from '$lib/campaigns/types';
  import { t } from '$lib/i18n';
  import { gatherJournal, preparePrint, saveJournal, type FileFormat } from '../export/run';

  let {
    campaign,
    listed,
    entry
  }: {
    campaign: LoadedCampaign;
    /** The entries the list shows, filter and search included. */
    listed: readonly { readonly id: string }[];
    /** The open entry, if any, with the name its file would take. */
    entry: { readonly id: string; readonly name: string } | null;
  } = $props();

  let open = $state(false);
  let scope = $state<'listed' | 'entry'>('listed');
  let busy = $state(false);
  let message = $state<'done' | 'failed' | null>(null);
  let opener: HTMLButtonElement;
  let panel: HTMLElement | undefined = $state();
  let unprint: (() => void) | undefined;

  // The open entry may go while the panel is there.
  const alone = $derived(scope === 'entry' && entry !== null);
  const ids = $derived(alone ? [entry!.id] : listed.map((item) => item.id));

  onDestroy(() => unprint?.());

  async function run(action: () => Promise<boolean>) {
    busy = true;
    message = null;
    try {
      if (await action()) message = 'done';
    } catch (error) {
      console.error(error);
      message = 'failed';
    }
    busy = false;
  }

  const gather = () => gatherJournal(campaign, new Set(ids));

  const save = (format: FileFormat) =>
    run(async () => {
      const name = alone ? entry!.name : `${campaign.name} - journal`;
      return saveJournal(format, await gather(), name);
    });

  // What the dialog does is not known: nothing is said.
  const print = () =>
    run(async () => {
      unprint = preparePrint(await gather());
      window.print();
      return false;
    });

  async function toggle() {
    open = !open;
    message = null;
    await tick();
    panel?.querySelector('input')?.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    open = false;
    opener.focus();
  }
</script>

<!-- Escape closes the panel from anywhere in it. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="export" {onkeydown}>
  <button
    type="button"
    class="button"
    bind:this={opener}
    aria-expanded={open}
    aria-controls="journal-export"
    onclick={toggle}
  >
    {t('journal.export')}
  </button>
  <div id="journal-export" bind:this={panel}>
    {#if open}
      <div class="panel">
        <fieldset>
          <legend>{t('journal.export.scope')}</legend>
          <label>
            <input type="radio" name="export-scope" value="listed" bind:group={scope} />
            {t('journal.export.listed', { count: listed.length })}
          </label>
          <label>
            <input
              type="radio"
              name="export-scope"
              value="entry"
              bind:group={scope}
              disabled={!entry}
            />
            {t('journal.export.entry')}
          </label>
        </fieldset>
        <div class="formats">
          <button
            type="button"
            class="button"
            disabled={busy || ids.length === 0}
            onclick={() => save('markdown')}
          >
            {t('journal.export.markdown')}
          </button>
          <button
            type="button"
            class="button"
            disabled={busy || ids.length === 0}
            onclick={() => save('html')}
          >
            {t('journal.export.html')}
          </button>
          <button type="button" class="button" disabled={busy || ids.length === 0} onclick={print}>
            {t('journal.export.pdf')}
          </button>
        </div>
        <small>{t('journal.export.pdf.help')}</small>
      </div>
    {/if}
  </div>
  <p role="status">{message === 'done' ? t('journal.export.done') : ''}</p>
  {#if message === 'failed'}
    <p class="alert" role="alert">{t('journal.export.failed')}</p>
  {/if}
</div>

<style>
  .export {
    margin-top: 0.5rem;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-top: 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    overflow-wrap: anywhere;
  }

  fieldset {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
  }

  .formats {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

  small {
    color: var(--muted);
  }

  p {
    margin: 0;
    color: var(--muted);
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    color: var(--fg);
  }
</style>
