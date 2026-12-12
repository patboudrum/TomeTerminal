<script lang="ts">
  import NotationHelp from '$lib/dice/ui/NotationHelp.svelte';
  import RollDetail from '$lib/dice/ui/RollDetail.svelte';
  import RollForm from '$lib/dice/ui/RollForm.svelte';
  import RollTotal from '$lib/dice/ui/RollTotal.svelte';
  import { getLastRoll } from '$lib/dice/ui/roller.svelte';
  import { t } from '$lib/i18n';
</script>

<div class="page">
  <h1 class="ornate">{t('module.dice')}</h1>
  <RollForm>
    <RollTotal roll={getLastRoll()} />
  </RollForm>
  <RollDetail roll={getLastRoll()} />
  <NotationHelp />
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
</style>
