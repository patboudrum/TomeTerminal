<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { t } from '$lib/i18n';
  import type { OracleEntry } from '$lib/oracles/types';
  import { getChoices } from '$lib/settings/preferences.svelte';
  import { isDetached } from '$lib/windows/client';
  import { getDetached } from '$lib/windows/detached.svelte';
  import { stageAction } from '../service.svelte';

  let { entry }: { entry: OracleEntry } = $props();

  // The talk lives in the window of the assistant: from a window that is not the main one, or when
  // the assistant has a window of its own, what is staged here would be lost on the way.
  const reachable = $derived(
    getChoices().aiEnabled === true && !isDetached() && !getDetached().includes('assistant')
  );

  async function interpret() {
    stageAction('interpret', entry);
    await goto(resolve('/assistant'));
  }
</script>

{#if reachable}
  <div class="interpret">
    <button type="button" class="button" onclick={interpret}>
      {t('ai.action.interpret.open')}
    </button>
  </div>
{/if}

<style>
  .interpret {
    display: flex;
    justify-content: center;
    margin-top: 0.5rem;
  }
</style>
