<script lang="ts">
  import { onMount } from 'svelte';
  import { isTauri } from '$lib/app-info';
  import { t } from '$lib/i18n';
  import type { DataFolder, DataFolderService } from '$lib/storage/data-folder';
  import { tauriDataFolder } from '$lib/storage/tauri';
  import { choose, getChoices, getSettingsWarning } from '../preferences.svelte';

  const service: DataFolderService | null = isTauri() ? tauriDataFolder : null;

  let folder = $state.raw<DataFolder | null>(null);
  let refused = $state(false);

  const configured = $derived(getChoices().dataDir);

  async function refresh() {
    folder = (await service?.info()) ?? null;
  }

  async function pick() {
    refused = false;
    try {
      const chosen = await service?.choose(t('settings.dataFolder.dialogTitle'));
      if (!chosen) return;
      await choose({ dataDir: chosen });
    } catch (error) {
      console.error(error);
      refused = true;
    }
    await refresh();
  }

  async function reset() {
    refused = false;
    await choose({ dataDir: undefined });
    await refresh();
  }

  onMount(refresh);
</script>

{#if !service}
  <p>{t('settings.dataFolder.unavailable')}</p>
{:else if folder}
  {#if folder.current}
    <p><code>{folder.current}</code></p>
    {#if getSettingsWarning() === 'invalid'}
      <p class="alert" role="alert">{t('settings.dataFolder.invalidNotice')}</p>
    {/if}
  {:else}
    <p class="alert" role="alert">
      {configured
        ? t('settings.dataFolder.missing', { path: configured })
        : t('settings.dataFolder.unreadable')}
    </p>
  {/if}
  {#if refused}
    <p class="alert" role="alert">{t('settings.dataFolder.refused')}</p>
  {/if}
  <div class="actions">
    <button type="button" onclick={pick}>{t('settings.dataFolder.choose')}</button>
    {#if configured || !folder.current}
      <button type="button" onclick={reset}>{t('settings.dataFolder.reset')}</button>
    {/if}
  </div>
{/if}

<style>
  p {
    margin: 0 0 0.5rem;
  }

  code {
    overflow-wrap: anywhere;
    user-select: all;
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  button {
    padding: 0.25rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--raised);
    color: var(--fg);
    font: inherit;
    cursor: pointer;
  }

  button:hover {
    border-color: var(--accent);
  }
</style>
