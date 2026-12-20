<script lang="ts">
  import { resolve } from '$app/paths';
  import { t } from '$lib/i18n';
  import { getChoices } from '$lib/settings/preferences.svelte';
  import { providerOf } from '../providers';
  import { getReport } from '../service.svelte';
  import { providerName } from './messages';

  const report = $derived(getReport());
  const name = $derived(providerName(providerOf(getChoices().aiProvider)));
</script>

{#if report.status !== 'off'}
  <a href={resolve('/settings')} title={t('ai.bar.title')}>
    {#if report.status === 'checking'}
      {t('ai.bar.checking')}
    {:else if report.status === 'online'}
      {t('ai.bar.online', { provider: name })}
    {:else if report.error.code === 'offline'}
      {t('ai.bar.offline')}
    {:else}
      {t('ai.bar.error')}
    {/if}
  </a>
{/if}

<style>
  a {
    color: inherit;
    font: inherit;
    text-decoration: underline;
  }

  a:focus-visible {
    outline-color: var(--on-accent);
  }
</style>
