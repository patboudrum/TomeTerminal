<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { getMacros } from '$lib/dice/macros/service.svelte';
  import { roll } from '$lib/dice/ui/roller.svelte';
  import { t } from '$lib/i18n';
  import Icon from '$lib/shell/Icon.svelte';

  const TILES = [
    { id: 'dice', label: 'dashboard.quick.dice' },
    { id: 'oracles', label: 'dashboard.quick.oracles' },
    { id: 'tables', label: 'dashboard.quick.tables' }
  ] as const;

  const favorites = $derived(getMacros()?.filter((macro) => macro.favorite) ?? []);

  // Rolled from here, shown in the dice module, as from the palette.
  function launch(notation: string) {
    roll(notation);
    void goto(resolve('/dice'));
  }
</script>

<nav aria-label={t('dashboard.quick')}>
  <ul class="tiles">
    {#each TILES as tile (tile.id)}
      <li>
        <a href={resolve(`/${tile.id}`)}>
          <Icon name={tile.id} size={28} />
          <span>{t(tile.label)}</span>
        </a>
      </li>
    {/each}
  </ul>
</nav>

{#if favorites.length > 0}
  <div class="macros" role="group" aria-label={t('dashboard.macros')}>
    {#each favorites as macro (macro.id)}
      <button
        type="button"
        class="button"
        aria-label={t('dashboard.macro', { name: macro.name, notation: macro.notation })}
        onclick={() => launch(macro.notation)}
      >
        {macro.name} <span>{macro.notation}</span>
      </button>
    {/each}
  </div>
{/if}

<style>
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(11rem, 100%), 1fr));
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    height: 100%;
    padding: 0.75rem 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--raised);
    color: var(--fg);
    text-decoration: none;
    font-weight: 600;
  }

  a:hover {
    border-color: var(--accent);
  }

  a :global(svg) {
    flex: none;
    color: var(--accent);
  }

  .macros {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.75rem;
  }

  .macros button {
    overflow-wrap: anywhere;
  }

  .macros span {
    color: var(--muted);
  }
</style>
