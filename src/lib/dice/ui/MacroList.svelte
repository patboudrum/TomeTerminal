<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '$lib/i18n';
  import {
    deleteMacro,
    getMacros,
    macrosFailed,
    saveMacro,
    toggleFavorite
  } from '../macros/service.svelte';
  import type { MacroDraft } from '../macros/store';
  import MacroForm from './MacroForm.svelte';
  import { getLastRoll } from './roller.svelte';

  let { onroll }: { onroll: (notation: string) => void } = $props();

  const macros = $derived(getMacros());

  // The draft being typed: without an id, a new macro.
  let editing = $state.raw<MacroDraft | null>(null);
  let section: HTMLElement;
  let heading: HTMLHeadingElement;
  let opener: HTMLElement | null = null;

  // A change of order moves rows, and a moved button loses the focus: give it back.
  $effect.pre(() => {
    void getMacros();
    const focused = document.activeElement as HTMLElement | null;
    if (!section?.contains(focused)) return;
    void tick().then(() => {
      if (focused?.isConnected && document.activeElement === document.body) focused.focus();
    });
  });

  /** Opens the form for a new macro on this notation, e.g. from the history. */
  export function create(notation: string) {
    open({ name: '', notation });
  }

  function open(draft: MacroDraft) {
    opener = document.activeElement as HTMLElement | null;
    editing = draft;
  }

  // Keyboard users go back where they were; never to a text field, where Ctrl+Z means otherwise.
  async function close() {
    const edited = editing?.id;
    editing = null;
    await tick();
    // The edit button is drawn anew once the form is gone.
    const back = edited
      ? section.querySelector<HTMLElement>(`[data-edit="${CSS.escape(edited)}"]`)
      : opener;
    (back?.isConnected ? back : heading).focus();
  }

  async function save(draft: MacroDraft) {
    await saveMacro(draft);
    await close();
  }

  async function remove(id: string) {
    await deleteMacro(id);
    await tick();
    heading.focus();
  }
</script>

<section aria-labelledby="macros-title" bind:this={section}>
  <header>
    <h2 id="macros-title" tabindex="-1" bind:this={heading}>{t('dice.macros')}</h2>
    {#if macros}
      <button
        type="button"
        class="button"
        onclick={() => open({ name: '', notation: getLastRoll()?.input ?? '' })}
      >
        {t('dice.macro.new')}
      </button>
    {/if}
  </header>

  {#if macrosFailed()}
    <p class="alert" role="alert">{t('dice.macro.failed')}</p>
  {/if}

  {#if editing && !editing.id}
    {#key editing}
      <MacroForm draft={editing} onsave={save} oncancel={close} />
    {/key}
  {/if}

  {#if macros === null}
    <p class="empty">{t('dice.macro.unavailable')}</p>
  {:else if macros.length === 0}
    <p class="empty">{t('dice.macro.empty')}</p>
  {:else}
    <ul>
      {#each macros as macro (macro.id)}
        <li>
          {#if editing?.id === macro.id}
            <MacroForm draft={editing} onsave={save} oncancel={close} />
          {:else}
            <!-- The shape of the star says it, not its colour. -->
            <button
              type="button"
              class="button star"
              aria-pressed={macro.favorite}
              aria-label={t('dice.macro.favorite', { name: macro.name })}
              title={t('dice.macro.favorite', { name: macro.name })}
              onclick={() => toggleFavorite(macro.id)}
            >
              {macro.favorite ? '★' : '☆'}
            </button>
            <span class="about">
              <strong>{macro.name}</strong>
              <code>{macro.notation}</code>
            </span>
            <span class="actions">
              <button
                type="button"
                class="button"
                aria-label={t('dice.macro.roll', { name: macro.name })}
                onclick={() => onroll(macro.notation)}
              >
                {t('dice.roll')}
              </button>
              <button
                type="button"
                class="button"
                aria-label={t('dice.macro.edit.named', { name: macro.name })}
                data-edit={macro.id}
                onclick={() => open(macro)}
              >
                {t('dice.macro.edit')}
              </button>
              <button
                type="button"
                class="button"
                aria-label={t('dice.macro.delete.named', { name: macro.name })}
                onclick={() => remove(macro.id)}
              >
                {t('dice.macro.delete')}
              </button>
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  section {
    margin-top: 2rem;
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    border-bottom: 1px solid var(--line);
    padding-bottom: 0.5rem;
  }

  h2 {
    flex: 1;
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.25rem;
  }

  .empty {
    color: var(--muted);
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
  }

  li > :global(form) {
    flex: 1;
    padding: 0;
  }

  .star {
    min-width: var(--close-target);
    min-height: var(--close-target);
  }

  .star[aria-pressed='true'] {
    color: var(--accent);
  }

  .about {
    display: flex;
    flex: 1 1 10rem;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.75rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  code {
    color: var(--muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
