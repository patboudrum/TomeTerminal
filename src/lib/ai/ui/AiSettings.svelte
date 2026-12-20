<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import { choose, getChoices } from '$lib/settings/preferences.svelte';
  import SettingRow from '$lib/settings/ui/SettingRow.svelte';
  import { getReport, refreshAi } from '../service.svelte';
  import KeySetting from './KeySetting.svelte';
  import ModelPicker from './ModelPicker.svelte';
  import ProviderPicker from './ProviderPicker.svelte';
  import TryModel from './TryModel.svelte';

  const report = $derived(getReport());
  const enabled = $derived(getChoices().aiEnabled === true);
  const models = $derived(report.status === 'online' ? report.inspected.models : []);

  // The layout looks again when the assistant is turned on or its address changes, in this
  // window and in the main one.
  const toggle = (on: boolean) => choose({ aiEnabled: on ? true : undefined });

  onMount(() => {
    // Looking at the settings is a good time to look again.
    if (enabled) void refreshAi();
  });
</script>

<SettingRow title={t('ai.enabled')} help={t('ai.enabled.help')}>
  <label class="check">
    <input
      type="checkbox"
      checked={enabled}
      onchange={(event) => toggle(event.currentTarget.checked)}
    />
    {t('ai.enabled.label')}
  </label>
</SettingRow>

{#if enabled}
  <ProviderPicker />
  <KeySetting />
  {#if report.status === 'online'}
    <ModelPicker {models} />
    <TryModel {models} />
  {/if}
{/if}

<style>
  .check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
  }

  input[type='checkbox'] {
    width: 1.125rem;
    height: 1.125rem;
    margin: 0;
    accent-color: var(--accent);
  }
</style>
