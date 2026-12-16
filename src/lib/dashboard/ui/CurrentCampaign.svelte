<script lang="ts">
  import { showInCampaigns } from '$lib/campaigns/ui/navigate';
  import type { LoadedCampaign } from '$lib/campaigns/types';
  import { languageName, t } from '$lib/i18n';
  import { whereWeAre } from '../summary';
  import ElementCards from './ElementCards.svelte';
  import QuickAccess from './QuickAccess.svelte';
  import StoryCard from './StoryCard.svelte';

  let { campaign }: { campaign: LoadedCampaign } = $props();

  const where = $derived(whereWeAre(campaign));
  const facts = $derived(
    [
      campaign.genre,
      campaign.system && t('dashboard.system', { name: campaign.system }),
      campaign.language && languageName(campaign.language),
      campaign.tension > 0 && t('dashboard.tension', { level: campaign.tension })
    ].filter((fact) => typeof fact === 'string' && fact !== '')
  );
  // What there is to go back to: the scene, else the last session, else the story to write.
  const resumed = $derived(where.scene ?? where.session);

  function resume() {
    const { scenario, session, scene } = where;
    void showInCampaigns({
      view: 'story',
      campaignId: campaign.id,
      open: [scenario?.id, session?.id].filter((id) => id !== undefined),
      sceneId: scene?.id
    });
  }

  function newScene() {
    const { scenario, session } = where;
    if (!scenario || !session) return;
    void showInCampaigns({
      view: 'story',
      campaignId: campaign.id,
      open: [scenario.id, session.id],
      newSceneIn: session.id
    });
  }
</script>

<header>
  <h2 tabindex="-1">{campaign.name}</h2>
  {#if facts.length > 0}
    <ul class="facts">
      {#each facts as fact, index (index)}
        <li>{fact}</li>
      {/each}
    </ul>
  {/if}
  <div class="actions">
    <button type="button" class="button primary" onclick={resume}>
      {resumed ? t('dashboard.resume', { name: resumed.name }) : t('dashboard.prepare')}
    </button>
    {#if where.session}
      <button type="button" class="button" onclick={newScene}>{t('dashboard.newScene')}</button>
    {/if}
    <button
      type="button"
      class="button"
      onclick={() => showInCampaigns({ view: 'campaign', campaignId: campaign.id })}
    >
      {t('dashboard.open')}
    </button>
  </div>
</header>

<QuickAccess />

<div class="cards">
  <StoryCard {where} />
  <ElementCards {campaign} />
</div>

<style>
  header {
    margin-bottom: 1rem;
  }

  h2 {
    margin: 0 0 0.5rem;
    font-family: var(--font-head);
    /* A long name must not be cut within its words on a narrow window. */
    font-size: min(1.5rem, 7vw);
    overflow-wrap: anywhere;
  }

  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.5rem;
    margin: 0 0 0.75rem;
    padding: 0;
    list-style: none;
  }

  .facts li {
    padding: 0.125rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    color: var(--muted);
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .primary {
    padding: 0.5rem 1.25rem;
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr));
    align-items: start;
    gap: 0.75rem;
    margin-top: 1rem;
  }
</style>
