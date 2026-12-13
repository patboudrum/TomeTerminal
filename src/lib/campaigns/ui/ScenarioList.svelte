<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '$lib/i18n';
  import { editScenarioDraft, newScenarioDraft } from '../draft';
  import { deleteScenario, moveScenario } from '../service.svelte';
  import type { LoadedCampaign } from '../types';
  import ScenarioForm from './ScenarioForm.svelte';
  import { screen } from './screen.svelte';

  let { campaign }: { campaign: LoadedCampaign } = $props();

  let section: HTMLElement;
  const draft = $derived(screen.scenario?.campaignId === campaign.id ? screen.scenario : null);
  const last = $derived(campaign.scenarios.length - 1);

  const control = (name: string) => section.querySelector<HTMLElement>(`[data-control="${name}"]`);

  // Keyboard users go back where the form was opened from.
  async function close(from: string) {
    screen.scenario = null;
    await tick();
    (control(from) ?? control('add'))?.focus();
  }

  async function move(id: string, step: -1 | 1) {
    await moveScenario(campaign.id, id, step);
    await tick();
    // At either end the button used is disabled: take the other one.
    const used = control(`${step}-${id}`) as HTMLButtonElement | null;
    (used?.disabled ? control(`${-step}-${id}`) : used)?.focus();
  }

  async function remove(id: string) {
    await deleteScenario(campaign.id, id);
    await tick();
    control('add')?.focus();
  }
</script>

<section bind:this={section} aria-labelledby="scenarios-title">
  <h3 id="scenarios-title">{t('scenarios.title')}</h3>
  {#if campaign.scenarios.length === 0}
    <p class="empty">{t('scenarios.none')}</p>
  {:else}
    <ol>
      {#each campaign.scenarios as scenario, index (scenario.id)}
        <li>
          {#if draft?.id === scenario.id}
            <ScenarioForm onclose={() => close(`edit-${scenario.id}`)} />
          {:else}
            <div class="about">
              <strong>{scenario.name}</strong>
              {#if scenario.summary}<p>{scenario.summary}</p>{/if}
            </div>
            <span class="actions">
              <button
                type="button"
                class="button"
                data-control="-1-{scenario.id}"
                disabled={index === 0}
                aria-label={t('scenarios.up', { name: scenario.name })}
                title={t('scenarios.up', { name: scenario.name })}
                onclick={() => move(scenario.id, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                class="button"
                data-control="1-{scenario.id}"
                disabled={index === last}
                aria-label={t('scenarios.down', { name: scenario.name })}
                title={t('scenarios.down', { name: scenario.name })}
                onclick={() => move(scenario.id, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                class="button"
                data-control="edit-{scenario.id}"
                onclick={() => (screen.scenario = editScenarioDraft(campaign.id, scenario))}
              >
                {t('campaigns.edit')}
              </button>
              <button type="button" class="button" onclick={() => remove(scenario.id)}>
                {t('campaigns.delete')}
              </button>
            </span>
          {/if}
        </li>
      {/each}
    </ol>
  {/if}

  {#if draft?.isNew}
    <ScenarioForm onclose={() => close('add')} />
  {:else}
    <button
      type="button"
      class="button"
      data-control="add"
      onclick={() => (screen.scenario = newScenarioDraft(campaign.id))}
    >
      {t('scenarios.add')}
    </button>
  {/if}
</section>

<style>
  h3 {
    margin: 1.5rem 0 0.5rem;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1rem;
  }

  .empty {
    color: var(--muted);
  }

  ol {
    margin: 0 0 0.75rem;
    padding: 0 0 0 1.5rem;
  }

  li {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
  }

  li::marker {
    color: var(--muted);
  }

  .about {
    overflow-wrap: anywhere;
  }

  .about p {
    margin: 0.125rem 0 0;
    color: var(--muted);
    white-space: pre-wrap;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.375rem;
  }
</style>
