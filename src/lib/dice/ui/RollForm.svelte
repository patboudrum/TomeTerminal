<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '$lib/i18n';
  import type { DiceError } from '../errors';
  import { getMacros } from '../macros/service.svelte';
  import { errorKey } from './present';
  import { getLastRoll, roll } from './roller.svelte';

  /** Shown between the field and the quick dice. */
  let { children }: { children: Snippet } = $props();

  const QUICK = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100', 'd66', '4dF'];

  // Follows the latest roll (palette, other window) until the player types something else.
  let notation = $derived(getLastRoll()?.input ?? '');
  let failure = $state.raw<DiceError | null>(null);
  let field: HTMLInputElement;

  const favorites = $derived(getMacros()?.filter((macro) => macro.favorite) ?? []);

  // After each roll, on arrival too, typing replaces the notation and Enter rolls it again.
  // Delayed, so that the field already has the focus and shows the notation that was rolled.
  $effect(() => {
    getLastRoll();
    const timer = setTimeout(() => {
      // A keyboard user may be on one of the quick dice: leave them there.
      if (document.activeElement === field) field.select();
    });
    return () => clearTimeout(timer);
  });

  /** From elsewhere on the page: the field takes the focus, which scrolls back to the result. */
  export function reroll(value: string) {
    failure = roll(value);
    field.focus();
  }

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    failure = roll(notation);
    field.focus();
    if (failure) field.setSelectionRange(failure.position, failure.position);
  }

  function quick(value: string) {
    failure = roll(value);
    notation = value;
  }
</script>

<form {onsubmit}>
  <!-- Focused on arrival: the module is opened to type a roll. -->
  <!-- svelte-ignore a11y_autofocus -->
  <input
    bind:this={field}
    bind:value={notation}
    type="text"
    class="notation"
    aria-label={t('dice.notation')}
    aria-invalid={failure ? 'true' : undefined}
    aria-describedby={failure ? 'dice-error' : undefined}
    placeholder={t('dice.placeholder')}
    autocomplete="off"
    autocapitalize="off"
    spellcheck="false"
    autofocus
    oninput={() => (failure = null)}
  />
  <button type="submit" class="button primary">{t('dice.roll')}</button>
</form>

{#if failure}
  <p class="error" id="dice-error" role="alert">
    {t(errorKey(failure.code), { position: failure.position + 1 })}
  </p>
{/if}

{@render children()}

{#if favorites.length}
  <div class="quick favorites" role="group" aria-label={t('dice.favorites')}>
    {#each favorites as macro (macro.id)}
      <button
        type="button"
        class="button die favorite"
        aria-label={t('dice.macro.roll', { name: macro.name })}
        title={macro.notation}
        onclick={() => quick(macro.notation)}
      >
        {macro.name}
      </button>
    {/each}
  </div>
{/if}

<div class="quick" role="group" aria-label={t('dice.quick')}>
  {#each QUICK as die (die)}
    <button type="button" class="button die" onclick={() => quick(die)}>{die}</button>
  {/each}
  <button type="button" class="button die" onclick={() => quick('d20adv')}>
    {t('dice.advantage')}
  </button>
  <button type="button" class="button die" onclick={() => quick('d20dis')}>
    {t('dice.disadvantage')}
  </button>
</div>

<style>
  form {
    display: flex;
    gap: 0.5rem;
  }

  .notation {
    flex: 1;
    min-width: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
    font-size: 1.25rem;
  }

  .notation[aria-invalid='true'] {
    border-color: var(--accent);
    border-style: dashed;
  }

  .primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }

  .error {
    margin: 0.5rem 0 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  .quick {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .favorites {
    margin-bottom: 0.5rem;
  }

  .favorite {
    max-width: 16rem;
    overflow: hidden;
    border-color: var(--accent);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .die {
    min-width: var(--rail-target);
    min-height: var(--rail-target);
  }
</style>
