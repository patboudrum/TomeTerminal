<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import TrashList from '$lib/trash/ui/TrashList.svelte';
  import {
    deleteToTrash,
    getEntries,
    hasFailed,
    needsParent,
    refreshTrash
  } from '$lib/trash/service.svelte';

  const entries = $derived(getEntries());

  function addSample() {
    const label = t('trash.sample.label', { number: (entries?.length ?? 0) + 1 });
    void deleteToTrash({ kind: 'sample', label, payload: null });
  }

  onMount(refreshTrash);
</script>

<div class="page">
  <h1 class="ornate">{t('module.trash')}</h1>

  {#if hasFailed()}
    <p class="alert" role="alert">{t(needsParent() ? 'trash.needsParent' : 'trash.failed')}</p>
  {/if}

  <!-- Development builds only (`pnpm tauri dev`): nothing else can be deleted yet. -->
  {#if import.meta.env.DEV}
    <p><button type="button" class="button" onclick={addSample}>{t('trash.sample.add')}</button></p>
  {/if}

  {#if entries === null}
    <p>{t('trash.unavailable')}</p>
  {:else if entries.length === 0}
    <p class="empty">{t('trash.nothing')}</p>
  {:else}
    <TrashList {entries} />
  {/if}
</div>

<style>
  .page {
    max-width: 52rem;
    margin: 0 auto;
    padding: 1.5rem 2rem 3rem;
  }

  h1 {
    margin: 0 0 1rem;
    color: var(--accent);
    font-family: var(--font-head);
    text-align: center;
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  .empty {
    color: var(--muted);
    text-align: center;
  }
</style>
