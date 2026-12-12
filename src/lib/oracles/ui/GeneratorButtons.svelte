<script lang="ts">
  import { t } from '$lib/i18n';
  import { getAllPacks, runGenerator } from './oracle.svelte';
</script>

{#each getAllPacks() as pack, index (pack.id)}
  <!-- The built-in pack comes first and needs no name. -->
  {@const label = index === 0 ? t('oracle.generators') : pack.name}
  <div class="row" role="group" aria-label={label}>
    <span aria-hidden="true">{label}</span>
    {#each pack.generators as generator (generator.id)}
      <button
        type="button"
        class="button"
        lang={pack.language}
        onclick={() => runGenerator(pack.id, generator.id)}
      >
        {generator.name}
      </button>
    {/each}
  </div>
{/each}

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.75rem;
  }

  span {
    color: var(--muted);
    overflow-wrap: anywhere;
  }

  button {
    min-height: var(--rail-target);
    max-width: 16rem;
    overflow-wrap: anywhere;
  }
</style>
