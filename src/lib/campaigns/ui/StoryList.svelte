<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { t } from '$lib/i18n';
  import { editStoryDraft, newStoryDraft } from '../draft';
  import { deleteStoryItem, moveStoryItem, playScene } from '../service.svelte';
  import { childLevel, currentScene, sessionCount } from '../story';
  import type { Level, LoadedCampaign, StoryNode } from '../types';
  import StoryForm from './StoryForm.svelte';
  import StoryList from './StoryList.svelte';
  import { screen } from './screen.svelte';

  let {
    campaign,
    level,
    parentId,
    parentName = '',
    items
  }: {
    campaign: LoadedCampaign;
    level: Level;
    parentId: string;
    parentName?: string;
    items: readonly StoryNode[];
  } = $props();

  let root: HTMLElement;
  const draft = $derived(
    screen.story?.campaignId === campaign.id && screen.story.level === level ? screen.story : null
  );
  const adding = $derived(draft?.isNew && draft.parentId === parentId);
  const below = $derived(childLevel(level));

  // Until the player decides, what leads to the scene being played is open.
  const playing = $derived(currentScene(campaign));
  const isOpen = (id: string) =>
    screen.open[id] ?? (id === playing?.scenario.id || id === playing?.session.id);

  // What is shown stays shown, even once the scene being played moves or goes.
  onMount(() => {
    if (parentId) screen.open[parentId] = true;
  });

  // Asked for from elsewhere, such as the dashboard.
  function reveal(node: HTMLElement) {
    node.scrollIntoView({ block: 'center' });
    node.focus({ preventScroll: true });
    screen.reveal = null;
  }

  const ref = (id: string) => ({ campaignId: campaign.id, level, id });
  const control = (name: string) => root?.querySelector<HTMLElement>(`[data-control="${name}"]`);

  function add() {
    // A session comes with its number, ready to be kept or changed.
    const name =
      level === 'session' ? t('story.session.default', { number: sessionCount(campaign) + 1 }) : '';
    screen.story = newStoryDraft(level, campaign.id, parentId, name);
  }

  // Keyboard users go back where the form was opened from.
  async function close(from: string) {
    screen.story = null;
    await tick();
    (control(from) ?? control(`add-${parentId}`))?.focus();
  }

  async function move(id: string, step: -1 | 1) {
    await moveStoryItem(ref(id), step);
    await tick();
    // At either end the button used is disabled: take the other one.
    const used = control(`${step}-${id}`) as HTMLButtonElement | null;
    (used?.disabled ? control(`${-step}-${id}`) : used)?.focus();
  }

  async function remove(id: string) {
    await deleteStoryItem(ref(id));
    await tick();
    control(`add-${parentId}`)?.focus();
  }
</script>

<div class="level" bind:this={root}>
  {#if items.length > 0}
    <ol>
      {#each items as item, index (item.id)}
        {@const current = level === 'scene' && item.id === campaign.currentSceneId}
        <li class:current tabindex="-1" {@attach screen.reveal === item.id && reveal}>
          {#if draft?.id === item.id}
            <StoryForm onclose={() => close(`edit-${item.id}`)} />
          {:else}
            <div class="about">
              <strong>{item.name}</strong>
              {#if current}<em>{t('campaigns.current')}</em>{/if}
              {#if item.summary}<p>{item.summary}</p>{/if}
            </div>
            <span class="actions">
              {#if level === 'scene' && !campaign.archived}
                <button
                  type="button"
                  class="button"
                  onclick={() => playScene(campaign.id, current ? '' : item.id)}
                >
                  {t(current ? 'story.scene.leave' : 'story.scene.play')}
                </button>
              {/if}
              <button
                type="button"
                class="button"
                data-control="-1-{item.id}"
                disabled={index === 0}
                aria-label={t('story.up', { name: item.name })}
                title={t('story.up', { name: item.name })}
                onclick={() => move(item.id, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                class="button"
                data-control="1-{item.id}"
                disabled={index === items.length - 1}
                aria-label={t('story.down', { name: item.name })}
                title={t('story.down', { name: item.name })}
                onclick={() => move(item.id, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                class="button"
                data-control="edit-{item.id}"
                onclick={() => (screen.story = editStoryDraft(level, campaign.id, item))}
              >
                {t('campaigns.edit')}
              </button>
              <button type="button" class="button" onclick={() => remove(item.id)}>
                {t('campaigns.delete')}
              </button>
            </span>
          {/if}
          {#if below}
            <button
              type="button"
              class="toggle"
              aria-expanded={isOpen(item.id)}
              onclick={() => (screen.open[item.id] = !isOpen(item.id))}
            >
              {t(`story.${below}.count`, { count: item.children.length })}
            </button>
            {#if isOpen(item.id)}
              <StoryList
                {campaign}
                level={below}
                parentId={item.id}
                parentName={item.name}
                items={item.children}
              />
            {/if}
          {/if}
        </li>
      {/each}
    </ol>
  {:else if level === 'scenario'}
    <p class="empty">{t('story.scenario.none')}</p>
  {/if}

  {#if adding}
    <StoryForm onclose={() => close(`add-${parentId}`)} />
  {:else}
    <button
      type="button"
      class="button"
      data-control="add-{parentId}"
      aria-label={level === 'scenario'
        ? undefined
        : t(`story.${level}.addTo`, { name: parentName })}
      onclick={add}
    >
      {t(`story.${level}.add`)}
    </button>
  {/if}
</div>

<style>
  .empty {
    color: var(--muted);
  }

  ol {
    margin: 0 0 0.5rem;
    padding: 0 0 0 1.25rem;
  }

  li {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
  }

  li::marker {
    color: var(--muted);
  }

  .current > .about {
    box-shadow: inset 3px 0 0 var(--accent);
    padding-left: 0.5rem;
  }

  .about {
    overflow-wrap: anywhere;
  }

  .about em {
    margin-left: 0.5rem;
    color: var(--accent);
    font-style: normal;
    font-weight: 600;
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

  .toggle {
    display: block;
    min-height: var(--close-target);
    margin-top: 0.25rem;
    padding: 0;
    border: 0;
    background: none;
    color: var(--muted);
    font: inherit;
    cursor: pointer;
  }

  .toggle::before {
    content: '▸ ' / '';
  }

  .toggle[aria-expanded='true']::before {
    content: '▾ ' / '';
  }

  .toggle:hover {
    color: var(--fg);
  }

  /* Three levels leave little room: the indentation gives way, the numbers with it. */
  @media (max-width: 40rem) {
    ol {
      padding-left: 0;
      list-style: none;
    }

    li > :global(.level) {
      padding-left: 0.5rem;
      border-left: 1px solid var(--line);
    }
  }
</style>
