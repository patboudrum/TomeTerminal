<script lang="ts">
  import { languageName, getLocale, t } from '$lib/i18n';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import { skinName, SKINS } from '$lib/skins';
  import { editCampaignDraft } from '../draft';
  import { deleteCampaign, setCurrentCampaign } from '../service.svelte';
  import type { LoadedCampaign } from '../types';
  import CampaignTools from './CampaignTools.svelte';
  import ElementList from './ElementList.svelte';
  import MediaList from './MediaList.svelte';
  import StoryList from './StoryList.svelte';
  import { screen } from './screen.svelte';

  let {
    campaign,
    current,
    onDeleted,
    onCopied
  }: {
    campaign: LoadedCampaign;
    current: boolean;
    onDeleted: () => void;
    onCopied: (id: string) => void;
  } = $props();

  const skin = $derived(SKINS.find((candidate) => candidate.id === campaign.skin));

  async function remove() {
    await deleteCampaign(campaign.id);
    onDeleted();
  }
</script>

<h2 tabindex="-1">{campaign.name}</h2>
{#if campaign.archived}
  <p class="archived">{t('campaigns.archived.notice')}</p>
{/if}

{#snippet fact(label: string, value: string, long = false)}
  <div>
    <dt>{label}</dt>
    <dd class:long>{value}</dd>
  </div>
{/snippet}

<dl>
  {@render fact(t('campaigns.genre'), campaign.genre || t('campaigns.unset'))}
  {@render fact(t('campaigns.system'), campaign.system || t('campaigns.system.generic'))}
  {@render fact(
    t('campaigns.language'),
    campaign.language ? languageName(campaign.language) : t('campaigns.unset')
  )}
  {@render fact(t('campaigns.skin'), skin ? skinName(skin, getLocale()) : t('campaigns.skin.none'))}
  {#if campaign.aiPrompt}
    {@render fact(t('campaigns.aiPrompt'), campaign.aiPrompt, true)}
  {/if}
</dl>

<div class="actions">
  {#if !campaign.archived}
    <button
      type="button"
      class="button"
      onclick={() => setCurrentCampaign(current ? undefined : campaign.id)}
    >
      {t(current ? 'campaigns.leave' : 'campaigns.play')}
    </button>
  {/if}
  <button type="button" class="button" onclick={() => (screen.draft = editCampaignDraft(campaign))}>
    {t('campaigns.edit')}
  </button>
  <button type="button" class="button" onclick={remove}>{t('campaigns.delete')}</button>
</div>

<CampaignTools {campaign} {onCopied} />

<div class="view">
  <ChoiceGroup
    label={t('campaigns.view')}
    name="campaign-view"
    value={screen.view}
    options={[
      { value: 'story', label: t('campaigns.view.story') },
      { value: 'elements', label: t('campaigns.view.elements') },
      { value: 'media', label: t('campaigns.view.media') }
    ]}
    onchange={(value) => (screen.view = value as typeof screen.view)}
  />
</div>

{#if screen.view === 'story'}
  <section aria-labelledby="story-title">
    <h3 id="story-title">{t('story.title')}</h3>
    <StoryList {campaign} level="scenario" parentId="" items={campaign.scenarios} />
  </section>
{:else if screen.view === 'elements'}
  <ElementList {campaign} />
{:else}
  <MediaList {campaign} />
{/if}

<style>
  h3 {
    margin: 0.75rem 0 0.5rem;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1rem;
  }

  .view {
    margin-top: 1.5rem;
    border-top: 1px solid var(--line);
    padding-top: 0.75rem;
  }

  .archived {
    color: var(--muted);
    font-style: italic;
  }

  h2 {
    margin: 0 0 0.75rem;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.25rem;
    overflow-wrap: anywhere;
  }

  dl {
    margin: 0 0 1rem;
  }

  /* The value goes under its name when there is no room beside it. */
  dl div {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
    padding: 0.125rem 0;
  }

  dt {
    flex: 0 0 15rem;
    max-width: 100%;
    color: var(--muted);
  }

  dd {
    flex: 1 1 10rem;
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
  }

  .long {
    white-space: pre-wrap;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
