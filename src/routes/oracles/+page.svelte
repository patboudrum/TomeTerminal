<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '$lib/i18n';
  import GeneratorButtons from '$lib/oracles/ui/GeneratorButtons.svelte';
  import PackList from '$lib/oracles/ui/PackList.svelte';
  import { oracleHistoryFailed } from '$lib/oracles/history/service.svelte';
  import { oracleBlock } from '$lib/journal/results';
  import SendToJournal from '$lib/journal/ui/SendToJournal.svelte';
  import OracleForm from '$lib/oracles/ui/OracleForm.svelte';
  import OracleHistory from '$lib/oracles/ui/OracleHistory.svelte';
  import OracleOdds from '$lib/oracles/ui/OracleOdds.svelte';
  import OracleOutcome from '$lib/oracles/ui/OracleOutcome.svelte';
  import SceneList from '$lib/oracles/ui/SceneList.svelte';
  import { currentTension, getLastEntry, oracleForm } from '$lib/oracles/ui/oracle.svelte';
  import InterpretButton from '$lib/ai/chat/ui/InterpretButton.svelte';
  import { getCurrentCampaign } from '$lib/campaigns/service.svelte';
  import { adoptSceneItems, getFreeItems, sceneFailed } from '$lib/oracles/scene/service.svelte';
  import { SCENE_KINDS } from '$lib/oracles/types';

  let outcome: HTMLDivElement;
  let scope: HTMLParagraphElement;

  const campaign = $derived(getCurrentCampaign());
  const free = $derived(getFreeItems()?.length ?? 0);

  // A draw from a list further down shows up here.
  const showOutcome = () => outcome.scrollIntoView({ block: 'nearest' });

  // The button goes away with what it moved: its focus goes to what says where it went.
  async function adopt() {
    await adoptSceneItems();
    await tick();
    scope.focus();
  }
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
    {#if getLastEntry()}
      {@const last = getLastEntry()!}
      <SendToJournal id={last.id} block={(say) => oracleBlock(last, say)} />
      <InterpretButton entry={last} />
    {/if}
    <!-- Up here: the history itself is below the fold. -->
    {#if oracleHistoryFailed()}
      <p class="alert" role="alert">{t('oracle.history.failed')}</p>
    {/if}
  </OracleForm>
  <OracleOdds likelihood={oracleForm.likelihood} tension={currentTension()} />
  {#if sceneFailed()}
    <p class="alert" role="alert">{t('scene.failed')}</p>
  {/if}
  <div class="scope">
    <p bind:this={scope} tabindex="-1">
      {campaign ? t('oracle.scope.campaign', { name: campaign.name }) : t('oracle.scope.free')}
    </p>
    {#if campaign && free > 0}
      <button type="button" class="button" onclick={adopt}>
        {t('scene.adopt', { count: free })}
      </button>
    {/if}
  </div>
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
    padding: 1.5rem min(2rem, 4vw) 3rem;
  }

  h1 {
    margin: 0 0 1rem;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: min(2em, 7vw);
    text-align: center;
    overflow-wrap: anywhere;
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
    margin-top: 0.75rem;
  }

  .scope {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin-top: 2rem;
  }

  .scope p {
    margin: 0;
    color: var(--muted);
    overflow-wrap: anywhere;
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
