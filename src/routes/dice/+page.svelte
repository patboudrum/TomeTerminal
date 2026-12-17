<script lang="ts">
  import MacroList from '$lib/dice/ui/MacroList.svelte';
  import NotationHelp from '$lib/dice/ui/NotationHelp.svelte';
  import RollDetail from '$lib/dice/ui/RollDetail.svelte';
  import RollForm from '$lib/dice/ui/RollForm.svelte';
  import RollHistory from '$lib/dice/ui/RollHistory.svelte';
  import RollTotal from '$lib/dice/ui/RollTotal.svelte';
  import { getLastRoll } from '$lib/dice/ui/roller.svelte';
  import { historyFailed } from '$lib/dice/history/service.svelte';
  import { t } from '$lib/i18n';
  import { rollBlock } from '$lib/journal/results';
  import SendToJournal from '$lib/journal/ui/SendToJournal.svelte';

  let form: RollForm;
  let macros: MacroList;
</script>

<div class="page">
  <h1 class="ornate">{t('module.dice')}</h1>
  <RollForm bind:this={form}>
    <RollTotal roll={getLastRoll()} />
    {#if getLastRoll()}
      {@const last = getLastRoll()!}
      <SendToJournal id={last.id} block={(say) => rollBlock(last, say)} />
    {/if}
    <!-- Up here: the history itself is below the fold. -->
    {#if historyFailed()}
      <p class="alert" role="alert">{t('dice.history.failed')}</p>
    {/if}
  </RollForm>
  <RollDetail roll={getLastRoll()} />
  <MacroList bind:this={macros} onroll={(notation) => form.reroll(notation)} />
  <NotationHelp />
  <RollHistory
    onreroll={(input) => form.reroll(input)}
    onsavemacro={(input) => macros.create(input)}
  />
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
    margin: 0 0 0.75rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
</style>
