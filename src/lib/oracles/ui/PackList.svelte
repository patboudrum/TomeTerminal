<script lang="ts">
  import { tick } from 'svelte';
  import { languageName, LOCALES, t } from '$lib/i18n';
  import type { OraclePack } from '../pack';
  import {
    deletePack,
    exportPack,
    getPacks,
    getPackStatus,
    importPack,
    packsFailed
  } from '../packs/service.svelte';
  import { getAllPacks } from './oracle.svelte';

  let heading: HTMLHeadingElement;

  const status = $derived(getPackStatus());

  async function remove(id: string) {
    await deletePack(id);
    // The button is gone. Not a text field: Ctrl+Z must undo the deletion.
    await tick();
    heading.focus();
  }

  // Name, author and license are shown with every pack: its terms stay in sight.
  const about = (pack: OraclePack) =>
    [
      t('oracle.packs.generators', { count: pack.generators.length }),
      LOCALES.includes(pack.language) ? languageName(pack.language) : pack.language,
      pack.author,
      pack.license ?? t('oracle.packs.noLicense')
    ]
      .filter(Boolean)
      .join(' · ');

  const named = (action: string, name: string) => t('scene.action.named', { action, name });
</script>

<section aria-labelledby="packs-title">
  <header>
    <h2 id="packs-title" tabindex="-1" bind:this={heading}>{t('oracle.packs')}</h2>
    {#if getPacks()}
      <button type="button" class="button" onclick={importPack}>{t('oracle.packs.import')}</button>
    {/if}
  </header>

  <!-- Always there, so that screen readers announce what happened. -->
  <div role="status">
    {#if status}
      <p class:alert={status.failed}>{t(status.key, status.values)}</p>
    {/if}
  </div>
  {#if packsFailed() && !status}
    <p class="alert" role="alert">{t('oracle.packs.failed')}</p>
  {/if}

  <ul>
    {#each getAllPacks() as pack, index (pack.id)}
      <li>
        <span class="about">
          <strong lang={pack.language}>{pack.name}</strong>
          <small>{about(pack)}</small>
        </span>
        <span class="actions">
          <button
            type="button"
            class="button"
            aria-label={named(t('oracle.packs.export'), pack.name)}
            onclick={() => exportPack(pack)}
          >
            {t('oracle.packs.export')}
          </button>
          <!-- The first one is built in. -->
          {#if index > 0}
            <button
              type="button"
              class="button"
              aria-label={named(t('scene.delete'), pack.name)}
              onclick={() => remove(pack.id)}
            >
              {t('scene.delete')}
            </button>
          {/if}
        </span>
      </li>
    {/each}
  </ul>
  <p class="help">{t('oracle.packs.help')}</p>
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

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.75rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
  }

  .about {
    display: flex;
    flex: 1 1 12rem;
    flex-direction: column;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  small,
  .help {
    color: var(--muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
</style>
