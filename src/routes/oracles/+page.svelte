<script lang="ts">
  import { t } from '$lib/i18n';
  import GeneratorButtons from '$lib/oracles/ui/GeneratorButtons.svelte';
  import PackList from '$lib/oracles/ui/PackList.svelte';
  import { oracleHistoryFailed } from '$lib/oracles/history/service.svelte';
  import OracleForm from '$lib/oracles/ui/OracleForm.svelte';
  import OracleHistory from '$lib/oracles/ui/OracleHistory.svelte';
  import OracleOdds from '$lib/oracles/ui/OracleOdds.svelte';
  import OracleOutcome from '$lib/oracles/ui/OracleOutcome.svelte';
  import SceneList from '$lib/oracles/ui/SceneList.svelte';
  import { currentTension, getLastEntry, oracleForm } from '$lib/oracles/ui/oracle.svelte';
  import { sceneFailed } from '$lib/oracles/scene/service.svelte';
  import { SCENE_KINDS } from '$lib/oracles/types';

  let outcome: HTMLDivElement;

  // A draw from a list further down shows up here.
  const showOutcome = () => outcome.scrollIntoView({ block: 'nearest' });
</script>

<div class="page">
  <h1 class="ornate">{t('module.oracles')}</h1>
  <OracleForm>
    <GeneratorButtons />
    <!-- Always there, so that screen readers announce each new result. -->
    <div class="outcome" role="status" aria-atomic="true" bind:this={outcome}>
      {#if getLastEntry()}
        <OracleOutcome entry={getLastEntry()!} />
      {:else}
        <p class="none">{t('oracle.none')}</p>
      {/if}
    </div>
    <!-- Up here: the history itself is below the fold. -->
    {#if oracleHistoryFailed()}
      <p class="alert" role="alert">{t('oracle.history.failed')}</p>
    {/if}
  </OracleForm>
  <OracleOdds likelihood={oracleForm.likelihood} tension={currentTension()} />
  {#if sceneFailed()}
    <p class="alert" role="alert">{t('scene.failed')}</p>
  {/if}
  <div class="scene">
    {#each SCENE_KINDS as kind (kind)}
      <SceneList {kind} ondraw={showOutcome} />
    {/each}
  </div>
  <PackList />
  <OracleHistory />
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

  /* A minimum height: what follows moves little from one result to the next. */
  .outcome {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 9rem;
    margin: 0.5rem 0;
    text-align: center;
  }

  /* Side by side when there is room for two readable lists. */
  .scene {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: 1.5rem;
    margin-top: 2rem;
  }

  .none {
    color: var(--muted);
  }

  .alert {
    margin: 0 0 0.75rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
</style>
