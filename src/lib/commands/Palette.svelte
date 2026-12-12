<script lang="ts">
  // A native modal dialog: focus stays inside, Escape closes, focus returns where it was.
  import { tick } from 'svelte';
  import { t } from '$lib/i18n';
  import type { Command } from './command';
  import { formatChord } from './keymap';
  import { searchCommands } from './search';

  let {
    open = $bindable(false),
    commands,
    suggest
  }: {
    open?: boolean;
    commands: readonly Command[];
    /** A command made from the query itself, listed first. */
    suggest?: (query: string) => Command | undefined;
  } = $props();

  let dialog: HTMLDialogElement;
  let query = $state('');
  let selected = $state(0);

  const results = $derived.by(() => {
    const found = searchCommands(commands, query);
    const made = suggest?.(query);
    return made ? [made, ...found] : found;
  });
  const current = $derived(Math.min(selected, results.length - 1));

  $effect(() => {
    if (open && !dialog.open) {
      query = '';
      selected = 0;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  });

  // Keeps the selection visible when moving with the arrows.
  $effect(() => {
    const index = current;
    void tick().then(() =>
      dialog.querySelector(`#command-${index}`)?.scrollIntoView({ block: 'nearest' })
    );
  });

  function run(command: Command | undefined) {
    if (!command) return;
    // Close first, so that focus is restored before the command moves it.
    dialog.close();
    open = false;
    command.run();
  }

  function onkeydown(event: KeyboardEvent) {
    const count = results.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      if (count) selected = (current + step + count) % count;
    } else if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      run(results[current]);
    }
  }
</script>

<!-- A click on the dialog itself is a click on the backdrop: the content fills it. -->
<dialog
  bind:this={dialog}
  aria-label={t('palette.label')}
  onclose={() => (open = false)}
  onclick={(event) => event.target === dialog && (open = false)}
>
  <div class="content">
    <input
      type="text"
      role="combobox"
      aria-expanded="true"
      aria-controls="command-list"
      aria-activedescendant={results.length ? `command-${current}` : undefined}
      aria-label={t('palette.label')}
      placeholder={t('palette.placeholder')}
      autocomplete="off"
      spellcheck="false"
      bind:value={query}
      oninput={() => (selected = 0)}
      {onkeydown}
    />
    <div class="list" id="command-list" role="listbox">
      {#each results as command, index (command.id)}
        <!-- Group titles only without a query: search results are ordered by relevance. -->
        {#if !query.trim() && results[index - 1]?.group !== command.group}
          <div class="group" aria-hidden="true">{t(`command.group.${command.group}`)}</div>
        {/if}
        <button
          type="button"
          role="option"
          tabindex="-1"
          id={`command-${index}`}
          aria-selected={index === current}
          onpointermove={() => (selected = index)}
          onclick={() => run(command)}
        >
          <span>{command.title}</span>
          {#if command.chords?.[0]}<kbd>{formatChord(command.chords[0], t)}</kbd>{/if}
        </button>
      {:else}
        <p>{t('palette.empty')}</p>
      {/each}
    </div>
  </div>
</dialog>

<style>
  dialog {
    width: min(40rem, calc(100vw - 2rem));
    max-height: 70vh;
    margin: 10vh auto auto;
    padding: 0;
    overflow: hidden;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
  }

  dialog[open] {
    display: flex;
    flex-direction: column;
  }

  dialog::backdrop {
    background: color-mix(in srgb, var(--bg) 70%, transparent);
  }

  .content {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  input {
    padding: 0.75rem 1rem;
    border: 0;
    border-bottom: 1px solid var(--line);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 1.0625rem;
  }

  .list {
    overflow-y: auto;
    padding: 0.25rem 0;
  }

  .group {
    padding: 0.5rem 1rem 0.125rem;
    color: var(--muted);
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    width: 100%;
    padding: 0.375rem 1rem;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  button[aria-selected='true'] {
    background: var(--raised);
    box-shadow: inset 3px 0 var(--accent);
  }

  kbd {
    flex: none;
    color: var(--muted);
    font: inherit;
    font-size: 0.8125rem;
  }

  p {
    margin: 0;
    padding: 0.75rem 1rem;
    color: var(--muted);
  }
</style>
